package com.ossdigest.service;

import com.fasterxml.jackson.annotation.JsonProperty;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientResponseException;

import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.atomic.AtomicLong;

@Service
public class TelegramDeliveryService {

    private static final Logger log = LoggerFactory.getLogger(TelegramDeliveryService.class);
    private static final int MAX_MESSAGE_LENGTH = 3900;
    private static final int MAX_CACHED_LINK_TOKENS = 1000;
    private static final Duration LINK_TOKEN_CACHE_TTL = Duration.ofHours(1);

    private final RestClient restClient;
    private final String botToken;
    private volatile String cachedBotUsername;
    private final AtomicLong nextUpdateOffset = new AtomicLong(0);
    private final Map<String, CachedLink> seenLinkTokens = new ConcurrentHashMap<>();

    public TelegramDeliveryService(
            RestClient.Builder builder,
            @Value("${app.telegram.bot-token:}") String botToken
    ) {
        this.restClient = builder.baseUrl("https://api.telegram.org").build();
        this.botToken = botToken;
    }

    public boolean isConfigured() {
        return botToken != null && !botToken.isBlank() && !botToken.startsWith("your-");
    }

    public String getBotUsername() {
        if (cachedBotUsername != null) {
            return cachedBotUsername;
        }
        if (!isConfigured()) {
            return "";
        }
        try {
            GetMeResponse res = restClient.get()
                    .uri("/bot" + botToken + "/getMe")
                    .retrieve()
                    .body(GetMeResponse.class);
            if (res != null && res.ok() && res.result() != null) {
                cachedBotUsername = res.result().username();
                return cachedBotUsername;
            }
        } catch (RestClientResponseException e) {
            log.warn("Failed to fetch Telegram bot info: HTTP {}", e.getStatusCode().value());
        } catch (Exception e) {
            log.warn("Failed to fetch Telegram bot info");
        }
        return "";
    }

    public Optional<String> pollForLinkToken(String linkToken) {
        if (!isConfigured() || linkToken == null || linkToken.isBlank()) {
            return Optional.empty();
        }
        purgeExpiredCachedTokens();
        CachedLink cached = seenLinkTokens.remove(linkToken);
        if (cached != null && Instant.now().isBefore(cached.expiresAt())) {
            return Optional.of(cached.chatId());
        }
        refreshLinkUpdates();
        cached = seenLinkTokens.remove(linkToken);
        if (cached != null && Instant.now().isBefore(cached.expiresAt())) {
            return Optional.of(cached.chatId());
        }
        return Optional.empty();
    }

    private synchronized void refreshLinkUpdates() {
        long offset = nextUpdateOffset.get();
        String uri = offset > 0
                ? "/bot" + botToken + "/getUpdates?limit=100&offset=" + offset
                : "/bot" + botToken + "/getUpdates?limit=100";
        try {
            GetUpdatesResponse res = restClient.get()
                    .uri(uri)
                    .retrieve()
                    .body(GetUpdatesResponse.class);
            if (res == null || !res.ok() || res.result() == null) {
                return;
            }
            long maxUpdateId = offset - 1;
            Instant expiresAt = Instant.now().plus(LINK_TOKEN_CACHE_TTL);
            for (Update u : res.result()) {
                if (u.updateId() > maxUpdateId) {
                    maxUpdateId = u.updateId();
                }
                if (u.message() != null
                        && u.message().chat() != null
                        && "private".equalsIgnoreCase(u.message().chat().type())
                        && u.message().text() != null) {
                    String text = u.message().text().trim();
                    if (text.startsWith("/start ")) {
                        String token = text.substring(7).trim();
                        if (token.matches("^[0-9a-f]{32}$") && seenLinkTokens.size() < MAX_CACHED_LINK_TOKENS) {
                            seenLinkTokens.put(token, new CachedLink(String.valueOf(u.message().chat().id()), expiresAt));
                        }
                    }
                }
            }
            if (maxUpdateId >= offset) {
                nextUpdateOffset.set(maxUpdateId + 1);
            }
        } catch (RestClientResponseException e) {
            log.warn("Failed to poll Telegram updates: HTTP {}", e.getStatusCode().value());
        } catch (Exception e) {
            log.warn("Failed to poll Telegram updates");
        }
    }

    private void purgeExpiredCachedTokens() {
        Instant now = Instant.now();
        seenLinkTokens.entrySet().removeIf(entry -> now.isAfter(entry.getValue().expiresAt()));
    }

    public void sendDigest(String chatId, List<EmailDeliveryService.RepoDigestSection> sections) {
        if (!isConfigured()) {
            throw new IllegalStateException("Telegram bot token is not configured");
        }
        String text = formatDigestMessage(sections);

        try {
            restClient.post()
                    .uri("/bot" + botToken + "/sendMessage")
                    .contentType(MediaType.APPLICATION_JSON)
                    .body(Map.of(
                            "chat_id", chatId,
                            "text", text,
                            "parse_mode", "HTML",
                            "disable_web_page_preview", true
                    ))
                    .retrieve()
                    .toBodilessEntity();
        } catch (RestClientResponseException e) {
            throw new IllegalStateException("Telegram API error: HTTP " + e.getStatusCode().value());
        } catch (Exception e) {
            throw new IllegalStateException("Telegram delivery transport failure");
        }
    }

    public String formatDigestMessage(List<EmailDeliveryService.RepoDigestSection> sections) {
        StringBuilder sb = new StringBuilder();
        sb.append("<b>RepoWatch</b>\n\n");
        String truncationNote = "<i>Additional updates available in RepoWatch.</i>";

        for (var section : sections) {
            StringBuilder secBuilder = new StringBuilder();
            secBuilder.append("<b>").append(escapeTelegramHtml(section.repoFullName())).append("</b>\n");
            if (section.summaryMarkdown() != null && !section.summaryMarkdown().isBlank()) {
                String snippet = section.summaryMarkdown().trim();
                if (snippet.length() > 600) {
                    snippet = snippet.substring(0, 600) + "...";
                }
                secBuilder.append(escapeTelegramHtml(snippet)).append("\n");
            }
            for (var item : section.highlights()) {
                String safeTitle = escapeTelegramHtml(item.title());
                secBuilder.append("• [").append(escapeTelegramHtml(item.eventType())).append("] ");
                if (EmailDeliveryService.isSafeHttpUrl(item.url())) {
                    secBuilder.append("<a href=\"").append(escapeTelegramHtml(item.url())).append("\">")
                            .append(safeTitle).append("</a>\n");
                } else {
                    secBuilder.append(safeTitle).append("\n");
                }
            }
            if (EmailDeliveryService.isSafeHttpUrl(section.pauseUrl())) {
                secBuilder.append("<a href=\"").append(escapeTelegramHtml(section.pauseUrl())).append("\">Pause repo</a>");
                if (EmailDeliveryService.isSafeHttpUrl(section.unsubscribeUrl())) {
                    secBuilder.append(" · <a href=\"").append(escapeTelegramHtml(section.unsubscribeUrl())).append("\">Unsubscribe</a>");
                }
                secBuilder.append("\n\n");
            } else {
                secBuilder.append("\n");
            }

            if (sb.length() + secBuilder.length() + truncationNote.length() > MAX_MESSAGE_LENGTH) {
                sb.append(truncationNote);
                break;
            }
            sb.append(secBuilder);
        }
        return sb.toString();
    }

    static String escapeTelegramHtml(String input) {
        if (input == null) return "";
        StringBuilder out = new StringBuilder(input.length());
        for (int i = 0; i < input.length(); i++) {
            char c = input.charAt(i);
            switch (c) {
                case '&' -> out.append("&amp;");
                case '<' -> out.append("&lt;");
                case '>' -> out.append("&gt;");
                case '"' -> out.append("&quot;");
                default -> out.append(c);
            }
        }
        return out.toString();
    }

    private record CachedLink(String chatId, Instant expiresAt) {
    }

    private record GetMeResponse(boolean ok, BotUser result) {
        private record BotUser(String username) {
        }
    }

    private record GetUpdatesResponse(boolean ok, List<Update> result) {
    }

    private record Update(@JsonProperty("update_id") long updateId, Message message) {
        private record Message(Chat chat, String text) {
            private record Chat(long id, String type) {
            }
        }
    }
}

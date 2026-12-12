package com.ossdigest.service;

import com.fasterxml.jackson.annotation.JsonProperty;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientResponseException;

import java.util.List;
import java.util.Map;
import java.util.Optional;

@Service
public class TelegramDeliveryService {

    private static final Logger log = LoggerFactory.getLogger(TelegramDeliveryService.class);
    private static final int MAX_MESSAGE_LENGTH = 3900;

    private final RestClient restClient;
    private final String botToken;
    private volatile String cachedBotUsername;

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
        try {
            GetUpdatesResponse res = restClient.get()
                    .uri("/bot" + botToken + "/getUpdates?limit=30")
                    .retrieve()
                    .body(GetUpdatesResponse.class);
            if (res == null || !res.ok() || res.result() == null) {
                return Optional.empty();
            }
            for (Update u : res.result()) {
                if (u.message() != null
                        && u.message().chat() != null
                        && "private".equalsIgnoreCase(u.message().chat().type())
                        && u.message().text() != null) {
                    String text = u.message().text().trim();
                    if (text.equals("/start " + linkToken)) {
                        return Optional.of(String.valueOf(u.message().chat().id()));
                    }
                }
            }
        } catch (RestClientResponseException e) {
            log.warn("Failed to poll Telegram updates: HTTP {}", e.getStatusCode().value());
        } catch (Exception e) {
            log.warn("Failed to poll Telegram updates");
        }
        return Optional.empty();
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
        sb.append("<b>OSS Digest</b>\n\n");
        String truncationNote = "<i>Additional updates available in OSS Digest.</i>";

        for (var section : sections) {
            StringBuilder secBuilder = new StringBuilder();
            secBuilder.append("<b>").append(escapeTelegramHtml(section.repoFullName())).append("</b>\n");
            for (var item : section.highlights()) {
                secBuilder.append("• [").append(escapeTelegramHtml(item.eventType())).append("] ")
                        .append("<a href=\"").append(escapeTelegramHtml(item.url())).append("\">")
                        .append(escapeTelegramHtml(item.title())).append("</a>\n");
            }
            secBuilder.append("<a href=\"").append(escapeTelegramHtml(section.pauseUrl())).append("\">Pause repo</a>\n\n");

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

package com.ossdigest.service;

import com.fasterxml.jackson.annotation.JsonProperty;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestClient;
import org.springframework.web.util.HtmlUtils;

import java.util.List;
import java.util.Map;
import java.util.Optional;

@Service
public class TelegramDeliveryService {

    private static final Logger log = LoggerFactory.getLogger(TelegramDeliveryService.class);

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
        } catch (Exception e) {
            log.warn("Failed to fetch Telegram bot info: {}", e.getMessage());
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
                if (u.message() != null && u.message().text() != null) {
                    String text = u.message().text().trim();
                    if (text.equals("/start " + linkToken) || text.equals(linkToken)) {
                        return Optional.of(String.valueOf(u.message().chat().id()));
                    }
                }
            }
        } catch (Exception e) {
            log.warn("Failed to poll Telegram updates: {}", e.getMessage());
        }
        return Optional.empty();
    }

    public void sendDigest(String chatId, List<EmailDeliveryService.RepoDigestSection> sections) {
        if (!isConfigured()) {
            throw new IllegalStateException("Telegram bot token is not configured");
        }
        StringBuilder sb = new StringBuilder();
        sb.append("<b>OSS Digest</b>\n\n");
        for (var section : sections) {
            sb.append("<b>").append(HtmlUtils.htmlEscape(section.repoFullName())).append("</b>\n");
            for (var item : section.highlights()) {
                sb.append("• [").append(HtmlUtils.htmlEscape(item.eventType())).append("] ")
                        .append("<a href=\"").append(HtmlUtils.htmlEscape(item.url())).append("\">")
                        .append(HtmlUtils.htmlEscape(item.title())).append("</a>\n");
            }
            sb.append("<a href=\"").append(HtmlUtils.htmlEscape(section.pauseUrl())).append("\">Pause repo</a>\n\n");
        }

        String text = sb.toString();
        if (text.length() > 4000) {
            text = text.substring(0, 3990) + "\n...";
        }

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
    }

    private record GetMeResponse(boolean ok, BotUser result) {
        private record BotUser(String username) {
        }
    }

    private record GetUpdatesResponse(boolean ok, List<Update> result) {
    }

    private record Update(@JsonProperty("update_id") long updateId, Message message) {
        private record Message(Chat chat, String text) {
            private record Chat(long id) {
            }
        }
    }
}

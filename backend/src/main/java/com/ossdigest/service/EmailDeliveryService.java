package com.ossdigest.service;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestClient;
import org.springframework.web.util.HtmlUtils;

import java.util.List;
import java.util.Map;

@Service
public class EmailDeliveryService {

    private final RestClient restClient;
    private final String apiKey;
    private final String fromEmail;
    private final String frontendUrl;

    public EmailDeliveryService(
            RestClient.Builder builder,
            @Value("${app.resend.api-key:}") String apiKey,
            @Value("${app.resend.from-email:onboarding@resend.dev}") String fromEmail,
            @Value("${app.frontend-url:http://localhost:5173}") String frontendUrl
    ) {
        this.restClient = builder.baseUrl("https://api.resend.com").build();
        this.apiKey = apiKey;
        this.fromEmail = fromEmail;
        this.frontendUrl = frontendUrl != null ? frontendUrl.replaceAll("/+$", "") : "";
    }

    public boolean isConfigured() {
        return apiKey != null && !apiKey.isBlank() && !apiKey.startsWith("your-");
    }

    public void sendDigest(String toEmail, String username, List<RepoDigestSection> sections) {
        if (!isConfigured()) {
            throw new IllegalStateException("Resend API key is not configured");
        }
        String subject = "RepoWatch: " + sections.size() + " repository update" + (sections.size() == 1 ? "" : "s");
        String html = buildHtml(username, sections);

        restClient.post()
                .uri("/emails")
                .header(HttpHeaders.AUTHORIZATION, "Bearer " + apiKey)
                .contentType(MediaType.APPLICATION_JSON)
                .body(Map.of(
                        "from", fromEmail,
                        "to", List.of(toEmail),
                        "subject", subject,
                        "html", html
                ))
                .retrieve()
                .toBodilessEntity();
    }

    private String buildHtml(String username, List<RepoDigestSection> sections) {
        StringBuilder sb = new StringBuilder();
        sb.append("""
                <div style="font-family:Inter,system-ui,-apple-system,sans-serif;max-width:640px;margin:0 auto;padding:32px 24px;background:#0a0a0a;color:#fafafa;border:1px solid rgba(255,255,255,0.13);">
                  <div style="font-size:10px;letter-spacing:0.12em;text-transform:uppercase;color:#ac8dff;margin-bottom:10px;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;">REPOWATCH // CURATED TELEMETRY</div>
                  <h2 style="margin:0 0 8px;font-family:'Space Grotesk',Inter,system-ui,sans-serif;font-weight:500;font-size:26px;letter-spacing:-0.025em;line-height:1.15;color:#fafafa;">Your RepoWatch <span style="color:#ac8dff;">Digest</span></h2>
                  <p style="margin:0 0 24px;color:#a1a1aa;font-size:14px;line-height:1.6;">Hi @%s, here is the curated signal from your followed repositories:</p>
                """.formatted(HtmlUtils.htmlEscape(username)));

        for (RepoDigestSection section : sections) {
            String repo = HtmlUtils.htmlEscape(section.repoFullName());
            sb.append("<div style=\"margin-bottom:16px;padding:20px;background:#09090b;border:1px solid rgba(255,255,255,0.13);\">");
            sb.append("<div style=\"font-family:'Space Grotesk',Inter,system-ui,sans-serif;font-weight:500;font-size:17px;letter-spacing:-0.015em;margin-bottom:12px;padding-bottom:10px;border-bottom:1px solid rgba(255,255,255,0.08);\">")
                    .append("<a href=\"https://github.com/").append(repo).append("\" style=\"color:#fafafa;text-decoration:none;\">")
                    .append(repo).append("</a></div>");
            if (section.summaryMarkdown() != null && !section.summaryMarkdown().isBlank()) {
                sb.append("<div style=\"margin:0 0 12px;color:#d4d4d8;font-size:13px;line-height:1.6;white-space:pre-line;\">")
                        .append(HtmlUtils.htmlEscape(section.summaryMarkdown().trim()))
                        .append("</div>");
            }
            sb.append("<ul style=\"margin:0 0 14px;padding-left:0;list-style:none;font-size:14px;line-height:1.6;\">");
            for (var item : section.highlights()) {
                String safeTitle = HtmlUtils.htmlEscape(item.title() != null ? item.title() : "");
                sb.append("<li style=\"margin-bottom:8px;\">")
                        .append("<span style=\"display:inline-block;padding:2px 6px;margin-right:8px;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:10px;letter-spacing:0.1em;text-transform:uppercase;background:#2a1d4a;color:#ac8dff;border:1px solid rgba(172,141,255,0.35);\">")
                        .append(HtmlUtils.htmlEscape(item.eventType())).append("</span>");
                if (isSafeHttpUrl(item.url())) {
                    sb.append("<a href=\"").append(HtmlUtils.htmlEscape(item.url())).append("\" style=\"color:#fafafa;text-decoration:none;\">")
                            .append(safeTitle).append("</a>");
                } else {
                    sb.append("<span style=\"color:#fafafa;\">").append(safeTitle).append("</span>");
                }
                sb.append("</li>");
            }
            sb.append("</ul>");
            sb.append("<div style=\"font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:11px;letter-spacing:0.08em;text-transform:uppercase;color:#71717a;padding-top:8px;border-top:1px solid rgba(255,255,255,0.08);\">")
                    .append("<a href=\"").append(HtmlUtils.htmlEscape(section.pauseUrl())).append("\" style=\"color:#a1a1aa;text-decoration:none;\">Pause repo</a>")
                    .append(" &middot; ")
                    .append("<a href=\"").append(HtmlUtils.htmlEscape(section.unsubscribeUrl())).append("\" style=\"color:#ef4444;text-decoration:none;\">Unsubscribe</a>")
                    .append("</div></div>");
        }

        sb.append("<p style=\"font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:11px;letter-spacing:0.08em;text-transform:uppercase;color:#71717a;margin-top:24px;\">")
                .append("Manage preferences at <a href=\"").append(HtmlUtils.htmlEscape(frontendUrl)).append("/settings\" style=\"color:#ac8dff;text-decoration:none;\">RepoWatch</a>.")
                .append("</p></div>");
        return sb.toString();
    }

    static boolean isSafeHttpUrl(String url) {
        return url != null && (url.startsWith("https://") || url.startsWith("http://"));
    }

    public record RepoDigestSection(
            String repoFullName,
            List<SummarizationService.HighlightItem> highlights,
            String pauseUrl,
            String unsubscribeUrl,
            String summaryMarkdown
    ) {
        public RepoDigestSection(
                String repoFullName,
                List<SummarizationService.HighlightItem> highlights,
                String pauseUrl,
                String unsubscribeUrl
        ) {
            this(repoFullName, highlights, pauseUrl, unsubscribeUrl, "");
        }
    }
}

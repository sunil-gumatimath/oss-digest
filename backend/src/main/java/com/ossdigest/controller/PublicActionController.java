package com.ossdigest.controller;

import com.ossdigest.model.Subscription;
import com.ossdigest.repository.SubscriptionRepository;
import com.ossdigest.service.JwtService;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.util.HtmlUtils;

@RestController
@RequestMapping("/api/actions")
public class PublicActionController {

    private final JwtService jwtService;
    private final SubscriptionRepository subscriptionRepository;

    public PublicActionController(JwtService jwtService, SubscriptionRepository subscriptionRepository) {
        this.jwtService = jwtService;
        this.subscriptionRepository = subscriptionRepository;
    }

    @GetMapping(value = "/pause", produces = MediaType.TEXT_HTML_VALUE)
    @Transactional
    public ResponseEntity<String> pause(@RequestParam String token) {
        var action = jwtService.parseSubscriptionActionToken(token);
        Subscription sub = subscriptionRepository.findByIdAndUserId(action.subscriptionId(), action.userId())
                .orElse(null);
        if (sub == null) {
            return ResponseEntity.status(404).body(renderHtml("Subscription not found",
                    "This repository subscription no longer exists."));
        }
        sub.setPaused(true);
        subscriptionRepository.save(sub);
        String repo = HtmlUtils.htmlEscape(sub.getRepository().getFullName());
        return ResponseEntity.ok(renderHtml("Repository Paused",
                "Paused digest updates for <strong>" + repo + "</strong>. You can resume it anytime in OSS Digest."));
    }

    @GetMapping(value = "/unsubscribe", produces = MediaType.TEXT_HTML_VALUE)
    @Transactional
    public ResponseEntity<String> unsubscribe(@RequestParam String token) {
        var action = jwtService.parseSubscriptionActionToken(token);
        Subscription sub = subscriptionRepository.findByIdAndUserId(action.subscriptionId(), action.userId())
                .orElse(null);
        if (sub == null) {
            return ResponseEntity.status(404).body(renderHtml("Subscription not found",
                    "This repository subscription was already removed."));
        }
        String repo = HtmlUtils.htmlEscape(sub.getRepository().getFullName());
        subscriptionRepository.delete(sub);
        return ResponseEntity.ok(renderHtml("Unsubscribed",
                "Removed <strong>" + repo + "</strong> from your OSS Digest."));
    }

    private String renderHtml(String title, String body) {
        return """
                <!doctype html>
                <html lang="en">
                <head>
                  <meta charset="utf-8" />
                  <meta name="viewport" content="width=device-width, initial-scale=1" />
                  <title>%s — OSS Digest</title>
                  <style>
                    body { font-family: Inter, system-ui, -apple-system, sans-serif; background: #0a0a0a; color: #fafafa; display: grid; place-items: center; min-height: 100vh; margin: 0; padding: 24px; }
                    .card { max-width: 460px; width: 100%%; padding: 36px 32px; border: 1px solid rgba(255,255,255,0.13); background: #09090b; text-align: left; box-shadow: 0 0 40px rgba(123, 58, 237, 0.14); }
                    .label { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 10px; letter-spacing: 0.12em; text-transform: uppercase; color: #ac8dff; margin-bottom: 12px; }
                    h1 { font-family: 'Space Grotesk', Inter, system-ui, sans-serif; font-weight: 500; font-size: 26px; letter-spacing: -0.025em; line-height: 1.15; margin: 0 0 12px; color: #fafafa; }
                    p { font-size: 14px; color: #a1a1aa; line-height: 1.6; margin: 0; }
                  </style>
                </head>
                <body>
                  <div class="card">
                    <div class="label">OSS Digest // Action</div>
                    <h1>%s</h1>
                    <p>%s</p>
                  </div>
                </body>
                </html>
                """.formatted(HtmlUtils.htmlEscape(title), HtmlUtils.htmlEscape(title), body);
    }
}

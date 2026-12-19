package com.ossdigest.controller;

import com.ossdigest.model.Subscription;
import com.ossdigest.repository.SubscriptionRepository;
import com.ossdigest.service.JwtService;
import io.jsonwebtoken.JwtException;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.util.HtmlUtils;

@RestController
@RequestMapping("/api/actions")
public class PublicActionController {

    private final JwtService jwtService;
    private final SubscriptionRepository subscriptionRepository;
    private final String frontendUrl;

    public PublicActionController(
            JwtService jwtService,
            SubscriptionRepository subscriptionRepository,
            @Value("${app.frontend-url:http://localhost:5173}") String frontendUrl
    ) {
        this.jwtService = jwtService;
        this.subscriptionRepository = subscriptionRepository;
        this.frontendUrl = frontendUrl != null ? frontendUrl.replaceAll("/+$", "") : "";
    }

    @GetMapping(value = "/pause", produces = MediaType.TEXT_HTML_VALUE)
    public ResponseEntity<String> confirmPause(@RequestParam String token) {
        var action = jwtService.parseSubscriptionActionToken(token, "pause");
        Subscription sub = subscriptionRepository.findByIdAndUserId(action.subscriptionId(), action.userId())
                .orElse(null);
        if (sub == null) {
            return ResponseEntity.status(404).body(renderHtml("Subscription not found",
                    "This repository subscription no longer exists.", null, null, null));
        }
        String repo = HtmlUtils.htmlEscape(sub.getRepository().getFullName());
        return ResponseEntity.ok(renderHtml(
                "Confirm Pause",
                "Pause digest updates for <strong>" + repo + "</strong>?",
                "/api/actions/pause",
                token,
                "Pause repository"
        ));
    }

    @PostMapping(value = "/pause", produces = MediaType.TEXT_HTML_VALUE)
    @Transactional
    public ResponseEntity<String> pause(@RequestParam String token) {
        var action = jwtService.parseSubscriptionActionToken(token, "pause");
        Subscription sub = subscriptionRepository.findByIdAndUserId(action.subscriptionId(), action.userId())
                .orElse(null);
        if (sub == null) {
            return ResponseEntity.status(404).body(renderHtml("Subscription not found",
                    "This repository subscription no longer exists.", null, null, null));
        }
        sub.setPaused(true);
        subscriptionRepository.save(sub);
        String repo = HtmlUtils.htmlEscape(sub.getRepository().getFullName());
        return ResponseEntity.ok(renderHtml("Repository Paused",
                "Paused digest updates for <strong>" + repo + "</strong>. You can resume it anytime in RepoWatch.",
                null, null, null));
    }

    @GetMapping(value = "/unsubscribe", produces = MediaType.TEXT_HTML_VALUE)
    public ResponseEntity<String> confirmUnsubscribe(@RequestParam String token) {
        var action = jwtService.parseSubscriptionActionToken(token, "unsubscribe");
        Subscription sub = subscriptionRepository.findByIdAndUserId(action.subscriptionId(), action.userId())
                .orElse(null);
        if (sub == null) {
            return ResponseEntity.status(404).body(renderHtml("Subscription not found",
                    "This repository subscription was already removed.", null, null, null));
        }
        String repo = HtmlUtils.htmlEscape(sub.getRepository().getFullName());
        return ResponseEntity.ok(renderHtml(
                "Confirm Unsubscribe",
                "Remove <strong>" + repo + "</strong> from RepoWatch?",
                "/api/actions/unsubscribe",
                token,
                "Unsubscribe"
        ));
    }

    @PostMapping(value = "/unsubscribe", produces = MediaType.TEXT_HTML_VALUE)
    @Transactional
    public ResponseEntity<String> unsubscribe(@RequestParam String token) {
        var action = jwtService.parseSubscriptionActionToken(token, "unsubscribe");
        Subscription sub = subscriptionRepository.findByIdAndUserId(action.subscriptionId(), action.userId())
                .orElse(null);
        if (sub == null) {
            return ResponseEntity.status(404).body(renderHtml("Subscription not found",
                    "This repository subscription was already removed.", null, null, null));
        }
        String repo = HtmlUtils.htmlEscape(sub.getRepository().getFullName());
        subscriptionRepository.delete(sub);
        return ResponseEntity.ok(renderHtml("Unsubscribed",
                "Removed <strong>" + repo + "</strong> from RepoWatch.",
                null, null, null));
    }

    @ExceptionHandler({JwtException.class, IllegalArgumentException.class})
    public ResponseEntity<String> handleInvalidToken() {
        return ResponseEntity.badRequest().body(renderHtml(
                "Link Invalid or Expired",
                "This subscription action link is invalid or has expired.",
                null, null, null
        ));
    }

    private String renderHtml(
            String title,
            String body,
            String formAction,
            String token,
            String buttonLabel
    ) {
        String footerHtml = "";
        if (formAction != null && token != null && buttonLabel != null) {
            footerHtml = """
                    <form method="post" action="%s" style="margin-top:20px;">
                      <input type="hidden" name="token" value="%s" />
                      <button type="submit" class="btn">%s</button>
                    </form>
                    """.formatted(
                    HtmlUtils.htmlEscape(formAction),
                    HtmlUtils.htmlEscape(token),
                    HtmlUtils.htmlEscape(buttonLabel)
            );
        } else if (!frontendUrl.isBlank()) {
            footerHtml = """
                    <p style="margin-top:20px;">
                      <a href="%s" style="color:var(--accent);text-decoration:none;font-weight:500;">Back to RepoWatch &rarr;</a>
                    </p>
                    """.formatted(HtmlUtils.htmlEscape(frontendUrl + "/repos"));
        }
        return """
                <!doctype html>
                <html lang="en">
                <head>
                  <meta charset="utf-8" />
                  <meta name="viewport" content="width=device-width, initial-scale=1" />
                  <meta name="referrer" content="no-referrer" />
                  <title>%s — RepoWatch</title>
                  <style>
                    :root { color-scheme: light; --bg: #f6f8fa; --card: #ffffff; --border: #d0d7de; --fg: #1f2328; --muted: #656d76; --accent: #0969da; --btn-bg: #1f883d; --btn-hover: #1a7f37; }
                    @media (prefers-color-scheme: dark) {
                      :root { color-scheme: dark; --bg: #010409; --card: #0d1117; --border: #30363d; --fg: #e6edf3; --muted: #8b949e; --accent: #58a6ff; --btn-bg: #238636; --btn-hover: #2ea043; }
                    }
                    body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "Noto Sans", Helvetica, Arial, sans-serif; background: var(--bg); color: var(--fg); display: grid; place-items: center; min-height: 100vh; margin: 0; padding: 24px; }
                    .card { max-width: 460px; width: 100%%; padding: 28px; border: 1px solid var(--border); border-radius: 6px; background: var(--card); text-align: left; }
                    .label { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 11px; font-weight: 600; letter-spacing: 0.06em; text-transform: uppercase; color: var(--accent); margin-bottom: 10px; }
                    h1 { font-weight: 600; font-size: 20px; letter-spacing: -0.015em; line-height: 1.25; margin: 0 0 10px; color: var(--fg); }
                    p { font-size: 14px; color: var(--muted); line-height: 1.55; margin: 0; }
                    .btn { cursor: pointer; background: var(--btn-bg); color: #ffffff; border: 1px solid rgba(31, 35, 40, 0.15); border-radius: 6px; height: 34px; padding: 0 14px; font-size: 14px; font-weight: 500; }
                    .btn:hover { background: var(--btn-hover); }
                  </style>
                </head>
                <body>
                  <div class="card">
                    <div class="label">RepoWatch · Action</div>
                    <h1>%s</h1>
                    <p>%s</p>
                    %s
                  </div>
                </body>
                </html>
                """.formatted(HtmlUtils.htmlEscape(title), HtmlUtils.htmlEscape(title), body, footerHtml);
    }
}

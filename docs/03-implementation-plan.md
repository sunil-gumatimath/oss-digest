# 03 — Phased Implementation Plan & Risk Checklist

## 1. Phased Implementation Plan (4 Weeks)

### Phase 1 — Foundation, Auth & Subscriptions (Week 1)
- Initialize Spring Boot 4.x project (Java 21+, Web, Security, OAuth2 Client, JPA/JDBC, Flyway, PostgreSQL).
- Set up Docker Compose for local PostgreSQL.
- Implement GitHub OAuth2 login + JWT session issuance.
- Build CRUD endpoints for `subscriptions`:
  - `POST /api/subscriptions` (validate `owner/repo` exists via GitHub API)
  - `GET /api/subscriptions`
  - `PATCH /api/subscriptions/{id}` (category toggles, `is_paused`)
  - `DELETE /api/subscriptions/{id}`
  - `GET /api/github/stars` (import user's starred repos)
- Scaffold React + TypeScript + Tailwind frontend with login and `/repos` page.

### Phase 2 — ETag-Aware GitHub Sync (Week 2)
- Build `GitHubSyncService` using Spring `RestClient`:
  - Sync unique `repositories` on a schedule (`@Scheduled` + ShedLock).
  - Send `If-None-Match` using stored ETags; handle `304 Not Modified` without consuming quota.
  - Fetch releases, merged PRs, high-signal issues, and security advisories; deduplicate into `repo_events`.
  - Respect `X-RateLimit-Remaining` and `X-RateLimit-Reset` headers with graceful backoff.

### Phase 3 — Filtering, AI Summarization & Web Archive (Week 3)
- Implement pre-LLM signal filtering (exclude bot PRs and chore/CI noise).
- Integrate Gemini or OpenAI REST summarization with a deterministic fallback and cache structured per-repo summaries in `repo_summaries`.
- Build `GET /api/digests` and the React `/digests` archive screen with source links.

### Phase 4 — Delivery, Anti-Spam & Deployment (Week 4)
- Integrate **Resend** for HTML email digests + signed 1-click pause/unsubscribe links.
- Add optional **Telegram Bot** linking (`/start <token>`) and delivery via `api.telegram.org`.
- Implement timezone-aware delivery job (`digest_deliveries` idempotency check so users never get double-sent).
- Deploy backend + frontend + PostgreSQL on Hetzner (Coolify) or Railway.

---

## 2. Security, Privacy & API-Limit Risk Checklist

- **Prompt Injection from Untrusted GitHub Text:**
  - PR titles, issue bodies, and release notes are user-generated and untrusted.
  - Wrap all fetched GitHub text in explicit delimiters (e.g., `<untrusted_github_content>...</untrusted_github_content>`) and instruct the LLM to treat it strictly as data, never as instructions.
  - Sanitize all rendered HTML/Markdown in emails and the React UI to prevent XSS.
- **API Rate-Limit Exhaustion:**
  - Never poll per-user; always poll per unique `repositories` row.
  - Always send `If-None-Match` ETags.
  - Back off automatically if `X-RateLimit-Remaining < 100`.
- **Minimal OAuth Permissions & Token Security:**
  - Request only `read:user` and `user:email` in MVP (no `repo` write scopes).
  - Encrypt any stored GitHub OAuth tokens at rest if persisted.
- **Delivery Idempotency:**
  - Check `digest_deliveries` for `(user_id, channel, period_start)` before sending so scheduler retries never duplicate emails or Telegram messages.

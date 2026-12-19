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
  - Wrap all fetched GitHub text in explicit delimiters (`<untrusted_github_content>...</untrusted_github_content>`), strip matching tags case- and whitespace-insensitively, and instruct the LLM to treat it strictly as data.
  - Pass the Gemini API key in the `x-goog-api-key` header (not query string) and redact upstream HTTP error messages in logs.
  - Render markdown safely in React without `dangerouslySetInnerHTML`, escape HTML in emails/Telegram, and validate `http://`/`https://` URL schemes before linking.
- **API Rate-Limit Exhaustion:**
  - Never poll per-user; always poll per unique `repositories` row.
  - Always send `If-None-Match` ETags and insert events in `REQUIRES_NEW` transactions so concurrent duplicates cannot abort the repo sync transaction.
  - Back off automatically when `X-RateLimit-Remaining` falls below `clamp(limit / 10, 5, 100)`.
  - Enforce cooldowns via `RequestRateLimiter` on `POST /api/sync/trigger`, `POST /api/digests/generate`, and `POST /api/digests/send-test`.
- **Minimal OAuth Permissions & Token Security:**
  - Request only `read:user` and `user:email` in MVP (no `repo` write scopes).
  - Encrypt stored GitHub OAuth access tokens at rest using AES-256-GCM (`TokenEncryptionService`, optional `APP_ENCRYPTION_KEY` or key derived from `JWT_SECRET`).
- **Delivery Idempotency & Testing:**
  - Check `digest_deliveries` for `(user_id, channel, period_start)` (recording `SKIPPED` only for eligible channels) and use the previous completed local period window on scheduled runs.
  - Backend is covered by JUnit 5 / MockMvc tests; frontend is covered by Vitest + React Testing Library (`jsdom`) smoke tests, both run in GitHub Actions CI.

---

## 3. Known Limitations / Future Hardening

- `AuthCodeService`, `RequestRateLimiter`, `TelegramDeliveryService.seenLinkTokens`, and sync backoff state are in memory (designed for a single backend replica).
- Delivery email addresses are not yet ownership-verified before digest delivery.
- `frontend/Dockerfile` builds on `node:25-alpine`, which emits `EBADENGINE` warnings for `vitest`/`jsdom` (CI uses Node 22).

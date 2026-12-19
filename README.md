# RepoWatch

RepoWatch is a full-stack service for following public GitHub repositories and generating repository-specific digests of releases, merged pull requests, high-signal issues, and security advisories.

The React SPA handles GitHub OAuth login, subscriptions, digest settings, Telegram linking, and the digest archive. The Spring Boot API syncs repository activity, caches period summaries, and delivers digests by email or Telegram.

## Features

- GitHub OAuth2 login with short-lived exchange codes, 7-day JWT API sessions, and AES-256-GCM encryption at rest for stored GitHub access tokens
- Follow public repositories by `owner/name` or GitHub URL
- Import repositories from the signed-in user's GitHub stars
- Enable releases, pull requests, issues, and security advisories per repository
- Pause or unfollow repositories
- Optional natural-language topic filter per repository
- Daily or weekly digest windows (previous completed local day or Mon–Sun week for scheduled sends)
- Gemini or OpenAI summarization with a deterministic fallback (included in web archive, email, and Telegram)
- Resend email delivery and Telegram delivery (with 30-minute expiring link tokens and `getUpdates` offset tracking)
- 30-day signed pause and unsubscribe links in both email and Telegram digests
- Per-user and global rate limits on sync trigger, digest generation, and test delivery endpoints
- Scheduled GitHub sync and scheduled digest delivery
- Request and job correlation IDs (`X-Request-Id` / SLF4J MDC) with optional structured JSON console logs
- Flyway-managed PostgreSQL schema (`V1`–`V7`)
- ShedLock protection for scheduler runs

## Stack

| Component | Technology |
| --- | --- |
| Frontend | React 19, TypeScript 7, Vite 8, Tailwind CSS 4, Vitest, Testing Library |
| Backend | Java 21+, Spring Boot 4.2, Spring Security, Spring Data JPA, JUnit 5 |
| Database | PostgreSQL 16; H2 for tests |
| Migrations | Flyway |
| Scheduling | Spring `@Scheduled`, ShedLock |
| Delivery | Resend API and Telegram Bot API |
| AI | Gemini API or OpenAI API |

## Project Structure

```text
frontend/
  public/logo.svg      Adaptive Release Log favicon (`prefers-color-scheme`)
  src/                 React routes, pages, components, API client, and UI tests
  vite.config.ts       Local development proxy to the backend
  vitest.config.ts     Vitest + jsdom test configuration
  nginx.conf           Production SPA routing, redacted access logs, and backend proxy
backend/
  src/main/java/com/ossdigest/
    config/            Security, OAuth2, JWT, ShedLock, and request correlation filters
    controller/        REST endpoints and signed HTML action pages
    exception/         Global exception handling
    service/           Auth, encryption, rate limiting, sync, filtering, summarization, and delivery
    model/             JPA entities
    repository/        Spring Data repositories
  src/main/resources/
    application.yml
    db/migration/      Flyway migrations (V1–V7)
docs/                  Requirements, architecture, and implementation notes
docker-compose.yml     PostgreSQL, backend, and frontend containers
```

## Prerequisites

- Docker with Docker Compose, or
- Java 21+, Maven 3.9+, PostgreSQL 16+, and Node.js 22+

## Quick Start with Docker

1. Copy the environment template:

   ```bash
   cp .env.example .env
   ```

2. Set at least these values in `.env` (generate a strong 256-bit `JWT_SECRET` with `openssl rand -hex 32`):

   ```dotenv
   GITHUB_CLIENT_ID=your-github-client-id
   GITHUB_CLIENT_SECRET=your-github-client-secret
   JWT_SECRET=<output-of-openssl-rand-hex-32>
   ```

3. Register a GitHub OAuth app with this callback URL:

   ```text
   http://localhost:5173/login/oauth2/code/github
   ```

   Set `FRONTEND_URL=http://localhost:5173` so login redirects back to the SPA. In production, set `FRONTEND_URL` to the public frontend origin and register `<public-origin>/login/oauth2/code/github` as the callback.

4. Build and start the stack:

   ```bash
   docker compose up --build -d
   ```

5. Open `http://localhost:5173`.

Check backend health at `http://localhost:8080/api/health`.

Stop the stack:

```bash
docker compose down
```

To remove the PostgreSQL volume as well:

```bash
docker compose down -v
```

## Local Development

Start PostgreSQL:

```bash
docker compose up postgres -d
```

Run the backend after loading `.env` (for example, `set -a; source .env; set +a` on macOS/Linux):

```bash
cd backend
mvn spring-boot:run
```

The backend defaults to `http://localhost:8080`. For local Vite development, register `http://localhost:8080/login/oauth2/code/github` as the OAuth callback URL, or set `GITHUB_REDIRECT_URI=http://localhost:8080/login/oauth2/code/github`.

Run the frontend in another terminal:

```bash
cd frontend
npm ci
npm run dev
```

The Vite server listens on `http://localhost:5173` and proxies `/api`, `/oauth2`, and `/login` to the backend.

## Environment Variables

Copy `.env.example` as a starting point.

| Variable | Default | Purpose |
| --- | --- | --- |
| `POSTGRES_DB` | `oss_digest` | PostgreSQL database name |
| `POSTGRES_USER` | `oss_digest` | PostgreSQL user |
| `POSTGRES_PASSWORD` | `oss_digest` | PostgreSQL password |
| `POSTGRES_HOST` | `localhost` | Backend database host; Compose overrides this to `postgres` |
| `POSTGRES_PORT` | `5432` | PostgreSQL port |
| `SERVER_PORT` | `8080` | Host port mapping in Docker Compose (container listens on `8080`) or backend port when run locally |
| `FRONTEND_URL` | `http://localhost:5173` | OAuth success redirect and delivery links |
| `JWT_SECRET` | required | 32+ character JWT signing secret (rejects blank, short, or placeholder values) |
| `APP_ENCRYPTION_KEY` | derived from `JWT_SECRET` | Optional separate secret used to encrypt stored GitHub OAuth tokens (AES-256-GCM) |
| `GITHUB_CLIENT_ID` | placeholder | GitHub OAuth app client ID |
| `GITHUB_CLIENT_SECRET` | placeholder | GitHub OAuth app client secret |
| `GITHUB_REDIRECT_URI` | derived from the backend request | Explicit OAuth callback URL override (useful behind HTTPS ingress) |
| `GITHUB_TOKEN` | empty | Optional fallback GitHub PAT for scheduled sync and repository validation (star imports use the signed-in user's OAuth token) |
| `GEMINI_API_KEY` | empty | Enables Gemini summarization |
| `GEMINI_MODEL` | `gemini-2.5-flash` | Gemini model name |
| `OPENAI_API_KEY` | empty | Enables OpenAI summarization |
| `APP_AI_MODEL` | `gpt-4o-mini` | OpenAI model override |
| `RESEND_API_KEY` | empty | Enables Resend email delivery |
| `RESEND_FROM_EMAIL` | `onboarding@resend.dev` | Resend sender address |
| `TELEGRAM_BOT_TOKEN` | empty | Enables Telegram linking and delivery |
| `LOG_LEVEL` | `INFO` | Log level for `com.ossdigest` |
| `LOGGING_STRUCTURED_FORMAT_CONSOLE` | unset | Set to `ecs` (or `logstash`/`gelf`) for structured JSON console logs |

Scheduling overrides also exist for the backend properties:

| Environment variable | Default | Purpose |
| --- | --- | --- |
| `APP_SYNC_INTERVAL_MS` | `900000` | Repository sync fixed delay |
| `APP_SYNC_INITIAL_DELAY_MS` | `30000` | Delay before the first sync |
| `APP_DELIVERY_CRON` | `0 0 * * * *` | Hourly delivery-job schedule |

The application runs without AI or delivery credentials: summaries use the deterministic fallback, and delivery is skipped until the relevant provider is configured.

## Sync and Delivery Behavior

- The GitHub sync job starts after 30 seconds and runs every 15 minutes by default.
- Sync checks the unique repository rows, not one repository per user.
- Releases, merged pull requests, high-signal issues, and security advisories are stored as repository events.
- Issues qualify only when they have at least 5 comments or 5 reactions, and use `createdAt` (falling back to `updatedAt`) as `publishedAt` so older newly-commented issues do not re-enter current digest windows.
- Release, PR, issue, and security requests use stored ETags where available and back off when the remaining GitHub rate limit falls below `clamp(limit / 10, 5, 100)` (6 for unauthenticated 60 req/hr quota, 100 for authenticated 5,000 req/hr quota).
- Shared summaries are cached in `repo_summaries` and reused only when all summarized highlights match a subscription's enabled categories and no topic filter is set; customized digests are stored in `subscription_summaries`.
- The delivery job runs hourly. It sends daily digests at the configured local hour for the previous completed local day, and weekly digests on Monday at the configured local hour for the previous completed local week.
- Delivered email and Telegram digests include escaped summary text alongside highlights, plus signed 30-day **Pause repo** and **Unsubscribe** links.
- Email and Telegram sends are recorded per user, channel, and period (only for eligible channels) to avoid duplicate scheduled sends; an empty or non-qualifying period is skipped rather than sent.
- Note: `AuthCodeService`, `RequestRateLimiter`, `TelegramDeliveryService.seenLinkTokens`, and sync backoff state are currently held in memory (single backend replica).

## API Overview

API routes except health, OAuth routes, auth-code exchange, and public signed actions require a bearer JWT. All API responses include an `X-Request-Id` correlation header.

| Method | Endpoint | Purpose |
| --- | --- | --- |
| `GET` | `/api/health` | Backend health |
| `POST` | `/api/auth/exchange` | Exchange a one-time OAuth login code for a JWT |
| `GET` | `/api/me` | Current user |
| `GET/POST` | `/api/subscriptions` | List/create subscriptions |
| `PATCH/DELETE` | `/api/subscriptions/{id}` | Update/remove a subscription |
| `GET` | `/api/subscriptions/{id}/events` | Filtered repository events |
| `GET` | `/api/github/stars` | Signed-in user's GitHub stars |
| `POST` | `/api/sync/trigger` | Trigger a GitHub sync (rate-limited: 1/60s per user, 1/30s global) |
| `GET` | `/api/digests` | List digests for subscribed repositories |
| `POST` | `/api/digests/generate` | Generate or reuse digests for the current period (rate-limited: 5/60s per user) |
| `POST` | `/api/digests/send-test` | Send a forced test digest (rate-limited: 3/60s per user) |
| `GET/PATCH` | `/api/settings` | Read/update digest settings |
| `POST` | `/api/settings/telegram/link` | Generate a 30-minute Telegram link token and deep link |
| `POST` | `/api/settings/telegram/verify` | Verify a Telegram link |
| `DELETE` | `/api/settings/telegram` | Unlink Telegram |
| `GET/POST` | `/api/actions/pause` | Public signed pause action |
| `GET/POST` | `/api/actions/unsubscribe` | Public signed unsubscribe action |

GitHub starts at `/oauth2/authorization/github`.

The React app stores the returned JWT in browser `localStorage`. The backend does not set an authentication cookie for API calls.

## Tests

Run all backend tests:

```bash
cd backend
mvn test
```

Test resources use H2 and disable Flyway. Build the frontend:

```bash
cd frontend
npm run build
```

Run the frontend tests:

```bash
cd frontend
npm test
```

CI runs all backend Maven tests, the frontend Vitest suite, and the frontend type-check/build.

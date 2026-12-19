# 02 — Architecture, Data Model & GitHub Sync

## 1. High-Level Architecture

```text
[React + TypeScript SPA]
        │  REST + GitHub OAuth2 / JWT
        ▼
[Spring Boot API & Scheduler]
  ├── Auth, Encryption & Preferences (Spring Security, JWT, AES-256-GCM token encryption)
  ├── Correlation & Rate Limiting (X-Request-Id MDC filter, per-user/global cooldowns)
  ├── GitHub Sync Service (RestClient + ETag Cache + REQUIRES_NEW event inserts)
  ├── Filtering & Summarization Service (Gemini/OpenAI REST + deterministic fallback)
  ├── Delivery Service (Resend Email API / Telegram Bot API with offset polling)
  └── Job Scheduler (Spring @Scheduled + ShedLock)
        │
        ▼
[PostgreSQL 16+]
```

### Why Spring Boot-Centered (Single Backend)
- **No separate Python service needed:** Spring Boot handles GitHub REST calls (`RestClient`), OAuth2, JWT, scheduling, PostgreSQL persistence, Resend/Telegram HTTP calls, and Gemini/OpenAI summarization in a single deployable JAR.
- **Shared caching:** Summarizing each repository once per period in PostgreSQL means 500 users following the same repo trigger **one** GitHub sync and **one** LLM call.

---

## 2. GitHub API & Rate-Limit Strategy

| API / Mechanism | Limit | How We Use It |
| :--- | :--- | :--- |
| **GitHub REST API (Authenticated)** | 5,000 req/hr (60 req/hr unauthenticated) | Fetch releases, merged PRs, issues, and repository security advisories (`/repos/{owner}/{name}/security-advisories`). Backs off when remaining falls below `clamp(limit / 10, 5, 100)`. |
| **Conditional Requests (`ETag`)** | `304 Not Modified` = **0 quota cost** | Store `ETag` per repo/endpoint and send `If-None-Match` on every poll. Unchanged repos consume no rate limit. |
| **Webhooks** | Real-time (owner-only) | **Not used in MVP** for arbitrary public repos (webhooks require repo admin/installation). Reserved for Phase 2 private repos. |

---

## 3. Notification Delivery Channel Comparison

| Channel | Pricing & Limits | Role in MVP |
| :--- | :--- | :--- |
| **Email (Resend)** | Free: 3,000 emails/mo (100/day cap); Pro: $20/mo for 50,000 emails. | **Primary channel.** Best for scannable, multi-repo digests; zero AWS sandbox friction. |
| **Telegram Bot API** | Free (`api.telegram.org`); 1 msg/sec per chat, ~30 msg/sec globally. | **Optional secondary channel.** Easy `RestClient` POST from Spring Boot for power users. |
| **Amazon SES** | ~$0.10–$0.16 per 1,000 emails. | Future cost optimization if email volume grows past Resend's Pro tier. |

---

## 4. Core PostgreSQL Data Model (Migrations `V1`–`V7`)

```sql
CREATE TABLE users (
    id                             BIGSERIAL PRIMARY KEY,
    github_id                      BIGINT UNIQUE NOT NULL,
    username                       VARCHAR(100) NOT NULL,
    email                          VARCHAR(255),
    telegram_chat_id               VARCHAR(64),
    telegram_link_token            VARCHAR(64),
    telegram_link_token_expires_at TIMESTAMPTZ,
    github_access_token            TEXT, -- AES-256-GCM encrypted (enc:v1:...)
    timezone                       VARCHAR(64) NOT NULL DEFAULT 'UTC',
    digest_frequency               VARCHAR(16) NOT NULL DEFAULT 'WEEKLY', -- DAILY | WEEKLY
    preferred_hour                 SMALLINT NOT NULL DEFAULT 8,
    created_at                     TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX uq_users_telegram_link_token
    ON users (telegram_link_token)
    WHERE telegram_link_token IS NOT NULL;

CREATE TABLE repositories (
    id             BIGSERIAL PRIMARY KEY,
    owner          VARCHAR(100) NOT NULL,
    name           VARCHAR(100) NOT NULL,
    full_name      VARCHAR(200) UNIQUE NOT NULL,
    etag_releases  VARCHAR(255),
    etag_issues    VARCHAR(255),
    etag_prs       VARCHAR(255),
    etag_security  VARCHAR(255),
    last_synced_at TIMESTAMPTZ,
    UNIQUE (owner, name)
);

CREATE TABLE subscriptions (
    id               BIGSERIAL PRIMARY KEY,
    user_id          BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    repository_id    BIGINT NOT NULL REFERENCES repositories(id) ON DELETE CASCADE,
    include_releases BOOLEAN NOT NULL DEFAULT TRUE,
    include_prs      BOOLEAN NOT NULL DEFAULT TRUE,
    include_issues   BOOLEAN NOT NULL DEFAULT FALSE,
    include_security BOOLEAN NOT NULL DEFAULT TRUE,
    is_paused        BOOLEAN NOT NULL DEFAULT FALSE,
    topic_filter     TEXT,
    created_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (user_id, repository_id)
);

CREATE TABLE repo_events (
    id            BIGSERIAL PRIMARY KEY,
    repository_id BIGINT NOT NULL REFERENCES repositories(id) ON DELETE CASCADE,
    event_type    VARCHAR(32) NOT NULL, -- RELEASE | PR | ISSUE | SECURITY
    external_id   VARCHAR(128) NOT NULL,
    title         TEXT NOT NULL,
    body          TEXT,
    url           TEXT NOT NULL,
    labels_json   JSONB,
    published_at  TIMESTAMPTZ NOT NULL,
    UNIQUE (repository_id, event_type, external_id)
);

CREATE TABLE repo_summaries (
    id               BIGSERIAL PRIMARY KEY,
    repository_id    BIGINT NOT NULL REFERENCES repositories(id) ON DELETE CASCADE,
    period_type      VARCHAR(16) NOT NULL, -- DAILY | WEEKLY
    period_start     TIMESTAMPTZ NOT NULL,
    period_end       TIMESTAMPTZ NOT NULL,
    summary_markdown TEXT NOT NULL,
    highlights_json  JSONB,
    created_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (repository_id, period_type, period_start)
);

CREATE TABLE subscription_summaries (
    id               BIGSERIAL PRIMARY KEY,
    subscription_id  BIGINT NOT NULL REFERENCES subscriptions(id) ON DELETE CASCADE,
    period_type      VARCHAR(16) NOT NULL, -- DAILY | WEEKLY
    period_start     TIMESTAMPTZ NOT NULL,
    period_end       TIMESTAMPTZ NOT NULL,
    summary_markdown TEXT NOT NULL,
    highlights_json  JSONB,
    created_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (subscription_id, period_type, period_start)
);

CREATE TABLE digest_deliveries (
    id            BIGSERIAL PRIMARY KEY,
    user_id       BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    channel       VARCHAR(16) NOT NULL, -- EMAIL | TELEGRAM
    period_start  TIMESTAMPTZ NOT NULL,
    period_end    TIMESTAMPTZ NOT NULL,
    status        VARCHAR(16) NOT NULL, -- SENT | SKIPPED | FAILED
    error_message TEXT,
    sent_at       TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE shedlock (
    name       VARCHAR(64) NOT NULL PRIMARY KEY,
    lock_until TIMESTAMPTZ NOT NULL,
    locked_at  TIMESTAMPTZ NOT NULL,
    locked_by  VARCHAR(255) NOT NULL
);
```

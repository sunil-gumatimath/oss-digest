CREATE TABLE users (
    id               BIGSERIAL PRIMARY KEY,
    github_id        BIGINT UNIQUE NOT NULL,
    username         VARCHAR(100) NOT NULL,
    email            VARCHAR(255),
    telegram_chat_id VARCHAR(64),
    timezone         VARCHAR(64) NOT NULL DEFAULT 'UTC',
    digest_frequency VARCHAR(16) NOT NULL DEFAULT 'WEEKLY',
    preferred_hour   SMALLINT NOT NULL DEFAULT 8,
    created_at       TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE repositories (
    id             BIGSERIAL PRIMARY KEY,
    owner          VARCHAR(100) NOT NULL,
    name           VARCHAR(100) NOT NULL,
    full_name      VARCHAR(200) UNIQUE NOT NULL,
    etag_releases  VARCHAR(255),
    etag_issues    VARCHAR(255),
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
    created_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (user_id, repository_id)
);

CREATE TABLE repo_events (
    id            BIGSERIAL PRIMARY KEY,
    repository_id BIGINT NOT NULL REFERENCES repositories(id) ON DELETE CASCADE,
    event_type    VARCHAR(32) NOT NULL,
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
    period_type      VARCHAR(16) NOT NULL,
    period_start     TIMESTAMPTZ NOT NULL,
    period_end       TIMESTAMPTZ NOT NULL,
    summary_markdown TEXT NOT NULL,
    highlights_json  JSONB,
    created_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (repository_id, period_type, period_start)
);

CREATE TABLE digest_deliveries (
    id            BIGSERIAL PRIMARY KEY,
    user_id       BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    channel       VARCHAR(16) NOT NULL,
    period_start  TIMESTAMPTZ NOT NULL,
    period_end    TIMESTAMPTZ NOT NULL,
    status        VARCHAR(16) NOT NULL,
    error_message TEXT,
    sent_at       TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE shedlock (
    name       VARCHAR(64) NOT NULL PRIMARY KEY,
    lock_until TIMESTAMPTZ NOT NULL,
    locked_at  TIMESTAMPTZ NOT NULL,
    locked_by  VARCHAR(255) NOT NULL
);

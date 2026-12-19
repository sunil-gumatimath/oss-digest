ALTER TABLE users
    ADD COLUMN telegram_link_token_expires_at TIMESTAMPTZ;

CREATE UNIQUE INDEX uq_users_telegram_link_token
    ON users (telegram_link_token)
    WHERE telegram_link_token IS NOT NULL;

ALTER TABLE repositories
    ADD COLUMN etag_prs VARCHAR(255),
    ADD COLUMN etag_security VARCHAR(255);

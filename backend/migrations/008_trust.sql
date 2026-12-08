CREATE TABLE product_records (
    id TEXT PRIMARY KEY,
    owner_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    kind TEXT NOT NULL CHECK (kind IN ('course_completion','workshop_participation','maker_declaration')),
    subject TEXT NOT NULL,
    summary TEXT NOT NULL,
    public INTEGER NOT NULL DEFAULT 0 CHECK(public IN (0,1)),
    status TEXT NOT NULL DEFAULT 'active' CHECK(status IN ('active','revoked')),
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE UNIQUE INDEX unique_active_completion ON product_records(owner_id,kind,subject)
    WHERE kind <> 'maker_declaration' AND status='active';
CREATE TABLE moderation_reports (
    id INTEGER PRIMARY KEY,
    reporter_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    resource_type TEXT NOT NULL CHECK(resource_type IN ('listing','community','artisan','workshop')),
    resource_id TEXT NOT NULL,
    category TEXT NOT NULL,
    detail TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'open' CHECK(status IN ('open','dismissed','hidden','restored')),
    rationale TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX moderation_queue ON moderation_reports(status,id);
CREATE TABLE hidden_resources (
    resource_type TEXT NOT NULL,
    resource_id TEXT NOT NULL,
    PRIMARY KEY(resource_type,resource_id)
);
CREATE TABLE community_comments (
    id INTEGER PRIMARY KEY,
    post_id TEXT NOT NULL,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    body TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX community_comments_post ON community_comments(post_id,id);
CREATE TABLE community_preferences (
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    kind TEXT NOT NULL CHECK(kind IN ('saved','muted','blocked')),
    value TEXT NOT NULL,
    PRIMARY KEY(user_id,kind,value)
);
CREATE TABLE sessions (
    token_hash TEXT PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    expires_at INTEGER NOT NULL
);
CREATE INDEX sessions_expiry ON sessions(expires_at);

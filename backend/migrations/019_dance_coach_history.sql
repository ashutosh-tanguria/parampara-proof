-- Additive migration for persistent Bharatanatyam Dance Coach conversation history.
-- Private to owner (signed-in user or guest session); cascades cleanly on account deletion.

CREATE TABLE IF NOT EXISTS dance_coach_turns (
    id TEXT PRIMARY KEY,
    owner TEXT NOT NULL,
    user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
    gesture_slug TEXT,
    lesson_id TEXT,
    attempt_id TEXT,
    question TEXT NOT NULL,
    reply_json TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_dance_coach_owner ON dance_coach_turns(owner, created_at DESC);

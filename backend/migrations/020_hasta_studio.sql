-- Additive migration for Hasta Studio (Phase 11) interactive 3D mudra learning progress.
-- Private to owner (signed-in user or guest session); cascades cleanly on account deletion.
-- Keeps demonstration/step progress separate from recognition accuracy or mastery claims.

CREATE TABLE IF NOT EXISTS hasta_studio_progress (
    owner TEXT NOT NULL,
    user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
    gesture_slug TEXT NOT NULL,
    last_step_index INTEGER NOT NULL DEFAULT 0,
    completed_steps_json TEXT NOT NULL DEFAULT '[]',
    demo_completed INTEGER NOT NULL DEFAULT 0,
    follow_along_completed INTEGER NOT NULL DEFAULT 0,
    opened_count INTEGER NOT NULL DEFAULT 1,
    last_opened_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now')),
    PRIMARY KEY (owner, gesture_slug)
);
CREATE INDEX IF NOT EXISTS idx_hasta_progress_owner ON hasta_studio_progress(owner, updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_hasta_progress_user ON hasta_studio_progress(user_id, updated_at DESC);

-- Additive migration for Bharatanatyam Dance & Mudra Learning (Phase 10).
-- Preserves all existing visual arts, accounts, courses, marketplace, and research tables.

CREATE TABLE IF NOT EXISTS mudra_practice_attempts (
    id TEXT PRIMARY KEY,
    owner TEXT NOT NULL,
    user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
    tradition TEXT NOT NULL DEFAULT 'bharatanatyam',
    mode TEXT NOT NULL DEFAULT 'guided_practice',
    target_gesture TEXT,
    predicted_gesture TEXT,
    predictions_json TEXT NOT NULL DEFAULT '[]',
    input_mode TEXT NOT NULL DEFAULT 'original_hand_image',
    hands_detected INTEGER NOT NULL DEFAULT 0,
    quality_status TEXT NOT NULL DEFAULT 'suitable',
    assessment_status TEXT NOT NULL DEFAULT 'uncertain',
    matched_target INTEGER NOT NULL DEFAULT 0,
    abstained INTEGER NOT NULL DEFAULT 0,
    calibration_verified INTEGER NOT NULL DEFAULT 0,
    model_version TEXT NOT NULL DEFAULT 'mudra_v2',
    crop_box_json TEXT,
    crop_image_file TEXT,
    reflection TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_mudra_attempts_owner ON mudra_practice_attempts(owner, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_mudra_attempts_user ON mudra_practice_attempts(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_mudra_attempts_target ON mudra_practice_attempts(target_gesture);

CREATE TABLE IF NOT EXISTS dance_lesson_progress (
    owner TEXT NOT NULL,
    user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
    lesson_id TEXT NOT NULL,
    saved INTEGER NOT NULL DEFAULT 0,
    completed INTEGER NOT NULL DEFAULT 0,
    practised INTEGER NOT NULL DEFAULT 0,
    quiz_correct INTEGER NOT NULL DEFAULT 0,
    quiz_total INTEGER NOT NULL DEFAULT 0,
    viewed_at TEXT,
    updated_at TEXT NOT NULL DEFAULT (datetime('now')),
    PRIMARY KEY (owner, lesson_id)
);
CREATE INDEX IF NOT EXISTS idx_dance_lesson_user ON dance_lesson_progress(user_id, lesson_id);

CREATE TABLE IF NOT EXISTS dance_saved_mudras (
    owner TEXT NOT NULL,
    user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
    gesture_slug TEXT NOT NULL,
    saved INTEGER NOT NULL DEFAULT 1,
    studied INTEGER NOT NULL DEFAULT 0,
    updated_at TEXT NOT NULL DEFAULT (datetime('now')),
    PRIMARY KEY (owner, gesture_slug)
);
CREATE INDEX IF NOT EXISTS idx_dance_saved_user ON dance_saved_mudras(user_id, gesture_slug);

CREATE TABLE IF NOT EXISTS dance_activity_events (
    id TEXT PRIMARY KEY,
    owner TEXT NOT NULL,
    user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
    activity_type TEXT NOT NULL,
    gesture_slug TEXT,
    lesson_id TEXT,
    score INTEGER,
    total INTEGER,
    metadata_json TEXT NOT NULL DEFAULT '{}',
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_dance_activity_owner ON dance_activity_events(owner, created_at DESC);

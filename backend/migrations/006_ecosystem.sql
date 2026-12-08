CREATE TABLE product_roles (
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    role TEXT NOT NULL CHECK (role IN ('administrator','moderator','support')),
    PRIMARY KEY (user_id,role)
);
CREATE TABLE product_audit (
    id INTEGER PRIMARY KEY,
    actor_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
    activity TEXT NOT NULL,
    subject TEXT NOT NULL,
    reason TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE artisan_profiles (
    user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    language TEXT NOT NULL,
    specialties TEXT NOT NULL,
    background TEXT NOT NULL,
    teaching TEXT NOT NULL,
    portfolio_url TEXT NOT NULL DEFAULT '',
    publication INTEGER NOT NULL CHECK (publication IN (0,1)),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE product_reviews (
    id INTEGER PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    scope TEXT NOT NULL CHECK (scope IN ('artisan','seller','provenance')),
    subject TEXT NOT NULL DEFAULT '',
    evidence TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'submitted' CHECK (status IN ('submitted','under_review','more_information_required','approved','rejected','suspended','expired')),
    reviewer_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
    rationale TEXT NOT NULL DEFAULT '',
    updated_at TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE(user_id,scope,subject)
);
CREATE TABLE workshops (
    id INTEGER PRIMARY KEY,
    artisan_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    kind TEXT NOT NULL CHECK (kind IN ('workshop','mentorship')),
    title TEXT NOT NULL,
    art_form TEXT NOT NULL,
    description TEXT NOT NULL,
    skill TEXT NOT NULL,
    language TEXT NOT NULL,
    format TEXT NOT NULL CHECK (format IN ('online','in_person')),
    starts_at TEXT NOT NULL,
    minutes INTEGER NOT NULL CHECK (minutes BETWEEN 15 AND 480),
    capacity INTEGER NOT NULL CHECK (capacity BETWEEN 1 AND 100),
    price_minor INTEGER NOT NULL DEFAULT 0 CHECK (price_minor >= 0),
    materials TEXT NOT NULL,
    outcomes TEXT NOT NULL,
    cancellation_policy TEXT NOT NULL,
    location TEXT NOT NULL,
    meeting_url TEXT NOT NULL,
    state TEXT NOT NULL CHECK (state IN ('draft','published','cancelled'))
);
CREATE INDEX workshop_search ON workshops(state,starts_at,art_form);
CREATE TABLE workshop_bookings (
    id INTEGER PRIMARY KEY,
    workshop_id INTEGER NOT NULL REFERENCES workshops(id) ON DELETE CASCADE,
    learner_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    state TEXT NOT NULL CHECK (state IN ('confirmed','cancelled','attended','no_show')),
    shared_analysis TEXT,
    feedback TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE(workshop_id,learner_id)
);
CREATE INDEX workshop_seats ON workshop_bookings(workshop_id,state);
CREATE TABLE learning_goals (
    user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    goal TEXT NOT NULL,
    weekly_minutes INTEGER NOT NULL,
    next_practice TEXT
);
CREATE TABLE practice_plans (
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    analysis_id TEXT NOT NULL,
    art_form TEXT NOT NULL,
    reflection TEXT NOT NULL,
    exercises TEXT NOT NULL,
    updated_at TEXT NOT NULL DEFAULT (datetime('now')),
    PRIMARY KEY(user_id,analysis_id)
);

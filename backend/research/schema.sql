CREATE TABLE IF NOT EXISTS research_people (
  user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  code TEXT UNIQUE NOT NULL
);
CREATE TABLE IF NOT EXISTS research_staff (
  user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE
);
CREATE TABLE IF NOT EXISTS research_practitioners (
  user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  profile TEXT NOT NULL, status TEXT NOT NULL, traditions TEXT NOT NULL DEFAULT '[]'
);
CREATE TABLE IF NOT EXISTS research_events (
  id INTEGER PRIMARY KEY, actor INTEGER REFERENCES users(id) ON DELETE SET NULL,
  kind TEXT NOT NULL, subject TEXT NOT NULL, details TEXT NOT NULL DEFAULT '{}',
  at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS research_studies (
  id TEXT PRIMARY KEY, title TEXT NOT NULL, lesson TEXT NOT NULL,
  protocol TEXT NOT NULL, seed TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'draft',
  synthetic INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS research_enrollment (
  study TEXT NOT NULL REFERENCES research_studies(id),
  learner INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  experience TEXT NOT NULL, arm TEXT, method TEXT, assigned_at TEXT,
  stage TEXT NOT NULL DEFAULT 'consented', activity_at TEXT,
  PRIMARY KEY(study, learner)
);
CREATE INDEX IF NOT EXISTS research_enrollment_learner ON research_enrollment(learner, arm, stage);
CREATE TABLE IF NOT EXISTS research_consent (
  id INTEGER PRIMARY KEY, learner INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  purpose TEXT NOT NULL, scope TEXT NOT NULL,
  version TEXT NOT NULL, policy TEXT NOT NULL, granted_at TEXT NOT NULL DEFAULT (datetime('now')),
  withdrawn_at TEXT, expires_at TEXT NOT NULL DEFAULT (datetime('now', '+180 days'))
);
CREATE UNIQUE INDEX IF NOT EXISTS research_consent_active ON research_consent(learner, purpose, scope)
  WHERE withdrawn_at IS NULL;
CREATE TABLE IF NOT EXISTS research_art (
  id TEXT PRIMARY KEY, learner INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  source TEXT UNIQUE, art TEXT NOT NULL, lesson TEXT NOT NULL, objective TEXT NOT NULL,
  image BLOB NOT NULL, evidence TEXT, checksum TEXT NOT NULL, original_group TEXT NOT NULL,
  rights INTEGER NOT NULL DEFAULT 0, domain TEXT NOT NULL, synthetic INTEGER NOT NULL,
  expires_at TEXT NOT NULL DEFAULT (datetime('now', '+180 days'))
);
CREATE INDEX IF NOT EXISTS research_art_owner ON research_art(learner, id);
CREATE TABLE IF NOT EXISTS research_assessments (
  study TEXT NOT NULL, learner INTEGER NOT NULL, phase TEXT NOT NULL,
  art_id TEXT REFERENCES research_art(id) ON DELETE SET NULL,
  response TEXT NOT NULL,
  PRIMARY KEY(study, learner, phase),
  FOREIGN KEY(study, learner) REFERENCES research_enrollment(study, learner) ON DELETE CASCADE
);
CREATE TABLE IF NOT EXISTS research_reviews (
  id TEXT PRIMARY KEY, kind TEXT NOT NULL, target TEXT NOT NULL, art TEXT NOT NULL,
  learner INTEGER REFERENCES users(id) ON DELETE CASCADE,
  reviewer INTEGER REFERENCES users(id) ON DELETE SET NULL,
  status TEXT NOT NULL, priority INTEGER NOT NULL DEFAULT 0,
  cohort_key TEXT NOT NULL DEFAULT '', thread TEXT, context TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  CHECK(kind IN ('artwork','coach','knowledge'))
);
CREATE INDEX IF NOT EXISTS research_reviews_target ON research_reviews(kind, target);
CREATE INDEX IF NOT EXISTS research_reviews_reviewer ON research_reviews(reviewer, status);
CREATE INDEX IF NOT EXISTS research_reviews_owner ON research_reviews(learner, status);
CREATE TABLE IF NOT EXISTS research_revisions (
  review TEXT NOT NULL REFERENCES research_reviews(id) ON DELETE CASCADE,
  version INTEGER NOT NULL, mode TEXT NOT NULL, response TEXT NOT NULL,
  submitted INTEGER NOT NULL, at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY(review, version)
);
CREATE TABLE IF NOT EXISTS research_publications (
  document TEXT NOT NULL, version INTEGER NOT NULL, response TEXT NOT NULL,
  review TEXT NOT NULL REFERENCES research_reviews(id),
  actor INTEGER REFERENCES users(id) ON DELETE SET NULL, at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY(document, version)
);
CREATE TABLE IF NOT EXISTS research_exports (
  id TEXT PRIMARY KEY, actor INTEGER REFERENCES users(id) ON DELETE SET NULL,
  at TEXT NOT NULL DEFAULT (datetime('now')), purpose TEXT NOT NULL,
  images INTEGER NOT NULL, annotations INTEGER NOT NULL, checksum TEXT NOT NULL,
  synthetic INTEGER NOT NULL, revoked_at TEXT
);
CREATE TABLE IF NOT EXISTS research_export_items (
  export TEXT NOT NULL REFERENCES research_exports(id) ON DELETE CASCADE,
  artwork TEXT NOT NULL, PRIMARY KEY(export, artwork)
);

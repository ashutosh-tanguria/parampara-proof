CREATE TABLE education_organizations (
    id TEXT PRIMARY KEY,
    coordinator_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX education_organizations_coordinator ON education_organizations(coordinator_id);

CREATE TABLE education_groups (
    id TEXT PRIMARY KEY,
    organization_id TEXT NOT NULL REFERENCES education_organizations(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX education_groups_org ON education_groups(organization_id);

CREATE TABLE education_invites (
    token_hash TEXT PRIMARY KEY,
    group_id TEXT NOT NULL REFERENCES education_groups(id) ON DELETE CASCADE,
    learner_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    expires_at INTEGER NOT NULL,
    UNIQUE(group_id,learner_id)
);

CREATE TABLE education_members (
    group_id TEXT NOT NULL REFERENCES education_groups(id) ON DELETE CASCADE,
    learner_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    joined_at TEXT NOT NULL DEFAULT (datetime('now')),
    PRIMARY KEY(group_id,learner_id)
);
CREATE INDEX education_members_learner ON education_members(learner_id);

CREATE TABLE education_assignments (
    group_id TEXT NOT NULL REFERENCES education_groups(id) ON DELETE CASCADE,
    course_id TEXT NOT NULL REFERENCES teaching_courses(id) ON DELETE CASCADE,
    due_at TEXT,
    PRIMARY KEY(group_id,course_id)
);
CREATE INDEX education_assignments_course ON education_assignments(course_id);

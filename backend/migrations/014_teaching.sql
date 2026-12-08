CREATE TABLE teaching_courses (
    id TEXT PRIMARY KEY,
    creator_id INTEGER NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    title TEXT NOT NULL,
    summary TEXT NOT NULL,
    description TEXT NOT NULL,
    art_form TEXT NOT NULL,
    level TEXT NOT NULL CHECK(level IN ('beginner','intermediate','advanced')),
    language TEXT NOT NULL CHECK(language IN ('en','hi','bn','or','mr')),
    objectives TEXT NOT NULL,
    prerequisites TEXT NOT NULL,
    materials TEXT NOT NULL,
    minutes INTEGER NOT NULL CHECK(minutes BETWEEN 1 AND 6000),
    price_minor INTEGER NOT NULL CHECK(price_minor BETWEEN 0 AND 10000000),
    rights_confirmed INTEGER NOT NULL CHECK(rights_confirmed IN (0,1)),
    state TEXT NOT NULL DEFAULT 'draft' CHECK(state IN ('draft','published','archived')),
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    published_at TEXT
);
CREATE INDEX teaching_catalogue ON teaching_courses(state,art_form,language,level,published_at);
CREATE INDEX teaching_creators ON teaching_courses(creator_id,created_at);

CREATE TABLE teaching_lessons (
    id TEXT PRIMARY KEY,
    course_id TEXT NOT NULL REFERENCES teaching_courses(id) ON DELETE CASCADE,
    position INTEGER NOT NULL CHECK(position BETWEEN 1 AND 51),
    module TEXT NOT NULL,
    title TEXT NOT NULL,
    instructions TEXT NOT NULL,
    steps TEXT NOT NULL,
    preview INTEGER NOT NULL CHECK(preview IN (0,1)),
    youtube_id TEXT,
    video_start INTEGER,
    video_end INTEGER,
    video_credit TEXT NOT NULL,
    project_id TEXT,
    assignment TEXT NOT NULL,
    UNIQUE(course_id,position)
);

CREATE TABLE teaching_enrollments (
    course_id TEXT NOT NULL REFERENCES teaching_courses(id) ON DELETE CASCADE,
    learner_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    PRIMARY KEY(course_id,learner_id)
);

CREATE TABLE teaching_progress (
    lesson_id TEXT NOT NULL REFERENCES teaching_lessons(id) ON DELETE CASCADE,
    learner_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    completed_at TEXT NOT NULL DEFAULT (datetime('now')),
    PRIMARY KEY(lesson_id,learner_id)
);
CREATE INDEX teaching_progress_learner ON teaching_progress(learner_id,lesson_id);

CREATE TABLE teaching_submissions (
    lesson_id TEXT NOT NULL REFERENCES teaching_lessons(id) ON DELETE CASCADE,
    learner_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    reflection TEXT NOT NULL,
    feedback TEXT NOT NULL DEFAULT '',
    submitted_at TEXT NOT NULL DEFAULT (datetime('now')),
    reviewed_at TEXT,
    PRIMARY KEY(lesson_id,learner_id)
);
CREATE INDEX teaching_submissions_learner ON teaching_submissions(learner_id,lesson_id);

CREATE TABLE teaching_sales (
    order_id TEXT PRIMARY KEY REFERENCES product_orders(id) ON DELETE RESTRICT,
    course_id TEXT REFERENCES teaching_courses(id) ON DELETE RESTRICT,
    workshop_id INTEGER REFERENCES workshops(id) ON DELETE RESTRICT,
    creator_id INTEGER NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    title TEXT NOT NULL,
    gross_minor INTEGER NOT NULL CHECK(gross_minor>0),
    fee_minor INTEGER NOT NULL CHECK(fee_minor BETWEEN 0 AND gross_minor),
    CHECK((course_id IS NULL) <> (workshop_id IS NULL))
);
CREATE INDEX teaching_sales_courses ON teaching_sales(course_id,order_id);
CREATE INDEX teaching_sales_workshops ON teaching_sales(workshop_id,order_id);
CREATE INDEX teaching_sales_creators ON teaching_sales(creator_id,order_id);

CREATE TABLE teaching_ledger (
    order_id TEXT NOT NULL REFERENCES teaching_sales(order_id) ON DELETE RESTRICT,
    event TEXT NOT NULL CHECK(event IN ('sale','refund')),
    gross_minor INTEGER NOT NULL,
    fee_minor INTEGER NOT NULL,
    net_minor INTEGER NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    PRIMARY KEY(order_id,event),
    CHECK(net_minor=gross_minor-fee_minor)
);

CREATE TRIGGER post_teaching_ledger AFTER UPDATE OF state ON product_orders
WHEN NEW.state <> OLD.state AND NEW.state IN ('sandbox_paid','sandbox_refunded')
BEGIN
    INSERT INTO teaching_ledger (order_id,event,gross_minor,fee_minor,net_minor)
    SELECT NEW.id,'sale',gross_minor,fee_minor,gross_minor-fee_minor
    FROM teaching_sales WHERE order_id=NEW.id AND NEW.state='sandbox_paid';
    INSERT INTO teaching_ledger (order_id,event,gross_minor,fee_minor,net_minor)
    SELECT NEW.id,'refund',-gross_minor,-fee_minor,fee_minor-gross_minor
    FROM teaching_sales WHERE order_id=NEW.id AND NEW.state='sandbox_refunded';
END;


CREATE TRIGGER confirm_paid_booking AFTER UPDATE OF state ON product_orders
WHEN NEW.state <> OLD.state AND NEW.state='sandbox_paid'
BEGIN
    INSERT INTO workshop_bookings (workshop_id,learner_id,state)
    SELECT workshop_id,NEW.buyer_id,'confirmed' FROM teaching_sales
    WHERE order_id=NEW.id AND workshop_id IS NOT NULL
    ON CONFLICT(workshop_id,learner_id) DO UPDATE SET state='confirmed',shared_analysis=NULL,feedback='';
END;

CREATE TRIGGER cancel_refunded_booking AFTER UPDATE OF state ON product_orders
WHEN NEW.state <> OLD.state AND NEW.state='sandbox_refunded'
BEGIN
    UPDATE workshop_bookings SET state='cancelled',shared_analysis=NULL
    WHERE workshop_id=(SELECT workshop_id FROM teaching_sales WHERE order_id=NEW.id)
    AND learner_id=NEW.buyer_id AND state='confirmed';
END;

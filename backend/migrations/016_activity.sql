CREATE TABLE user_notifications (
    id INTEGER PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    event_key TEXT NOT NULL,
    category TEXT NOT NULL CHECK(category IN ('learning','messages','commerce','trust')),
    message TEXT NOT NULL,
    href TEXT NOT NULL,
    read_at TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE(user_id,event_key)
);
CREATE INDEX user_notifications_user ON user_notifications(user_id,id DESC);

CREATE TABLE notification_preferences (
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    category TEXT NOT NULL CHECK(category IN ('learning','messages','commerce','trust')),
    enabled INTEGER NOT NULL CHECK(enabled IN (0,1)),
    PRIMARY KEY(user_id,category)
);

CREATE TABLE account_deletion_requests (
    user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    requested_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TRIGGER respect_notification_preferences BEFORE INSERT ON user_notifications
WHEN EXISTS (SELECT 1 FROM notification_preferences p
             WHERE p.user_id=NEW.user_id AND p.category=NEW.category AND p.enabled=0)
BEGIN
    SELECT RAISE(IGNORE);
END;

CREATE TRIGGER notify_human_message AFTER INSERT ON messages
BEGIN
    INSERT OR IGNORE INTO user_notifications(user_id,event_key,category,message,href)
    SELECT CASE WHEN user_a=NEW.sender_id THEN user_b ELSE user_a END,
           'message:'||NEW.id,'messages','You received a private message.','/messages/'||NEW.conversation_id
    FROM conversations WHERE id=NEW.conversation_id;
END;

CREATE TRIGGER notify_order_status AFTER UPDATE OF state ON product_orders
WHEN NEW.state <> OLD.state
BEGIN
    INSERT OR IGNORE INTO user_notifications(user_id,event_key,category,message,href)
    VALUES (NEW.buyer_id,'order:'||NEW.id||':'||NEW.state,'commerce',
            'A sandbox order status changed.','/orders');
END;

CREATE TRIGGER notify_feedback AFTER UPDATE OF reviewed_at ON teaching_submissions
WHEN OLD.reviewed_at IS NULL AND NEW.reviewed_at IS NOT NULL
BEGIN
    INSERT OR IGNORE INTO user_notifications(user_id,event_key,category,message,href)
    SELECT NEW.learner_id,'review:'||NEW.lesson_id,'learning','An instructor reviewed your assignment.',
           '/courses/'||course_id||'/lessons/'||id FROM teaching_lessons WHERE id=NEW.lesson_id;
END;

CREATE TRIGGER notify_course_enrollment AFTER INSERT ON teaching_enrollments
BEGIN
    INSERT OR IGNORE INTO user_notifications(user_id,event_key,category,message,href)
    VALUES (NEW.learner_id,'enrolled:'||NEW.course_id,'learning','A course enrollment was confirmed.','/courses/'||NEW.course_id);
END;

CREATE TRIGGER notify_verification_status AFTER UPDATE OF status ON product_reviews
WHEN NEW.status <> OLD.status
BEGIN
    INSERT OR IGNORE INTO user_notifications(user_id,event_key,category,message,href)
    VALUES (NEW.user_id,'verification:'||NEW.id||':'||NEW.status,'trust',
            'A verification review status changed.','/account');
END;

CREATE TRIGGER notify_booking AFTER INSERT ON workshop_bookings
WHEN NEW.state='confirmed'
BEGIN
    INSERT OR IGNORE INTO user_notifications(user_id,event_key,category,message,href)
    VALUES (NEW.learner_id,'booking:'||NEW.id,'learning','A workshop or mentorship booking was confirmed.','/workshops');
END;

CREATE TRIGGER notify_classroom_assignment AFTER INSERT ON education_assignments
BEGIN
    INSERT OR IGNORE INTO user_notifications(user_id,event_key,category,message,href)
    SELECT learner_id,'classroom:'||NEW.group_id||':'||NEW.course_id,'learning',
           'Your learning group has a new course assignment.','/classrooms'
    FROM education_members WHERE group_id=NEW.group_id;
END;

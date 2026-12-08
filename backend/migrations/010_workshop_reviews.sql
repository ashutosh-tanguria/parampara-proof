CREATE TABLE workshop_reviews (
    booking_id INTEGER PRIMARY KEY REFERENCES workshop_bookings(id) ON DELETE CASCADE,
    rating INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5),
    body TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

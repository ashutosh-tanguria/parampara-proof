CREATE TABLE ai_requests (
    id INTEGER PRIMARY KEY,
    day TEXT NOT NULL,
    purpose TEXT NOT NULL CHECK (purpose IN ('coach', 'artwork')),
    token_estimate INTEGER NOT NULL CHECK (token_estimate > 0),
    outcome TEXT NOT NULL
);
CREATE INDEX ai_requests_day ON ai_requests(day);

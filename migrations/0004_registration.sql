CREATE TABLE IF NOT EXISTS registration_attempts (
  utc_day TEXT NOT NULL,
  actor_key TEXT NOT NULL,
  used INTEGER NOT NULL CHECK(used BETWEEN 1 AND 3),
  PRIMARY KEY(utc_day,actor_key)
);
CREATE TABLE IF NOT EXISTS registration_requests (
  chat_id TEXT PRIMARY KEY,
  created_at INTEGER NOT NULL,
  state TEXT NOT NULL DEFAULT 'pending_review' CHECK(state = 'pending_review')
);

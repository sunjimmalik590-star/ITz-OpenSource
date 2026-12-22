CREATE TABLE IF NOT EXISTS ai_daily_budget (
  utc_day TEXT PRIMARY KEY,
  used INTEGER NOT NULL CHECK(used BETWEEN 1 AND 10)
);
CREATE TABLE IF NOT EXISTS private_preview_jobs (
  job_id INTEGER PRIMARY KEY AUTOINCREMENT,
  chat_id INTEGER NOT NULL CHECK(chat_id > 0),
  message_id INTEGER NOT NULL CHECK(message_id > 0),
  created_at INTEGER NOT NULL,
  due_at INTEGER NOT NULL CHECK(due_at >= created_at + 600000),
  state TEXT NOT NULL DEFAULT 'pending' CHECK(state IN ('pending','deleting','deleted','failed','expired')),
  finished_at INTEGER,
  UNIQUE(chat_id,message_id)
);
CREATE INDEX IF NOT EXISTS preview_due ON private_preview_jobs(state,due_at);

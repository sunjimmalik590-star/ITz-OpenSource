CREATE TABLE IF NOT EXISTS processed_updates (
  update_id INTEGER PRIMARY KEY,
  claimed_at INTEGER NOT NULL,
  state TEXT NOT NULL CHECK(state IN ('claimed','done','failed'))
);

CREATE TABLE IF NOT EXISTS reports (
  report_id INTEGER PRIMARY KEY AUTOINCREMENT,
  update_id INTEGER NOT NULL UNIQUE,
  chat_id TEXT NOT NULL,
  reported_message_id INTEGER NOT NULL,
  reporter_id TEXT NOT NULL,
  category TEXT NOT NULL CHECK(category IN ('spam','harassment','unsafe','other')),
  created_at INTEGER NOT NULL,
  closed_at INTEGER,
  closed_by TEXT
);
CREATE INDEX IF NOT EXISTS reports_chat_open ON reports(chat_id, closed_at, report_id);

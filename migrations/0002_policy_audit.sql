CREATE TABLE IF NOT EXISTS community_policy (
  chat_id TEXT PRIMARY KEY,
  preset TEXT NOT NULL CHECK(preset IN ('standard','strict')),
  changed_by TEXT NOT NULL,
  changed_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS admin_audit (
  audit_id INTEGER PRIMARY KEY AUTOINCREMENT,
  chat_id TEXT NOT NULL,
  actor_id TEXT NOT NULL,
  event TEXT NOT NULL CHECK(event IN ('policy_changed','report_resolved')),
  target TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS admin_audit_chat ON admin_audit(chat_id, created_at);
CREATE TRIGGER IF NOT EXISTS audit_policy_insert
AFTER INSERT ON community_policy
BEGIN
  INSERT INTO admin_audit(chat_id,actor_id,event,target,created_at)
  VALUES(NEW.chat_id,NEW.changed_by,'policy_changed',NEW.preset,NEW.changed_at);
END;
CREATE TRIGGER IF NOT EXISTS audit_policy_change
AFTER UPDATE OF preset ON community_policy
WHEN OLD.preset <> NEW.preset
BEGIN
  INSERT INTO admin_audit(chat_id,actor_id,event,target,created_at)
  VALUES(NEW.chat_id,NEW.changed_by,'policy_changed',NEW.preset,NEW.changed_at);
END;
CREATE TRIGGER IF NOT EXISTS audit_report_close
AFTER UPDATE OF closed_at ON reports
WHEN OLD.closed_at IS NULL AND NEW.closed_at IS NOT NULL AND NEW.closed_by IS NOT NULL
BEGIN
  INSERT INTO admin_audit(chat_id,actor_id,event,target,created_at)
  VALUES(NEW.chat_id,NEW.closed_by,'report_resolved',CAST(NEW.report_id AS TEXT),NEW.closed_at);
END;

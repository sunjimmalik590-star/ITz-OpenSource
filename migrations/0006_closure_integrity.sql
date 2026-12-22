-- Keep closure metadata consistent. This does not delete or rewrite any rows.
CREATE TRIGGER IF NOT EXISTS report_initially_pending
BEFORE INSERT ON reports
WHEN NEW.closed_at IS NOT NULL OR NEW.closed_by IS NOT NULL
BEGIN
  SELECT RAISE(ABORT,'new report must be pending');
END;
CREATE TRIGGER IF NOT EXISTS report_closure_consistent
BEFORE UPDATE OF closed_at,closed_by ON reports
WHEN (NEW.closed_at IS NULL) <> (NEW.closed_by IS NULL)
  OR (NEW.closed_at IS NOT NULL AND (
    typeof(NEW.closed_at) <> 'integer' OR NEW.closed_at < OLD.created_at
    OR NEW.closed_by = '' OR NEW.closed_by GLOB '*[^0-9]*' OR NEW.closed_by GLOB '0*'))
BEGIN
  SELECT RAISE(ABORT,'invalid closure metadata');
END;
CREATE TRIGGER IF NOT EXISTS report_closure_immutable
BEFORE UPDATE OF closed_at,closed_by ON reports
WHEN OLD.closed_at IS NOT NULL AND
  (OLD.closed_at IS NOT NEW.closed_at OR OLD.closed_by IS NOT NEW.closed_by)
BEGIN
  SELECT RAISE(ABORT,'existing closure is immutable');
END;
CREATE INDEX IF NOT EXISTS reports_own_status ON reports(chat_id,reporter_id,report_id);

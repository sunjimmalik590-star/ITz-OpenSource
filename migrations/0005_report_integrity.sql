-- Preserve the original report reference and category; routine report closure remains audited.
CREATE TRIGGER IF NOT EXISTS report_reference_immutable
BEFORE UPDATE OF report_id,update_id,chat_id,reported_message_id,reporter_id,category,created_at ON reports
WHEN OLD.report_id IS NOT NEW.report_id OR OLD.update_id IS NOT NEW.update_id
  OR OLD.chat_id IS NOT NEW.chat_id OR OLD.reported_message_id IS NOT NEW.reported_message_id
  OR OLD.reporter_id IS NOT NEW.reporter_id OR OLD.category IS NOT NEW.category OR OLD.created_at IS NOT NEW.created_at
BEGIN
  SELECT RAISE(ABORT,'report reference is immutable');
END;
-- Unsafe reports cannot be closed through this alpha's routine workflow.
CREATE TRIGGER IF NOT EXISTS unsafe_report_requires_review
BEFORE UPDATE OF closed_at,closed_by ON reports
WHEN OLD.category='unsafe' AND OLD.closed_at IS NULL
  AND (NEW.closed_at IS NOT NULL OR NEW.closed_by IS NOT NULL)
BEGIN
  SELECT RAISE(ABORT,'independent safety review required');
END;

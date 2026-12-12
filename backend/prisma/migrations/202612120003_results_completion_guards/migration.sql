-- Additive invariants from the PR286 review; published migrations are retained.
BEGIN;
ALTER TABLE match ADD CONSTRAINT results_official_requires_ended
 CHECK (official_report_version_id IS NULL OR state='ENDED');
CREATE FUNCTION guard_report_schedule_presence() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF NEW.state IN ('PENDING','CONFIRMED') AND NOT EXISTS (
  SELECT 1 FROM match_report_schedule_basis b WHERE b.report_version_id=NEW.id AND b.match_id=NEW.match_id
 ) THEN RAISE EXCEPTION 'Submitted report requires retained schedule basis' USING ERRCODE='23514'; END IF;
 RETURN NEW;
END; $$;
ALTER FUNCTION guard_report_schedule_presence() SET search_path=public,pg_catalog;
CREATE TRIGGER report_schedule_presence BEFORE INSERT OR UPDATE ON match_report_version
 FOR EACH ROW EXECUTE FUNCTION guard_report_schedule_presence();
CREATE FUNCTION guard_reconciliation_revision_presence() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF NOT EXISTS (
  SELECT 1 FROM match_schedule_revision r WHERE r.reconciliation_id=NEW.id
   AND r.match_id=NEW.match_id AND r.season_id=NEW.season_id AND r.allocation_state='RELEASED'
 ) THEN RAISE EXCEPTION 'Reconciliation requires its released schedule revision' USING ERRCODE='23514'; END IF;
 RETURN NEW;
END; $$;
ALTER FUNCTION guard_reconciliation_revision_presence() SET search_path=public,pg_catalog;
CREATE CONSTRAINT TRIGGER reconciliation_revision_presence AFTER INSERT ON match_schedule_reconciliation
 DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION guard_reconciliation_revision_presence();
COMMIT;

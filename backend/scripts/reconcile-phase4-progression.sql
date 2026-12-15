-- Operator procedure: after the progression preflight stops deploy, keep writes paused.
-- Archive the signed source evidence and a database backup. In one psql session:
-- CREATE TEMP TABLE progression_evidence(match_id uuid PRIMARY KEY,kickoff timestamptz NOT NULL,ended timestamptz,reference text NOT NULL);
-- Load one row per retained progressed match from independently recorded actuals:
-- \copy progression_evidence FROM 'verified-actuals.csv' CSV HEADER
-- Run this script with ON_ERROR_STOP=1. Never copy a scheduled time.
-- After commit: prisma migrate resolve --rolled-back 202612100001a_progression_preflight
-- (only if Prisma recorded that failure), then prisma migrate deploy.
BEGIN;
LOCK TABLE match IN ACCESS EXCLUSIVE MODE;
DO $$
BEGIN
 IF EXISTS(SELECT FROM pg_constraint WHERE conrelid='match'::regclass AND conname='match_actual_shape') THEN
   RAISE EXCEPTION 'Reconciliation is only for the Phase 4 upgrade';
 END IF;
 IF EXISTS(SELECT FROM match m FULL JOIN pg_temp.progression_evidence e ON e.match_id=m.id
   WHERE (e.match_id IS NOT NULL OR m.state IN ('IN_PROGRESS','ENDED')) AND
     (m.id IS NULL OR e.match_id IS NULL OR nullif(trim(e.reference),'') IS NULL OR e.kickoff IS NULL
      OR m.state NOT IN ('IN_PROGRESS','ENDED') OR (m.state='ENDED')<>(e.ended IS NOT NULL)
      OR NOT isfinite(e.kickoff) OR e.kickoff>statement_timestamp()
      OR (e.ended IS NOT NULL AND (NOT isfinite(e.ended) OR e.ended>statement_timestamp()))
      OR e.ended<=e.kickoff OR (m.actual_kickoff IS NOT NULL AND m.actual_kickoff IS DISTINCT FROM e.kickoff)
      OR (m.actual_end IS NOT NULL AND m.actual_end IS DISTINCT FROM e.ended))) THEN
   RAISE EXCEPTION 'Incomplete or inconsistent recorded progression evidence';
 END IF;
END; $$;
-- Permit only the two new actual columns in addition to the existing Phase 4 permissions.
CREATE OR REPLACE FUNCTION preserve_match_identity() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF TG_OP='DELETE' THEN RAISE EXCEPTION 'Published Match identity is retained' USING ERRCODE='23514'; END IF;
 IF (to_jsonb(NEW)-ARRAY['state','current_schedule_revision_id','revision','updated_at','actual_kickoff','actual_end']) IS DISTINCT FROM
 (to_jsonb(OLD)-ARRAY['state','current_schedule_revision_id','revision','updated_at','actual_kickoff','actual_end']) THEN
 RAISE EXCEPTION 'Published Match structure is immutable' USING ERRCODE='23514'; END IF;
 RETURN NEW;
END; $$;
ALTER FUNCTION preserve_match_identity() SET search_path=public,pg_catalog;
UPDATE match m SET actual_kickoff=e.kickoff,actual_end=e.ended FROM pg_temp.progression_evidence e WHERE e.match_id=m.id;
COMMIT;

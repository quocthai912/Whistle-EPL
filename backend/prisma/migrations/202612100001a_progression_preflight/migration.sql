-- The foundation has added nullable actual times, but the integrity migration has not run.
DO $$
BEGIN
 IF EXISTS (SELECT FROM match WHERE state IN ('IN_PROGRESS','ENDED') AND
   (actual_kickoff IS NULL OR (state='ENDED' AND actual_end IS NULL))) THEN
   RAISE EXCEPTION 'Phase 4 progression requires recorded actual times'
     USING HINT='Stop writes and follow backend/scripts/reconcile-phase4-progression.sql before retrying.';
 END IF;
END; $$;

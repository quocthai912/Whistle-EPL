-- Forward-only repair of published Results integrity guards. Preserve retained content.
BEGIN;
CREATE OR REPLACE FUNCTION guard_summary_hold() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE c result_eligibility_review_case%ROWTYPE; v result_eligibility_review_version%ROWTYPE;
BEGIN
 IF TG_OP='DELETE' THEN RAISE EXCEPTION 'Eligibility hold history is retained' USING ERRCODE='23514'; END IF;
 IF TG_OP='UPDATE' AND (NEW.summary_case_id,NEW.review_case_id,NEW.season_id,NEW.opened_at) IS DISTINCT FROM (OLD.summary_case_id,OLD.review_case_id,OLD.season_id,OLD.opened_at) THEN
 RAISE EXCEPTION 'Eligibility hold identity and opening evidence are immutable' USING ERRCODE='23514'; END IF;
 IF TG_OP='UPDATE' AND OLD.released_at IS NOT NULL AND NEW.released_at IS NOT NULL AND (NEW.released_at,NEW.released_by_review_version_id) IS DISTINCT FROM (OLD.released_at,OLD.released_by_review_version_id) THEN RAISE EXCEPTION 'Release evidence is immutable until an explicit reopening' USING ERRCODE='23514'; END IF;
 IF NEW.released_at IS NOT NULL THEN
  SELECT * INTO c FROM result_eligibility_review_case WHERE id=NEW.review_case_id;
  SELECT * INTO v FROM result_eligibility_review_version WHERE id=NEW.released_by_review_version_id;
  IF v.eligibility_basis_digest IS NULL OR NEW.released_at<v.decided_at OR v.state IS DISTINCT FROM 'APPROVED' OR v.disposition IS DISTINCT FROM 'VERIFIED_NO_IMPACT' OR v.case_id IS DISTINCT FROM c.id OR c.current_decision_version_id IS DISTINCT FROM v.id
   OR v.assessed_report_version_id IS DISTINCT FROM (SELECT official_report_version_id FROM match WHERE id=c.match_id)
   OR v.reviewed_source_basis->>'sourceRevision' IS DISTINCT FROM coalesce(
     (SELECT p.revision::text FROM player_master_correction_basis b JOIN player p ON p.id=b.player_id WHERE b.id=c.player_master_correction_basis_id),
     (SELECT r.revision::text FROM registration_correction_version rc JOIN registration_version r ON r.id=rc.proposed_version_id WHERE rc.id=c.registration_correction_version_id))
   OR (SELECT state FROM season WHERE id=c.season_id)<>'OPEN' THEN
   RAISE EXCEPTION 'Only own current verified-no-impact review may release a hold' USING ERRCODE='23514'; END IF;
 END IF;
 RETURN NEW;
END; $$;
CREATE OR REPLACE FUNCTION guard_report_milestone() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE m match%ROWTYPE;
BEGIN
 IF NEW.state IN ('PENDING','CONFIRMED') THEN
  IF NEW.actual_kickoff IS NULL OR NEW.actual_end IS NULL OR NEW.regulation_version_id IS NULL
   OR NEW.entered_home_score IS NULL OR NEW.entered_away_score IS NULL
   OR NEW.referee_name IS NULL OR NEW.original_report_reference IS NULL OR NEW.signature_checked_at IS NULL THEN
   RAISE EXCEPTION 'Submitted reports require complete scalar facts' USING ERRCODE='23514'; END IF;
  IF EXISTS(SELECT 1 FROM goal_event e JOIN goal_type t ON t.id=e.goal_type_id WHERE e.report_version_id=NEW.id AND t.regulation_version_id IS DISTINCT FROM NEW.regulation_version_id)
   OR EXISTS(SELECT 1 FROM card_event e JOIN card_type t ON t.id=e.card_type_id WHERE e.report_version_id=NEW.id AND t.regulation_version_id IS DISTINCT FROM NEW.regulation_version_id) THEN
   RAISE EXCEPTION 'Submitted event catalog differs from report regulation' USING ERRCODE='23514'; END IF;
  IF NEW.base_official_report_version_id IS NOT NULL AND NOT coalesce(results_text(NEW.correction_reason,2000),false) THEN
   RAISE EXCEPTION 'Official correction reason required' USING ERRCODE='23514'; END IF;
 END IF;
 IF NEW.state='CONFIRMED' THEN
  IF NEW.official_snapshot IS NULL OR NEW.official_snapshot->>'schemaVersion' IS DISTINCT FROM '1'
   OR NEW.official_snapshot#>>'{source,reportVersionId}' IS DISTINCT FROM NEW.id::text
   OR NEW.official_snapshot#>>'{source,matchId}' IS DISTINCT FROM NEW.match_id::text
   OR NEW.official_snapshot#>>'{source,seasonId}' IS DISTINCT FROM NEW.season_id::text
   OR (NEW.official_snapshot-ARRAY['schemaVersion','source','teams','referee','appearances','goals','cards','schedule'])<>'{}'::jsonb
   OR NOT (NEW.official_snapshot ?& ARRAY['source','teams','referee','appearances','goals','cards','schedule']) THEN
   RAISE EXCEPTION 'Invalid selective report snapshot' USING ERRCODE='23514'; END IF;
 ELSIF NEW.official_snapshot IS NOT NULL THEN RAISE EXCEPTION 'Only confirmed reports carry official snapshots' USING ERRCODE='23514'; END IF;
 RETURN NEW;
END; $$;
CREATE OR REPLACE FUNCTION valid_report_snapshot(value JSONB,version_id UUID) RETURNS BOOLEAN LANGUAGE plpgsql STABLE AS $$
DECLARE r match_report_version%ROWTYPE; a appearance%ROWTYPE; g RECORD; entry JSONB; basis match_report_schedule_basis%ROWTYPE; allocation JSONB;
BEGIN
 SELECT * INTO r FROM match_report_version WHERE id=version_id;
 SELECT * INTO basis FROM match_report_schedule_basis WHERE report_version_id=version_id;
 SELECT official_snapshot INTO allocation FROM match_schedule_revision WHERE id=basis.reviewed_schedule_revision_id;
 IF r.id IS NULL OR basis.report_version_id IS NULL OR value->'schemaVersion' IS DISTINCT FROM '1'::jsonb
  OR value->'source' IS DISTINCT FROM jsonb_build_object('reportVersionId',r.id,'matchId',r.match_id,'seasonId',r.season_id,'regulationVersionId',r.regulation_version_id)
  OR value->'teams' IS DISTINCT FROM jsonb_build_object('home',allocation->'homeClub','away',allocation->'awayClub')
  OR jsonb_typeof(value->'referee') IS DISTINCT FROM 'object' OR (value->'referee')-ARRAY['name','reference','signatureCheckedBy','signatureCheckedAt']<>'{}'::jsonb
  OR jsonb_typeof(value#>'{referee,name}') IS DISTINCT FROM 'string' OR jsonb_typeof(value#>'{referee,reference}') IS DISTINCT FROM 'string'
  OR value#>>'{referee,name}' IS DISTINCT FROM r.referee_name OR value#>>'{referee,reference}' IS DISTINCT FROM r.original_report_reference
  OR value#>>'{referee,signatureCheckedBy}' IS DISTINCT FROM r.signature_checked_by::text
  OR date_trunc('milliseconds',(value#>>'{referee,signatureCheckedAt}')::timestamptz) IS DISTINCT FROM date_trunc('milliseconds',r.signature_checked_at)
  OR value->'schedule' IS DISTINCT FROM jsonb_build_object('reviewedScheduleRevisionId',basis.reviewed_schedule_revision_id,'historicalScheduleRevisionId',basis.historical_schedule_revision_id,'discrepancyReason',basis.discrepancy_reason,'reconciliationRequested',basis.reconciliation_requested)
  OR jsonb_typeof(value->'appearances') IS DISTINCT FROM 'array' OR jsonb_typeof(value->'goals') IS DISTINCT FROM 'array' OR jsonb_typeof(value->'cards') IS DISTINCT FROM 'array' THEN RETURN false; END IF;
 IF jsonb_array_length(value->'appearances')<>(SELECT count(*) FROM appearance WHERE report_version_id=r.id)
  OR jsonb_array_length(value->'goals')<>(SELECT count(*) FROM goal_event WHERE report_version_id=r.id)
  OR jsonb_array_length(value->'cards')<>(SELECT count(*) FROM card_event WHERE report_version_id=r.id) THEN RETURN false; END IF;
 IF (SELECT count(DISTINCT x->>'id') FROM jsonb_array_elements(value->'appearances') x)<>jsonb_array_length(value->'appearances') THEN RETURN false; END IF;
 FOR entry IN SELECT * FROM jsonb_array_elements(value->'appearances') LOOP
  SELECT * INTO a FROM appearance WHERE report_version_id=r.id AND id=(entry->>'id')::uuid;
  IF a.id IS NULL OR entry->>'id' IS DISTINCT FROM a.id::text OR jsonb_typeof(entry->'name') IS DISTINCT FROM 'string' OR entry-ARRAY['id','playerId','clubId','registrationCaseId','registrationVersionId','shirtNumber','matchPositionCode','name']<>'{}'::jsonb
   OR NOT(entry ?& ARRAY['id','playerId','clubId','registrationCaseId','registrationVersionId','shirtNumber','matchPositionCode','name'])
   OR entry->>'playerId' IS DISTINCT FROM a.player_id::text OR entry->>'clubId' IS DISTINCT FROM a.club_id::text
   OR entry->>'registrationCaseId' IS DISTINCT FROM a.registration_case_id::text OR entry->>'registrationVersionId' IS DISTINCT FROM a.registration_version_id::text
   OR entry->'shirtNumber' IS DISTINCT FROM to_jsonb(a.shirt_number) OR entry->>'matchPositionCode' IS DISTINCT FROM a.match_position_code
   OR entry->>'name' IS DISTINCT FROM coalesce(a.recorded_name,(SELECT full_name FROM player WHERE id=a.player_id)) THEN RETURN false; END IF;
 END LOOP;
 IF (SELECT count(DISTINCT x->>'id') FROM jsonb_array_elements(value->'goals') x)<>jsonb_array_length(value->'goals')
  OR (SELECT count(DISTINCT x->>'id') FROM jsonb_array_elements(value->'cards') x)<>jsonb_array_length(value->'cards') THEN RETURN false; END IF;
 FOR entry IN SELECT * FROM jsonb_array_elements(value->'goals') LOOP
  SELECT e.*,t.code,t.name,t.is_own_goal INTO g FROM goal_event e JOIN goal_type t ON t.id=e.goal_type_id WHERE e.report_version_id=r.id AND e.id=(entry->>'id')::uuid;
  IF NOT FOUND OR entry IS DISTINCT FROM jsonb_build_object('id',g.id,'appearanceId',g.appearance_id,'typeId',g.goal_type_id,'code',g.code,'name',g.name,'isOwnGoal',g.is_own_goal,'mainMinute',g.main_minute,'addedMinute',g.added_minute) THEN RETURN false; END IF;
 END LOOP;
 FOR entry IN SELECT * FROM jsonb_array_elements(value->'cards') LOOP
  SELECT e.*,t.code,t.name,t.meaning INTO g FROM card_event e JOIN card_type t ON t.id=e.card_type_id WHERE e.report_version_id=r.id AND e.id=(entry->>'id')::uuid;
  IF NOT FOUND OR entry IS DISTINCT FROM jsonb_build_object('id',g.id,'appearanceId',g.appearance_id,'typeId',g.card_type_id,'code',g.code,'name',g.name,'meaning',g.meaning,'mainMinute',g.main_minute,'addedMinute',g.added_minute) THEN RETURN false; END IF;
 END LOOP;
 RETURN true;
EXCEPTION WHEN OTHERS THEN RETURN false;
END; $$;
CREATE OR REPLACE FUNCTION guard_selective_results_snapshots() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF TG_TABLE_NAME='match_report_version' THEN
  IF NEW.state='CONFIRMED' AND NOT valid_report_snapshot(NEW.official_snapshot,NEW.id) THEN RAISE EXCEPTION 'Report snapshot does not match its selective typed sources' USING ERRCODE='23514'; END IF;
 ELSE
  IF NEW.official_snapshot IS NOT NULL AND (
   NEW.official_snapshot->'schemaVersion' IS DISTINCT FROM '1'::jsonb
   OR NEW.official_snapshot-ARRAY['schemaVersion','source','name','shirtNumber','matchPositionCode']<>'{}'::jsonb
   OR NEW.official_snapshot->'source' IS DISTINCT FROM jsonb_build_object('reportVersionId',NEW.report_version_id,'appearanceId',NEW.id,'playerId',NEW.player_id,'clubId',NEW.club_id,'registrationCaseId',NEW.registration_case_id,'registrationVersionId',NEW.registration_version_id)
   OR jsonb_typeof(NEW.official_snapshot->'name') IS DISTINCT FROM 'string'
   OR NOT coalesce(results_text(NEW.official_snapshot->>'name',200),false)
   OR NEW.official_snapshot->'shirtNumber' IS DISTINCT FROM to_jsonb(NEW.shirt_number)
   OR NEW.official_snapshot->>'matchPositionCode' IS DISTINCT FROM NEW.match_position_code) THEN
   RAISE EXCEPTION 'Invalid selective Appearance snapshot' USING ERRCODE='23514'; END IF;
 END IF; RETURN NEW;
END; $$;
CREATE OR REPLACE FUNCTION guard_results_editor() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE parent_state TEXT;
BEGIN
 IF TG_OP='DELETE' AND pg_trigger_depth()>1 THEN
  EXECUTE format('SELECT state FROM %I WHERE id=$1',TG_ARGV[0]) INTO parent_state USING OLD.version_id;
  IF parent_state IS NULL THEN RETURN OLD; END IF;
 END IF;
 IF TG_OP<>'INSERT' THEN RAISE EXCEPTION 'Contributor history is retained' USING ERRCODE='23514'; END IF;
 EXECUTE format('SELECT state FROM %I WHERE id=$1 FOR SHARE',TG_ARGV[0]) INTO parent_state USING NEW.version_id;
 IF parent_state<>'DRAFT' THEN RAISE EXCEPTION 'Submitted contributors are fixed' USING ERRCODE='23514'; END IF;
 RETURN NEW;
END; $$;
ALTER FUNCTION guard_summary_hold() SET search_path=public,pg_catalog;
ALTER FUNCTION guard_report_milestone() SET search_path=public,pg_catalog;
ALTER FUNCTION valid_report_snapshot(JSONB,UUID) SET search_path=public,pg_catalog;
ALTER FUNCTION guard_selective_results_snapshots() SET search_path=public,pg_catalog;
ALTER FUNCTION guard_results_editor() SET search_path=public,pg_catalog;
-- Cascades run only after the retained-parent guard admits deletion; independent editor deletion remains forbidden.
ALTER TABLE match_report_version_editor DROP CONSTRAINT match_report_version_editor_version_id_fkey;
ALTER TABLE match_report_version_editor ADD CONSTRAINT match_report_version_editor_version_id_fkey FOREIGN KEY(version_id) REFERENCES match_report_version(id) ON DELETE CASCADE ON UPDATE NO ACTION NOT VALID;
ALTER TABLE match_progression_correction_version_editor DROP CONSTRAINT match_progression_correction_version_editor_version_id_fkey;
ALTER TABLE match_progression_correction_version_editor ADD CONSTRAINT match_progression_correction_version_editor_version_id_fkey FOREIGN KEY(version_id) REFERENCES match_progression_correction_version(id) ON DELETE CASCADE ON UPDATE NO ACTION NOT VALID;
ALTER TABLE result_eligibility_review_version_editor DROP CONSTRAINT result_eligibility_review_version_editor_version_id_fkey;
ALTER TABLE result_eligibility_review_version_editor ADD CONSTRAINT result_eligibility_review_version_editor_version_id_fkey FOREIGN KEY(version_id) REFERENCES result_eligibility_review_version(id) ON DELETE CASCADE ON UPDATE NO ACTION NOT VALID;
-- Rebind to the original same-season key before removing the redundant key.
ALTER TABLE season_summary_eligibility_hold DROP CONSTRAINT results_hold_summary_scope;
ALTER TABLE season_summary_case DROP CONSTRAINT results_summary_season_key;
ALTER TABLE season_summary_eligibility_hold ADD CONSTRAINT results_hold_summary_scope FOREIGN KEY(season_id,summary_case_id) REFERENCES season_summary_case(season_id,id) ON DELETE RESTRICT NOT VALID;
COMMIT;
-- Validate outside the short DDL transaction so existing readers are not blocked by its table scans.
ALTER TABLE match_report_version_editor VALIDATE CONSTRAINT match_report_version_editor_version_id_fkey;
ALTER TABLE match_progression_correction_version_editor VALIDATE CONSTRAINT match_progression_correction_version_editor_version_id_fkey;
ALTER TABLE result_eligibility_review_version_editor VALIDATE CONSTRAINT result_eligibility_review_version_editor_version_id_fkey;
ALTER TABLE season_summary_eligibility_hold VALIDATE CONSTRAINT results_hold_summary_scope;
-- Repair any legacy null proof released again after the original readiness upgrade.
-- Technical upgrade of readiness only: retain legacy decisions as immutable history.
-- A missing semantic proof is never guessed from today's sources. Migration history
-- records this reconciliation; no business actor, decision or snapshot is fabricated.
DO $legacy$
DECLARE affected_cases UUID[]; affected_seasons UUID[];
BEGIN
 SELECT array_agg(c.id),array_agg(DISTINCT c.season_id)
 INTO affected_cases,affected_seasons
 FROM result_eligibility_review_case c
 JOIN result_eligibility_review_version v ON v.id=c.current_decision_version_id
 WHERE v.state='APPROVED' AND v.disposition='VERIFIED_NO_IMPACT'
   AND v.eligibility_basis_digest IS NULL;

 IF coalesce(cardinality(affected_cases),0)=0 THEN RETURN; END IF;

 INSERT INTO season_summary_eligibility_hold(summary_case_id,review_case_id,season_id,opened_at)
 SELECT s.id,c.id,c.season_id,clock_timestamp()
 FROM result_eligibility_review_case c JOIN season_summary_case s ON s.season_id=c.season_id
 WHERE c.id=ANY(affected_cases)
 ON CONFLICT(summary_case_id,review_case_id) DO NOTHING;

 UPDATE season_summary_eligibility_hold
 SET released_at=NULL,released_by_review_version_id=NULL
 WHERE review_case_id=ANY(affected_cases) AND released_at IS NOT NULL;

 UPDATE season_summary_case
 SET needs_eligibility_review=true,revision=revision+1,updated_at=clock_timestamp()
 WHERE season_id=ANY(affected_seasons);

 UPDATE result_eligibility_review_case
 SET revision=revision+1,updated_at=clock_timestamp()
 WHERE id=ANY(affected_cases);

 UPDATE season SET result_review_revision=result_review_revision+1
 WHERE id=ANY(affected_seasons);
END;
$legacy$;


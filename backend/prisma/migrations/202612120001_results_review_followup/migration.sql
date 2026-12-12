-- Forward-only PR285 integrity repair. Published migrations remain unchanged.
BEGIN;
-- Existing projections have unknown provenance until an owning rebuild proves their basis.
ALTER TABLE season ADD COLUMN statistics_basis_digest VARCHAR(64)
 CONSTRAINT season_statistics_basis_digest_check CHECK(statistics_basis_digest IS NULL OR statistics_basis_digest ~ '^[a-f0-9]{64}$');
CREATE OR REPLACE FUNCTION guard_results_pointers() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE target_state TEXT; target_match UUID; report match_report_version%ROWTYPE; rule regulation_version%ROWTYPE;
BEGIN
 IF TG_TABLE_NAME='match' THEN
  IF TG_OP='UPDATE' AND OLD.official_report_version_id IS NOT NULL
   AND NEW.official_report_version_id IS DISTINCT FROM OLD.official_report_version_id THEN
   IF NEW.official_report_version_id IS NULL OR
    (SELECT base_official_report_version_id FROM match_report_version WHERE id=NEW.official_report_version_id)
     IS DISTINCT FROM OLD.official_report_version_id THEN
    RAISE EXCEPTION 'Official replacement requires a correction of the outgoing version' USING ERRCODE='23514';
   END IF;
  END IF;
  IF NEW.official_report_version_id IS NOT NULL THEN
   SELECT state,match_id INTO target_state,target_match FROM match_report_version WHERE id=NEW.official_report_version_id;
   IF target_state IS DISTINCT FROM 'CONFIRMED' OR target_match IS DISTINCT FROM NEW.id THEN RAISE EXCEPTION 'Official pointer requires own confirmed version' USING ERRCODE='23514'; END IF;
  END IF;
 ELSIF TG_TABLE_NAME='season_result_freeze' THEN
  SELECT * INTO report FROM match_report_version WHERE id=NEW.first_official_report_version_id;
  SELECT * INTO rule FROM regulation_version WHERE id=NEW.ranking_regulation_version_id;
  IF report.state IS DISTINCT FROM 'CONFIRMED' OR report.season_id IS DISTINCT FROM NEW.season_id
   OR report.decided_at IS DISTINCT FROM NEW.first_confirmed_at
   OR EXISTS(SELECT 1 FROM match_report_version WHERE season_id=NEW.season_id AND state='CONFIRMED' AND decided_at<NEW.first_confirmed_at)
   OR rule.season_id IS DISTINCT FROM NEW.season_id OR rule.state NOT IN ('EFFECTIVE','SUPERSEDED') OR rule.submitted_at IS NULL OR rule.approved_at IS NULL
   OR rule.active_from IS NULL OR rule.active_from>NEW.first_confirmed_at OR rule.active_until<=NEW.first_confirmed_at THEN
   RAISE EXCEPTION 'Freeze requires the first confirmation and exact immutable applicable approved ranking basis' USING ERRCODE='23514'; END IF;
 ELSIF TG_TABLE_NAME='match_report_progression_return' THEN
  SELECT state INTO target_state FROM match_progression_correction_version WHERE id=NEW.correction_version_id;
  IF target_state IS DISTINCT FROM 'APPROVED'
   OR NOT EXISTS(SELECT 1 FROM match_progression_correction_version WHERE id=NEW.correction_version_id AND reviewed_report_version_id=NEW.report_version_id)
   OR NOT EXISTS(SELECT 1 FROM match_report_version WHERE id=NEW.report_version_id AND state='RETURNED' AND base_official_report_version_id IS NULL) THEN
   RAISE EXCEPTION 'Return requires approved correction and its returned initial report' USING ERRCODE='23514'; END IF;
 END IF; RETURN NEW;
END; $$;
ALTER FUNCTION guard_results_pointers() SET search_path=public,pg_catalog;
CREATE OR REPLACE FUNCTION valid_player_correction_snapshot(value JSONB) RETURNS BOOLEAN LANGUAGE plpgsql IMMUTABLE AS $$
DECLARE k TEXT; x JSONB;
BEGIN
 IF jsonb_typeof(value)<>'object' OR value->>'schemaVersion' IS DISTINCT FROM '1' OR value-ARRAY['schemaVersion','before','after']<>'{}'::jsonb
  OR jsonb_typeof(value->'before') IS DISTINCT FROM 'object' OR jsonb_typeof(value->'after') IS DISTINCT FROM 'object'
  OR value->'before'='{}'::jsonb OR value->'before'=value->'after'
  OR (value->'before')-ARRAY['fullName','birthDate','nationalityCode','positionCode']<>'{}'::jsonb OR (value->'after')-ARRAY['fullName','birthDate','nationalityCode','positionCode']<>'{}'::jsonb THEN RETURN false; END IF;
 FOR k IN SELECT jsonb_object_keys(value->'after') LOOP
  IF NOT (value->'before' ? k) THEN RETURN false; END IF;
 END LOOP;
 FOR k IN SELECT jsonb_object_keys(value->'before') LOOP
  IF NOT (value->'after' ? k) THEN RETURN false; END IF;
 END LOOP;
 FOR x IN SELECT value->'before' UNION ALL SELECT value->'after' LOOP
  FOR k IN SELECT jsonb_object_keys(x) LOOP
   IF jsonb_typeof(x->k) IS DISTINCT FROM 'string' OR NOT results_text(x->>k,CASE WHEN k='fullName' THEN 200 ELSE 32 END) THEN RETURN false; END IF;
   IF k='birthDate' AND (x->>k)!~ '^\d{4}-\d{2}-\d{2}$' THEN RETURN false; END IF;
  END LOOP;
 END LOOP;
 RETURN true;
END; $$;
ALTER FUNCTION valid_player_correction_snapshot(jsonb) SET search_path=public,pg_catalog;
CREATE OR REPLACE FUNCTION guard_pending_progression() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE target UUID;
BEGIN
 IF TG_TABLE_NAME='match' THEN
  target:=NEW.id;
  IF (NEW.state,NEW.actual_kickoff,NEW.actual_end,NEW.official_report_version_id,NEW.current_schedule_revision_id) IS NOT DISTINCT FROM (OLD.state,OLD.actual_kickoff,OLD.actual_end,OLD.official_report_version_id,OLD.current_schedule_revision_id) THEN RETURN NEW; END IF;
 ELSIF TG_TABLE_NAME='match_report_version' THEN
  target:=NEW.match_id;
  IF NEW.state NOT IN ('PENDING','CONFIRMED') THEN RETURN NEW; END IF;
 ELSE RETURN NEW;
 END IF;
 PERFORM 1 FROM match WHERE id=target FOR UPDATE;
 IF EXISTS(SELECT 1 FROM match_progression_correction_version WHERE match_id=target AND state='PENDING') THEN
 RAISE EXCEPTION 'Pending progression correction protects reviewed facts and report decisions' USING ERRCODE='23514'; END IF;
 RETURN NEW;
END; $$;
ALTER FUNCTION guard_pending_progression() SET search_path=public,pg_catalog;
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
  OR coalesce(value#>>'{referee,signatureCheckedAt}','') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}\.[0-9]{3}Z$'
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

ALTER FUNCTION valid_report_snapshot(jsonb,uuid) SET search_path=public,pg_catalog;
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
  IF v.eligibility_basis_digest IS NULL OR NEW.released_at<NEW.opened_at OR NEW.released_at<v.decided_at OR v.state IS DISTINCT FROM 'APPROVED' OR v.disposition IS DISTINCT FROM 'VERIFIED_NO_IMPACT' OR v.case_id IS DISTINCT FROM c.id OR c.current_decision_version_id IS DISTINCT FROM v.id
   OR v.assessed_report_version_id IS DISTINCT FROM (SELECT official_report_version_id FROM match WHERE id=c.match_id)
   OR v.reviewed_source_basis->>'sourceRevision' IS DISTINCT FROM coalesce(
     (SELECT p.revision::text FROM player_master_correction_basis b JOIN player p ON p.id=b.player_id WHERE b.id=c.player_master_correction_basis_id),
     (SELECT r.revision::text FROM registration_correction_version rc JOIN registration_version r ON r.id=rc.proposed_version_id WHERE rc.id=c.registration_correction_version_id))
   OR (SELECT state FROM season WHERE id=c.season_id)<>'OPEN' THEN
   RAISE EXCEPTION 'Only own current verified-no-impact review may release a hold' USING ERRCODE='23514'; END IF;
 END IF;
 RETURN NEW;
END; $$;

ALTER FUNCTION guard_summary_hold() SET search_path=public,pg_catalog;
ALTER TABLE match_report_version ADD CONSTRAINT report_predecessor_not_self CHECK (predecessor_version_id IS DISTINCT FROM id);
ALTER TABLE match_progression_correction_version ADD CONSTRAINT progression_predecessor_not_self CHECK (predecessor_version_id IS DISTINCT FROM id);
ALTER TABLE result_eligibility_review_version ADD CONSTRAINT eligibility_predecessor_not_self CHECK (predecessor_version_id IS DISTINCT FROM id);
CREATE TABLE match_actual_time_correction (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(), match_id UUID NOT NULL, report_version_id UUID NOT NULL,
 recorded_by UUID NOT NULL REFERENCES account(id) ON DELETE RESTRICT ON UPDATE NO ACTION,
 recorded_at TIMESTAMPTZ(6) NOT NULL, before_match_revision BIGINT NOT NULL, after_match_revision BIGINT NOT NULL,
 before_kickoff TIMESTAMPTZ(6) NOT NULL, before_end TIMESTAMPTZ(6), after_kickoff TIMESTAMPTZ(6) NOT NULL, after_end TIMESTAMPTZ(6),
 reason TEXT NOT NULL CHECK(results_text(reason,2000) IS TRUE), supporting_basis TEXT NOT NULL CHECK(results_text(supporting_basis,2000) IS TRUE),
 FOREIGN KEY(match_id,report_version_id) REFERENCES match_report_version(match_id,id) ON DELETE RESTRICT ON UPDATE NO ACTION,
 UNIQUE(match_id,after_match_revision),
 CHECK(before_match_revision>0 AND after_match_revision=before_match_revision+1),
 CHECK((before_end IS NULL)=(after_end IS NULL)),
 CHECK(before_end IS NULL OR before_end>before_kickoff), CHECK(after_end IS NULL OR after_end>after_kickoff)
);
CREATE INDEX match_actual_time_correction_report_version_id_idx ON match_actual_time_correction(report_version_id);
CREATE INDEX match_actual_time_correction_recorded_by_idx ON match_actual_time_correction(recorded_by);
CREATE TRIGGER actual_time_correction_retain BEFORE UPDATE OR DELETE ON match_actual_time_correction FOR EACH ROW EXECUTE FUNCTION retain_results_history();
CREATE OR REPLACE FUNCTION guard_progression_proposal() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE target match%ROWTYPE;
BEGIN
 IF NEW.state NOT IN ('PENDING','APPROVED') THEN RETURN NEW; END IF;
 SELECT * INTO target FROM match WHERE id=NEW.match_id FOR UPDATE;
 IF NEW.reviewed_report_version_id IS DISTINCT FROM (SELECT id FROM match_report_version WHERE match_id=NEW.match_id AND state='PENDING' AND base_official_report_version_id IS NULL)
  OR target.official_report_version_id IS NOT NULL OR target.state='POSTPONED'
  OR target.revision<>NEW.expected_match_revision
  OR (target.state,target.actual_kickoff,target.actual_end) IS DISTINCT FROM (NEW.before_state,NEW.before_kickoff,NEW.before_end)
  OR target.current_schedule_revision_id IS DISTINCT FROM NEW.reviewed_schedule_revision_id
  OR NOT ((NEW.before_state='ENDED' AND NEW.proposed_state='IN_PROGRESS' AND NEW.proposed_kickoff=NEW.before_kickoff AND NEW.proposed_end IS NULL)
       OR (NEW.before_state IN ('IN_PROGRESS','ENDED') AND NEW.proposed_state='NOT_STARTED' AND NEW.proposed_kickoff IS NULL AND NEW.proposed_end IS NULL)) THEN
  RAISE EXCEPTION 'Progression correction needs exact pre-official false-end/start basis' USING ERRCODE='23514'; END IF;
 RETURN NEW;
END; $$;
ALTER FUNCTION guard_progression_proposal() SET search_path=public,pg_catalog;
COMMIT;

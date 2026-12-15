BEGIN;

-- Local normalization, milestone envelopes and immutable retained content.
CREATE FUNCTION results_text(value TEXT, maximum INTEGER) RETURNS BOOLEAN LANGUAGE sql IMMUTABLE AS $$
 SELECT value IS NOT NULL AND value=normalize(value,NFC) AND char_length(value) BETWEEN 1 AND maximum
 AND value ~ '[^[:space:]]';
$$;
CREATE FUNCTION results_actual(state TEXT,kickoff TIMESTAMPTZ,ended TIMESTAMPTZ) RETURNS BOOLEAN LANGUAGE sql IMMUTABLE AS $$
 SELECT (state IN ('NOT_STARTED','POSTPONED') AND kickoff IS NULL AND ended IS NULL)
 OR (state='IN_PROGRESS' AND kickoff IS NOT NULL AND ended IS NULL)
 OR (state='ENDED' AND kickoff IS NOT NULL AND ended>kickoff);
$$;
ALTER TABLE match ADD CONSTRAINT match_actual_shape CHECK(results_actual(state,actual_kickoff,actual_end) IS TRUE);
CREATE OR REPLACE FUNCTION preserve_match_identity() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF TG_OP='DELETE' THEN RAISE EXCEPTION 'Published Match identity is retained' USING ERRCODE='23514'; END IF;
 IF (to_jsonb(NEW)-ARRAY['state','current_schedule_revision_id','revision','updated_at','actual_kickoff','actual_end','official_report_version_id']) IS DISTINCT FROM
 (to_jsonb(OLD)-ARRAY['state','current_schedule_revision_id','revision','updated_at','actual_kickoff','actual_end','official_report_version_id']) THEN
 RAISE EXCEPTION 'Published Match structure is immutable' USING ERRCODE='23514'; END IF;
 RETURN NEW;
END; $$;

CREATE FUNCTION guard_results_version() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE old_json JSONB; new_json JSONB; parent_state TEXT; predecessor_case UUID; editor_table TEXT;
BEGIN
 editor_table:=TG_TABLE_NAME||'_editor';
 IF TG_OP='DELETE' THEN
  IF OLD.state<>'DRAFT' THEN RAISE EXCEPTION 'Submitted Results history is retained' USING ERRCODE='23514'; END IF;
  RETURN OLD;
 END IF;
 IF TG_OP='INSERT' AND NEW.state<>'DRAFT' THEN RAISE EXCEPTION 'Results versions begin as Draft' USING ERRCODE='23514'; END IF;
 IF TG_OP='UPDATE' AND OLD.state='DRAFT' AND NEW.state NOT IN ('DRAFT','PENDING') THEN RAISE EXCEPTION 'A decision requires independently submitted content' USING ERRCODE='23514'; END IF;
 new_json:=to_jsonb(NEW);
 IF TG_OP='UPDATE' THEN
  old_json:=to_jsonb(OLD);
  IF (old_json->'id',old_json->'season_id',old_json->'case_id',old_json->'match_id',old_json->'version_number',old_json->'prepared_by',old_json->'predecessor_version_id',old_json->'created_at')
   IS DISTINCT FROM (new_json->'id',new_json->'season_id',new_json->'case_id',new_json->'match_id',new_json->'version_number',new_json->'prepared_by',new_json->'predecessor_version_id',new_json->'created_at') THEN
   RAISE EXCEPTION 'Results identity and ancestry are immutable' USING ERRCODE='23514'; END IF;
  IF OLD.state<>'DRAFT' AND
   ((new_json-ARRAY['state','revision','decided_at','decided_by','decision_reason','official_snapshot']) IS DISTINCT FROM
    (old_json-ARRAY['state','revision','decided_at','decided_by','decision_reason','official_snapshot'])
    OR (OLD.state<>'PENDING' AND NEW IS DISTINCT FROM OLD)) THEN
   RAISE EXCEPTION 'Submitted Results content is immutable' USING ERRCODE='23514'; END IF;
  IF OLD.state='PENDING' AND NEW.state NOT IN ('PENDING','CONFIRMED','APPROVED','RETURNED','REJECTED','WITHDRAWN') THEN
   RAISE EXCEPTION 'Invalid Results processing transition' USING ERRCODE='23514'; END IF;
  IF OLD.state='PENDING' AND OLD.decided_by IS NOT NULL AND NEW IS DISTINCT FROM OLD THEN
   RAISE EXCEPTION 'Decision metadata is immutable' USING ERRCODE='23514'; END IF;
 END IF;
 IF NEW.state='DRAFT' AND (NEW.submitted_at IS NOT NULL OR NEW.decided_at IS NOT NULL OR NEW.decided_by IS NOT NULL OR NEW.decision_reason IS NOT NULL)
 OR NEW.state='PENDING' AND (NEW.submitted_at IS NULL OR NEW.decided_at IS NOT NULL OR NEW.decided_by IS NOT NULL OR NEW.decision_reason IS NOT NULL)
 OR NEW.state NOT IN ('DRAFT','PENDING') AND (NEW.submitted_at IS NULL OR NEW.decided_at IS NULL OR NEW.decided_by IS NULL)
 OR NEW.state IN ('RETURNED','REJECTED') AND NOT coalesce(results_text(NEW.decision_reason,2000),false) THEN
 RAISE EXCEPTION 'Results milestone metadata is inconsistent' USING ERRCODE='23514'; END IF;
 IF NEW.decision_reason IS NOT NULL AND NOT results_text(NEW.decision_reason,2000) THEN
 RAISE EXCEPTION 'Invalid decision reason' USING ERRCODE='23514'; END IF;
 IF NEW.state IN ('APPROVED','CONFIRMED') THEN
  EXECUTE format('SELECT EXISTS(SELECT 1 FROM %I WHERE version_id=$1 AND account_id=$2)',editor_table) INTO parent_state USING NEW.id,NEW.decided_by;
  IF parent_state='true' OR NEW.decided_by=NEW.prepared_by THEN
   RAISE EXCEPTION 'A contributor cannot approve Results content' USING ERRCODE='23514'; END IF;
 END IF;
 RETURN NEW;
END; $$;
CREATE FUNCTION seed_results_editor() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 EXECUTE format('INSERT INTO %I(version_id,account_id,first_edited_at) VALUES($1,$2,$3)',TG_TABLE_NAME||'_editor') USING NEW.id,NEW.prepared_by,NEW.created_at;
 IF NEW.predecessor_version_id IS NOT NULL THEN
  EXECUTE format('INSERT INTO %I(version_id,account_id,first_edited_at) SELECT $1,account_id,first_edited_at FROM %I WHERE version_id=$2 ON CONFLICT DO NOTHING',TG_TABLE_NAME||'_editor',TG_TABLE_NAME||'_editor') USING NEW.id,NEW.predecessor_version_id;
 END IF;
 RETURN NEW;
END; $$;
CREATE FUNCTION guard_results_child() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE parent_state TEXT; parent_id UUID; parent_table TEXT;
BEGIN
 parent_table:=TG_ARGV[0];
 parent_id:=coalesce((to_jsonb(NEW)->>TG_ARGV[1])::uuid,(to_jsonb(OLD)->>TG_ARGV[1])::uuid);
 EXECUTE format('SELECT state FROM %I WHERE id=$1 FOR SHARE',parent_table) INTO parent_state USING parent_id;
 IF parent_state IS NULL THEN RAISE EXCEPTION 'A Results parent is required' USING ERRCODE='23503'; END IF;
 IF parent_state<>'DRAFT' OR (TG_OP='UPDATE' AND to_jsonb(NEW)->TG_ARGV[1] IS DISTINCT FROM to_jsonb(OLD)->TG_ARGV[1]) THEN
 RAISE EXCEPTION 'Submitted Results children are immutable' USING ERRCODE='23514'; END IF;
 IF TG_OP='DELETE' THEN RETURN OLD; END IF; RETURN NEW;
END; $$;
CREATE FUNCTION retain_results_history() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION 'Results provenance is immutable and retained' USING ERRCODE='23514'; END; $$;
CREATE FUNCTION guard_results_editor() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE parent_state TEXT;
BEGIN
 IF TG_OP<>'INSERT' THEN RAISE EXCEPTION 'Contributor history is retained' USING ERRCODE='23514'; END IF;
 EXECUTE format('SELECT state FROM %I WHERE id=$1 FOR SHARE',TG_ARGV[0]) INTO parent_state USING NEW.version_id;
 IF parent_state<>'DRAFT' THEN RAISE EXCEPTION 'Submitted contributors are fixed' USING ERRCODE='23514'; END IF;
 RETURN NEW;
END; $$;

ALTER TABLE match_report_version ADD CHECK(state IN ('DRAFT','PENDING','CONFIRMED','RETURNED','WITHDRAWN','REJECTED')),
 ADD CHECK(actual_end IS NULL OR (actual_kickoff IS NOT NULL AND actual_end>actual_kickoff)),
 ADD CHECK(referee_name IS NULL OR results_text(referee_name,200)),
 ADD CHECK(original_report_reference IS NULL OR results_text(original_report_reference,500)),
 ADD CHECK(correction_reason IS NULL OR results_text(correction_reason,2000)),
 ADD CHECK((signature_checked_by IS NULL)=(signature_checked_at IS NULL));
CREATE UNIQUE INDEX match_report_pending ON match_report_version(case_id) WHERE state='PENDING';
ALTER TABLE match_report_schedule_basis ADD CHECK(discrepancy_reason IS NULL OR results_text(discrepancy_reason,2000)),
 ADD CHECK(NOT reconciliation_requested OR (historical_schedule_revision_id IS NOT NULL AND results_text(discrepancy_reason,2000) IS TRUE));
ALTER TABLE appearance ADD CHECK(recorded_name IS NULL OR results_text(recorded_name,200));
ALTER TABLE match_progression_correction_version ADD CHECK(state IN ('DRAFT','PENDING','APPROVED','RETURNED','REJECTED','WITHDRAWN')),
 ADD CHECK(results_actual(before_state,before_kickoff,before_end) IS TRUE),
 ADD CHECK(results_actual(proposed_state,proposed_kickoff,proposed_end) IS TRUE),
 ADD CHECK(correction_reason IS NULL OR results_text(correction_reason,2000)),
 ADD CHECK(supporting_basis IS NULL OR results_text(supporting_basis,2000)),
 ADD CHECK(state='DRAFT' OR (results_text(correction_reason,2000) IS TRUE AND results_text(supporting_basis,2000) IS TRUE));
CREATE UNIQUE INDEX progression_pending ON match_progression_correction_version(case_id) WHERE state='PENDING';
ALTER TABLE result_eligibility_review_version ADD CHECK(state IN ('DRAFT','PENDING','APPROVED','RETURNED','REJECTED','WITHDRAWN')),
 ADD CHECK(evidence IS NULL OR results_text(evidence,2000)), ADD CHECK(rationale IS NULL OR results_text(rationale,2000)),
 ADD CHECK(state='DRAFT' OR (assessed_report_version_id IS NOT NULL AND reviewed_source_basis IS NOT NULL AND results_text(evidence,2000) IS TRUE AND results_text(rationale,2000) IS TRUE)),
 ADD CHECK(state<>'APPROVED' OR disposition IS NOT NULL);
CREATE UNIQUE INDEX eligibility_pending ON result_eligibility_review_version(case_id) WHERE state='PENDING';
ALTER TABLE match_schedule_reconciliation ADD CHECK(results_text(reason,2000)),ADD CHECK(results_text(supporting_basis,2000));
ALTER TABLE player_master_correction_basis ADD CHECK(results_text(correction_reason,2000)), ADD CHECK(jsonb_typeof(corrected_facts)='object' AND corrected_facts->>'schemaVersion'='1' AND corrected_facts ?& ARRAY['before','after']);

CREATE FUNCTION guard_report_scope() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE r match_report_version%ROWTYPE; p player_registration%ROWTYPE; match_row match%ROWTYPE; catalog_version UUID;
BEGIN
 IF TG_TABLE_NAME='appearance' THEN
  SELECT * INTO r FROM match_report_version WHERE id=NEW.report_version_id;
  SELECT * INTO match_row FROM match WHERE id=r.match_id;
  SELECT * INTO p FROM player_registration WHERE id=NEW.registration_case_id;
  IF p.id IS NULL OR (p.player_id,p.club_id,p.season_id) IS DISTINCT FROM (NEW.player_id,NEW.club_id,r.season_id)
   OR NEW.club_id NOT IN (match_row.home_club_id,match_row.away_club_id) THEN
   RAISE EXCEPTION 'Appearance registration scope mismatch' USING ERRCODE='23503'; END IF;
 ELSIF TG_TABLE_NAME IN ('goal_event','card_event') THEN
  SELECT * INTO r FROM match_report_version WHERE id=NEW.report_version_id;
  IF TG_TABLE_NAME='goal_event' THEN SELECT regulation_version_id INTO catalog_version FROM goal_type WHERE id=NEW.goal_type_id;
  ELSE SELECT regulation_version_id INTO catalog_version FROM card_type WHERE id=NEW.card_type_id; END IF;
  IF catalog_version IS DISTINCT FROM r.regulation_version_id OR r.regulation_version_id IS NULL THEN
   RAISE EXCEPTION 'Event catalog must belong to the report regulation' USING ERRCODE='23503'; END IF;
 END IF;
 RETURN NEW;
END; $$;
CREATE TRIGGER appearance_scope BEFORE INSERT OR UPDATE ON appearance FOR EACH ROW EXECUTE FUNCTION guard_report_scope();
CREATE TRIGGER goal_event_scope BEFORE INSERT OR UPDATE ON goal_event FOR EACH ROW EXECUTE FUNCTION guard_report_scope();
CREATE TRIGGER card_event_scope BEFORE INSERT OR UPDATE ON card_event FOR EACH ROW EXECUTE FUNCTION guard_report_scope();
CREATE FUNCTION guard_report_milestone() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE m match%ROWTYPE;
BEGIN
 IF NEW.state IN ('PENDING','CONFIRMED') THEN
  IF NEW.actual_kickoff IS NULL OR NEW.actual_end IS NULL OR NEW.regulation_version_id IS NULL
   OR NEW.entered_home_score IS NULL OR NEW.entered_away_score IS NULL
   OR NEW.referee_name IS NULL OR NEW.original_report_reference IS NULL OR NEW.signature_checked_at IS NULL THEN
   RAISE EXCEPTION 'Submitted reports require complete scalar facts' USING ERRCODE='23514'; END IF;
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
CREATE TRIGGER report_milestone BEFORE INSERT OR UPDATE ON match_report_version FOR EACH ROW EXECUTE FUNCTION guard_report_milestone();

CREATE FUNCTION guard_results_pointers() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE target_state TEXT; target_match UUID; report match_report_version%ROWTYPE; rule regulation_version%ROWTYPE;
BEGIN
 IF TG_TABLE_NAME='match' THEN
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
CREATE CONSTRAINT TRIGGER results_official_pointer AFTER INSERT OR UPDATE ON match DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION guard_results_pointers();
CREATE TRIGGER results_freeze_basis BEFORE INSERT ON season_result_freeze FOR EACH ROW EXECUTE FUNCTION guard_results_pointers();
CREATE CONSTRAINT TRIGGER results_progression_return AFTER INSERT ON match_report_progression_return DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION guard_results_pointers();

-- Third origin preserves all historical initial/change rows and the strict source snapshot.
ALTER TABLE match_schedule_revision DROP CONSTRAINT match_schedule_revision_origin,
 ADD CONSTRAINT match_schedule_revision_origin CHECK(num_nonnulls(initial_version_id,change_version_id,reconciliation_id)=1),
 ADD CHECK(reconciliation_id IS NULL OR allocation_state='RELEASED');
CREATE FUNCTION guard_results_reconciliation() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE author match_report_version%ROWTYPE;
BEGIN
 SELECT * INTO author FROM match_report_version WHERE id=NEW.authorizing_report_version_id;
 IF author.state IS DISTINCT FROM 'CONFIRMED' OR author.match_id IS DISTINCT FROM NEW.match_id OR author.season_id IS DISTINCT FROM NEW.season_id THEN
 RAISE EXCEPTION 'Reconciliation requires own confirmed authorization' USING ERRCODE='23514'; END IF; RETURN NEW;
END; $$;
CREATE TRIGGER results_reconciliation BEFORE INSERT ON match_schedule_reconciliation FOR EACH ROW EXECUTE FUNCTION guard_results_reconciliation();

CREATE TRIGGER match_report_version_guard BEFORE INSERT OR UPDATE OR DELETE ON match_report_version FOR EACH ROW EXECUTE FUNCTION guard_results_version();
CREATE TRIGGER match_report_version_seed AFTER INSERT ON match_report_version FOR EACH ROW EXECUTE FUNCTION seed_results_editor();
CREATE TRIGGER match_report_version_editor_guard BEFORE INSERT OR UPDATE OR DELETE ON match_report_version_editor FOR EACH ROW EXECUTE FUNCTION guard_results_editor('match_report_version');

CREATE TRIGGER match_progression_correction_version_guard BEFORE INSERT OR UPDATE OR DELETE ON match_progression_correction_version FOR EACH ROW EXECUTE FUNCTION guard_results_version();
CREATE TRIGGER match_progression_correction_version_seed AFTER INSERT ON match_progression_correction_version FOR EACH ROW EXECUTE FUNCTION seed_results_editor();
CREATE TRIGGER match_progression_correction_version_editor_guard BEFORE INSERT OR UPDATE OR DELETE ON match_progression_correction_version_editor FOR EACH ROW EXECUTE FUNCTION guard_results_editor('match_progression_correction_version');

CREATE TRIGGER result_eligibility_review_version_guard BEFORE INSERT OR UPDATE OR DELETE ON result_eligibility_review_version FOR EACH ROW EXECUTE FUNCTION guard_results_version();
CREATE TRIGGER result_eligibility_review_version_seed AFTER INSERT ON result_eligibility_review_version FOR EACH ROW EXECUTE FUNCTION seed_results_editor();
CREATE TRIGGER result_eligibility_review_version_editor_guard BEFORE INSERT OR UPDATE OR DELETE ON result_eligibility_review_version_editor FOR EACH ROW EXECUTE FUNCTION guard_results_editor('result_eligibility_review_version');
CREATE TRIGGER appearance_content BEFORE INSERT OR UPDATE OR DELETE ON appearance FOR EACH ROW EXECUTE FUNCTION guard_results_child('match_report_version','report_version_id');
CREATE TRIGGER goal_event_content BEFORE INSERT OR UPDATE OR DELETE ON goal_event FOR EACH ROW EXECUTE FUNCTION guard_results_child('match_report_version','report_version_id');
CREATE TRIGGER card_event_content BEFORE INSERT OR UPDATE OR DELETE ON card_event FOR EACH ROW EXECUTE FUNCTION guard_results_child('match_report_version','report_version_id');
CREATE TRIGGER match_report_schedule_basis_content BEFORE INSERT OR UPDATE OR DELETE ON match_report_schedule_basis FOR EACH ROW EXECUTE FUNCTION guard_results_child('match_report_version','report_version_id');
CREATE TRIGGER review_registration_content BEFORE INSERT OR UPDATE OR DELETE ON result_eligibility_review_registration_basis FOR EACH ROW EXECUTE FUNCTION guard_results_child('result_eligibility_review_version','review_version_id');
CREATE TRIGGER season_result_freeze_retain BEFORE UPDATE OR DELETE ON season_result_freeze FOR EACH ROW EXECUTE FUNCTION retain_results_history();
CREATE TRIGGER match_schedule_reconciliation_retain BEFORE UPDATE OR DELETE ON match_schedule_reconciliation FOR EACH ROW EXECUTE FUNCTION retain_results_history();
CREATE TRIGGER player_master_correction_basis_retain BEFORE UPDATE OR DELETE ON player_master_correction_basis FOR EACH ROW EXECUTE FUNCTION retain_results_history();
CREATE TRIGGER match_report_progression_return_retain BEFORE UPDATE OR DELETE ON match_report_progression_return FOR EACH ROW EXECUTE FUNCTION retain_results_history();
CREATE INDEX match_report_case_season_id_idx_1178539 ON match_report_case(season_id);
CREATE INDEX match_report_case_match_id_idx_7cd0e17 ON match_report_case(match_id);
CREATE INDEX match_report_case_current_draft_version_id_id_3893897 ON match_report_case(current_draft_version_id);
CREATE INDEX match_report_version_season_id_idx_8fd79ee ON match_report_version(season_id);
CREATE INDEX match_report_version_case_id_idx_1ae338f ON match_report_version(case_id);
CREATE INDEX match_report_version_predecessor_version_id_i_1659c0a ON match_report_version(predecessor_version_id);
CREATE INDEX match_report_version_match_id_idx_b2b02cb ON match_report_version(match_id);
CREATE INDEX match_report_version_base_official_report_ver_27c10d9 ON match_report_version(base_official_report_version_id);
CREATE INDEX match_report_version_regulation_version_id_id_411a4b9 ON match_report_version(regulation_version_id);
CREATE INDEX match_report_version_edi_version_id_idx_545c5a8 ON match_report_version_editor(version_id);
CREATE INDEX match_report_version_edi_account_id_idx_2fec1de ON match_report_version_editor(account_id);
CREATE INDEX match_report_schedule_ba_report_version_id_id_5511ee3 ON match_report_schedule_basis(report_version_id);
CREATE INDEX match_report_schedule_ba_match_id_idx_2d1dd99 ON match_report_schedule_basis(match_id);
CREATE INDEX match_report_schedule_ba_reviewed_schedule_re_b1a5eb4 ON match_report_schedule_basis(reviewed_schedule_revision_id);
CREATE INDEX match_report_schedule_ba_historical_schedule__d82e351 ON match_report_schedule_basis(historical_schedule_revision_id);
CREATE INDEX appearance_report_version_id_idx_6175cea ON appearance(report_version_id);
CREATE INDEX appearance_player_id_idx_438d6e4 ON appearance(player_id);
CREATE INDEX appearance_club_id_idx_f0043b7 ON appearance(club_id);
CREATE INDEX appearance_registration_case_id_idx_18bf118 ON appearance(registration_case_id);
CREATE INDEX appearance_registration_version_id_idx_fbb8cfa ON appearance(registration_version_id);
CREATE INDEX goal_event_report_version_id_idx_9e25474 ON goal_event(report_version_id);
CREATE INDEX goal_event_appearance_id_idx_ee34940 ON goal_event(appearance_id);
CREATE INDEX goal_event_goal_type_id_idx_9a6522a ON goal_event(goal_type_id);
CREATE INDEX card_event_report_version_id_idx_c9a824c ON card_event(report_version_id);
CREATE INDEX card_event_appearance_id_idx_3585574 ON card_event(appearance_id);
CREATE INDEX card_event_card_type_id_idx_ccf71f1 ON card_event(card_type_id);
CREATE INDEX match_progression_correc_season_id_idx_4dd64ec ON match_progression_correction_case(season_id);
CREATE INDEX match_progression_correc_match_id_idx_7739c85 ON match_progression_correction_case(match_id);
CREATE INDEX match_progression_correc_current_draft_versio_764485e ON match_progression_correction_case(current_draft_version_id);
CREATE INDEX match_progression_correc_current_accepted_ver_a6daecd ON match_progression_correction_case(current_accepted_version_id);
CREATE INDEX match_progression_correc_season_id_idx_9f14dbc ON match_progression_correction_version(season_id);
CREATE INDEX match_progression_correc_case_id_idx_f4b0097 ON match_progression_correction_version(case_id);
CREATE INDEX match_progression_correc_predecessor_version__cfaba10 ON match_progression_correction_version(predecessor_version_id);
CREATE INDEX match_progression_correc_match_id_idx_56debca ON match_progression_correction_version(match_id);
CREATE INDEX match_progression_correc_reviewed_report_vers_d2f0d02 ON match_progression_correction_version(reviewed_report_version_id);
CREATE INDEX match_progression_correc_reviewed_schedule_re_df880b3 ON match_progression_correction_version(reviewed_schedule_revision_id);
CREATE INDEX match_progression_correc_version_id_idx_e0807e6 ON match_progression_correction_version_editor(version_id);
CREATE INDEX match_progression_correc_account_id_idx_285fc43 ON match_progression_correction_version_editor(account_id);
CREATE INDEX match_report_progression_report_version_id_id_4bba6e7 ON match_report_progression_return(report_version_id);
CREATE INDEX match_report_progression_correction_version_i_8285cfa ON match_report_progression_return(correction_version_id);
CREATE INDEX match_report_progression_match_id_idx_e2956b1 ON match_report_progression_return(match_id);
CREATE INDEX season_result_freeze_season_id_idx_2df6e20 ON season_result_freeze(season_id);
CREATE INDEX season_result_freeze_first_official_report_ve_49a46dc ON season_result_freeze(first_official_report_version_id);
CREATE INDEX season_result_freeze_ranking_regulation_versi_aa307a6 ON season_result_freeze(ranking_regulation_version_id);
CREATE INDEX club_season_stats_season_id_idx_462b335 ON club_season_stats(season_id);
CREATE INDEX club_season_stats_club_id_idx_94e592c ON club_season_stats(club_id);
CREATE INDEX player_season_stats_season_id_idx_c5c1bfa ON player_season_stats(season_id);
CREATE INDEX player_season_stats_player_id_idx_ec5b51f ON player_season_stats(player_id);
CREATE INDEX match_schedule_reconcili_match_id_idx_24193bc ON match_schedule_reconciliation(match_id);
CREATE INDEX match_schedule_reconcili_season_id_idx_424fb5c ON match_schedule_reconciliation(season_id);
CREATE INDEX match_schedule_reconcili_historical_schedule__9f537fc ON match_schedule_reconciliation(historical_schedule_revision_id);
CREATE INDEX match_schedule_reconcili_erroneous_schedule_r_b5af57e ON match_schedule_reconciliation(erroneous_schedule_revision_id);
CREATE INDEX match_schedule_reconcili_authorizing_report_v_4919573 ON match_schedule_reconciliation(authorizing_report_version_id);
CREATE INDEX player_master_correction_player_id_idx_5772a2b ON player_master_correction_basis(player_id);
CREATE INDEX result_eligibility_revie_season_id_idx_10cf856 ON result_eligibility_review_case(season_id);
CREATE INDEX result_eligibility_revie_match_id_idx_0e47a4d ON result_eligibility_review_case(match_id);
CREATE INDEX result_eligibility_revie_affected_report_vers_b2dd99c ON result_eligibility_review_case(affected_report_version_id);
CREATE INDEX result_eligibility_revie_registration_correct_2d809df ON result_eligibility_review_case(registration_correction_version_id);
CREATE INDEX result_eligibility_revie_player_master_correc_355ed01 ON result_eligibility_review_case(player_master_correction_basis_id);
CREATE INDEX result_eligibility_revie_current_decision_ver_57277f2 ON result_eligibility_review_case(current_decision_version_id);
CREATE INDEX result_eligibility_revie_season_id_idx_6e88148 ON result_eligibility_review_version(season_id);
CREATE INDEX result_eligibility_revie_case_id_idx_0d4d032 ON result_eligibility_review_version(case_id);
CREATE INDEX result_eligibility_revie_predecessor_version__ccfbdf5 ON result_eligibility_review_version(predecessor_version_id);
CREATE INDEX result_eligibility_revie_assessed_report_vers_755b3e0 ON result_eligibility_review_version(assessed_report_version_id);
CREATE INDEX result_eligibility_revie_version_id_idx_edf8233 ON result_eligibility_review_version_editor(version_id);
CREATE INDEX result_eligibility_revie_account_id_idx_083cbda ON result_eligibility_review_version_editor(account_id);
CREATE INDEX result_eligibility_revie_review_version_id_id_b96be6b ON result_eligibility_review_registration_basis(review_version_id);
CREATE INDEX result_eligibility_revie_registration_case_id_8bf4356 ON result_eligibility_review_registration_basis(registration_case_id);
CREATE INDEX result_eligibility_revie_registration_version_a7c6454 ON result_eligibility_review_registration_basis(registration_version_id);
CREATE INDEX result_eligibility_revie_season_id_idx_6639ec9 ON result_eligibility_review_registration_basis(season_id);
CREATE INDEX season_summary_eligibili_summary_case_id_idx_c181e3b ON season_summary_eligibility_hold(summary_case_id);
CREATE INDEX season_summary_eligibili_review_case_id_idx_03024a3 ON season_summary_eligibility_hold(review_case_id);
CREATE INDEX season_summary_eligibili_season_id_idx_5051805 ON season_summary_eligibility_hold(season_id);
CREATE INDEX season_summary_eligibili_released_by_review_v_bc3b5a8 ON season_summary_eligibility_hold(released_by_review_version_id);
CREATE INDEX match_report_version_season_state_idx ON match_report_version(season_id,state);
CREATE INDEX match_progression_correction_v_season_state_idx ON match_progression_correction_version(season_id,state);
CREATE INDEX result_eligibility_review_vers_season_state_idx ON result_eligibility_review_version(season_id,state);
-- Exact cause, assessment and hold context; processing never rewrites provenance.
ALTER TABLE season_summary_case ADD CONSTRAINT results_summary_season_key UNIQUE(season_id,id);
ALTER TABLE season_summary_eligibility_hold DROP CONSTRAINT season_summary_eligibility_hold_summary_case_id_fkey, DROP CONSTRAINT season_summary_eligibility_hold_review_case_id_fkey;
ALTER TABLE season_summary_eligibility_hold ADD CONSTRAINT results_hold_summary_scope FOREIGN KEY(season_id,summary_case_id) REFERENCES season_summary_case(season_id,id) ON DELETE RESTRICT,
 ADD CONSTRAINT results_hold_review_scope FOREIGN KEY(season_id,review_case_id) REFERENCES result_eligibility_review_case(season_id,id) ON DELETE RESTRICT;
CREATE FUNCTION guard_results_case() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE target_state TEXT;
BEGIN
 IF TG_OP='DELETE' THEN RAISE EXCEPTION 'Results cases and source causes are retained' USING ERRCODE='23514'; END IF;
 IF (to_jsonb(NEW)-ARRAY['revision','updated_at','current_draft_version_id','current_accepted_version_id','current_decision_version_id']) IS DISTINCT FROM
 (to_jsonb(OLD)-ARRAY['revision','updated_at','current_draft_version_id','current_accepted_version_id','current_decision_version_id']) THEN
 RAISE EXCEPTION 'Results case identity and source cause are immutable' USING ERRCODE='23514'; END IF;
 RETURN NEW;
END; $$;
CREATE TRIGGER report_case_identity BEFORE UPDATE OR DELETE ON match_report_case FOR EACH ROW EXECUTE FUNCTION guard_results_case();
CREATE TRIGGER progression_case_identity BEFORE UPDATE OR DELETE ON match_progression_correction_case FOR EACH ROW EXECUTE FUNCTION guard_results_case();
CREATE TRIGGER review_case_identity BEFORE UPDATE OR DELETE ON result_eligibility_review_case FOR EACH ROW EXECUTE FUNCTION guard_results_case();

CREATE FUNCTION guard_review_cause() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE player UUID; club UUID; source_season UUID; report_state TEXT;
BEGIN
 SELECT state INTO report_state FROM match_report_version WHERE id=NEW.affected_report_version_id;
 IF report_state IS DISTINCT FROM 'CONFIRMED' THEN RAISE EXCEPTION 'Eligibility cause requires official historical content' USING ERRCODE='23514'; END IF;
 IF NEW.player_master_correction_basis_id IS NOT NULL THEN
  SELECT player_id INTO player FROM player_master_correction_basis WHERE id=NEW.player_master_correction_basis_id;
 ELSE
  SELECT r.player_id,r.club_id,r.season_id INTO player,club,source_season FROM registration_correction_version v JOIN player_registration r ON r.id=v.registration_id WHERE v.id=NEW.registration_correction_version_id AND v.state='APPROVED';
  IF source_season IS DISTINCT FROM NEW.season_id THEN RAISE EXCEPTION 'Correction provenance belongs to another season' USING ERRCODE='23503'; END IF;
 END IF;
 IF player IS NULL OR NOT EXISTS(SELECT 1 FROM appearance a WHERE a.report_version_id=NEW.affected_report_version_id AND a.player_id=player AND (club IS NULL OR a.club_id=club)) THEN
 RAISE EXCEPTION 'Correction cause does not concern this official Appearance' USING ERRCODE='23503'; END IF;
 IF NEW.current_decision_version_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM result_eligibility_review_version WHERE id=NEW.current_decision_version_id AND case_id=NEW.id AND state='APPROVED') THEN
 RAISE EXCEPTION 'Current review decision requires own approved version' USING ERRCODE='23514'; END IF;
 RETURN NEW;
END; $$;
CREATE TRIGGER review_cause_scope BEFORE INSERT OR UPDATE ON result_eligibility_review_case FOR EACH ROW EXECUTE FUNCTION guard_review_cause();
CREATE FUNCTION guard_review_assessment() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE c result_eligibility_review_case%ROWTYPE; r match_report_version%ROWTYPE; reg player_registration%ROWTYPE; player UUID; source_revision BIGINT; official UUID;
BEGIN
 IF TG_TABLE_NAME='result_eligibility_review_version' THEN
  SELECT * INTO c FROM result_eligibility_review_case WHERE id=NEW.case_id;
  IF NEW.assessed_report_version_id IS NOT NULL THEN
   SELECT * INTO r FROM match_report_version WHERE id=NEW.assessed_report_version_id;
   IF r.match_id IS DISTINCT FROM c.match_id OR r.season_id IS DISTINCT FROM c.season_id OR r.state IS DISTINCT FROM 'CONFIRMED' THEN
   RAISE EXCEPTION 'Review assessment must reference own official Match' USING ERRCODE='23503'; END IF;
  END IF;
  IF NEW.state IN ('PENDING','APPROVED') THEN
   IF NEW.reviewed_source_basis->>'schemaVersion' IS DISTINCT FROM '1'
    OR (NEW.reviewed_source_basis-ARRAY['schemaVersion','sourceCauseId','sourceRevision'])<>'{}'::jsonb
    OR NEW.reviewed_source_basis->>'sourceCauseId' IS DISTINCT FROM coalesce(c.registration_correction_version_id,c.player_master_correction_basis_id)::text
    OR coalesce(NEW.reviewed_source_basis->>'sourceRevision','') !~ '^[1-9][0-9]*$' THEN
    RAISE EXCEPTION 'Invalid exact reviewed source snapshot' USING ERRCODE='23514'; END IF;
  END IF;
  IF NEW.state='APPROVED' THEN
   SELECT official_report_version_id INTO official FROM match WHERE id=c.match_id;
   IF NEW.assessed_report_version_id IS DISTINCT FROM official THEN RAISE EXCEPTION 'Reviewed official baseline changed' USING ERRCODE='23514'; END IF;
   IF c.player_master_correction_basis_id IS NOT NULL THEN
    SELECT p.revision INTO source_revision FROM player_master_correction_basis b JOIN player p ON p.id=b.player_id WHERE b.id=c.player_master_correction_basis_id;
   ELSE
    SELECT r.revision INTO source_revision FROM registration_correction_version v JOIN registration_version r ON r.id=v.proposed_version_id WHERE v.id=c.registration_correction_version_id;
   END IF;
   IF NEW.reviewed_source_basis->>'sourceRevision' IS DISTINCT FROM source_revision::text THEN RAISE EXCEPTION 'Reviewed source changed' USING ERRCODE='23514'; END IF;
  END IF;
 ELSE
  SELECT rc.* INTO c FROM result_eligibility_review_version v JOIN result_eligibility_review_case rc ON rc.id=v.case_id WHERE v.id=NEW.review_version_id;
  SELECT * INTO reg FROM player_registration WHERE id=NEW.registration_case_id;
  IF c.player_master_correction_basis_id IS NOT NULL THEN SELECT player_id INTO player FROM player_master_correction_basis WHERE id=c.player_master_correction_basis_id;
  ELSE SELECT r.player_id INTO player FROM registration_correction_version v JOIN player_registration r ON r.id=v.registration_id WHERE v.id=c.registration_correction_version_id; END IF;
  IF NEW.season_id IS DISTINCT FROM c.season_id OR reg.season_id IS DISTINCT FROM c.season_id OR reg.player_id IS DISTINCT FROM player
   OR NOT EXISTS(SELECT 1 FROM appearance WHERE report_version_id=c.affected_report_version_id AND player_id=reg.player_id AND club_id=reg.club_id) THEN
   RAISE EXCEPTION 'Review registration basis is outside its cause context' USING ERRCODE='23503'; END IF;
 END IF;
 RETURN NEW;
END; $$;
CREATE TRIGGER review_assessment_scope BEFORE INSERT OR UPDATE ON result_eligibility_review_version FOR EACH ROW EXECUTE FUNCTION guard_review_assessment();
CREATE TRIGGER review_registration_scope BEFORE INSERT OR UPDATE ON result_eligibility_review_registration_basis FOR EACH ROW EXECUTE FUNCTION guard_review_assessment();

CREATE FUNCTION guard_summary_hold() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE c result_eligibility_review_case%ROWTYPE; v result_eligibility_review_version%ROWTYPE;
BEGIN
 IF TG_OP='DELETE' THEN RAISE EXCEPTION 'Eligibility hold history is retained' USING ERRCODE='23514'; END IF;
 IF TG_OP='UPDATE' AND (NEW.summary_case_id,NEW.review_case_id,NEW.season_id,NEW.opened_at) IS DISTINCT FROM (OLD.summary_case_id,OLD.review_case_id,OLD.season_id,OLD.opened_at) THEN
 RAISE EXCEPTION 'Eligibility hold identity and opening evidence are immutable' USING ERRCODE='23514'; END IF;
 IF TG_OP='UPDATE' AND OLD.released_at IS NOT NULL AND NEW.released_at IS NOT NULL AND (NEW.released_at,NEW.released_by_review_version_id) IS DISTINCT FROM (OLD.released_at,OLD.released_by_review_version_id) THEN RAISE EXCEPTION 'Release evidence is immutable until an explicit reopening' USING ERRCODE='23514'; END IF;
 IF NEW.released_at IS NOT NULL THEN
  SELECT * INTO c FROM result_eligibility_review_case WHERE id=NEW.review_case_id;
  SELECT * INTO v FROM result_eligibility_review_version WHERE id=NEW.released_by_review_version_id;
  IF NEW.released_at<v.decided_at OR v.state IS DISTINCT FROM 'APPROVED' OR v.disposition IS DISTINCT FROM 'VERIFIED_NO_IMPACT' OR v.case_id IS DISTINCT FROM c.id OR c.current_decision_version_id IS DISTINCT FROM v.id
   OR v.assessed_report_version_id IS DISTINCT FROM (SELECT official_report_version_id FROM match WHERE id=c.match_id)
   OR v.reviewed_source_basis->>'sourceRevision' IS DISTINCT FROM coalesce(
     (SELECT p.revision::text FROM player_master_correction_basis b JOIN player p ON p.id=b.player_id WHERE b.id=c.player_master_correction_basis_id),
     (SELECT r.revision::text FROM registration_correction_version rc JOIN registration_version r ON r.id=rc.proposed_version_id WHERE rc.id=c.registration_correction_version_id))
   OR (SELECT state FROM season WHERE id=c.season_id)<>'OPEN' THEN
   RAISE EXCEPTION 'Only own current verified-no-impact review may release a hold' USING ERRCODE='23514'; END IF;
 END IF;
 RETURN NEW;
END; $$;
CREATE TRIGGER summary_hold_scope BEFORE INSERT OR UPDATE OR DELETE ON season_summary_eligibility_hold FOR EACH ROW EXECUTE FUNCTION guard_summary_hold();

-- Schema-versioned selective snapshots admit only their declared typed fields.
CREATE FUNCTION valid_player_correction_snapshot(value JSONB) RETURNS BOOLEAN LANGUAGE plpgsql IMMUTABLE AS $$
DECLARE k TEXT; x JSONB;
BEGIN
 IF jsonb_typeof(value)<>'object' OR value->>'schemaVersion' IS DISTINCT FROM '1' OR value-ARRAY['schemaVersion','before','after']<>'{}'::jsonb
  OR jsonb_typeof(value->'before') IS DISTINCT FROM 'object' OR jsonb_typeof(value->'after') IS DISTINCT FROM 'object'
  OR value->'before'='{}'::jsonb OR value->'before'=value->'after'
  OR (value->'before')-ARRAY['fullName','birthDate','nationalityCode','positionCode']<>'{}'::jsonb OR (value->'after')-ARRAY['fullName','birthDate','nationalityCode','positionCode']<>'{}'::jsonb THEN RETURN false; END IF;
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
ALTER TABLE player_master_correction_basis ADD CHECK(valid_player_correction_snapshot(corrected_facts) IS TRUE);

CREATE FUNCTION valid_report_snapshot(value JSONB,version_id UUID) RETURNS BOOLEAN LANGUAGE plpgsql STABLE AS $$
DECLARE r match_report_version%ROWTYPE; a appearance%ROWTYPE; g RECORD; entry JSONB; basis match_report_schedule_basis%ROWTYPE; allocation JSONB;
BEGIN
 SELECT * INTO r FROM match_report_version WHERE id=version_id;
 SELECT * INTO basis FROM match_report_schedule_basis WHERE report_version_id=version_id;
 SELECT official_snapshot INTO allocation FROM match_schedule_revision WHERE id=basis.reviewed_schedule_revision_id;
 IF r.id IS NULL OR basis.report_version_id IS NULL OR value->'schemaVersion' IS DISTINCT FROM '1'::jsonb
  OR value->'source' IS DISTINCT FROM jsonb_build_object('reportVersionId',r.id,'matchId',r.match_id,'seasonId',r.season_id,'regulationVersionId',r.regulation_version_id)
  OR value->'teams' IS DISTINCT FROM jsonb_build_object('home',allocation->'homeClub','away',allocation->'awayClub')
  OR jsonb_typeof(value->'referee') IS DISTINCT FROM 'object' OR (value->'referee')-ARRAY['name','reference','signatureCheckedBy','signatureCheckedAt']<>'{}'::jsonb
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
  IF a.id IS NULL OR entry-ARRAY['id','playerId','clubId','registrationCaseId','registrationVersionId','shirtNumber','matchPositionCode','name']<>'{}'::jsonb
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
CREATE FUNCTION guard_selective_results_snapshots() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF TG_TABLE_NAME='match_report_version' THEN
  IF NEW.state='CONFIRMED' AND NOT valid_report_snapshot(NEW.official_snapshot,NEW.id) THEN RAISE EXCEPTION 'Report snapshot does not match its selective typed sources' USING ERRCODE='23514'; END IF;
 ELSE
  IF NEW.official_snapshot IS NOT NULL AND (
   NEW.official_snapshot->'schemaVersion' IS DISTINCT FROM '1'::jsonb
   OR NEW.official_snapshot-ARRAY['schemaVersion','source','name','shirtNumber','matchPositionCode']<>'{}'::jsonb
   OR NEW.official_snapshot->'source' IS DISTINCT FROM jsonb_build_object('reportVersionId',NEW.report_version_id,'appearanceId',NEW.id,'playerId',NEW.player_id,'clubId',NEW.club_id,'registrationCaseId',NEW.registration_case_id,'registrationVersionId',NEW.registration_version_id)
   OR NOT coalesce(results_text(NEW.official_snapshot->>'name',200),false)
   OR NEW.official_snapshot->'shirtNumber' IS DISTINCT FROM to_jsonb(NEW.shirt_number)
   OR NEW.official_snapshot->>'matchPositionCode' IS DISTINCT FROM NEW.match_position_code) THEN
   RAISE EXCEPTION 'Invalid selective Appearance snapshot' USING ERRCODE='23514'; END IF;
 END IF; RETURN NEW;
END; $$;
CREATE TRIGGER report_selective_snapshot BEFORE INSERT OR UPDATE ON match_report_version FOR EACH ROW EXECUTE FUNCTION guard_selective_results_snapshots();
CREATE TRIGGER appearance_selective_snapshot BEFORE INSERT OR UPDATE ON appearance FOR EACH ROW EXECUTE FUNCTION guard_selective_results_snapshots();

-- Reconciliation carries its third typed origin without weakening prior origins.
CREATE OR REPLACE FUNCTION scheduling_match_snapshot(value JSONB) RETURNS BOOLEAN LANGUAGE plpgsql IMMUTABLE AS $$
BEGIN
 IF jsonb_typeof(value) IS DISTINCT FROM 'object' OR value->'schemaVersion' IS DISTINCT FROM '1'::jsonb
 OR jsonb_typeof(value->'source') IS DISTINCT FROM 'object' THEN RETURN false; END IF;
 RETURN value-ARRAY['schemaVersion','source','homeClub','awayClub','stadium']='{}'::jsonb
 AND (value->'source')-ARRAY['initialVersionId','approvedDraftItemId','changeVersionId','reconciliationId']='{}'::jsonb
 AND scheduling_uuid(value#>>'{source,initialVersionId}') AND scheduling_uuid(value#>>'{source,approvedDraftItemId}')
 AND (NOT(value->'source' ? 'changeVersionId') OR scheduling_uuid(value#>>'{source,changeVersionId}'))
 AND (NOT(value->'source' ? 'reconciliationId') OR scheduling_uuid(value#>>'{source,reconciliationId}'))
 AND scheduling_descriptor(value->'homeClub','CLUB') AND scheduling_descriptor(value->'awayClub','CLUB')
 AND (value->'stadium'='null'::jsonb OR scheduling_descriptor(value->'stadium','STADIUM'));
END; $$;
ALTER TABLE match_schedule_revision DROP CONSTRAINT match_schedule_revision_snapshot,
 ADD CONSTRAINT match_schedule_revision_snapshot CHECK(scheduling_match_snapshot(official_snapshot) IS TRUE
 AND (official_snapshot#>>'{source,changeVersionId}') IS NOT DISTINCT FROM change_version_id::text
 AND (official_snapshot#>>'{source,reconciliationId}') IS NOT DISTINCT FROM reconciliation_id::text);
CREATE FUNCTION guard_reconciliation_allocation() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE source match_schedule_reconciliation%ROWTYPE; historical match_schedule_revision%ROWTYPE;
BEGIN
 IF NEW.reconciliation_id IS NOT NULL THEN
  SELECT * INTO source FROM match_schedule_reconciliation WHERE id=NEW.reconciliation_id;
  SELECT * INTO historical FROM match_schedule_revision WHERE id=source.historical_schedule_revision_id;
  IF NEW.match_id IS DISTINCT FROM source.match_id OR NEW.season_id IS DISTINCT FROM source.season_id
   OR (NEW.scheduled_at,NEW.stadium_id) IS DISTINCT FROM (historical.scheduled_at,historical.stadium_id)
   OR source.erroneous_schedule_revision_id IS DISTINCT FROM (SELECT current_schedule_revision_id FROM match WHERE id=NEW.match_id)
   OR NEW.number<>(SELECT max(number)+1 FROM match_schedule_revision WHERE match_id=NEW.match_id)
   OR NEW.created_at<(SELECT decided_at FROM match_report_version WHERE id=source.authorizing_report_version_id) THEN
   RAISE EXCEPTION 'Reconciliation must append a current-time released historical allocation' USING ERRCODE='23514'; END IF;
 END IF; RETURN NEW;
END; $$;
CREATE TRIGGER results_reconciliation_allocation BEFORE INSERT ON match_schedule_revision FOR EACH ROW EXECUTE FUNCTION guard_reconciliation_allocation();
CREATE FUNCTION guard_reconciliation_report_basis() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF NOT EXISTS(SELECT 1 FROM match_report_schedule_basis WHERE report_version_id=NEW.authorizing_report_version_id AND match_id=NEW.match_id
 AND reconciliation_requested AND historical_schedule_revision_id=NEW.historical_schedule_revision_id AND reviewed_schedule_revision_id=NEW.erroneous_schedule_revision_id)
 OR NEW.approved_by IS DISTINCT FROM (SELECT decided_by FROM match_report_version WHERE id=NEW.authorizing_report_version_id) THEN
 RAISE EXCEPTION 'Reconciliation must retain the exact independently approved report basis' USING ERRCODE='23514'; END IF;
 RETURN NEW;
END; $$;
CREATE TRIGGER reconciliation_report_basis BEFORE INSERT ON match_schedule_reconciliation FOR EACH ROW EXECUTE FUNCTION guard_reconciliation_report_basis();
CREATE FUNCTION guard_pending_progression() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE target UUID;
BEGIN
 IF TG_TABLE_NAME='match' THEN
  target:=NEW.id;
  IF (NEW.state,NEW.actual_kickoff,NEW.actual_end,NEW.official_report_version_id) IS NOT DISTINCT FROM (OLD.state,OLD.actual_kickoff,OLD.actual_end,OLD.official_report_version_id) THEN RETURN NEW; END IF;
 ELSIF TG_TABLE_NAME='match_report_version' THEN
  target:=NEW.match_id;
  IF NEW.state NOT IN ('PENDING','CONFIRMED') THEN RETURN NEW; END IF;
 ELSE RETURN NEW;
 END IF;
 IF EXISTS(SELECT 1 FROM match_progression_correction_version WHERE match_id=target AND state='PENDING') THEN
 RAISE EXCEPTION 'Pending progression correction protects reviewed facts and report decisions' USING ERRCODE='23514'; END IF;
 RETURN NEW;
END; $$;
CREATE TRIGGER match_pending_progression BEFORE UPDATE ON match FOR EACH ROW EXECUTE FUNCTION guard_pending_progression();
CREATE TRIGGER report_pending_progression BEFORE INSERT OR UPDATE ON match_report_version FOR EACH ROW EXECUTE FUNCTION guard_pending_progression();
CREATE FUNCTION guard_progression_proposal() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE target match%ROWTYPE;
BEGIN
 IF NEW.state NOT IN ('PENDING','APPROVED') THEN RETURN NEW; END IF;
 SELECT * INTO target FROM match WHERE id=NEW.match_id;
 IF target.official_report_version_id IS NOT NULL OR target.state='POSTPONED'
  OR target.revision<>NEW.expected_match_revision
  OR (target.state,target.actual_kickoff,target.actual_end) IS DISTINCT FROM (NEW.before_state,NEW.before_kickoff,NEW.before_end)
  OR target.current_schedule_revision_id IS DISTINCT FROM NEW.reviewed_schedule_revision_id
  OR NOT ((NEW.before_state='ENDED' AND NEW.proposed_state='IN_PROGRESS' AND NEW.proposed_kickoff=NEW.before_kickoff AND NEW.proposed_end IS NULL)
       OR (NEW.before_state IN ('IN_PROGRESS','ENDED') AND NEW.proposed_state='NOT_STARTED' AND NEW.proposed_kickoff IS NULL AND NEW.proposed_end IS NULL)) THEN
  RAISE EXCEPTION 'Progression correction needs exact pre-official false-end/start basis' USING ERRCODE='23514'; END IF;
 RETURN NEW;
END; $$;
CREATE TRIGGER progression_proposal_scope BEFORE INSERT OR UPDATE ON match_progression_correction_version FOR EACH ROW EXECUTE FUNCTION guard_progression_proposal();
CREATE FUNCTION guard_case_draft_pointer() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE current_id UUID; version_table TEXT; context_case_id UUID;
BEGIN
 context_case_id:=coalesce((to_jsonb(NEW)->>'case_id')::uuid,(to_jsonb(NEW)->>'id')::uuid);
 IF TG_TABLE_NAME IN ('match_report_case','match_report_version') THEN
  SELECT current_draft_version_id INTO current_id FROM match_report_case WHERE id=context_case_id;version_table:='match_report_version';
 ELSE SELECT current_draft_version_id INTO current_id FROM match_progression_correction_case WHERE id=context_case_id;version_table:='match_progression_correction_version'; END IF;
 IF current_id IS NOT NULL THEN
  EXECUTE format('SELECT id FROM %I WHERE id=$1 AND case_id=$2 AND state=''DRAFT''',version_table) INTO current_id USING current_id,context_case_id;
  IF current_id IS NULL THEN RAISE EXCEPTION 'Selected Draft pointer must reference own editable work' USING ERRCODE='23514'; END IF;
 END IF; RETURN NEW;
END; $$;
CREATE CONSTRAINT TRIGGER report_draft_pointer AFTER INSERT OR UPDATE ON match_report_case DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION guard_case_draft_pointer();
CREATE CONSTRAINT TRIGGER progression_draft_pointer AFTER INSERT OR UPDATE ON match_progression_correction_case DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION guard_case_draft_pointer();


CREATE CONSTRAINT TRIGGER report_version_draft_pointer AFTER UPDATE ON match_report_version DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION guard_case_draft_pointer();
CREATE CONSTRAINT TRIGGER progression_version_draft_pointer AFTER UPDATE ON match_progression_correction_version DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION guard_case_draft_pointer();

CREATE FUNCTION guard_progression_accepted_pointer() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE selected UUID;
BEGIN
 SELECT current_accepted_version_id INTO selected FROM match_progression_correction_case WHERE id=NEW.id;
 IF selected IS NOT NULL AND NOT EXISTS(SELECT 1 FROM match_progression_correction_version WHERE id=selected AND case_id=NEW.id AND state='APPROVED') THEN
  RAISE EXCEPTION 'Accepted progression pointer requires own approved version' USING ERRCODE='23514';
 END IF; RETURN NEW;
END; $$;
CREATE CONSTRAINT TRIGGER progression_accepted_pointer AFTER INSERT OR UPDATE ON match_progression_correction_case DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION guard_progression_accepted_pointer();

-- Functions retain explicit owner-schema resolution during restore.
ALTER FUNCTION results_text(TEXT,INTEGER) SET search_path=public,pg_catalog;
ALTER FUNCTION results_actual(TEXT,TIMESTAMPTZ,TIMESTAMPTZ) SET search_path=public,pg_catalog;
ALTER FUNCTION preserve_match_identity() SET search_path=public,pg_catalog;
ALTER FUNCTION guard_results_version() SET search_path=public,pg_catalog;
ALTER FUNCTION seed_results_editor() SET search_path=public,pg_catalog;
ALTER FUNCTION guard_results_child() SET search_path=public,pg_catalog;
ALTER FUNCTION retain_results_history() SET search_path=public,pg_catalog;
ALTER FUNCTION guard_results_editor() SET search_path=public,pg_catalog;
ALTER FUNCTION guard_report_scope() SET search_path=public,pg_catalog;
ALTER FUNCTION guard_report_milestone() SET search_path=public,pg_catalog;
ALTER FUNCTION guard_results_pointers() SET search_path=public,pg_catalog;
ALTER FUNCTION guard_results_reconciliation() SET search_path=public,pg_catalog;
ALTER FUNCTION guard_results_case() SET search_path=public,pg_catalog;
ALTER FUNCTION guard_review_cause() SET search_path=public,pg_catalog;
ALTER FUNCTION guard_review_assessment() SET search_path=public,pg_catalog;
ALTER FUNCTION guard_summary_hold() SET search_path=public,pg_catalog;
ALTER FUNCTION valid_player_correction_snapshot(JSONB) SET search_path=public,pg_catalog;
ALTER FUNCTION valid_report_snapshot(JSONB,UUID) SET search_path=public,pg_catalog;
ALTER FUNCTION guard_selective_results_snapshots() SET search_path=public,pg_catalog;
ALTER FUNCTION scheduling_match_snapshot(JSONB) SET search_path=public,pg_catalog;
ALTER FUNCTION guard_reconciliation_allocation() SET search_path=public,pg_catalog;
ALTER FUNCTION guard_reconciliation_report_basis() SET search_path=public,pg_catalog;
ALTER FUNCTION guard_pending_progression() SET search_path=public,pg_catalog;
ALTER FUNCTION guard_progression_proposal() SET search_path=public,pg_catalog;
ALTER FUNCTION guard_case_draft_pointer() SET search_path=public,pg_catalog;
ALTER FUNCTION guard_progression_accepted_pointer() SET search_path=public,pg_catalog;
COMMIT;

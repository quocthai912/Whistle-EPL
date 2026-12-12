BEGIN;
ALTER TABLE player ADD COLUMN eligibility_revision BIGINT NOT NULL DEFAULT 1;
UPDATE player SET eligibility_revision=revision WHERE revision<>1;
CREATE FUNCTION maintain_player_eligibility_revision() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF TG_OP='INSERT' THEN NEW.eligibility_revision:=NEW.revision;
 ELSIF (NEW.birth_date,NEW.full_name,NEW.nationality_code) IS DISTINCT FROM (OLD.birth_date,OLD.full_name,OLD.nationality_code) THEN NEW.eligibility_revision:=GREATEST(NEW.revision,OLD.eligibility_revision+1);
 ELSE NEW.eligibility_revision:=OLD.eligibility_revision; END IF;
 RETURN NEW;
END; $$;
CREATE TRIGGER player_eligibility_revision BEFORE INSERT OR UPDATE ON player FOR EACH ROW EXECUTE FUNCTION maintain_player_eligibility_revision();
CREATE OR REPLACE FUNCTION guard_review_assessment() RETURNS trigger LANGUAGE plpgsql AS $$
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
    SELECT p.eligibility_revision INTO source_revision FROM player_master_correction_basis b JOIN player p ON p.id=b.player_id WHERE b.id=c.player_master_correction_basis_id;
   ELSE
    SELECT rv.revision INTO source_revision FROM registration_correction_version v JOIN registration_version rv ON rv.id=v.proposed_version_id WHERE v.id=c.registration_correction_version_id;
   END IF;
   IF NEW.reviewed_source_basis->>'sourceRevision' IS DISTINCT FROM source_revision::text THEN RAISE EXCEPTION 'Reviewed source changed' USING ERRCODE='23514'; END IF;
  END IF;
 ELSE
  SELECT rc.* INTO c FROM result_eligibility_review_version v JOIN result_eligibility_review_case rc ON rc.id=v.case_id WHERE v.id=NEW.review_version_id;
  SELECT * INTO reg FROM player_registration WHERE id=NEW.registration_case_id;
  IF c.player_master_correction_basis_id IS NOT NULL THEN SELECT player_id INTO player FROM player_master_correction_basis WHERE id=c.player_master_correction_basis_id;
  ELSE SELECT pr.player_id INTO player FROM registration_correction_version v JOIN player_registration pr ON pr.id=v.registration_id WHERE v.id=c.registration_correction_version_id; END IF;
  IF NEW.season_id IS DISTINCT FROM c.season_id OR reg.season_id IS DISTINCT FROM c.season_id OR reg.player_id IS DISTINCT FROM player
   OR NOT EXISTS(SELECT 1 FROM appearance WHERE report_version_id=c.affected_report_version_id AND player_id=reg.player_id AND club_id=reg.club_id) THEN
   RAISE EXCEPTION 'Review registration basis is outside its cause context' USING ERRCODE='23503'; END IF;
 END IF;
 RETURN NEW;
END; $$;
ALTER FUNCTION guard_review_assessment() SET search_path=public,pg_catalog;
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
     (SELECT p.eligibility_revision::text FROM player_master_correction_basis b JOIN player p ON p.id=b.player_id WHERE b.id=c.player_master_correction_basis_id),
     (SELECT r.revision::text FROM registration_correction_version rc JOIN registration_version r ON r.id=rc.proposed_version_id WHERE rc.id=c.registration_correction_version_id))
   OR (SELECT state FROM season WHERE id=c.season_id)<>'OPEN' THEN
   RAISE EXCEPTION 'Only own current verified-no-impact review may release a hold' USING ERRCODE='23514'; END IF;
 END IF;
 RETURN NEW;
END; $$;
ALTER FUNCTION guard_summary_hold() SET search_path=public,pg_catalog;
COMMIT;

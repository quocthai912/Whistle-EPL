-- Retain published migrations; disambiguate SQL aliases from the report row variable.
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
    SELECT p.revision INTO source_revision FROM player_master_correction_basis b JOIN player p ON p.id=b.player_id WHERE b.id=c.player_master_correction_basis_id;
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

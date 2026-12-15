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

BEGIN;
-- AlterTable
ALTER TABLE "season" ADD COLUMN     "ranking_revision" BIGINT NOT NULL DEFAULT 0;

-- CreateTable
CREATE TABLE "ranking_obligation" (
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "id" UUID NOT NULL,
    "season_id" UUID NOT NULL,
    "club_ids" UUID[],
    "positions" INTEGER[],
    "stakes" TEXT[],

    CONSTRAINT "ranking_obligation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ranking_resolution_case" (
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "id" UUID NOT NULL,
    "season_id" UUID NOT NULL,
    "obligation_id" UUID NOT NULL,
    "revision" BIGINT NOT NULL DEFAULT 1,
    "review_status" TEXT NOT NULL DEFAULT 'CLEAR',
    "current_approved_version_id" UUID,

    CONSTRAINT "ranking_resolution_case_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ranking_resolution_version" (
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "id" UUID NOT NULL,
    "season_id" UUID NOT NULL,
    "case_id" UUID NOT NULL,
    "version_number" INTEGER NOT NULL,
    "revision" BIGINT NOT NULL DEFAULT 1,
    "kind" TEXT NOT NULL,
    "state" TEXT NOT NULL DEFAULT 'DRAFT',
    "prepared_by" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "submitted_at" TIMESTAMPTZ(6),
    "decided_at" TIMESTAMPTZ(6),
    "decided_by" UUID,
    "decision_reason" TEXT,
    "reason" TEXT,
    "basis_statistics_revision" BIGINT NOT NULL,
    "source_snapshot" JSONB NOT NULL,
    "sporting_basis" JSONB NOT NULL,
    "evidence_mode" TEXT,
    "played_on" DATE,
    "playoff_summary" TEXT,
    "original_reference" TEXT,
    "applicability_finding" TEXT,
    "basis_differences" JSONB,
    "predecessor_version_id" UUID,
    "prior_decision_version_id" UUID,
    "original_evidence_version_id" UUID,
    "correction_version_id" UUID,
    "comparison_id" UUID,

    CONSTRAINT "ranking_resolution_version_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ranking_resolution_version_editor" (
    "version_id" UUID NOT NULL,
    "account_id" UUID NOT NULL,
    "first_edited_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ranking_resolution_version_editor_pkey" PRIMARY KEY ("version_id","account_id")
);

-- CreateTable
CREATE TABLE "ranking_resolution_club" (
    "resolution_version_id" UUID NOT NULL,
    "season_id" UUID NOT NULL,
    "club_id" UUID NOT NULL,
    "affected_position" INTEGER NOT NULL,
    "resolved_order" INTEGER NOT NULL,

    CONSTRAINT "ranking_resolution_club_pkey" PRIMARY KEY ("resolution_version_id","club_id")
);

-- CreateTable
CREATE TABLE "ranking_recheck" (
    "id" UUID NOT NULL,
    "season_id" UUID NOT NULL,
    "approved_version_id" UUID NOT NULL,
    "correction_version_id" UUID NOT NULL,
    "old_references" JSONB NOT NULL,
    "new_references" JSONB NOT NULL,
    "before_facts" JSONB NOT NULL,
    "after_facts" JSONB NOT NULL,
    "outcome" TEXT NOT NULL,
    "actor_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ranking_recheck_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ranking_scope_link" (
    "season_id" UUID NOT NULL,
    "recheck_id" UUID NOT NULL,
    "obligation_id" UUID NOT NULL,

    CONSTRAINT "ranking_scope_link_pkey" PRIMARY KEY ("recheck_id","obligation_id")
);

-- CreateTable
CREATE TABLE "ranking_evidence_cancellation" (
    "version_id" UUID NOT NULL,
    "actor_id" UUID NOT NULL,
    "reason" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ranking_evidence_cancellation_pkey" PRIMARY KEY ("version_id")
);

-- CreateIndex
CREATE UNIQUE INDEX "ranking_obligation_season_id_id_key" ON "ranking_obligation"("season_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "ranking_scope_identity" ON "ranking_obligation"("season_id", "club_ids", "positions", "stakes");

-- CreateIndex
CREATE INDEX "ranking_resolution_case_season_id_review_status_idx" ON "ranking_resolution_case"("season_id", "review_status");

-- CreateIndex
CREATE INDEX "ranking_resolution_case_current_approved_version_id_idx" ON "ranking_resolution_case"("current_approved_version_id");

-- CreateIndex
CREATE UNIQUE INDEX "ranking_resolution_case_season_id_id_key" ON "ranking_resolution_case"("season_id", "id");

-- CreateIndex
CREATE INDEX "ranking_resolution_version_prepared_by_idx" ON "ranking_resolution_version"("prepared_by");

-- CreateIndex
CREATE INDEX "ranking_resolution_version_decided_by_idx" ON "ranking_resolution_version"("decided_by");

-- CreateIndex
CREATE UNIQUE INDEX "ranking_resolution_version_case_id_version_number_key" ON "ranking_resolution_version"("case_id", "version_number");

-- CreateIndex
CREATE UNIQUE INDEX "ranking_resolution_version_case_id_id_key" ON "ranking_resolution_version"("case_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "ranking_resolution_version_season_id_id_key" ON "ranking_resolution_version"("season_id", "id");

-- CreateIndex
CREATE INDEX "ranking_resolution_version_editor_account_id_idx" ON "ranking_resolution_version_editor"("account_id");

-- CreateIndex
CREATE UNIQUE INDEX "ranking_resolution_club_resolution_version_id_affected_posi_key" ON "ranking_resolution_club"("resolution_version_id", "affected_position");

-- CreateIndex
CREATE UNIQUE INDEX "ranking_resolution_club_resolution_version_id_resolved_orde_key" ON "ranking_resolution_club"("resolution_version_id", "resolved_order");

-- CreateIndex
CREATE UNIQUE INDEX "ranking_recheck_season_id_id_key" ON "ranking_recheck"("season_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "ranking_recheck_once" ON "ranking_recheck"("approved_version_id", "correction_version_id");

-- CreateIndex
CREATE UNIQUE INDEX "ranking_recheck_target" ON "ranking_recheck"("id", "approved_version_id", "correction_version_id");

-- CreateIndex
CREATE INDEX "ranking_scope_link_season_id_obligation_id_idx" ON "ranking_scope_link"("season_id", "obligation_id");

-- AddForeignKey
ALTER TABLE "ranking_obligation" ADD CONSTRAINT "ranking_obligation_season_id_fkey" FOREIGN KEY ("season_id") REFERENCES "season"("id") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "ranking_resolution_case" ADD CONSTRAINT "ranking_resolution_case_season_id_obligation_id_fkey" FOREIGN KEY ("season_id", "obligation_id") REFERENCES "ranking_obligation"("season_id", "id") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "ranking_resolution_case" ADD CONSTRAINT "ranking_resolution_case_id_current_approved_version_id_fkey" FOREIGN KEY ("id", "current_approved_version_id") REFERENCES "ranking_resolution_version"("case_id", "id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "ranking_resolution_version" ADD CONSTRAINT "ranking_resolution_version_season_id_case_id_fkey" FOREIGN KEY ("season_id", "case_id") REFERENCES "ranking_resolution_case"("season_id", "id") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "ranking_resolution_version" ADD CONSTRAINT "ranking_resolution_version_prepared_by_fkey" FOREIGN KEY ("prepared_by") REFERENCES "account"("id") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "ranking_resolution_version" ADD CONSTRAINT "ranking_resolution_version_decided_by_fkey" FOREIGN KEY ("decided_by") REFERENCES "account"("id") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "ranking_resolution_version" ADD CONSTRAINT "ranking_resolution_version_case_id_predecessor_version_id_fkey" FOREIGN KEY ("case_id", "predecessor_version_id") REFERENCES "ranking_resolution_version"("case_id", "id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "ranking_resolution_version" ADD CONSTRAINT "ranking_resolution_version_case_id_prior_decision_version__fkey" FOREIGN KEY ("case_id", "prior_decision_version_id") REFERENCES "ranking_resolution_version"("case_id", "id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "ranking_resolution_version" ADD CONSTRAINT "ranking_resolution_version_case_id_original_evidence_versi_fkey" FOREIGN KEY ("case_id", "original_evidence_version_id") REFERENCES "ranking_resolution_version"("case_id", "id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "ranking_resolution_version" ADD CONSTRAINT "ranking_disposition_comparison" FOREIGN KEY ("comparison_id", "prior_decision_version_id", "correction_version_id") REFERENCES "ranking_recheck"("id", "approved_version_id", "correction_version_id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "ranking_resolution_version_editor" ADD CONSTRAINT "ranking_resolution_version_editor_version_id_fkey" FOREIGN KEY ("version_id") REFERENCES "ranking_resolution_version"("id") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "ranking_resolution_version_editor" ADD CONSTRAINT "ranking_resolution_version_editor_account_id_fkey" FOREIGN KEY ("account_id") REFERENCES "account"("id") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "ranking_resolution_club" ADD CONSTRAINT "ranking_resolution_club_season_id_resolution_version_id_fkey" FOREIGN KEY ("season_id", "resolution_version_id") REFERENCES "ranking_resolution_version"("season_id", "id") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "ranking_resolution_club" ADD CONSTRAINT "ranking_resolution_club_season_id_club_id_fkey" FOREIGN KEY ("season_id", "club_id") REFERENCES "club_application"("season_id", "club_id") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "ranking_recheck" ADD CONSTRAINT "ranking_recheck_season_id_approved_version_id_fkey" FOREIGN KEY ("season_id", "approved_version_id") REFERENCES "ranking_resolution_version"("season_id", "id") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "ranking_recheck" ADD CONSTRAINT "ranking_recheck_season_id_correction_version_id_fkey" FOREIGN KEY ("season_id", "correction_version_id") REFERENCES "match_report_version"("season_id", "id") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "ranking_recheck" ADD CONSTRAINT "ranking_recheck_actor_id_fkey" FOREIGN KEY ("actor_id") REFERENCES "account"("id") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "ranking_scope_link" ADD CONSTRAINT "ranking_scope_link_season_id_recheck_id_fkey" FOREIGN KEY ("season_id", "recheck_id") REFERENCES "ranking_recheck"("season_id", "id") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "ranking_scope_link" ADD CONSTRAINT "ranking_scope_link_season_id_obligation_id_fkey" FOREIGN KEY ("season_id", "obligation_id") REFERENCES "ranking_obligation"("season_id", "id") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "ranking_evidence_cancellation" ADD CONSTRAINT "ranking_evidence_cancellation_version_id_fkey" FOREIGN KEY ("version_id") REFERENCES "ranking_resolution_version"("id") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "ranking_evidence_cancellation" ADD CONSTRAINT "ranking_evidence_cancellation_actor_id_fkey" FOREIGN KEY ("actor_id") REFERENCES "account"("id") ON DELETE RESTRICT ON UPDATE NO ACTION;
-- D130 uses the sets themselves, independent of the display order.
CREATE FUNCTION ranking_sorted_set(items anyarray) RETURNS boolean
LANGUAGE sql IMMUTABLE STRICT AS $$
  SELECT items = ARRAY(SELECT DISTINCT x FROM unnest(items) x WHERE x IS NOT NULL ORDER BY x)
$$;

ALTER TABLE ranking_obligation
  ALTER COLUMN club_ids SET NOT NULL,
  ALTER COLUMN positions SET NOT NULL,
  ALTER COLUMN stakes SET NOT NULL,
  ADD CHECK (cardinality(club_ids) >= 2 AND cardinality(club_ids) = cardinality(positions)
    AND ranking_sorted_set(club_ids) AND ranking_sorted_set(positions)
    AND positions[1] > 0 AND cardinality(stakes) > 0 AND ranking_sorted_set(stakes)
    AND stakes <@ ARRAY['CHAMPION','QUALIFICATION','RELEGATION']);

CREATE UNIQUE INDEX ranking_active_case ON ranking_resolution_case(season_id,obligation_id)
  WHERE review_status <> 'NO_LONGER_REQUIRED';
CREATE UNIQUE INDEX ranking_live_version ON ranking_resolution_version(case_id)
  WHERE state IN ('DRAFT','SUBMITTED');

ALTER TABLE ranking_resolution_case
  ADD CHECK (revision > 0 AND review_status IN ('CLEAR','NEEDS_REVIEW','PENDING_REVIEW','NO_LONGER_REQUIRED')),
  ADD CHECK (review_status = 'CLEAR' OR current_approved_version_id IS NULL);

ALTER TABLE ranking_resolution_version
  ADD CONSTRAINT ranking_summary_length CHECK (char_length(playoff_summary) <= 2000),
  ADD CONSTRAINT ranking_reference_length CHECK (char_length(original_reference) <= 500),
  ADD CONSTRAINT ranking_decision_reason_length CHECK (char_length(decision_reason) <= 2000),
  ADD CONSTRAINT ranking_reason_length CHECK (char_length(reason) <= 2000),
  ADD CONSTRAINT ranking_applicability_length CHECK (char_length(applicability_finding) <= 2000),
  ADD CHECK (revision > 0 AND version_number > 0 AND basis_statistics_revision >= 0
    AND jsonb_typeof(source_snapshot)='object' AND jsonb_typeof(sporting_basis)='object'),
  ADD CHECK ((version_number=1 AND predecessor_version_id IS NULL)
    OR (version_number>1 AND predecessor_version_id IS NOT NULL AND coalesce(btrim(reason),'') <> '')),
  ADD CHECK (state IN ('DRAFT','SUBMITTED','APPROVED','RETURNED','WITHDRAWN')
    AND (state='WITHDRAWN' OR (submitted_at IS NOT NULL) = (state<>'DRAFT'))
    AND (decided_at IS NOT NULL) = (state IN ('APPROVED','RETURNED','WITHDRAWN'))
    AND (decided_by IS NOT NULL) = (decided_at IS NOT NULL)
    AND (state NOT IN ('RETURNED','WITHDRAWN') OR coalesce(btrim(decision_reason),'') <> '')
    AND (state NOT IN ('APPROVED','RETURNED') OR decided_by <> prepared_by)
    AND (state <> 'WITHDRAWN' OR decided_by=prepared_by)),
  ADD CHECK ((
    (kind='ORDER' AND correction_version_id IS NULL AND comparison_id IS NULL
      AND played_on IS NOT NULL AND btrim(playoff_summary)<>'' AND btrim(original_reference)<>''
      AND ((evidence_mode='FRESH' AND prior_decision_version_id IS NULL
          AND original_evidence_version_id IS NULL AND applicability_finding IS NULL AND basis_differences IS NULL)
        OR (evidence_mode='REUSE' AND prior_decision_version_id IS NOT NULL
          AND original_evidence_version_id IS NOT NULL AND btrim(applicability_finding)<>''
          AND btrim(reason)<>'' AND jsonb_typeof(basis_differences) IN ('array','object'))))
    OR (kind='DISPOSITION' AND correction_version_id IS NOT NULL AND comparison_id IS NOT NULL
      AND prior_decision_version_id IS NOT NULL AND btrim(reason)<>'' AND evidence_mode IS NULL
      AND played_on IS NULL AND playoff_summary IS NULL AND original_reference IS NULL
      AND original_evidence_version_id IS NULL AND applicability_finding IS NULL AND basis_differences IS NULL)
  ) IS TRUE);

ALTER TABLE ranking_recheck ADD CHECK (outcome IN ('UNCHANGED','NEEDS_REVIEW')
  AND jsonb_typeof(old_references)='object' AND jsonb_typeof(new_references)='object'
  AND jsonb_typeof(before_facts)='object' AND jsonb_typeof(after_facts)='object');

CREATE FUNCTION protect_ranking_history() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'Immutable ranking record: %', TG_TABLE_NAME USING ERRCODE='23514';
END $$;

ALTER TABLE ranking_evidence_cancellation ADD CONSTRAINT ranking_cancellation_reason
  CHECK (char_length(reason) <= 2000 AND btrim(reason)<>'');
CREATE TRIGGER immutable_cancellation BEFORE UPDATE OR DELETE ON ranking_evidence_cancellation
  FOR EACH ROW EXECUTE FUNCTION protect_ranking_history();
CREATE TRIGGER immutable_scope BEFORE UPDATE OR DELETE ON ranking_obligation
  FOR EACH ROW EXECUTE FUNCTION protect_ranking_history();
CREATE TRIGGER immutable_comparison BEFORE UPDATE OR DELETE ON ranking_recheck
  FOR EACH ROW EXECUTE FUNCTION protect_ranking_history();
CREATE TRIGGER immutable_edge BEFORE UPDATE OR DELETE ON ranking_scope_link
  FOR EACH ROW EXECUTE FUNCTION protect_ranking_history();
CREATE TRIGGER immutable_editor BEFORE UPDATE OR DELETE ON ranking_resolution_version_editor
  FOR EACH ROW EXECUTE FUNCTION protect_ranking_history();
CREATE TRIGGER retain_version BEFORE DELETE ON ranking_resolution_version
  FOR EACH ROW EXECUTE FUNCTION protect_ranking_history();
CREATE TRIGGER retain_case BEFORE DELETE ON ranking_resolution_case
  FOR EACH ROW EXECUTE FUNCTION protect_ranking_history();

CREATE FUNCTION check_ranking_cancellation() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NOT EXISTS (SELECT FROM ranking_resolution_version WHERE id=NEW.version_id
      AND state='APPROVED' AND evidence_mode='FRESH') THEN
    RAISE EXCEPTION 'Expected original approved evidence' USING ERRCODE='23514';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER ranking_cancellation_guard BEFORE INSERT ON ranking_evidence_cancellation
  FOR EACH ROW EXECUTE FUNCTION check_ranking_cancellation();

CREATE FUNCTION check_ranking_scope() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF EXISTS (SELECT FROM unnest(NEW.club_ids) AS selected(id)
    WHERE NOT EXISTS (SELECT FROM club_application
      WHERE season_id=NEW.season_id AND club_id=selected.id)) THEN
    RAISE EXCEPTION 'Club outside season' USING ERRCODE='23514';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER ranking_scope_guard BEFORE INSERT ON ranking_obligation
  FOR EACH ROW EXECUTE FUNCTION check_ranking_scope();

CREATE FUNCTION check_ranking_case() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP='UPDATE' AND OLD.review_status='NO_LONGER_REQUIRED' THEN
    RAISE EXCEPTION 'Concluded case cannot be reactivated' USING ERRCODE='23514';
  END IF;
  IF TG_OP='UPDATE' AND (OLD.id,OLD.season_id,OLD.obligation_id) IS DISTINCT FROM
      (NEW.id,NEW.season_id,NEW.obligation_id) THEN
    RAISE EXCEPTION 'Case scope cannot change' USING ERRCODE='23514';
  END IF;
  IF NEW.current_approved_version_id IS NOT NULL AND NOT EXISTS (
    SELECT FROM ranking_resolution_version WHERE id=NEW.current_approved_version_id
      AND case_id=NEW.id AND kind='ORDER' AND state='APPROVED'
  ) THEN
    RAISE EXCEPTION 'Expected approved order in this case' USING ERRCODE='23514';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER ranking_pointer BEFORE INSERT OR UPDATE ON ranking_resolution_case
  FOR EACH ROW EXECUTE FUNCTION check_ranking_case();

CREATE FUNCTION check_ranking_version() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP='INSERT' THEN
    IF EXISTS (SELECT FROM ranking_resolution_case WHERE id=NEW.case_id AND review_status='NO_LONGER_REQUIRED') THEN
      RAISE EXCEPTION 'Cannot extend a concluded case' USING ERRCODE='23514';
    END IF;
    IF NEW.state <> 'DRAFT' THEN
      RAISE EXCEPTION 'Expected a new draft' USING ERRCODE='23514';
    END IF;
  ELSE
    IF (OLD.id,OLD.case_id,OLD.season_id,OLD.version_number,OLD.kind,OLD.prepared_by,OLD.created_at,
        OLD.predecessor_version_id,OLD.source_snapshot,OLD.sporting_basis,OLD.basis_statistics_revision)
      IS DISTINCT FROM
       (NEW.id,NEW.case_id,NEW.season_id,NEW.version_number,NEW.kind,NEW.prepared_by,NEW.created_at,
        NEW.predecessor_version_id,NEW.source_snapshot,NEW.sporting_basis,NEW.basis_statistics_revision)
      OR OLD.state NOT IN ('DRAFT','SUBMITTED')
      OR (OLD.state='DRAFT' AND NEW.state NOT IN ('DRAFT','SUBMITTED','WITHDRAWN'))
      OR (OLD.state='SUBMITTED' AND (NEW.state NOT IN ('APPROVED','RETURNED','WITHDRAWN')
        OR (to_jsonb(OLD)-ARRAY['state','revision','updated_at','decided_at','decided_by','decision_reason'])
          IS DISTINCT FROM (to_jsonb(NEW)-ARRAY['state','revision','updated_at','decided_at','decided_by','decision_reason']))) THEN
      RAISE EXCEPTION 'Immutable ranking version or transition' USING ERRCODE='23514';
    END IF;
  END IF;
  IF NEW.predecessor_version_id IS NOT NULL AND NOT EXISTS (
    SELECT FROM ranking_resolution_version WHERE id=NEW.predecessor_version_id AND case_id=NEW.case_id
      AND version_number=NEW.version_number-1 AND state IN ('APPROVED','RETURNED','WITHDRAWN')
  ) THEN RAISE EXCEPTION 'Invalid predecessor' USING ERRCODE='23514'; END IF;
  IF NEW.prior_decision_version_id IS NOT NULL AND NOT EXISTS (
    SELECT FROM ranking_resolution_version WHERE id=NEW.prior_decision_version_id AND case_id=NEW.case_id
      AND kind='ORDER' AND state='APPROVED'
      AND (NEW.kind='DISPOSITION' OR coalesce(original_evidence_version_id,id)=NEW.original_evidence_version_id)
  ) THEN RAISE EXCEPTION 'Invalid previous decision' USING ERRCODE='23514'; END IF;
  IF NEW.original_evidence_version_id IS NOT NULL AND NEW.state NOT IN ('RETURNED','WITHDRAWN')
    AND EXISTS (SELECT FROM ranking_evidence_cancellation WHERE version_id=NEW.original_evidence_version_id) THEN
    RAISE EXCEPTION 'Cancelled playoff evidence' USING ERRCODE='23514';
  END IF;
  IF NEW.original_evidence_version_id IS NOT NULL AND NOT EXISTS (
    SELECT FROM ranking_resolution_version WHERE id=NEW.original_evidence_version_id AND case_id=NEW.case_id
      AND state='APPROVED' AND evidence_mode='FRESH'
      AND (played_on,playoff_summary,original_reference)=(NEW.played_on,NEW.playoff_summary,NEW.original_reference)
  ) THEN RAISE EXCEPTION 'Original evidence mismatch' USING ERRCODE='23514'; END IF;
  IF NEW.kind='DISPOSITION' AND NOT EXISTS (
    SELECT FROM ranking_recheck WHERE id=NEW.comparison_id AND outcome='NEEDS_REVIEW'
  ) THEN RAISE EXCEPTION 'Expected suspended decision' USING ERRCODE='23514'; END IF;
  IF NEW.state IN ('APPROVED','RETURNED') AND EXISTS (
    SELECT FROM ranking_resolution_version_editor WHERE version_id=NEW.id AND account_id=NEW.decided_by
  ) THEN RAISE EXCEPTION 'Editor cannot decide' USING ERRCODE='23514'; END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER ranking_version_guard BEFORE INSERT OR UPDATE ON ranking_resolution_version
  FOR EACH ROW EXECUTE FUNCTION check_ranking_version();

-- Serialize edits with submission. A draft can replace its rows in one transaction.
CREATE FUNCTION check_ranking_member() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  target uuid;
  proposal ranking_resolution_version;
  scope ranking_obligation;
BEGIN
  IF TG_TABLE_NAME='ranking_resolution_version_editor' THEN
    target := NEW.version_id;
  ELSIF TG_OP='DELETE' THEN
    target := OLD.resolution_version_id;
  ELSE
    target := NEW.resolution_version_id;
    IF TG_OP='UPDATE' AND OLD.resolution_version_id<>target THEN
      RAISE EXCEPTION 'Cannot transfer an assignment' USING ERRCODE='23514';
    END IF;
  END IF;
  SELECT * INTO proposal FROM ranking_resolution_version WHERE id=target FOR UPDATE;
  IF proposal.state IS DISTINCT FROM 'DRAFT' THEN
    RAISE EXCEPTION 'Expected editable draft' USING ERRCODE='23514';
  END IF;
  IF TG_TABLE_NAME='ranking_resolution_version_editor' THEN RETURN NEW; END IF;
  IF TG_OP='DELETE' THEN RETURN OLD; END IF;
  SELECT o.* INTO scope FROM ranking_resolution_case c JOIN ranking_obligation o ON o.id=c.obligation_id
    WHERE c.id=proposal.case_id;
  IF proposal.kind<>'ORDER' OR NOT NEW.club_id=ANY(scope.club_ids)
    OR NOT NEW.affected_position=ANY(scope.positions)
    OR NEW.resolved_order NOT BETWEEN 1 AND cardinality(scope.positions)
    OR NEW.affected_position IS DISTINCT FROM scope.positions[NEW.resolved_order] THEN
    RAISE EXCEPTION 'Assignment outside order scope' USING ERRCODE='23514';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER ranking_editor_guard BEFORE INSERT ON ranking_resolution_version_editor
  FOR EACH ROW EXECUTE FUNCTION check_ranking_member();
CREATE TRIGGER ranking_member_guard BEFORE INSERT OR UPDATE OR DELETE ON ranking_resolution_club
  FOR EACH ROW EXECUTE FUNCTION check_ranking_member();

-- Membership and uniqueness above reduce exact permutation to a deferred count.
CREATE FUNCTION check_ranking_permutation() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  target uuid;
  required_count int;
  original uuid;
BEGIN
  IF TG_TABLE_NAME='ranking_resolution_version' THEN target := NEW.id;
  ELSIF TG_OP='DELETE' THEN target := OLD.resolution_version_id;
  ELSE target := NEW.resolution_version_id;
  END IF;
  SELECT CASE WHEN v.kind='ORDER' THEN cardinality(o.club_ids) ELSE 0 END, v.original_evidence_version_id
    INTO required_count,original FROM ranking_resolution_version v
    JOIN ranking_resolution_case c ON c.id=v.case_id JOIN ranking_obligation o ON o.id=c.obligation_id
    WHERE v.id=target;
  IF required_count<>(SELECT count(*) FROM ranking_resolution_club WHERE resolution_version_id=target)
    OR (original IS NOT NULL AND EXISTS (
      SELECT club_id,resolved_order FROM ranking_resolution_club WHERE resolution_version_id=target
      EXCEPT SELECT club_id,resolved_order FROM ranking_resolution_club WHERE resolution_version_id=original
    )) THEN RAISE EXCEPTION 'Incomplete or contradictory ranking' USING ERRCODE='23514'; END IF;
  IF NOT EXISTS (SELECT FROM ranking_resolution_version v JOIN ranking_resolution_version_editor e
    ON e.version_id=v.id AND e.account_id=v.prepared_by WHERE v.id=target) THEN
    RAISE EXCEPTION 'Preparer must be recorded as editor' USING ERRCODE='23514';
  END IF;
  RETURN NULL;
END $$;
CREATE CONSTRAINT TRIGGER complete_ranking_order AFTER INSERT OR UPDATE ON ranking_resolution_version
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION check_ranking_permutation();
CREATE CONSTRAINT TRIGGER complete_ranking_members AFTER INSERT OR UPDATE OR DELETE ON ranking_resolution_club
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION check_ranking_permutation();

CREATE FUNCTION check_ranking_recheck() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NOT EXISTS (SELECT FROM ranking_resolution_version WHERE id=NEW.approved_version_id
      AND state='APPROVED' AND kind='ORDER')
    OR NOT EXISTS (SELECT FROM match_report_version WHERE id=NEW.correction_version_id
      AND state='CONFIRMED' AND base_official_report_version_id IS NOT NULL) THEN
    RAISE EXCEPTION 'Expected approved order and confirmed correction' USING ERRCODE='23514';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER ranking_recheck_guard BEFORE INSERT ON ranking_recheck
  FOR EACH ROW EXECUTE FUNCTION check_ranking_recheck();

CREATE FUNCTION check_correction_recheck() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF OLD.official_report_version_id IS NOT NULL
    AND NEW.official_report_version_id IS DISTINCT FROM OLD.official_report_version_id
    AND EXISTS (
      SELECT 1 FROM ranking_resolution_case c
      WHERE c.season_id = NEW.season_id
        AND c.review_status <> 'NO_LONGER_REQUIRED'
        AND (c.current_approved_version_id IS NOT NULL OR c.review_status IN ('NEEDS_REVIEW', 'PENDING_REVIEW'))
        AND NOT EXISTS (
          SELECT 1 FROM ranking_recheck r
          JOIN ranking_resolution_version v ON v.id = r.approved_version_id
          WHERE r.season_id = NEW.season_id
            AND r.correction_version_id = NEW.official_report_version_id
            AND v.case_id = c.id
            AND (c.current_approved_version_id IS NULL OR r.approved_version_id = c.current_approved_version_id)
        )
    ) THEN
    RAISE EXCEPTION 'Official correction requires ranking recheck for active or suspended orders' USING ERRCODE='23514';
  END IF;
  RETURN NULL;
END $$;
CREATE CONSTRAINT TRIGGER correction_ranking_recheck_guard
  AFTER UPDATE OF official_report_version_id ON match
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW
  EXECUTE FUNCTION check_correction_recheck();

COMMIT;

BEGIN;

-- CreateTable
CREATE TABLE "match" (
    "id" UUID NOT NULL,
    "season_id" UUID NOT NULL,
    "round_id" UUID NOT NULL,
    "home_club_id" UUID NOT NULL,
    "away_club_id" UUID NOT NULL,
    "approved_draft_item_id" UUID NOT NULL,
    "initial_version_id" UUID NOT NULL,
    "state" TEXT NOT NULL DEFAULT 'NOT_STARTED',
    "current_schedule_revision_id" UUID,
    "revision" BIGINT NOT NULL DEFAULT 1,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "match_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "match_schedule_revision" (
    "id" UUID NOT NULL,
    "season_id" UUID NOT NULL,
    "match_id" UUID NOT NULL,
    "number" INTEGER NOT NULL,
    "scheduled_at" TIMESTAMPTZ(6),
    "stadium_id" UUID,
    "allocation_state" TEXT NOT NULL,
    "initial_version_id" UUID,
    "change_version_id" UUID,
    "official_snapshot" JSONB NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "match_schedule_revision_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "schedule_change_case" (
    "id" UUID NOT NULL,
    "season_id" UUID NOT NULL,
    "current_draft_version_id" UUID,
    "current_accepted_version_id" UUID,
    "revision" BIGINT NOT NULL DEFAULT 1,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "schedule_change_case_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "schedule_change_version" (
    "id" UUID NOT NULL,
    "season_id" UUID NOT NULL,
    "case_id" UUID NOT NULL,
    "version_number" INTEGER NOT NULL,
    "prepared_by" UUID NOT NULL,
    "predecessor_version_id" UUID,
    "revision" BIGINT NOT NULL DEFAULT 1,
    "state" TEXT NOT NULL DEFAULT 'DRAFT',
    "submitted_at" TIMESTAMPTZ(6),
    "decided_at" TIMESTAMPTZ(6),
    "decided_by" UUID,
    "decision_reason" TEXT,
    "action" TEXT NOT NULL,
    "reason" TEXT,
    "supporting_basis" TEXT,
    "reviewed_basis_snapshot" JSONB,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "schedule_change_version_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "schedule_change_item" (
    "id" UUID NOT NULL,
    "season_id" UUID NOT NULL,
    "change_version_id" UUID NOT NULL,
    "match_id" UUID NOT NULL,
    "expected_schedule_revision_id" UUID NOT NULL,
    "expected_match_revision" BIGINT NOT NULL,
    "proposed_at" TIMESTAMPTZ(6),
    "proposed_stadium_id" UUID,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "schedule_change_item_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "schedule_change_version_editor" (
    "version_id" UUID NOT NULL,
    "account_id" UUID NOT NULL,
    "first_edited_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "schedule_change_version_editor_pkey" PRIMARY KEY ("version_id","account_id")
);

-- CreateTable
CREATE TABLE "schedule_change_decision_evidence" (
    "id" UUID NOT NULL,
    "version_id" UUID NOT NULL,
    "match_id" UUID NOT NULL,
    "approver_id" UUID NOT NULL,
    "checked_at" TIMESTAMPTZ(6) NOT NULL,
    "summary" TEXT NOT NULL,
    "reference" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "schedule_change_decision_evidence_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "match_approved_draft_item_id_key" ON "match"("approved_draft_item_id");

-- CreateIndex
CREATE INDEX "match_season_id_round_id_idx" ON "match"("season_id", "round_id");

-- CreateIndex
CREATE INDEX "match_home_club_id_idx" ON "match"("home_club_id");

-- CreateIndex
CREATE INDEX "match_away_club_id_idx" ON "match"("away_club_id");

-- CreateIndex
CREATE INDEX "match_initial_version_id_approved_draft_item_id_idx" ON "match"("initial_version_id", "approved_draft_item_id");

-- CreateIndex
CREATE UNIQUE INDEX "match_season_id_home_club_id_away_club_id_key" ON "match"("season_id", "home_club_id", "away_club_id");

-- CreateIndex
CREATE UNIQUE INDEX "match_season_id_id_key" ON "match"("season_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "match_id_initial_version_id_key" ON "match"("id", "initial_version_id");

-- CreateIndex
CREATE UNIQUE INDEX "match_id_current_schedule_revision_id_key" ON "match"("id", "current_schedule_revision_id");

-- CreateIndex
CREATE INDEX "match_schedule_revision_stadium_id_scheduled_at_idx" ON "match_schedule_revision"("stadium_id", "scheduled_at");

-- CreateIndex
CREATE INDEX "match_schedule_revision_initial_version_id_idx" ON "match_schedule_revision"("initial_version_id");

-- CreateIndex
CREATE INDEX "match_schedule_revision_change_version_id_match_id_idx" ON "match_schedule_revision"("change_version_id", "match_id");

-- CreateIndex
CREATE INDEX "match_schedule_revision_season_id_match_id_idx" ON "match_schedule_revision"("season_id", "match_id");

-- CreateIndex
CREATE UNIQUE INDEX "match_schedule_revision_match_id_number_key" ON "match_schedule_revision"("match_id", "number");

-- CreateIndex
CREATE UNIQUE INDEX "match_schedule_revision_match_id_id_key" ON "match_schedule_revision"("match_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "schedule_change_case_season_id_id_key" ON "schedule_change_case"("season_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "schedule_change_case_id_current_draft_version_id_key" ON "schedule_change_case"("id", "current_draft_version_id");

-- CreateIndex
CREATE UNIQUE INDEX "schedule_change_case_id_current_accepted_version_id_key" ON "schedule_change_case"("id", "current_accepted_version_id");

-- CreateIndex
CREATE INDEX "schedule_change_version_season_id_state_idx" ON "schedule_change_version"("season_id", "state");

-- CreateIndex
CREATE INDEX "schedule_change_version_prepared_by_idx" ON "schedule_change_version"("prepared_by");

-- CreateIndex
CREATE INDEX "schedule_change_version_decided_by_idx" ON "schedule_change_version"("decided_by");

-- CreateIndex
CREATE INDEX "schedule_change_version_case_id_predecessor_version_id_idx" ON "schedule_change_version"("case_id", "predecessor_version_id");

-- CreateIndex
CREATE UNIQUE INDEX "schedule_change_version_case_id_version_number_key" ON "schedule_change_version"("case_id", "version_number");

-- CreateIndex
CREATE UNIQUE INDEX "schedule_change_version_case_id_id_key" ON "schedule_change_version"("case_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "schedule_change_version_season_id_id_key" ON "schedule_change_version"("season_id", "id");

-- CreateIndex
CREATE INDEX "schedule_change_item_season_id_match_id_idx" ON "schedule_change_item"("season_id", "match_id");

-- CreateIndex
CREATE INDEX "schedule_change_item_match_id_expected_schedule_revision_id_idx" ON "schedule_change_item"("match_id", "expected_schedule_revision_id");

-- CreateIndex
CREATE INDEX "schedule_change_item_proposed_stadium_id_idx" ON "schedule_change_item"("proposed_stadium_id");

-- CreateIndex
CREATE UNIQUE INDEX "schedule_change_item_change_version_id_match_id_key" ON "schedule_change_item"("change_version_id", "match_id");

-- CreateIndex
CREATE INDEX "schedule_change_version_editor_account_id_idx" ON "schedule_change_version_editor"("account_id");

-- CreateIndex
CREATE INDEX "schedule_change_decision_evidence_approver_id_idx" ON "schedule_change_decision_evidence"("approver_id");

-- CreateIndex
CREATE UNIQUE INDEX "schedule_change_decision_evidence_version_id_match_id_key" ON "schedule_change_decision_evidence"("version_id", "match_id");

-- AddForeignKey
ALTER TABLE "match" ADD CONSTRAINT "match_season_id_round_id_fkey" FOREIGN KEY ("season_id", "round_id") REFERENCES "round"("season_id", "id") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "match" ADD CONSTRAINT "match_season_id_home_club_id_away_club_id_approved_draft_i_fkey" FOREIGN KEY ("season_id", "home_club_id", "away_club_id", "approved_draft_item_id") REFERENCES "schedule_draft_item"("season_id", "home_club_id", "away_club_id", "id") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "match" ADD CONSTRAINT "match_initial_version_id_approved_draft_item_id_fkey" FOREIGN KEY ("initial_version_id", "approved_draft_item_id") REFERENCES "schedule_draft_item"("schedule_version_id", "id") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "match" ADD CONSTRAINT "match_id_current_schedule_revision_id_fkey" FOREIGN KEY ("id", "current_schedule_revision_id") REFERENCES "match_schedule_revision"("match_id", "id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "match_schedule_revision" ADD CONSTRAINT "match_schedule_revision_season_id_match_id_fkey" FOREIGN KEY ("season_id", "match_id") REFERENCES "match"("season_id", "id") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "match_schedule_revision" ADD CONSTRAINT "match_schedule_revision_stadium_id_fkey" FOREIGN KEY ("stadium_id") REFERENCES "stadium"("id") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "match_schedule_revision" ADD CONSTRAINT "match_schedule_revision_match_id_initial_version_id_fkey" FOREIGN KEY ("match_id", "initial_version_id") REFERENCES "match"("id", "initial_version_id") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "match_schedule_revision" ADD CONSTRAINT "match_schedule_revision_change_version_id_match_id_fkey" FOREIGN KEY ("change_version_id", "match_id") REFERENCES "schedule_change_item"("change_version_id", "match_id") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "schedule_change_case" ADD CONSTRAINT "schedule_change_case_season_id_fkey" FOREIGN KEY ("season_id") REFERENCES "season"("id") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "schedule_change_case" ADD CONSTRAINT "schedule_change_case_id_current_draft_version_id_fkey" FOREIGN KEY ("id", "current_draft_version_id") REFERENCES "schedule_change_version"("case_id", "id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "schedule_change_case" ADD CONSTRAINT "schedule_change_case_id_current_accepted_version_id_fkey" FOREIGN KEY ("id", "current_accepted_version_id") REFERENCES "schedule_change_version"("case_id", "id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "schedule_change_version" ADD CONSTRAINT "schedule_change_version_season_id_case_id_fkey" FOREIGN KEY ("season_id", "case_id") REFERENCES "schedule_change_case"("season_id", "id") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "schedule_change_version" ADD CONSTRAINT "schedule_change_version_prepared_by_fkey" FOREIGN KEY ("prepared_by") REFERENCES "account"("id") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "schedule_change_version" ADD CONSTRAINT "schedule_change_version_case_id_predecessor_version_id_fkey" FOREIGN KEY ("case_id", "predecessor_version_id") REFERENCES "schedule_change_version"("case_id", "id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "schedule_change_version" ADD CONSTRAINT "schedule_change_version_decided_by_fkey" FOREIGN KEY ("decided_by") REFERENCES "account"("id") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "schedule_change_item" ADD CONSTRAINT "schedule_change_item_season_id_change_version_id_fkey" FOREIGN KEY ("season_id", "change_version_id") REFERENCES "schedule_change_version"("season_id", "id") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "schedule_change_item" ADD CONSTRAINT "schedule_change_item_season_id_match_id_fkey" FOREIGN KEY ("season_id", "match_id") REFERENCES "match"("season_id", "id") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "schedule_change_item" ADD CONSTRAINT "schedule_change_item_match_id_expected_schedule_revision_i_fkey" FOREIGN KEY ("match_id", "expected_schedule_revision_id") REFERENCES "match_schedule_revision"("match_id", "id") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "schedule_change_item" ADD CONSTRAINT "schedule_change_item_proposed_stadium_id_fkey" FOREIGN KEY ("proposed_stadium_id") REFERENCES "stadium"("id") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "schedule_change_version_editor" ADD CONSTRAINT "schedule_change_version_editor_version_id_fkey" FOREIGN KEY ("version_id") REFERENCES "schedule_change_version"("id") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "schedule_change_version_editor" ADD CONSTRAINT "schedule_change_version_editor_account_id_fkey" FOREIGN KEY ("account_id") REFERENCES "account"("id") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "schedule_change_decision_evidence" ADD CONSTRAINT "schedule_change_decision_evidence_version_id_match_id_fkey" FOREIGN KEY ("version_id", "match_id") REFERENCES "schedule_change_item"("change_version_id", "match_id") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "schedule_change_decision_evidence" ADD CONSTRAINT "schedule_change_decision_evidence_approver_id_fkey" FOREIGN KEY ("approver_id") REFERENCES "account"("id") ON DELETE RESTRICT ON UPDATE NO ACTION;

CREATE FUNCTION scheduling_match_snapshot(value JSONB)
RETURNS BOOLEAN LANGUAGE plpgsql IMMUTABLE STRICT AS $$
BEGIN
  IF jsonb_typeof(value) IS DISTINCT FROM 'object'
    OR jsonb_typeof(value->'source') IS DISTINCT FROM 'object' THEN RETURN FALSE; END IF;
  RETURN (
    value - ARRAY['schemaVersion','source','homeClub','awayClub','stadium'] = '{}'::jsonb
    AND value->'schemaVersion' = '1'::jsonb
    AND (value->'source') - ARRAY['initialVersionId','approvedDraftItemId','changeVersionId'] = '{}'::jsonb
    AND scheduling_uuid(value#>>'{source,initialVersionId}')
    AND scheduling_uuid(value#>>'{source,approvedDraftItemId}')
    AND (NOT (value->'source' ? 'changeVersionId') OR scheduling_uuid(value#>>'{source,changeVersionId}'))
    AND scheduling_descriptor(value->'homeClub','CLUB')
    AND scheduling_descriptor(value->'awayClub','CLUB')
    AND scheduling_descriptor(value->'stadium','STADIUM')
  ) IS TRUE;
END;
$$;

ALTER TABLE match
  ADD CONSTRAINT match_uuid CHECK (id::text ~ '^[0-9a-f-]{14}4[0-9a-f-]{4}[89ab]'),
  ADD CONSTRAINT match_revision CHECK (revision > 0),
  ADD CONSTRAINT match_pair CHECK (home_club_id <> away_club_id),
  ADD CONSTRAINT match_state CHECK (state IN ('NOT_STARTED','POSTPONED','IN_PROGRESS','ENDED'));
ALTER TABLE match_schedule_revision
  ADD CONSTRAINT match_schedule_revision_uuid CHECK (id::text ~ '^[0-9a-f-]{14}4[0-9a-f-]{4}[89ab]'),
  ADD CONSTRAINT match_schedule_revision_number CHECK (number > 0),
  ADD CONSTRAINT match_schedule_revision_origin CHECK ((initial_version_id IS NULL) <> (change_version_id IS NULL)),
  ADD CONSTRAINT match_schedule_revision_allocation CHECK (
    allocation_state IN ('ALLOCATED','RELEASED') AND
    (allocation_state <> 'ALLOCATED' OR (scheduled_at IS NOT NULL AND stadium_id IS NOT NULL))
  ),
  ADD CONSTRAINT match_schedule_revision_snapshot CHECK (
    scheduling_match_snapshot(official_snapshot)
    AND (official_snapshot#>>'{source,changeVersionId}') IS NOT DISTINCT FROM change_version_id::text
  );

CREATE FUNCTION guard_match_snapshot_sources() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE origin match%ROWTYPE;
BEGIN
  SELECT * INTO origin FROM match WHERE id = NEW.match_id;
  IF FOUND AND (
    NEW.official_snapshot#>>'{source,initialVersionId}' IS DISTINCT FROM origin.initial_version_id::text
    OR NEW.official_snapshot#>>'{source,approvedDraftItemId}' IS DISTINCT FROM origin.approved_draft_item_id::text
    OR NEW.official_snapshot#>>'{homeClub,id}' IS DISTINCT FROM origin.home_club_id::text
    OR NEW.official_snapshot#>>'{awayClub,id}' IS DISTINCT FROM origin.away_club_id::text
    OR (NEW.stadium_id IS NOT NULL AND NEW.official_snapshot#>>'{stadium,id}' IS DISTINCT FROM NEW.stadium_id::text)
  ) THEN
    RAISE EXCEPTION 'Snapshot references must match their typed allocation source' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER match_schedule_revision_snapshot_sources BEFORE INSERT ON match_schedule_revision
  FOR EACH ROW EXECUTE FUNCTION guard_match_snapshot_sources();

CREATE FUNCTION retain_scheduling_history() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'Approved scheduling history is immutable and retained' USING ERRCODE = '23514';
END;
$$;
CREATE TRIGGER match_schedule_revision_retain BEFORE UPDATE OR DELETE ON match_schedule_revision
  FOR EACH ROW EXECUTE FUNCTION retain_scheduling_history();
CREATE TRIGGER round_retain BEFORE UPDATE OR DELETE ON round
  FOR EACH ROW EXECUTE FUNCTION retain_scheduling_history();

CREATE FUNCTION preserve_match_identity() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'Published Match identity is retained' USING ERRCODE = '23514';
  END IF;
  IF (to_jsonb(NEW) - ARRAY['state','current_schedule_revision_id','revision','updated_at']) IS DISTINCT FROM
     (to_jsonb(OLD) - ARRAY['state','current_schedule_revision_id','revision','updated_at']) THEN
    RAISE EXCEPTION 'Published Match structure is immutable' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER match_identity BEFORE UPDATE OR DELETE ON match
  FOR EACH ROW EXECUTE FUNCTION preserve_match_identity();

ALTER TABLE schedule_change_case
  ADD CONSTRAINT schedule_change_case_uuid CHECK (id::text ~ '^[0-9a-f-]{14}4[0-9a-f-]{4}[89ab]'),
  ADD CONSTRAINT schedule_change_case_revision CHECK (revision > 0);
ALTER TABLE schedule_change_version
  ADD CONSTRAINT schedule_change_version_uuid CHECK (id::text ~ '^[0-9a-f-]{14}4[0-9a-f-]{4}[89ab]'),
  ADD CONSTRAINT schedule_change_version_revision CHECK (revision > 0),
  ADD CONSTRAINT schedule_change_version_number CHECK (version_number > 0),
  ADD CONSTRAINT schedule_change_version_state CHECK (state IN ('DRAFT','PENDING','RETURNED','REJECTED','WITHDRAWN','APPROVED')),
  ADD CONSTRAINT schedule_change_version_action CHECK (action IN ('ALLOCATE','POSTPONE')),
  ADD CONSTRAINT schedule_change_version_reason CHECK (reason IS NULL OR scheduling_text(reason,2000)),
  ADD CONSTRAINT schedule_change_version_basis CHECK (supporting_basis IS NULL OR scheduling_text(supporting_basis,2000)),
  ADD CONSTRAINT schedule_change_version_decision_reason CHECK (decision_reason IS NULL OR scheduling_text(decision_reason,2000)),
  ADD CONSTRAINT schedule_change_version_submission CHECK (
    (state = 'DRAFT' AND submitted_at IS NULL) OR
    (state <> 'DRAFT' AND submitted_at IS NOT NULL AND reason IS NOT NULL)
  ),
  ADD CONSTRAINT schedule_change_version_decision CHECK (
    (decided_by IS NULL) = (decided_at IS NULL)
    AND (state NOT IN ('APPROVED','RETURNED','REJECTED') OR decided_by IS NOT NULL)
    AND (state NOT IN ('DRAFT','PENDING') OR decided_by IS NULL)
    AND (state NOT IN ('RETURNED','REJECTED') OR decision_reason IS NOT NULL)
  ),
  ADD CONSTRAINT schedule_change_version_basis_snapshot CHECK (
    reviewed_basis_snapshot IS NULL OR jsonb_typeof(reviewed_basis_snapshot) = 'object'
  );
ALTER TABLE schedule_change_item
  ADD CONSTRAINT schedule_change_item_uuid CHECK (id::text ~ '^[0-9a-f-]{14}4[0-9a-f-]{4}[89ab]'),
  ADD CONSTRAINT schedule_change_item_expected_revision CHECK (expected_match_revision > 0);

-- A single partial index excludes DRAFT + PENDING together, not one of each.
-- Intentionally no per-Match pending index: D102 allows competing cases.
CREATE UNIQUE INDEX schedule_change_version_one_active_idx
  ON schedule_change_version(case_id) WHERE state IN ('DRAFT','PENDING');
CREATE TRIGGER schedule_change_version_retain BEFORE UPDATE OR DELETE ON schedule_change_version
  FOR EACH ROW EXECUTE FUNCTION preserve_scheduling_version();
CREATE FUNCTION seed_schedule_change_version_editor() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  INSERT INTO schedule_change_version_editor(version_id,account_id,first_edited_at)
    VALUES(NEW.id,NEW.prepared_by,NEW.created_at);
  RETURN NEW;
END;
$$;
CREATE TRIGGER schedule_change_version_seed_editor AFTER INSERT ON schedule_change_version
  FOR EACH ROW EXECUTE FUNCTION seed_schedule_change_version_editor();
CREATE TRIGGER schedule_change_version_editor_retain BEFORE UPDATE OR DELETE ON schedule_change_version_editor
  FOR EACH ROW EXECUTE FUNCTION preserve_version_editor_history();

CREATE FUNCTION guard_schedule_change_item() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE parent_state TEXT; parent_action TEXT; parent_id UUID;
BEGIN
  IF TG_OP = 'UPDATE' AND (NEW.id,NEW.season_id,NEW.change_version_id,NEW.match_id,NEW.created_at)
    IS DISTINCT FROM (OLD.id,OLD.season_id,OLD.change_version_id,OLD.match_id,OLD.created_at) THEN
    RAISE EXCEPTION 'Proposal item identity is immutable' USING ERRCODE = '23514';
  END IF;
  IF TG_OP = 'DELETE' THEN parent_id := OLD.change_version_id;
  ELSE parent_id := NEW.change_version_id;
  END IF;
  SELECT state,action INTO parent_state,parent_action FROM schedule_change_version WHERE id = parent_id;
  IF parent_state IS NOT NULL AND parent_state <> 'DRAFT' THEN
    RAISE EXCEPTION 'Submitted proposal items are immutable and retained' USING ERRCODE = '23514';
  END IF;
  IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
  IF parent_action = 'POSTPONE' AND (NEW.proposed_at IS NOT NULL OR NEW.proposed_stadium_id IS NOT NULL) THEN
    RAISE EXCEPTION 'Postponement has no proposed replacement allocation' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER schedule_change_item_guard BEFORE INSERT OR UPDATE OR DELETE ON schedule_change_item
  FOR EACH ROW EXECUTE FUNCTION guard_schedule_change_item();

ALTER TABLE schedule_change_decision_evidence
  ADD CONSTRAINT schedule_change_evidence_uuid CHECK (id::text ~ '^[0-9a-f-]{14}4[0-9a-f-]{4}[89ab]'),
  ADD CONSTRAINT schedule_change_evidence_summary CHECK (scheduling_text(summary,2000)),
  ADD CONSTRAINT schedule_change_evidence_reference CHECK (reference IS NULL OR scheduling_text(reference,500));
CREATE FUNCTION guard_schedule_change_evidence() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE parent_state TEXT; decider UUID;
BEGIN
  SELECT state,decided_by INTO parent_state,decider FROM schedule_change_version WHERE id = NEW.version_id;
  IF parent_state IS NOT NULL AND (parent_state <> 'APPROVED' OR decider IS DISTINCT FROM NEW.approver_id) THEN
    RAISE EXCEPTION 'Evidence belongs to the successful decision and its approver' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER schedule_change_evidence_decision BEFORE INSERT ON schedule_change_decision_evidence
  FOR EACH ROW EXECUTE FUNCTION guard_schedule_change_evidence();
CREATE TRIGGER schedule_change_evidence_retain BEFORE UPDATE OR DELETE ON schedule_change_decision_evidence
  FOR EACH ROW EXECUTE FUNCTION retain_scheduling_history();

COMMIT;

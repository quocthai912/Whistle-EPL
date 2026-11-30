BEGIN;

-- CreateTable
CREATE TABLE "schedule_case" (
    "id" UUID NOT NULL,
    "season_id" UUID NOT NULL,
    "current_draft_version_id" UUID,
    "current_approved_version_id" UUID,
    "revision" BIGINT NOT NULL DEFAULT 1,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "schedule_case_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "schedule_version" (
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
    "replacement_reason" TEXT,
    "regulation_version_id" UUID,
    "algorithm_version" TEXT,
    "input_order_snapshot" JSONB,
    "official_snapshot" JSONB,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "schedule_version_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "schedule_version_participation_basis" (
    "id" UUID NOT NULL,
    "season_id" UUID NOT NULL,
    "schedule_version_id" UUID NOT NULL,
    "club_id" UUID NOT NULL,
    "club_application_id" UUID NOT NULL,
    "approved_application_version_id" UUID NOT NULL,
    "home_stadium_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "schedule_version_participation_basis_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "schedule_draft_item" (
    "id" UUID NOT NULL,
    "season_id" UUID NOT NULL,
    "schedule_version_id" UUID NOT NULL,
    "round_number" INTEGER NOT NULL,
    "home_club_id" UUID NOT NULL,
    "away_club_id" UUID NOT NULL,
    "scheduled_at" TIMESTAMPTZ(6),
    "stadium_id" UUID,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "schedule_draft_item_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "schedule_version_editor" (
    "version_id" UUID NOT NULL,
    "account_id" UUID NOT NULL,
    "first_edited_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "schedule_version_editor_pkey" PRIMARY KEY ("version_id","account_id")
);

-- CreateTable
CREATE TABLE "round" (
    "id" UUID NOT NULL,
    "season_id" UUID NOT NULL,
    "number" INTEGER NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "round_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "schedule_case_season_id_key" ON "schedule_case"("season_id");

-- CreateIndex
CREATE UNIQUE INDEX "schedule_case_season_id_id_key" ON "schedule_case"("season_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "schedule_case_id_current_draft_version_id_key" ON "schedule_case"("id", "current_draft_version_id");

-- CreateIndex
CREATE UNIQUE INDEX "schedule_case_id_current_approved_version_id_key" ON "schedule_case"("id", "current_approved_version_id");

-- CreateIndex
CREATE INDEX "schedule_version_season_id_state_idx" ON "schedule_version"("season_id", "state");

-- CreateIndex
CREATE INDEX "schedule_version_prepared_by_idx" ON "schedule_version"("prepared_by");

-- CreateIndex
CREATE INDEX "schedule_version_decided_by_idx" ON "schedule_version"("decided_by");

-- CreateIndex
CREATE INDEX "schedule_version_regulation_version_id_idx" ON "schedule_version"("regulation_version_id");

-- CreateIndex
CREATE INDEX "schedule_version_case_id_predecessor_version_id_idx" ON "schedule_version"("case_id", "predecessor_version_id");

-- CreateIndex
CREATE UNIQUE INDEX "schedule_version_case_id_version_number_key" ON "schedule_version"("case_id", "version_number");

-- CreateIndex
CREATE UNIQUE INDEX "schedule_version_case_id_id_key" ON "schedule_version"("case_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "schedule_version_season_id_id_key" ON "schedule_version"("season_id", "id");

-- CreateIndex
CREATE INDEX "schedule_version_participation_basis_club_id_idx" ON "schedule_version_participation_basis"("club_id");

-- CreateIndex
CREATE INDEX "schedule_version_participation_basis_season_id_club_id_club_idx" ON "schedule_version_participation_basis"("season_id", "club_id", "club_application_id");

-- CreateIndex
CREATE INDEX "schedule_version_participation_basis_approved_application_v_idx" ON "schedule_version_participation_basis"("approved_application_version_id");

-- CreateIndex
CREATE INDEX "schedule_version_participation_basis_home_stadium_id_idx" ON "schedule_version_participation_basis"("home_stadium_id");

-- CreateIndex
CREATE UNIQUE INDEX "schedule_version_participation_basis_schedule_version_id_cl_key" ON "schedule_version_participation_basis"("schedule_version_id", "club_id");

-- CreateIndex
CREATE INDEX "schedule_draft_item_schedule_version_id_round_number_idx" ON "schedule_draft_item"("schedule_version_id", "round_number");

-- CreateIndex
CREATE INDEX "schedule_draft_item_schedule_version_id_away_club_id_idx" ON "schedule_draft_item"("schedule_version_id", "away_club_id");

-- CreateIndex
CREATE INDEX "schedule_draft_item_stadium_id_idx" ON "schedule_draft_item"("stadium_id");

-- CreateIndex
CREATE UNIQUE INDEX "schedule_draft_item_schedule_version_id_home_club_id_away_c_key" ON "schedule_draft_item"("schedule_version_id", "home_club_id", "away_club_id");

-- CreateIndex
CREATE UNIQUE INDEX "schedule_draft_item_season_id_id_key" ON "schedule_draft_item"("season_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "schedule_draft_item_schedule_version_id_id_key" ON "schedule_draft_item"("schedule_version_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "schedule_draft_item_pairing_key" ON "schedule_draft_item"("season_id", "home_club_id", "away_club_id", "id");

-- CreateIndex
CREATE INDEX "schedule_version_editor_account_id_idx" ON "schedule_version_editor"("account_id");

-- CreateIndex
CREATE UNIQUE INDEX "round_season_id_number_key" ON "round"("season_id", "number");

-- CreateIndex
CREATE UNIQUE INDEX "round_season_id_id_key" ON "round"("season_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "club_application_season_id_club_id_id_key" ON "club_application"("season_id", "club_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "club_application_version_season_id_case_id_id_home_stadium__key" ON "club_application_version"("season_id", "case_id", "id", "home_stadium_id");

-- AddForeignKey
ALTER TABLE "schedule_case" ADD CONSTRAINT "schedule_case_season_id_fkey" FOREIGN KEY ("season_id") REFERENCES "season"("id") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "schedule_case" ADD CONSTRAINT "schedule_case_id_current_draft_version_id_fkey" FOREIGN KEY ("id", "current_draft_version_id") REFERENCES "schedule_version"("case_id", "id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "schedule_case" ADD CONSTRAINT "schedule_case_id_current_approved_version_id_fkey" FOREIGN KEY ("id", "current_approved_version_id") REFERENCES "schedule_version"("case_id", "id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "schedule_version" ADD CONSTRAINT "schedule_version_season_id_case_id_fkey" FOREIGN KEY ("season_id", "case_id") REFERENCES "schedule_case"("season_id", "id") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "schedule_version" ADD CONSTRAINT "schedule_version_prepared_by_fkey" FOREIGN KEY ("prepared_by") REFERENCES "account"("id") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "schedule_version" ADD CONSTRAINT "schedule_version_case_id_predecessor_version_id_fkey" FOREIGN KEY ("case_id", "predecessor_version_id") REFERENCES "schedule_version"("case_id", "id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "schedule_version" ADD CONSTRAINT "schedule_version_decided_by_fkey" FOREIGN KEY ("decided_by") REFERENCES "account"("id") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "schedule_version" ADD CONSTRAINT "schedule_version_season_id_regulation_version_id_fkey" FOREIGN KEY ("season_id", "regulation_version_id") REFERENCES "regulation_version"("season_id", "id") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "schedule_version_participation_basis" ADD CONSTRAINT "schedule_version_participation_basis_season_id_schedule_ve_fkey" FOREIGN KEY ("season_id", "schedule_version_id") REFERENCES "schedule_version"("season_id", "id") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "schedule_version_participation_basis" ADD CONSTRAINT "schedule_version_participation_basis_club_id_fkey" FOREIGN KEY ("club_id") REFERENCES "club"("id") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "schedule_version_participation_basis" ADD CONSTRAINT "schedule_version_participation_basis_season_id_club_id_clu_fkey" FOREIGN KEY ("season_id", "club_id", "club_application_id") REFERENCES "club_application"("season_id", "club_id", "id") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "schedule_version_participation_basis" ADD CONSTRAINT "schedule_basis_application_version_fkey" FOREIGN KEY ("season_id", "club_application_id", "approved_application_version_id", "home_stadium_id") REFERENCES "club_application_version"("season_id", "case_id", "id", "home_stadium_id") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "schedule_version_participation_basis" ADD CONSTRAINT "schedule_version_participation_basis_home_stadium_id_fkey" FOREIGN KEY ("home_stadium_id") REFERENCES "stadium"("id") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "schedule_draft_item" ADD CONSTRAINT "schedule_draft_item_season_id_schedule_version_id_fkey" FOREIGN KEY ("season_id", "schedule_version_id") REFERENCES "schedule_version"("season_id", "id") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "schedule_draft_item" ADD CONSTRAINT "schedule_draft_item_schedule_version_id_home_club_id_fkey" FOREIGN KEY ("schedule_version_id", "home_club_id") REFERENCES "schedule_version_participation_basis"("schedule_version_id", "club_id") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "schedule_draft_item" ADD CONSTRAINT "schedule_draft_item_schedule_version_id_away_club_id_fkey" FOREIGN KEY ("schedule_version_id", "away_club_id") REFERENCES "schedule_version_participation_basis"("schedule_version_id", "club_id") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "schedule_draft_item" ADD CONSTRAINT "schedule_draft_item_stadium_id_fkey" FOREIGN KEY ("stadium_id") REFERENCES "stadium"("id") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "schedule_version_editor" ADD CONSTRAINT "schedule_version_editor_version_id_fkey" FOREIGN KEY ("version_id") REFERENCES "schedule_version"("id") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "schedule_version_editor" ADD CONSTRAINT "schedule_version_editor_account_id_fkey" FOREIGN KEY ("account_id") REFERENCES "account"("id") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "round" ADD CONSTRAINT "round_season_id_fkey" FOREIGN KEY ("season_id") REFERENCES "season"("id") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- D092: PostgreSQL char_length counts Unicode characters, including astral characters.
CREATE FUNCTION scheduling_text(value TEXT, maximum_length INTEGER)
RETURNS BOOLEAN LANGUAGE SQL IMMUTABLE STRICT AS $$
  SELECT char_length(value) BETWEEN 1 AND maximum_length
     AND char_length(btrim(regexp_replace(value, '\s+', ' ', 'g'))) > 0
     AND value = normalize(btrim(value), NFC)
$$;

CREATE FUNCTION scheduling_uuid(value TEXT) RETURNS BOOLEAN LANGUAGE SQL IMMUTABLE STRICT AS $$
  SELECT value ~ '^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$'
$$;

-- Descriptor schema v1 is selective: no contacts, personnel or evidence payloads.
CREATE FUNCTION scheduling_descriptor(value JSONB, kind TEXT)
RETURNS BOOLEAN LANGUAGE plpgsql IMMUTABLE STRICT AS $$
DECLARE detail_key TEXT;
BEGIN
  IF jsonb_typeof(value) IS DISTINCT FROM 'object' OR kind NOT IN ('CLUB','STADIUM') THEN RETURN FALSE; END IF;
  detail_key := CASE kind WHEN 'CLUB' THEN 'abbreviation' ELSE 'code' END;
  RETURN (
    value - ARRAY['id','name',detail_key] = '{}'::jsonb
    AND jsonb_typeof(value->'id') = 'string' AND scheduling_uuid(value->>'id')
    AND jsonb_typeof(value->'name') = 'string' AND scheduling_text(value->>'name',200)
    AND value->>'name' = btrim(regexp_replace(value->>'name','\s+',' ','g'))
    AND jsonb_typeof(value->detail_key) = 'string'
    AND CASE kind WHEN 'CLUB' THEN
      scheduling_text(value->>detail_key,20)
      AND value->>detail_key = btrim(regexp_replace(value->>detail_key,'\s+',' ','g'))
    ELSE value->>detail_key ~ '^[A-Z0-9][A-Z0-9_-]{0,31}$' END
  ) IS TRUE;
END;
$$;

CREATE FUNCTION scheduling_initial_snapshot(value JSONB)
RETURNS BOOLEAN LANGUAGE plpgsql IMMUTABLE STRICT AS $$
DECLARE entry JSONB;
BEGIN
  IF jsonb_typeof(value) IS DISTINCT FROM 'object'
    OR jsonb_typeof(value->'source') IS DISTINCT FROM 'object'
    OR jsonb_typeof(value->'participationBasis') IS DISTINCT FROM 'array'
    OR jsonb_typeof(value->'stadiums') IS DISTINCT FROM 'array' THEN RETURN FALSE; END IF;
  IF (value - ARRAY['schemaVersion','source','participationBasis','stadiums'] = '{}'::jsonb
    AND value->'schemaVersion' = '1'::jsonb
    AND (value->'source') - ARRAY['scheduleVersionId','regulationVersionId'] = '{}'::jsonb
    AND scheduling_uuid(value#>>'{source,scheduleVersionId}')
    AND scheduling_uuid(value#>>'{source,regulationVersionId}')
    AND jsonb_array_length(value->'participationBasis') > 0
    AND jsonb_array_length(value->'stadiums') > 0) IS NOT TRUE THEN RETURN FALSE; END IF;
  FOR entry IN SELECT * FROM jsonb_array_elements(value->'participationBasis') LOOP
    IF jsonb_typeof(entry) IS DISTINCT FROM 'object' THEN RETURN FALSE; END IF;
    IF (entry - ARRAY['club','clubApplicationId','approvedApplicationVersionId','homeStadiumId'] = '{}'::jsonb
      AND scheduling_descriptor(entry->'club','CLUB')
      AND scheduling_uuid(entry->>'clubApplicationId')
      AND scheduling_uuid(entry->>'approvedApplicationVersionId')
      AND scheduling_uuid(entry->>'homeStadiumId')) IS NOT TRUE THEN RETURN FALSE; END IF;
  END LOOP;
  FOR entry IN SELECT * FROM jsonb_array_elements(value->'stadiums') LOOP
    IF scheduling_descriptor(entry,'STADIUM') IS NOT TRUE THEN RETURN FALSE; END IF;
  END LOOP;
  RETURN TRUE;
END;
$$;

ALTER TABLE schedule_case
  ADD CONSTRAINT schedule_case_uuid CHECK (id::text ~ '^[0-9a-f-]{14}4[0-9a-f-]{4}[89ab]'),
  ADD CONSTRAINT schedule_case_revision CHECK (revision > 0);
ALTER TABLE schedule_version
  ADD CONSTRAINT schedule_version_uuid CHECK (id::text ~ '^[0-9a-f-]{14}4[0-9a-f-]{4}[89ab]'),
  ADD CONSTRAINT schedule_version_revision CHECK (revision > 0),
  ADD CONSTRAINT schedule_version_number CHECK (version_number > 0),
  ADD CONSTRAINT schedule_version_state CHECK (state IN ('DRAFT','PENDING','RETURNED','REJECTED','WITHDRAWN','REPLACED','APPROVED')),
  ADD CONSTRAINT schedule_version_decision_reason CHECK (decision_reason IS NULL OR scheduling_text(decision_reason,2000)),
  ADD CONSTRAINT schedule_version_replacement_reason CHECK (replacement_reason IS NULL OR scheduling_text(replacement_reason,2000)),
  ADD CONSTRAINT schedule_version_algorithm CHECK (algorithm_version IS NULL OR algorithm_version = 'CIRCLE_V1'),
  ADD CONSTRAINT schedule_version_input_order CHECK (input_order_snapshot IS NULL OR jsonb_typeof(input_order_snapshot) = 'array');
ALTER TABLE schedule_version_participation_basis
  ADD CONSTRAINT schedule_basis_uuid CHECK (id::text ~ '^[0-9a-f-]{14}4[0-9a-f-]{4}[89ab]');
ALTER TABLE schedule_draft_item
  ADD CONSTRAINT schedule_draft_item_uuid CHECK (id::text ~ '^[0-9a-f-]{14}4[0-9a-f-]{4}[89ab]'),
  ADD CONSTRAINT schedule_draft_item_pair CHECK (home_club_id <> away_club_id),
  ADD CONSTRAINT schedule_draft_item_round CHECK (round_number BETWEEN 1 AND 38);
ALTER TABLE round
  ADD CONSTRAINT round_uuid CHECK (id::text ~ '^[0-9a-f-]{14}4[0-9a-f-]{4}[89ab]'),
  ADD CONSTRAINT round_number CHECK (number BETWEEN 1 AND 38);

CREATE UNIQUE INDEX schedule_version_one_active_idx
  ON schedule_version(case_id) WHERE state IN ('DRAFT','PENDING');

-- The same envelope/history rule is used by both independently approved families.
CREATE FUNCTION preserve_scheduling_version() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'Scheduling version history is retained' USING ERRCODE = '23514';
  END IF;
  IF (NEW.id,NEW.season_id,NEW.case_id,NEW.version_number,NEW.prepared_by,NEW.predecessor_version_id,NEW.created_at,to_jsonb(NEW)->'action')
     IS DISTINCT FROM
     (OLD.id,OLD.season_id,OLD.case_id,OLD.version_number,OLD.prepared_by,OLD.predecessor_version_id,OLD.created_at,to_jsonb(OLD)->'action') THEN
    RAISE EXCEPTION 'Scheduling identity and lineage are immutable' USING ERRCODE = '23514';
  END IF;
  IF OLD.state NOT IN ('DRAFT','PENDING') AND NEW IS DISTINCT FROM OLD THEN
    RAISE EXCEPTION 'Terminal scheduling history is immutable' USING ERRCODE = '23514';
  END IF;
  IF OLD.state = 'PENDING' THEN
    IF NEW.state NOT IN ('PENDING','WITHDRAWN','RETURNED','REJECTED','APPROVED') OR
       (to_jsonb(NEW) - ARRAY['state','revision','decided_at','decided_by','decision_reason','official_snapshot'])
       IS DISTINCT FROM
       (to_jsonb(OLD) - ARRAY['state','revision','decided_at','decided_by','decision_reason','official_snapshot']) THEN
      RAISE EXCEPTION 'Submitted scheduling content is immutable' USING ERRCODE = '23514';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER schedule_version_retain
  BEFORE UPDATE OR DELETE ON schedule_version
  FOR EACH ROW EXECUTE FUNCTION preserve_scheduling_version();

CREATE FUNCTION seed_schedule_version_editor() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  INSERT INTO schedule_version_editor(version_id,account_id,first_edited_at)
    VALUES(NEW.id,NEW.prepared_by,NEW.created_at);
  RETURN NEW;
END;
$$;
CREATE TRIGGER schedule_version_seed_editor AFTER INSERT ON schedule_version
  FOR EACH ROW EXECUTE FUNCTION seed_schedule_version_editor();
CREATE TRIGGER schedule_version_editor_retain BEFORE UPDATE OR DELETE ON schedule_version_editor
  FOR EACH ROW EXECUTE FUNCTION preserve_version_editor_history();

CREATE FUNCTION guard_schedule_draft_item() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE parent_state TEXT;
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'Generated fixture history is retained' USING ERRCODE = '23514';
  END IF;
  IF TG_OP = 'UPDATE' AND
     (to_jsonb(NEW) - ARRAY['scheduled_at','stadium_id']) IS DISTINCT FROM
     (to_jsonb(OLD) - ARRAY['scheduled_at','stadium_id']) THEN
    RAISE EXCEPTION 'Generated fixture structure is immutable' USING ERRCODE = '23514';
  END IF;
  SELECT state INTO parent_state FROM schedule_version WHERE id = NEW.schedule_version_id;
  IF parent_state IS NOT NULL AND parent_state <> 'DRAFT' THEN
    RAISE EXCEPTION 'Submitted allocations are immutable' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER schedule_draft_item_guard BEFORE INSERT OR UPDATE OR DELETE ON schedule_draft_item
  FOR EACH ROW EXECUTE FUNCTION guard_schedule_draft_item();

CREATE FUNCTION guard_schedule_participation_basis() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE parent_state TEXT;
BEGIN
  IF TG_OP <> 'INSERT' THEN
    RAISE EXCEPTION 'Generated participation basis is retained unchanged' USING ERRCODE = '23514';
  END IF;
  SELECT state INTO parent_state FROM schedule_version WHERE id = NEW.schedule_version_id;
  IF parent_state IS NOT NULL AND parent_state <> 'DRAFT' THEN
    RAISE EXCEPTION 'Submitted participation basis is immutable' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER schedule_participation_basis_guard BEFORE INSERT OR UPDATE OR DELETE ON schedule_version_participation_basis
  FOR EACH ROW EXECUTE FUNCTION guard_schedule_participation_basis();

ALTER TABLE schedule_version
  ADD CONSTRAINT schedule_version_submission CHECK (
    (state IN ('DRAFT','REPLACED') AND submitted_at IS NULL) OR
    (state NOT IN ('DRAFT','REPLACED') AND submitted_at IS NOT NULL)
  ),
  ADD CONSTRAINT schedule_version_decision CHECK (
    (decided_by IS NULL) = (decided_at IS NULL)
    AND (state NOT IN ('APPROVED','RETURNED','REJECTED') OR decided_by IS NOT NULL)
    AND (state NOT IN ('DRAFT','PENDING','REPLACED') OR decided_by IS NULL)
    AND (state NOT IN ('RETURNED','REJECTED') OR decision_reason IS NOT NULL)
  ),
  ADD CONSTRAINT schedule_version_snapshot CHECK (
    (state = 'APPROVED' AND official_snapshot IS NOT NULL AND regulation_version_id IS NOT NULL AND
      (scheduling_initial_snapshot(official_snapshot)
      AND official_snapshot#>>'{source,scheduleVersionId}' = id::text
      AND official_snapshot#>>'{source,regulationVersionId}' = regulation_version_id::text) IS TRUE)
    OR (state <> 'APPROVED' AND official_snapshot IS NULL)
  );

COMMIT;

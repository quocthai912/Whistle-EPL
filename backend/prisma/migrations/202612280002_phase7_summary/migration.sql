BEGIN;

-- Pure validators for strict BM5.3 snapshot structure (unqualified so custom search_path works).
CREATE FUNCTION is_valid_uuid4_text(val text) RETURNS boolean LANGUAGE sql IMMUTABLE AS $$
  SELECT val IS NOT NULL
    AND val ~* '^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$';
$$;

CREATE FUNCTION has_exact_jsonb_keys(obj jsonb, expected text[]) RETURNS boolean LANGUAGE sql IMMUTABLE AS $$
  SELECT jsonb_typeof(obj) = 'object'
    AND (SELECT count(*) FROM jsonb_object_keys(obj)) = cardinality(expected)
    AND obj ?& expected;
$$;

CREATE FUNCTION is_nonneg_jsonb_int(val jsonb) RETURNS boolean LANGUAGE sql IMMUTABLE AS $$
  SELECT jsonb_typeof(val) = 'number'
    AND (val #>> '{}') ~ '^(0|[1-9][0-9]*)$';
$$;

CREATE FUNCTION is_sorted_unique_uuid4_array(arr jsonb) RETURNS boolean LANGUAGE plpgsql IMMUTABLE AS $$
DECLARE
  elem jsonb;
  prev text := NULL;
  cur text;
BEGIN
  IF arr IS NULL OR jsonb_typeof(arr) <> 'array' THEN
    RETURN false;
  END IF;
  FOR elem IN SELECT value FROM jsonb_array_elements(arr) LOOP
    IF jsonb_typeof(elem) <> 'string' OR NOT is_valid_uuid4_text(elem #>> '{}') THEN
      RETURN false;
    END IF;
    cur := lower(elem #>> '{}');
    IF prev IS NOT NULL AND (prev COLLATE "C") >= (cur COLLATE "C") THEN
      RETURN false;
    END IF;
    prev := cur;
  END LOOP;
  RETURN true;
END;
$$;

CREATE FUNCTION is_valid_summary_award(award jsonb) RETURNS boolean LANGUAGE plpgsql IMMUTABLE AS $$
DECLARE
  recipients jsonb;
  recipient jsonb;
  contexts jsonb;
  ctx jsonb;
  prev_player text := NULL;
  cur_player text;
  prev_club text;
  prev_name text;
  cur_club text;
  cur_name text;
BEGIN
  IF NOT has_exact_jsonb_keys(award, ARRAY['value', 'recipients', 'absenceLabel']) THEN
    RETURN false;
  END IF;
  recipients := award->'recipients';
  IF jsonb_typeof(recipients) <> 'array' THEN
    RETURN false;
  END IF;
  IF jsonb_typeof(award->'value') = 'null' THEN
    RETURN jsonb_array_length(recipients) = 0
      AND jsonb_typeof(award->'absenceLabel') = 'string'
      AND (award->>'absenceLabel') = 'Không có';
  END IF;
  IF NOT is_nonneg_jsonb_int(award->'value') OR (award->>'value')::numeric <= 0 THEN
    RETURN false;
  END IF;
  IF jsonb_typeof(award->'absenceLabel') <> 'null' OR jsonb_array_length(recipients) = 0 THEN
    RETURN false;
  END IF;
  FOR recipient IN SELECT value FROM jsonb_array_elements(recipients) LOOP
    IF NOT has_exact_jsonb_keys(recipient, ARRAY['playerId', 'contexts']) THEN
      RETURN false;
    END IF;
    IF jsonb_typeof(recipient->'playerId') <> 'string'
      OR NOT is_valid_uuid4_text(recipient->>'playerId') THEN
      RETURN false;
    END IF;
    cur_player := lower(recipient->>'playerId');
    IF prev_player IS NOT NULL AND (prev_player COLLATE "C") >= (cur_player COLLATE "C") THEN
      RETURN false;
    END IF;
    prev_player := cur_player;
    contexts := recipient->'contexts';
    IF jsonb_typeof(contexts) <> 'array' OR jsonb_array_length(contexts) = 0 THEN
      RETURN false;
    END IF;
    prev_club := NULL;
    prev_name := NULL;
    FOR ctx IN SELECT value FROM jsonb_array_elements(contexts) LOOP
      IF NOT has_exact_jsonb_keys(ctx, ARRAY['name', 'club']) THEN
        RETURN false;
      END IF;
      IF jsonb_typeof(ctx->'name') <> 'string'
        OR btrim(ctx->>'name') = ''
        OR jsonb_typeof(ctx->'club') <> 'string'
        OR btrim(ctx->>'club') = '' THEN
        RETURN false;
      END IF;
      cur_club := ctx->>'club';
      cur_name := ctx->>'name';
      IF prev_club IS NOT NULL AND (
        (prev_club COLLATE "C") > (cur_club COLLATE "C")
        OR (prev_club = cur_club AND (prev_name COLLATE "C") >= (cur_name COLLATE "C"))
      ) THEN
        RETURN false;
      END IF;
      prev_club := cur_club;
      prev_name := cur_name;
    END LOOP;
  END LOOP;
  RETURN true;
END;
$$;

CREATE FUNCTION is_valid_summary_snapshot(snap jsonb) RETURNS boolean LANGUAGE plpgsql IMMUTABLE AS $$
DECLARE
  basis jsonb;
  content jsonb;
  podium jsonb;
  slot jsonb;
  club jsonb;
  relegated jsonb;
  rrow jsonb;
  expected_labels text[] := ARRAY['Vô địch', 'Á quân', 'Hạng ba'];
  idx integer;
  seen_podium text[] := ARRAY[]::text[];
  seen_relegated text[] := ARRAY[]::text[];
  cid text;
BEGIN
  IF snap IS NULL OR NOT has_exact_jsonb_keys(snap, ARRAY['basis', 'content']) THEN
    RETURN false;
  END IF;
  basis := snap->'basis';
  content := snap->'content';
  IF NOT has_exact_jsonb_keys(basis, ARRAY['regulationVersionId', 'officialReportVersionIds', 'rankingResolutionVersionIds'])
    OR jsonb_typeof(basis->'regulationVersionId') <> 'string'
    OR NOT is_valid_uuid4_text(basis->>'regulationVersionId')
    OR NOT is_sorted_unique_uuid4_array(basis->'officialReportVersionIds')
    OR NOT is_sorted_unique_uuid4_array(basis->'rankingResolutionVersionIds') THEN
    RETURN false;
  END IF;
  IF NOT has_exact_jsonb_keys(content, ARRAY['schemaVersion', 'seasonName', 'podium', 'relegated', 'relegatedAbsence', 'topScorer', 'goldenGlove', 'totalCompetitionGoals'])
    OR NOT is_nonneg_jsonb_int(content->'schemaVersion')
    OR (content->>'schemaVersion')::numeric <> 1
    OR jsonb_typeof(content->'seasonName') <> 'string'
    OR btrim(content->>'seasonName') = ''
    OR NOT is_nonneg_jsonb_int(content->'totalCompetitionGoals')
    OR jsonb_typeof(content->'podium') <> 'array'
    OR jsonb_array_length(content->'podium') <> 3
    OR jsonb_typeof(content->'relegated') <> 'array'
    OR NOT is_valid_summary_award(content->'topScorer')
    OR NOT is_valid_summary_award(content->'goldenGlove') THEN
    RETURN false;
  END IF;

  podium := content->'podium';
  FOR idx IN 1..3 LOOP
    slot := podium->(idx - 1);
    IF NOT has_exact_jsonb_keys(slot, ARRAY['position', 'label', 'clubs', 'absenceLabel'])
      OR NOT is_nonneg_jsonb_int(slot->'position')
      OR (slot->>'position')::numeric <> idx
      OR jsonb_typeof(slot->'label') <> 'string'
      OR (slot->>'label') <> expected_labels[idx]
      OR jsonb_typeof(slot->'clubs') <> 'array' THEN
      RETURN false;
    END IF;
    FOR club IN SELECT value FROM jsonb_array_elements(slot->'clubs') LOOP
      IF NOT has_exact_jsonb_keys(club, ARRAY['clubId', 'name'])
        OR jsonb_typeof(club->'clubId') <> 'string'
        OR NOT is_valid_uuid4_text(club->>'clubId')
        OR jsonb_typeof(club->'name') <> 'string'
        OR btrim(club->>'name') = '' THEN
        RETURN false;
      END IF;
      cid := lower(club->>'clubId');
      IF cid = ANY(seen_podium) THEN
        RETURN false;
      END IF;
      seen_podium := array_append(seen_podium, cid);
    END LOOP;
    IF jsonb_array_length(slot->'clubs') = 0 THEN
      IF jsonb_typeof(slot->'absenceLabel') <> 'string' OR (slot->>'absenceLabel') <> 'Không có' THEN
        RETURN false;
      END IF;
    ELSE
      IF jsonb_typeof(slot->'absenceLabel') <> 'null' THEN
        RETURN false;
      END IF;
    END IF;
  END LOOP;

  relegated := content->'relegated';
  IF jsonb_array_length(relegated) = 0 THEN
    IF jsonb_typeof(content->'relegatedAbsence') <> 'string'
      OR (content->>'relegatedAbsence') <> 'Không có' THEN
      RETURN false;
    END IF;
  ELSE
    IF jsonb_typeof(content->'relegatedAbsence') <> 'null' THEN
      RETURN false;
    END IF;
    idx := 1;
    FOR rrow IN SELECT value FROM jsonb_array_elements(relegated) LOOP
      IF NOT has_exact_jsonb_keys(rrow, ARRAY['no', 'rank', 'clubId', 'name'])
        OR NOT is_nonneg_jsonb_int(rrow->'no')
        OR (rrow->>'no')::numeric <> idx
        OR NOT is_nonneg_jsonb_int(rrow->'rank')
        OR (rrow->>'rank')::numeric < 1
        OR jsonb_typeof(rrow->'clubId') <> 'string'
        OR NOT is_valid_uuid4_text(rrow->>'clubId')
        OR jsonb_typeof(rrow->'name') <> 'string'
        OR btrim(rrow->>'name') = '' THEN
        RETURN false;
      END IF;
      cid := lower(rrow->>'clubId');
      IF cid = ANY(seen_relegated) THEN
        RETURN false;
      END IF;
      seen_relegated := array_append(seen_relegated, cid);
      idx := idx + 1;
    END LOOP;
  END IF;
  RETURN true;
END;
$$;

-- Bind validator functions to their installed schema so pg_restore's empty search_path resolves nested helpers.
DO $$
DECLARE
  fn text;
BEGIN
  FOREACH fn IN ARRAY ARRAY[
    'is_valid_uuid4_text(text)',
    'has_exact_jsonb_keys(jsonb, text[])',
    'is_nonneg_jsonb_int(jsonb)',
    'is_sorted_unique_uuid4_array(jsonb)',
    'is_valid_summary_award(jsonb)',
    'is_valid_summary_snapshot(jsonb)'
  ] LOOP
    EXECUTE format('ALTER FUNCTION %I.%s SET search_path = %I, pg_catalog', current_schema(), fn, current_schema());
  END LOOP;
END;
$$;

-- Preflight: halt with a scoped diagnostic before altering existing summary history.
-- Historical nullable rows (report_date, basis_statistics_revision, source_snapshot) are preserved.
DO $$
DECLARE
  offenders text;
BEGIN
  SELECT string_agg(case_id::text, ', ' ORDER BY case_id) INTO offenders
  FROM (
    SELECT case_id FROM season_summary_version
    WHERE state IN ('DRAFT', 'SUBMITTED')
    GROUP BY case_id HAVING count(*) > 1
  ) dup;
  IF offenders IS NOT NULL THEN
    RAISE EXCEPTION 'Preflight failed: duplicate active season_summary_version for cases: %', offenders
      USING ERRCODE = '23514';
  END IF;

  SELECT string_agg(c.id::text, ', ' ORDER BY c.id) INTO offenders
  FROM season_summary_case c
  WHERE c.current_confirmed_version_id IS NOT NULL
    AND NOT EXISTS (
      SELECT 1 FROM season_summary_version v
      WHERE v.id = c.current_confirmed_version_id
        AND v.case_id = c.id
        AND v.season_id = c.season_id
        AND v.state = 'CONFIRMED'
    );
  IF offenders IS NOT NULL THEN
    RAISE EXCEPTION 'Preflight failed: orphan current_confirmed_version_id on cases: %', offenders
      USING ERRCODE = '23514';
  END IF;

  SELECT string_agg(v.id::text, ', ' ORDER BY v.id) INTO offenders
  FROM season_summary_version v
  WHERE (v.version_number = 1 AND v.predecessor_version_id IS NOT NULL)
     OR (v.version_number > 1 AND (
          v.predecessor_version_id IS NULL
          OR NOT EXISTS (
            SELECT 1 FROM season_summary_version p
            WHERE p.id = v.predecessor_version_id
              AND p.case_id = v.case_id
              AND p.season_id = v.season_id
              AND p.version_number = v.version_number - 1
              AND p.state IN ('CONFIRMED', 'RETURNED', 'WITHDRAWN')
          )
        ));
  IF offenders IS NOT NULL THEN
    RAISE EXCEPTION 'Preflight failed: invalid predecessor link on versions: %', offenders
      USING ERRCODE = '23514';
  END IF;

  SELECT string_agg(v.id::text, ', ' ORDER BY v.id) INTO offenders
  FROM season_summary_version v
  WHERE NOT EXISTS (
    SELECT 1 FROM season_summary_version_editor e
    WHERE e.version_id = v.id AND e.account_id = v.prepared_by
  );
  IF offenders IS NOT NULL THEN
    RAISE EXCEPTION 'Preflight failed: missing preparer editor row on versions: %', offenders
      USING ERRCODE = '23514';
  END IF;

  SELECT string_agg(v.id::text, ', ' ORDER BY v.id) INTO offenders
  FROM season_summary_version v
  WHERE v.state IN ('CONFIRMED', 'RETURNED')
    AND (
      v.decided_by IS NULL
      OR v.decided_at IS NULL
      OR v.decided_by = v.prepared_by
      OR EXISTS (
        SELECT 1 FROM season_summary_version_editor e
        WHERE e.version_id = v.id AND e.account_id = v.decided_by
      )
    );
  IF offenders IS NOT NULL THEN
    RAISE EXCEPTION 'Preflight failed: invalid decision actor on versions: %', offenders
      USING ERRCODE = '23514';
  END IF;

  SELECT string_agg(v.id::text, ', ' ORDER BY v.id) INTO offenders
  FROM season_summary_version v
  WHERE (v.state = 'SUBMITTED' AND v.submitted_at IS NULL)
     OR (v.state = 'CONFIRMED' AND (v.submitted_at IS NULL OR v.decided_at IS NULL OR v.decided_by IS NULL))
     OR (v.state IN ('RETURNED', 'WITHDRAWN') AND (v.decided_at IS NULL OR v.decided_by IS NULL));
  IF offenders IS NOT NULL THEN
    RAISE EXCEPTION 'Preflight failed: missing state timestamps or actors on versions: %', offenders
      USING ERRCODE = '23514';
  END IF;

  SELECT string_agg(v.id::text, ', ' ORDER BY v.id) INTO offenders
  FROM season_summary_version v
  WHERE v.basis_statistics_revision IS NOT NULL AND v.basis_statistics_revision < 0;
  IF offenders IS NOT NULL THEN
    RAISE EXCEPTION 'Preflight failed: negative basis_statistics_revision on versions: %', offenders
      USING ERRCODE = '23514';
  END IF;

  SELECT string_agg(v.id::text, ', ' ORDER BY v.id) INTO offenders
  FROM season_summary_version v
  WHERE v.source_snapshot IS NOT NULL AND NOT is_valid_summary_snapshot(v.source_snapshot);
  IF offenders IS NOT NULL THEN
    RAISE EXCEPTION 'Preflight failed: malformed source_snapshot on versions: %', offenders
      USING ERRCODE = '23514';
  END IF;

  SELECT string_agg(v.id::text, ', ' ORDER BY v.id) INTO offenders
  FROM season_summary_version v
  WHERE v.source_snapshot IS NOT NULL
    AND (
      NOT EXISTS (
        SELECT 1 FROM regulation_version rv
        WHERE rv.id = (v.source_snapshot->'basis'->>'regulationVersionId')::uuid
          AND rv.season_id = v.season_id
      )
      OR EXISTS (
        SELECT 1 FROM jsonb_array_elements_text(v.source_snapshot->'basis'->'officialReportVersionIds') AS ref(id_text)
        WHERE NOT EXISTS (
          SELECT 1 FROM match_report_version mv
          WHERE mv.id = ref.id_text::uuid AND mv.season_id = v.season_id
        )
      )
      OR EXISTS (
        SELECT 1 FROM jsonb_array_elements_text(v.source_snapshot->'basis'->'rankingResolutionVersionIds') AS ref(id_text)
        WHERE NOT EXISTS (
          SELECT 1 FROM ranking_resolution_version rkv
          WHERE rkv.id = ref.id_text::uuid AND rkv.season_id = v.season_id
        )
      )
    );
  IF offenders IS NOT NULL THEN
    RAISE EXCEPTION 'Preflight failed: orphan or cross-season source_snapshot references on versions: %', offenders
      USING ERRCODE = '23514';
  END IF;

  SELECT string_agg(v.id::text, ', ' ORDER BY v.id) INTO offenders
  FROM season_summary_version v
  WHERE v.decision_reason IS NOT NULL
    AND char_length(btrim(v.decision_reason)) NOT BETWEEN 1 AND 2000;
  IF offenders IS NOT NULL THEN
    RAISE EXCEPTION 'Preflight failed: invalid decision_reason length on versions: %', offenders
      USING ERRCODE = '23514';
  END IF;
END $$;

-- AlterTable
ALTER TABLE "season_summary_version" ADD COLUMN "reason" TEXT;

-- CreateIndex
CREATE INDEX "season_summary_case_season_id_needs_reconfirmation_needs_el_idx"
  ON "season_summary_case"("season_id", "needs_reconfirmation", "needs_eligibility_review");

-- CreateIndex
CREATE INDEX "season_summary_case_current_confirmed_version_id_idx"
  ON "season_summary_case"("current_confirmed_version_id");

-- CreateIndex
CREATE INDEX "season_summary_version_season_id_state_idx"
  ON "season_summary_version"("season_id", "state");

-- CreateIndex
CREATE INDEX "season_summary_version_case_id_state_idx"
  ON "season_summary_version"("case_id", "state");

-- Partial uniqueness: at most one DRAFT or SUBMITTED combined per case.
CREATE UNIQUE INDEX "summary_one_live_version"
  ON "season_summary_version"("case_id")
  WHERE "state" IN ('DRAFT', 'SUBMITTED');

-- Value checks: retain historical nullable rows while validating present values.
ALTER TABLE "season_summary_version"
  ADD CONSTRAINT "summary_reason_length"
    CHECK ("reason" IS NULL OR char_length(btrim("reason")) BETWEEN 1 AND 2000),
  ADD CONSTRAINT "summary_decision_reason_length"
    CHECK ("decision_reason" IS NULL OR char_length(btrim("decision_reason")) BETWEEN 1 AND 2000),
  ADD CONSTRAINT "summary_snapshot_object"
    CHECK ("source_snapshot" IS NULL OR is_valid_summary_snapshot("source_snapshot"));

-- Guard summary case retention, scope immutability, and confirmed pointer validity.
CREATE FUNCTION prevent_summary_case_delete() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'Season summary case history is retained' USING ERRCODE = '23514';
END;
$$;

CREATE TRIGGER summary_case_no_delete
  BEFORE DELETE ON "season_summary_case"
  FOR EACH ROW EXECUTE FUNCTION prevent_summary_case_delete();

CREATE FUNCTION check_summary_case() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'UPDATE' AND (OLD.id, OLD.season_id) IS DISTINCT FROM (NEW.id, NEW.season_id) THEN
    RAISE EXCEPTION 'Season summary case scope cannot change' USING ERRCODE = '23514';
  END IF;
  IF NEW.current_confirmed_version_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM season_summary_version
    WHERE id = NEW.current_confirmed_version_id
      AND case_id = NEW.id
      AND season_id = NEW.season_id
      AND state = 'CONFIRMED'
  ) THEN
    RAISE EXCEPTION 'Expected confirmed summary version in this case' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER summary_case_guard
  BEFORE INSERT OR UPDATE ON "season_summary_case"
  FOR EACH ROW EXECUTE FUNCTION check_summary_case();

-- Guard summary version creation, immutability, transitions, and independent decisions.
CREATE FUNCTION check_summary_version() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW.state <> 'DRAFT'
      OR NEW.submitted_at IS NOT NULL
      OR NEW.decided_at IS NOT NULL
      OR NEW.decided_by IS NOT NULL
      OR NEW.decision_reason IS NOT NULL THEN
      RAISE EXCEPTION 'Expected a new summary draft' USING ERRCODE = '23514';
    END IF;
    IF NEW.report_date IS NULL
      OR NEW.basis_statistics_revision IS NULL
      OR NEW.basis_statistics_revision < 0
      OR NEW.source_snapshot IS NULL
      OR NOT is_valid_summary_snapshot(NEW.source_snapshot) THEN
      RAISE EXCEPTION 'New summary draft requires report_date, basis_statistics_revision, and valid source_snapshot'
        USING ERRCODE = '23514';
    END IF;
    IF NOT (
      (NEW.version_number = 1 AND NEW.predecessor_version_id IS NULL AND NEW.reason IS NULL)
      OR (NEW.version_number > 1 AND NEW.predecessor_version_id IS NOT NULL AND coalesce(btrim(NEW.reason), '') <> '')
    ) THEN
      RAISE EXCEPTION 'Summary successor requires predecessor and reason' USING ERRCODE = '23514';
    END IF;
    IF NEW.predecessor_version_id IS NOT NULL AND NOT EXISTS (
      SELECT 1 FROM season_summary_version
      WHERE id = NEW.predecessor_version_id
        AND case_id = NEW.case_id
        AND season_id = NEW.season_id
        AND version_number = NEW.version_number - 1
        AND state IN ('CONFIRMED', 'RETURNED', 'WITHDRAWN')
    ) THEN
      RAISE EXCEPTION 'Invalid summary predecessor' USING ERRCODE = '23514';
    END IF;
    RETURN NEW;
  END IF;

  IF OLD.state NOT IN ('DRAFT', 'SUBMITTED') THEN
    RAISE EXCEPTION 'Terminal summary version is immutable' USING ERRCODE = '23514';
  END IF;
  IF NEW.revision < OLD.revision THEN
    RAISE EXCEPTION 'Summary version revision cannot decrease' USING ERRCODE = '23514';
  END IF;

  IF OLD.state = 'DRAFT' THEN
    IF NEW.state = 'SUBMITTED' THEN
      IF (to_jsonb(OLD) - ARRAY['state', 'revision', 'submitted_at'])
        IS DISTINCT FROM (to_jsonb(NEW) - ARRAY['state', 'revision', 'submitted_at']) THEN
        RAISE EXCEPTION 'Summary content is immutable on submission' USING ERRCODE = '23514';
      END IF;
      IF NEW.submitted_at IS NULL
        OR NEW.decided_at IS NOT NULL
        OR NEW.decided_by IS NOT NULL
        OR NEW.decision_reason IS NOT NULL THEN
        RAISE EXCEPTION 'Invalid summary submission fields' USING ERRCODE = '23514';
      END IF;
      IF NEW.report_date IS NULL
        OR NEW.basis_statistics_revision IS NULL
        OR NEW.basis_statistics_revision < 0
        OR NEW.source_snapshot IS NULL
        OR NOT is_valid_summary_snapshot(NEW.source_snapshot) THEN
        RAISE EXCEPTION 'Legacy summary draft lacks required evidence' USING ERRCODE = '23514';
      END IF;
    ELSIF NEW.state = 'WITHDRAWN' THEN
      IF (to_jsonb(OLD) - ARRAY['state', 'revision', 'decided_at', 'decided_by', 'decision_reason'])
        IS DISTINCT FROM (to_jsonb(NEW) - ARRAY['state', 'revision', 'decided_at', 'decided_by', 'decision_reason']) THEN
        RAISE EXCEPTION 'Summary content is immutable on draft withdrawal' USING ERRCODE = '23514';
      END IF;
      IF NEW.submitted_at IS NOT NULL
        OR NEW.decided_at IS NULL
        OR NEW.decided_by IS NULL
        OR coalesce(btrim(NEW.decision_reason), '') = '' THEN
        RAISE EXCEPTION 'Draft withdrawal requires actor, timestamp, and reason' USING ERRCODE = '23514';
      END IF;
    ELSE
      RAISE EXCEPTION 'Invalid summary draft transition' USING ERRCODE = '23514';
    END IF;
  ELSE
    -- OLD.state = 'SUBMITTED'
    IF NEW.state NOT IN ('CONFIRMED', 'RETURNED', 'WITHDRAWN') THEN
      RAISE EXCEPTION 'Invalid submitted summary transition' USING ERRCODE = '23514';
    END IF;
    IF (to_jsonb(OLD) - ARRAY['state', 'revision', 'decided_at', 'decided_by', 'decision_reason'])
      IS DISTINCT FROM (to_jsonb(NEW) - ARRAY['state', 'revision', 'decided_at', 'decided_by', 'decision_reason']) THEN
      RAISE EXCEPTION 'Submitted summary content is immutable' USING ERRCODE = '23514';
    END IF;
    IF NEW.submitted_at IS NULL OR NEW.decided_at IS NULL OR NEW.decided_by IS NULL THEN
      RAISE EXCEPTION 'Summary decision requires submitted_at, decided_at, and decided_by'
        USING ERRCODE = '23514';
    END IF;
    IF NEW.state IN ('RETURNED', 'WITHDRAWN') AND coalesce(btrim(NEW.decision_reason), '') = '' THEN
      RAISE EXCEPTION 'Summary return or withdrawal requires reason' USING ERRCODE = '23514';
    END IF;
    IF NEW.state = 'WITHDRAWN' AND NEW.decided_by <> OLD.prepared_by THEN
      RAISE EXCEPTION 'Only preparer may withdraw a submitted summary' USING ERRCODE = '23514';
    END IF;
    IF NEW.state IN ('CONFIRMED', 'RETURNED') THEN
      IF NEW.decided_by = OLD.prepared_by OR EXISTS (
        SELECT 1 FROM season_summary_version_editor
        WHERE version_id = NEW.id AND account_id = NEW.decided_by
      ) THEN
        RAISE EXCEPTION 'Preparer or editor cannot decide summary version' USING ERRCODE = '23514';
      END IF;
    END IF;
    IF NEW.state = 'CONFIRMED' AND (
      NEW.report_date IS NULL
      OR NEW.basis_statistics_revision IS NULL
      OR NEW.basis_statistics_revision < 0
      OR NEW.source_snapshot IS NULL
      OR NOT is_valid_summary_snapshot(NEW.source_snapshot)
    ) THEN
      RAISE EXCEPTION 'Confirmed summary requires complete snapshot metadata' USING ERRCODE = '23514';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER summary_version_guard
  BEFORE INSERT OR UPDATE ON "season_summary_version"
  FOR EACH ROW EXECUTE FUNCTION check_summary_version();

-- Prevent adding editors after leaving DRAFT (covers unsubmitted withdrawal as well as submission).
CREATE FUNCTION check_summary_editor_draft() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  version_state TEXT;
BEGIN
  SELECT state INTO version_state FROM season_summary_version WHERE id = NEW.version_id FOR NO KEY UPDATE;
  IF version_state IS DISTINCT FROM 'DRAFT' THEN
    RAISE EXCEPTION 'Editors can only be recorded on a summary draft' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER summary_editor_draft_guard
  BEFORE INSERT ON "season_summary_version_editor"
  FOR EACH ROW EXECUTE FUNCTION check_summary_editor_draft();

-- Deferred check: preparer must always remain recorded in season_summary_version_editor.
CREATE FUNCTION check_summary_preparer_editor() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM season_summary_version_editor
    WHERE version_id = NEW.id AND account_id = NEW.prepared_by
  ) THEN
    RAISE EXCEPTION 'Summary preparer must be recorded as editor' USING ERRCODE = '23514';
  END IF;
  RETURN NULL;
END;
$$;

CREATE CONSTRAINT TRIGGER summary_preparer_editor_guard
  AFTER INSERT OR UPDATE ON "season_summary_version"
  DEFERRABLE INITIALLY DEFERRED
  FOR EACH ROW EXECUTE FUNCTION check_summary_preparer_editor();

-- Bind trigger functions to their installed schema so restore and empty search_path resolve table references safely.
DO $$
DECLARE
  fn text;
BEGIN
  FOREACH fn IN ARRAY ARRAY[
    'prevent_summary_case_delete()',
    'check_summary_case()',
    'check_summary_version()',
    'check_summary_editor_draft()',
    'check_summary_preparer_editor()'
  ] LOOP
    EXECUTE format('ALTER FUNCTION %I.%s SET search_path = %I, pg_catalog', current_schema(), fn, current_schema());
  END LOOP;
END;
$$;

COMMIT;

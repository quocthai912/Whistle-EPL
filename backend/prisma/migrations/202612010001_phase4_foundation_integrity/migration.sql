BEGIN;

-- Forward correction: published migrations remain unchanged.
-- Drain old Match writers before validation, then retain this lock through trigger installation.
LOCK TABLE match IN SHARE ROW EXCLUSIVE MODE;

CREATE OR REPLACE FUNCTION guard_schedule_draft_item() RETURNS trigger LANGUAGE plpgsql AS $$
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
  SELECT state INTO parent_state FROM schedule_version WHERE id = NEW.schedule_version_id FOR SHARE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'A visible parent version is required' USING ERRCODE = '23503';
  END IF;
  IF parent_state <> 'DRAFT' THEN
    RAISE EXCEPTION 'Submitted allocations are immutable' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION guard_schedule_participation_basis() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE parent_state TEXT;
BEGIN
  IF TG_OP <> 'INSERT' THEN
    RAISE EXCEPTION 'Generated participation basis is retained unchanged' USING ERRCODE = '23514';
  END IF;
  SELECT state INTO parent_state FROM schedule_version WHERE id = NEW.schedule_version_id FOR SHARE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'A visible parent version is required' USING ERRCODE = '23503';
  END IF;
  IF parent_state <> 'DRAFT' THEN
    RAISE EXCEPTION 'Submitted participation basis is immutable' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION guard_schedule_change_item() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE parent_state TEXT; parent_action TEXT; parent_id UUID;
BEGIN
  IF TG_OP = 'UPDATE' AND (NEW.id,NEW.season_id,NEW.change_version_id,NEW.match_id,NEW.created_at)
    IS DISTINCT FROM (OLD.id,OLD.season_id,OLD.change_version_id,OLD.match_id,OLD.created_at) THEN
    RAISE EXCEPTION 'Proposal item identity is immutable' USING ERRCODE = '23514';
  END IF;
  IF TG_OP = 'DELETE' THEN parent_id := OLD.change_version_id;
  ELSE parent_id := NEW.change_version_id;
  END IF;
  SELECT state,action INTO parent_state,parent_action FROM schedule_change_version WHERE id = parent_id FOR SHARE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'A visible parent version is required' USING ERRCODE = '23503';
  END IF;
  IF parent_state <> 'DRAFT' THEN
    RAISE EXCEPTION 'Submitted proposal items are immutable and retained' USING ERRCODE = '23514';
  END IF;
  IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
  IF parent_action = 'POSTPONE' AND (NEW.proposed_at IS NOT NULL OR NEW.proposed_stadium_id IS NOT NULL) THEN
    RAISE EXCEPTION 'Postponement has no proposed replacement allocation' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;

-- Do not silently rewrite retained identities if an earlier deployment contains bad data.
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM match m
    JOIN round r ON (r.season_id,r.id)=(m.season_id,m.round_id)
    JOIN schedule_draft_item i ON (i.season_id,i.id)=(m.season_id,m.approved_draft_item_id)
    WHERE r.number <> i.round_number
  ) THEN
    RAISE EXCEPTION 'Existing Match round disagrees with its approved draft item'
      USING ERRCODE = '23514';
  END IF;
END;
$$;

CREATE FUNCTION guard_match_round_consistency() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE expected_number INTEGER; actual_number INTEGER;
BEGIN
  SELECT round_number INTO expected_number FROM schedule_draft_item
    WHERE (season_id,id)=(NEW.season_id,NEW.approved_draft_item_id);
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Match requires a visible same-season approved draft item'
      USING ERRCODE = '23503';
  END IF;
  SELECT number INTO actual_number FROM round WHERE (season_id,id)=(NEW.season_id,NEW.round_id);
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Match requires a visible same-season Round' USING ERRCODE = '23503';
  END IF;
  IF actual_number <> expected_number THEN
    RAISE EXCEPTION 'Match round must match its approved draft item' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER match_round_consistency
  BEFORE INSERT OR UPDATE OF season_id,round_id,approved_draft_item_id ON match
  FOR EACH ROW EXECUTE FUNCTION guard_match_round_consistency();

COMMIT;


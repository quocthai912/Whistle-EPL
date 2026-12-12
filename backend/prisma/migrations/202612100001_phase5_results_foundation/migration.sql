BEGIN;

-- PHASE 5 typed Results/Statistics foundation. Published migrations are retained.

ALTER TABLE match ADD COLUMN actual_kickoff TIMESTAMPTZ(6), ADD COLUMN actual_end TIMESTAMPTZ(6), ADD COLUMN official_report_version_id UUID;

ALTER TABLE season ADD COLUMN result_review_revision BIGINT NOT NULL DEFAULT 0 CHECK(result_review_revision>=0);

ALTER TABLE season_summary_case ADD COLUMN needs_eligibility_review BOOLEAN NOT NULL DEFAULT false;

CREATE TABLE match_report_case (
  id UUID PRIMARY KEY,
  season_id UUID NOT NULL REFERENCES season(id) ON DELETE RESTRICT,
  match_id UUID NOT NULL UNIQUE,
  current_draft_version_id UUID,
  revision BIGINT NOT NULL DEFAULT 1 CHECK(revision>0),
  updated_at TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  created_at TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(season_id,match_id,id),
  UNIQUE(season_id,id)
);

ALTER TABLE match_report_case ADD FOREIGN KEY (season_id,match_id) REFERENCES match(season_id,id) ON DELETE NO ACTION ON UPDATE NO ACTION;

CREATE TABLE match_report_version (
  id UUID PRIMARY KEY,
  season_id UUID NOT NULL REFERENCES season(id) ON DELETE RESTRICT,
  case_id UUID NOT NULL,
  version_number INTEGER NOT NULL CHECK(version_number>0),
  prepared_by UUID NOT NULL REFERENCES account(id) ON DELETE RESTRICT,
  state TEXT NOT NULL DEFAULT 'DRAFT',
  revision BIGINT NOT NULL DEFAULT 1 CHECK(revision>0),
  submitted_at TIMESTAMPTZ(6),
  decided_at TIMESTAMPTZ(6),
  decided_by UUID REFERENCES account(id) ON DELETE RESTRICT,
  decision_reason TEXT,
  predecessor_version_id UUID,
  match_id UUID NOT NULL,
  base_official_report_version_id UUID,
  correction_reason TEXT,
  actual_kickoff TIMESTAMPTZ(6),
  actual_end TIMESTAMPTZ(6),
  regulation_version_id UUID,
  entered_home_score INTEGER CHECK(entered_home_score>=0),
  entered_away_score INTEGER CHECK(entered_away_score>=0),
  referee_name TEXT,
  original_report_reference TEXT,
  signature_checked_by UUID REFERENCES account(id) ON DELETE RESTRICT,
  signature_checked_at TIMESTAMPTZ(6),
  official_snapshot JSONB,
  created_at TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(case_id,version_number),
  UNIQUE(case_id,id),
  UNIQUE(season_id,id),
  UNIQUE(match_id,id),
  UNIQUE(season_id,match_id,id)
);

ALTER TABLE match_report_version ADD FOREIGN KEY (season_id,match_id,case_id) REFERENCES match_report_case(season_id,match_id,id) ON DELETE NO ACTION ON UPDATE NO ACTION;

ALTER TABLE match_report_version ADD FOREIGN KEY (case_id,predecessor_version_id) REFERENCES match_report_version(case_id,id) ON DELETE NO ACTION ON UPDATE NO ACTION;

ALTER TABLE match_report_version ADD FOREIGN KEY (case_id,base_official_report_version_id) REFERENCES match_report_version(case_id,id) ON DELETE NO ACTION ON UPDATE NO ACTION;

ALTER TABLE match_report_version ADD FOREIGN KEY (season_id,regulation_version_id) REFERENCES regulation_version(season_id,id) ON DELETE NO ACTION ON UPDATE NO ACTION;

ALTER TABLE match_report_case ADD FOREIGN KEY (id,current_draft_version_id) REFERENCES match_report_version(case_id,id) ON DELETE NO ACTION ON UPDATE NO ACTION;

ALTER TABLE match ADD FOREIGN KEY (id,official_report_version_id) REFERENCES match_report_version(match_id,id) ON DELETE NO ACTION ON UPDATE NO ACTION;

CREATE TABLE match_report_version_editor(version_id UUID NOT NULL REFERENCES match_report_version(id) ON DELETE RESTRICT,account_id UUID NOT NULL REFERENCES account(id) ON DELETE RESTRICT,first_edited_at TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,PRIMARY KEY(version_id,account_id));

CREATE TABLE match_report_schedule_basis(report_version_id UUID PRIMARY KEY,match_id UUID NOT NULL,reviewed_schedule_revision_id UUID NOT NULL,historical_schedule_revision_id UUID,discrepancy_reason TEXT,reconciliation_requested BOOLEAN NOT NULL DEFAULT false);

ALTER TABLE match_report_schedule_basis ADD FOREIGN KEY (match_id,report_version_id) REFERENCES match_report_version(match_id,id) ON DELETE NO ACTION ON UPDATE NO ACTION;

ALTER TABLE match_report_schedule_basis ADD FOREIGN KEY (match_id,reviewed_schedule_revision_id) REFERENCES match_schedule_revision(match_id,id) ON DELETE NO ACTION ON UPDATE NO ACTION;

ALTER TABLE match_report_schedule_basis ADD FOREIGN KEY (match_id,historical_schedule_revision_id) REFERENCES match_schedule_revision(match_id,id) ON DELETE NO ACTION ON UPDATE NO ACTION;

CREATE TABLE appearance (
  id UUID PRIMARY KEY,
  report_version_id UUID NOT NULL REFERENCES match_report_version(id) ON DELETE RESTRICT,
  player_id UUID NOT NULL REFERENCES player(id) ON DELETE RESTRICT,
  club_id UUID NOT NULL REFERENCES club(id) ON DELETE RESTRICT,
  registration_case_id UUID NOT NULL,
  registration_version_id UUID NOT NULL,
  shirt_number INTEGER NOT NULL CHECK(shirt_number BETWEEN 1 AND 99),
  match_position_code TEXT NOT NULL REFERENCES position(code) ON DELETE RESTRICT,
  recorded_name TEXT,
  official_snapshot JSONB,
  created_at TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(report_version_id,player_id),
  UNIQUE(report_version_id,id)
);

ALTER TABLE appearance ADD FOREIGN KEY (registration_case_id,registration_version_id) REFERENCES registration_version(case_id,id) ON DELETE NO ACTION ON UPDATE NO ACTION;

CREATE TABLE goal_event (
  id UUID PRIMARY KEY,
  report_version_id UUID NOT NULL REFERENCES match_report_version(id) ON DELETE RESTRICT,
  appearance_id UUID NOT NULL,
  goal_type_id UUID NOT NULL REFERENCES goal_type(id) ON DELETE RESTRICT,
  main_minute INTEGER NOT NULL CHECK(main_minute BETWEEN 1 AND 90),
  added_minute INTEGER NOT NULL CHECK(added_minute>=0 AND (added_minute=0 OR main_minute IN (45,90))),
  created_at TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

ALTER TABLE goal_event ADD FOREIGN KEY (report_version_id,appearance_id) REFERENCES appearance(report_version_id,id) ON DELETE NO ACTION ON UPDATE NO ACTION;

CREATE TABLE card_event (
  id UUID PRIMARY KEY,
  report_version_id UUID NOT NULL REFERENCES match_report_version(id) ON DELETE RESTRICT,
  appearance_id UUID NOT NULL,
  card_type_id UUID NOT NULL REFERENCES card_type(id) ON DELETE RESTRICT,
  main_minute INTEGER NOT NULL CHECK(main_minute BETWEEN 1 AND 90),
  added_minute INTEGER NOT NULL CHECK(added_minute>=0 AND (added_minute=0 OR main_minute IN (45,90))),
  created_at TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

ALTER TABLE card_event ADD FOREIGN KEY (report_version_id,appearance_id) REFERENCES appearance(report_version_id,id) ON DELETE NO ACTION ON UPDATE NO ACTION;

CREATE TABLE match_progression_correction_case (
  id UUID PRIMARY KEY,
  season_id UUID NOT NULL REFERENCES season(id) ON DELETE RESTRICT,
  match_id UUID NOT NULL UNIQUE,
  current_draft_version_id UUID,
  current_accepted_version_id UUID,
  revision BIGINT NOT NULL DEFAULT 1 CHECK(revision>0),
  updated_at TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  created_at TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(season_id,match_id,id),
  UNIQUE(season_id,id)
);

ALTER TABLE match_progression_correction_case ADD FOREIGN KEY (season_id,match_id) REFERENCES match(season_id,id) ON DELETE NO ACTION ON UPDATE NO ACTION;

CREATE TABLE match_progression_correction_version (
  id UUID PRIMARY KEY,
  season_id UUID NOT NULL REFERENCES season(id) ON DELETE RESTRICT,
  case_id UUID NOT NULL,
  version_number INTEGER NOT NULL CHECK(version_number>0),
  prepared_by UUID NOT NULL REFERENCES account(id) ON DELETE RESTRICT,
  state TEXT NOT NULL DEFAULT 'DRAFT',
  revision BIGINT NOT NULL DEFAULT 1 CHECK(revision>0),
  submitted_at TIMESTAMPTZ(6),
  decided_at TIMESTAMPTZ(6),
  decided_by UUID REFERENCES account(id) ON DELETE RESTRICT,
  decision_reason TEXT,
  predecessor_version_id UUID,
  match_id UUID NOT NULL,
  expected_match_revision BIGINT NOT NULL CHECK(expected_match_revision>0),
  reviewed_report_version_id UUID,
  reviewed_schedule_revision_id UUID NOT NULL,
  before_state TEXT NOT NULL,
  proposed_state TEXT NOT NULL,
  before_kickoff TIMESTAMPTZ(6),
  before_end TIMESTAMPTZ(6),
  proposed_kickoff TIMESTAMPTZ(6),
  proposed_end TIMESTAMPTZ(6),
  correction_reason TEXT,
  supporting_basis TEXT,
  created_at TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(case_id,version_number),
  UNIQUE(case_id,id),
  UNIQUE(season_id,id),
  UNIQUE(match_id,id)
);

ALTER TABLE match_progression_correction_version ADD FOREIGN KEY (season_id,match_id,case_id) REFERENCES match_progression_correction_case(season_id,match_id,id) ON DELETE NO ACTION ON UPDATE NO ACTION;

ALTER TABLE match_progression_correction_version ADD FOREIGN KEY (case_id,predecessor_version_id) REFERENCES match_progression_correction_version(case_id,id) ON DELETE NO ACTION ON UPDATE NO ACTION;

ALTER TABLE match_progression_correction_version ADD FOREIGN KEY (match_id,reviewed_report_version_id) REFERENCES match_report_version(match_id,id) ON DELETE NO ACTION ON UPDATE NO ACTION;

ALTER TABLE match_progression_correction_version ADD FOREIGN KEY (match_id,reviewed_schedule_revision_id) REFERENCES match_schedule_revision(match_id,id) ON DELETE NO ACTION ON UPDATE NO ACTION;

ALTER TABLE match_progression_correction_case ADD FOREIGN KEY (id,current_draft_version_id) REFERENCES match_progression_correction_version(case_id,id) ON DELETE NO ACTION ON UPDATE NO ACTION;

ALTER TABLE match_progression_correction_case ADD FOREIGN KEY (id,current_accepted_version_id) REFERENCES match_progression_correction_version(case_id,id) ON DELETE NO ACTION ON UPDATE NO ACTION;

CREATE TABLE match_progression_correction_version_editor(version_id UUID NOT NULL REFERENCES match_progression_correction_version(id) ON DELETE RESTRICT,account_id UUID NOT NULL REFERENCES account(id) ON DELETE RESTRICT,first_edited_at TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,PRIMARY KEY(version_id,account_id));

CREATE TABLE match_report_progression_return(report_version_id UUID PRIMARY KEY,correction_version_id UUID NOT NULL,match_id UUID NOT NULL,created_at TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP);

ALTER TABLE match_report_progression_return ADD FOREIGN KEY (match_id,report_version_id) REFERENCES match_report_version(match_id,id) ON DELETE NO ACTION ON UPDATE NO ACTION;

ALTER TABLE match_report_progression_return ADD FOREIGN KEY (match_id,correction_version_id) REFERENCES match_progression_correction_version(match_id,id) ON DELETE NO ACTION ON UPDATE NO ACTION;

CREATE TABLE season_result_freeze(season_id UUID PRIMARY KEY REFERENCES season(id) ON DELETE RESTRICT,first_official_report_version_id UUID NOT NULL,first_confirmed_at TIMESTAMPTZ(6) NOT NULL,ranking_regulation_version_id UUID NOT NULL,created_at TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP);

ALTER TABLE season_result_freeze ADD FOREIGN KEY (season_id,first_official_report_version_id) REFERENCES match_report_version(season_id,id) ON DELETE NO ACTION ON UPDATE NO ACTION;

ALTER TABLE season_result_freeze ADD FOREIGN KEY (season_id,ranking_regulation_version_id) REFERENCES regulation_version(season_id,id) ON DELETE NO ACTION ON UPDATE NO ACTION;

CREATE TABLE club_season_stats(season_id UUID NOT NULL REFERENCES season(id) ON DELETE RESTRICT,club_id UUID NOT NULL REFERENCES club(id) ON DELETE RESTRICT,played INTEGER NOT NULL CHECK(played>=0),wins INTEGER NOT NULL CHECK(wins>=0),draws INTEGER NOT NULL CHECK(draws>=0),losses INTEGER NOT NULL CHECK(losses>=0),goals_for INTEGER NOT NULL CHECK(goals_for>=0),goals_against INTEGER NOT NULL CHECK(goals_against>=0),goal_difference INTEGER NOT NULL,points INTEGER NOT NULL,source_revision BIGINT NOT NULL CHECK(source_revision>=0),PRIMARY KEY(season_id,club_id),CHECK(played=wins+draws+losses),CHECK(goal_difference=goals_for-goals_against));

CREATE TABLE player_season_stats(season_id UUID NOT NULL REFERENCES season(id) ON DELETE RESTRICT,player_id UUID NOT NULL REFERENCES player(id) ON DELETE RESTRICT,goals INTEGER NOT NULL CHECK(goals>=0),clean_sheets INTEGER NOT NULL CHECK(clean_sheets>=0),source_revision BIGINT NOT NULL CHECK(source_revision>=0),PRIMARY KEY(season_id,player_id));

CREATE TABLE match_schedule_reconciliation (
  id UUID PRIMARY KEY,
  match_id UUID NOT NULL,
  season_id UUID NOT NULL,
  historical_schedule_revision_id UUID NOT NULL,
  erroneous_schedule_revision_id UUID NOT NULL,
  authorizing_report_version_id UUID NOT NULL,
  approved_by UUID NOT NULL REFERENCES account(id) ON DELETE RESTRICT,
  reason TEXT NOT NULL,
  supporting_basis TEXT NOT NULL,
  created_at TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(match_id,id),
  CHECK(historical_schedule_revision_id<>erroneous_schedule_revision_id)
);

ALTER TABLE match_schedule_reconciliation ADD FOREIGN KEY (season_id,match_id) REFERENCES match(season_id,id) ON DELETE NO ACTION ON UPDATE NO ACTION;

ALTER TABLE match_schedule_reconciliation ADD FOREIGN KEY (match_id,historical_schedule_revision_id) REFERENCES match_schedule_revision(match_id,id) ON DELETE NO ACTION ON UPDATE NO ACTION;

ALTER TABLE match_schedule_reconciliation ADD FOREIGN KEY (match_id,erroneous_schedule_revision_id) REFERENCES match_schedule_revision(match_id,id) ON DELETE NO ACTION ON UPDATE NO ACTION;

ALTER TABLE match_schedule_reconciliation ADD FOREIGN KEY (match_id,authorizing_report_version_id) REFERENCES match_report_version(match_id,id) ON DELETE NO ACTION ON UPDATE NO ACTION;

ALTER TABLE match_schedule_revision ADD COLUMN reconciliation_id UUID UNIQUE;

ALTER TABLE match_schedule_revision ADD FOREIGN KEY (match_id,reconciliation_id) REFERENCES match_schedule_reconciliation(match_id,id) ON DELETE NO ACTION ON UPDATE NO ACTION;

CREATE TABLE player_master_correction_basis (
  id UUID PRIMARY KEY,
  player_id UUID NOT NULL REFERENCES player(id) ON DELETE RESTRICT,
  source_player_revision BIGINT NOT NULL CHECK(source_player_revision>0),
  corrected_facts JSONB NOT NULL,
  correction_reason TEXT NOT NULL,
  recorded_by UUID NOT NULL REFERENCES account(id) ON DELETE RESTRICT,
  recorded_at TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  created_at TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(player_id,source_player_revision)
);

CREATE TABLE result_eligibility_review_case (
  id UUID PRIMARY KEY,
  season_id UUID NOT NULL REFERENCES season(id) ON DELETE RESTRICT,
  match_id UUID NOT NULL,
  affected_report_version_id UUID NOT NULL,
  registration_correction_version_id UUID REFERENCES registration_correction_version(id) ON DELETE RESTRICT,
  player_master_correction_basis_id UUID REFERENCES player_master_correction_basis(id) ON DELETE RESTRICT,
  current_decision_version_id UUID,
  revision BIGINT NOT NULL DEFAULT 1 CHECK(revision>0),
  updated_at TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  created_at TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(season_id,id),
  UNIQUE(season_id,match_id,id),
  CHECK(num_nonnulls(registration_correction_version_id,player_master_correction_basis_id)=1)
);

ALTER TABLE result_eligibility_review_case ADD FOREIGN KEY (season_id,match_id,affected_report_version_id) REFERENCES match_report_version(season_id,match_id,id) ON DELETE NO ACTION ON UPDATE NO ACTION;

CREATE UNIQUE INDEX review_registration_correction_version_id_unique ON result_eligibility_review_case(match_id,affected_report_version_id,registration_correction_version_id) WHERE registration_correction_version_id IS NOT NULL;

CREATE UNIQUE INDEX review_player_master_correction_basis_id_unique ON result_eligibility_review_case(match_id,affected_report_version_id,player_master_correction_basis_id) WHERE player_master_correction_basis_id IS NOT NULL;

CREATE TABLE result_eligibility_review_version (
  id UUID PRIMARY KEY,
  season_id UUID NOT NULL REFERENCES season(id) ON DELETE RESTRICT,
  case_id UUID NOT NULL,
  version_number INTEGER NOT NULL CHECK(version_number>0),
  prepared_by UUID NOT NULL REFERENCES account(id) ON DELETE RESTRICT,
  state TEXT NOT NULL DEFAULT 'DRAFT',
  revision BIGINT NOT NULL DEFAULT 1 CHECK(revision>0),
  submitted_at TIMESTAMPTZ(6),
  decided_at TIMESTAMPTZ(6),
  decided_by UUID REFERENCES account(id) ON DELETE RESTRICT,
  decision_reason TEXT,
  predecessor_version_id UUID,
  assessed_report_version_id UUID REFERENCES match_report_version(id) ON DELETE RESTRICT,
  disposition TEXT CHECK(disposition IN ('VERIFIED_NO_IMPACT','UC19_REQUIRED','UNRESOLVED_OUT_OF_SCOPE')),
  evidence TEXT,
  rationale TEXT,
  reviewed_source_basis JSONB,
  created_at TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(case_id,version_number),
  UNIQUE(case_id,id),
  UNIQUE(season_id,id)
);

ALTER TABLE result_eligibility_review_version ADD FOREIGN KEY (season_id,case_id) REFERENCES result_eligibility_review_case(season_id,id) ON DELETE NO ACTION ON UPDATE NO ACTION;

ALTER TABLE result_eligibility_review_version ADD FOREIGN KEY (case_id,predecessor_version_id) REFERENCES result_eligibility_review_version(case_id,id) ON DELETE NO ACTION ON UPDATE NO ACTION;

ALTER TABLE result_eligibility_review_case ADD FOREIGN KEY (id,current_decision_version_id) REFERENCES result_eligibility_review_version(case_id,id) ON DELETE NO ACTION ON UPDATE NO ACTION;

CREATE TABLE result_eligibility_review_version_editor(version_id UUID NOT NULL REFERENCES result_eligibility_review_version(id) ON DELETE RESTRICT,account_id UUID NOT NULL REFERENCES account(id) ON DELETE RESTRICT,first_edited_at TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,PRIMARY KEY(version_id,account_id));

CREATE TABLE result_eligibility_review_registration_basis(review_version_id UUID NOT NULL REFERENCES result_eligibility_review_version(id) ON DELETE RESTRICT,registration_case_id UUID NOT NULL,registration_version_id UUID NOT NULL,season_id UUID NOT NULL,PRIMARY KEY(review_version_id,registration_version_id));

ALTER TABLE result_eligibility_review_registration_basis ADD FOREIGN KEY (season_id,registration_case_id,registration_version_id) REFERENCES registration_version(season_id,case_id,id) ON DELETE NO ACTION ON UPDATE NO ACTION;

CREATE TABLE season_summary_eligibility_hold(summary_case_id UUID NOT NULL REFERENCES season_summary_case(id) ON DELETE RESTRICT,review_case_id UUID NOT NULL REFERENCES result_eligibility_review_case(id) ON DELETE RESTRICT,season_id UUID NOT NULL,opened_at TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,released_at TIMESTAMPTZ(6),released_by_review_version_id UUID,PRIMARY KEY(summary_case_id,review_case_id),CHECK((released_at IS NULL)=(released_by_review_version_id IS NULL)));

ALTER TABLE season_summary_eligibility_hold ADD FOREIGN KEY (review_case_id,released_by_review_version_id) REFERENCES result_eligibility_review_version(case_id,id) ON DELETE NO ACTION ON UPDATE NO ACTION;

ALTER TABLE match_report_case ADD CHECK(id::text ~ '^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$');

ALTER TABLE match_report_version ADD CHECK(id::text ~ '^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$');

ALTER TABLE appearance ADD CHECK(id::text ~ '^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$');

ALTER TABLE goal_event ADD CHECK(id::text ~ '^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$');

ALTER TABLE card_event ADD CHECK(id::text ~ '^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$');

ALTER TABLE match_progression_correction_case ADD CHECK(id::text ~ '^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$');

ALTER TABLE match_progression_correction_version ADD CHECK(id::text ~ '^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$');

ALTER TABLE match_schedule_reconciliation ADD CHECK(id::text ~ '^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$');

ALTER TABLE player_master_correction_basis ADD CHECK(id::text ~ '^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$');

ALTER TABLE result_eligibility_review_case ADD CHECK(id::text ~ '^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$');

ALTER TABLE result_eligibility_review_version ADD CHECK(id::text ~ '^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$');

COMMIT;

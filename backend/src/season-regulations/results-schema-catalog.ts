import { createHash } from 'node:crypto';
import type { Prisma } from '../generated/prisma/client';

// Static schema evidence for introduced capabilities, independent of runtime requests.
const requiredColumns: Record<string, Record<string, string>> = {
  player: { eligibility_revision: 'int8' },
  match_actual_time_correction: {
    id: 'uuid',
    match_id: 'uuid',
    report_version_id: 'uuid',
    recorded_by: 'uuid',
    recorded_at: 'timestamptz',
    before_match_revision: 'int8',
    after_match_revision: 'int8',
    before_kickoff: 'timestamptz',
    before_end: 'timestamptz',
    after_kickoff: 'timestamptz',
    after_end: 'timestamptz',
    reason: 'text',
    supporting_basis: 'text',
  },
  match_report_case: {
    id: 'uuid',
    season_id: 'uuid',
    match_id: 'uuid',
    current_draft_version_id: 'uuid',
    revision: 'int8',
    updated_at: 'timestamptz',
    created_at: 'timestamptz',
  },
  match_report_version: {
    id: 'uuid',
    season_id: 'uuid',
    case_id: 'uuid',
    version_number: 'int4',
    prepared_by: 'uuid',
    state: 'text',
    revision: 'int8',
    submitted_at: 'timestamptz',
    decided_at: 'timestamptz',
    decided_by: 'uuid',
    decision_reason: 'text',
    predecessor_version_id: 'uuid',
    match_id: 'uuid',
    base_official_report_version_id: 'uuid',
    correction_reason: 'text',
    actual_kickoff: 'timestamptz',
    actual_end: 'timestamptz',
    regulation_version_id: 'uuid',
    entered_home_score: 'int4',
    entered_away_score: 'int4',
    referee_name: 'text',
    original_report_reference: 'text',
    signature_checked_by: 'uuid',
    signature_checked_at: 'timestamptz',
    official_snapshot: 'jsonb',
    created_at: 'timestamptz',
  },
  match_report_version_editor: {
    version_id: 'uuid',
    account_id: 'uuid',
    first_edited_at: 'timestamptz',
  },
  match_report_schedule_basis: {
    report_version_id: 'uuid',
    match_id: 'uuid',
    reviewed_schedule_revision_id: 'uuid',
    historical_schedule_revision_id: 'uuid',
    discrepancy_reason: 'text',
    reconciliation_requested: 'bool',
  },
  appearance: {
    id: 'uuid',
    report_version_id: 'uuid',
    player_id: 'uuid',
    club_id: 'uuid',
    registration_case_id: 'uuid',
    registration_version_id: 'uuid',
    shirt_number: 'int4',
    match_position_code: 'text',
    recorded_name: 'text',
    official_snapshot: 'jsonb',
    created_at: 'timestamptz',
  },
  goal_event: {
    id: 'uuid',
    report_version_id: 'uuid',
    appearance_id: 'uuid',
    goal_type_id: 'uuid',
    main_minute: 'int4',
    added_minute: 'int4',
    created_at: 'timestamptz',
  },
  card_event: {
    id: 'uuid',
    report_version_id: 'uuid',
    appearance_id: 'uuid',
    card_type_id: 'uuid',
    main_minute: 'int4',
    added_minute: 'int4',
    created_at: 'timestamptz',
  },
  match_progression_correction_case: {
    id: 'uuid',
    season_id: 'uuid',
    match_id: 'uuid',
    current_draft_version_id: 'uuid',
    current_accepted_version_id: 'uuid',
    revision: 'int8',
    updated_at: 'timestamptz',
    created_at: 'timestamptz',
  },
  match_progression_correction_version: {
    id: 'uuid',
    season_id: 'uuid',
    case_id: 'uuid',
    version_number: 'int4',
    prepared_by: 'uuid',
    state: 'text',
    revision: 'int8',
    submitted_at: 'timestamptz',
    decided_at: 'timestamptz',
    decided_by: 'uuid',
    decision_reason: 'text',
    predecessor_version_id: 'uuid',
    match_id: 'uuid',
    expected_match_revision: 'int8',
    reviewed_report_version_id: 'uuid',
    reviewed_schedule_revision_id: 'uuid',
    before_state: 'text',
    proposed_state: 'text',
    before_kickoff: 'timestamptz',
    before_end: 'timestamptz',
    proposed_kickoff: 'timestamptz',
    proposed_end: 'timestamptz',
    correction_reason: 'text',
    supporting_basis: 'text',
    created_at: 'timestamptz',
  },
  match_progression_correction_version_editor: {
    version_id: 'uuid',
    account_id: 'uuid',
    first_edited_at: 'timestamptz',
  },
  match_report_progression_return: {
    report_version_id: 'uuid',
    correction_version_id: 'uuid',
    match_id: 'uuid',
    created_at: 'timestamptz',
  },
  season_result_freeze: {
    season_id: 'uuid',
    first_official_report_version_id: 'uuid',
    first_confirmed_at: 'timestamptz',
    ranking_regulation_version_id: 'uuid',
    created_at: 'timestamptz',
  },
  club_season_stats: {
    season_id: 'uuid',
    club_id: 'uuid',
    played: 'int4',
    wins: 'int4',
    draws: 'int4',
    losses: 'int4',
    goals_for: 'int4',
    goals_against: 'int4',
    goal_difference: 'int4',
    points: 'int8',
    source_revision: 'int8',
  },
  player_season_stats: {
    season_id: 'uuid',
    player_id: 'uuid',
    goals: 'int4',
    clean_sheets: 'int4',
    source_revision: 'int8',
  },
  match_schedule_reconciliation: {
    id: 'uuid',
    match_id: 'uuid',
    season_id: 'uuid',
    historical_schedule_revision_id: 'uuid',
    erroneous_schedule_revision_id: 'uuid',
    authorizing_report_version_id: 'uuid',
    approved_by: 'uuid',
    reason: 'text',
    supporting_basis: 'text',
    created_at: 'timestamptz',
  },
  player_master_correction_basis: {
    id: 'uuid',
    player_id: 'uuid',
    source_player_revision: 'int8',
    corrected_facts: 'jsonb',
    correction_reason: 'text',
    recorded_by: 'uuid',
    recorded_at: 'timestamptz',
    created_at: 'timestamptz',
  },
  result_eligibility_review_case: {
    id: 'uuid',
    season_id: 'uuid',
    match_id: 'uuid',
    affected_report_version_id: 'uuid',
    registration_correction_version_id: 'uuid',
    player_master_correction_basis_id: 'uuid',
    current_decision_version_id: 'uuid',
    revision: 'int8',
    updated_at: 'timestamptz',
    created_at: 'timestamptz',
  },
  result_eligibility_review_version: {
    id: 'uuid',
    season_id: 'uuid',
    case_id: 'uuid',
    version_number: 'int4',
    prepared_by: 'uuid',
    state: 'text',
    revision: 'int8',
    submitted_at: 'timestamptz',
    decided_at: 'timestamptz',
    decided_by: 'uuid',
    decision_reason: 'text',
    predecessor_version_id: 'uuid',
    assessed_report_version_id: 'uuid',
    disposition: 'text',
    evidence: 'text',
    rationale: 'text',
    reviewed_source_basis: 'jsonb',
    eligibility_basis_digest: 'text',
    created_at: 'timestamptz',
  },
  result_eligibility_review_version_editor: {
    version_id: 'uuid',
    account_id: 'uuid',
    first_edited_at: 'timestamptz',
  },
  result_eligibility_review_registration_basis: {
    review_version_id: 'uuid',
    registration_case_id: 'uuid',
    registration_version_id: 'uuid',
    season_id: 'uuid',
  },
  season_summary_eligibility_hold: {
    summary_case_id: 'uuid',
    review_case_id: 'uuid',
    season_id: 'uuid',
    opened_at: 'timestamptz',
    released_at: 'timestamptz',
    released_by_review_version_id: 'uuid',
  },
  match: {
    actual_kickoff: 'timestamptz',
    actual_end: 'timestamptz',
    official_report_version_id: 'uuid',
  },
  season: {
    statistics_revision: 'int8',
    statistics_basis_digest: 'varchar',
    result_review_revision: 'int8',
  },
  match_schedule_revision: {
    reconciliation_id: 'uuid',
  },
  season_summary_case: {
    needs_eligibility_review: 'bool',
  },
};
const requiredTriggers: Record<string, readonly string[]> = {
  player: ['player_eligibility_revision'],
  match_actual_time_correction: ['actual_time_correction_retain'],
  appearance: ['appearance_scope', 'appearance_content', 'appearance_selective_snapshot'],
  goal_event: ['goal_event_scope', 'goal_event_content'],
  card_event: ['card_event_scope', 'card_event_content'],
  match_report_version: [
    'report_milestone',
    'match_report_version_guard',
    'match_report_version_seed',
    'report_selective_snapshot',
    'report_pending_progression',
    'report_version_draft_pointer',
    'report_schedule_presence',
  ],
  match: ['match_identity', 'results_official_pointer', 'match_pending_progression'],
  season_result_freeze: ['results_freeze_basis', 'season_result_freeze_retain'],
  match_report_progression_return: [
    'results_progression_return',
    'match_report_progression_return_retain',
  ],
  match_schedule_reconciliation: [
    'results_reconciliation',
    'match_schedule_reconciliation_retain',
    'reconciliation_report_basis',
    'reconciliation_revision_presence',
  ],
  match_report_version_editor: ['match_report_version_editor_guard'],
  match_progression_correction_version: [
    'match_progression_correction_version_guard',
    'match_progression_correction_version_seed',
    'progression_proposal_scope',
    'progression_version_draft_pointer',
  ],
  match_progression_correction_version_editor: [
    'match_progression_correction_version_editor_guard',
  ],
  result_eligibility_review_version: [
    'result_eligibility_review_version_guard',
    'result_eligibility_review_version_seed',
    'review_assessment_scope',
  ],
  result_eligibility_review_version_editor: ['result_eligibility_review_version_editor_guard'],
  match_report_schedule_basis: ['match_report_schedule_basis_content'],
  result_eligibility_review_registration_basis: [
    'review_registration_content',
    'review_registration_scope',
  ],
  player_master_correction_basis: ['player_master_correction_basis_retain'],
  match_report_case: ['report_case_identity', 'report_draft_pointer'],
  match_progression_correction_case: [
    'progression_case_identity',
    'progression_draft_pointer',
    'progression_accepted_pointer',
  ],
  result_eligibility_review_case: ['review_case_identity', 'review_cause_scope'],
  season_summary_eligibility_hold: ['summary_hold_scope'],
  match_schedule_revision: ['results_reconciliation_allocation'],
};
const ownedRelations = [
  'match_actual_time_correction',
  'match_report_case',
  'match_report_version',
  'match_report_version_editor',
  'match_report_schedule_basis',
  'appearance',
  'goal_event',
  'card_event',
  'match_progression_correction_case',
  'match_progression_correction_version',
  'match_progression_correction_version_editor',
  'match_report_progression_return',
  'season_result_freeze',
  'club_season_stats',
  'player_season_stats',
  'match_schedule_reconciliation',
  'player_master_correction_basis',
  'result_eligibility_review_case',
  'result_eligibility_review_version',
  'result_eligibility_review_version_editor',
  'result_eligibility_review_registration_basis',
  'season_summary_eligibility_hold',
] as const;

export async function verifyResultsSourceSchema(
  db: Prisma.TransactionClient,
  relations: readonly string[],
): Promise<boolean> {
  if (!relations.some((name) => (ownedRelations as readonly string[]).includes(name))) return true;
  const tables = relations.filter((name) => requiredColumns[name]);
  const columns = await db.$queryRaw<
    Array<{ table: string; column: string; type: string }>
  >`SELECT c.relname AS table,a.attname AS column,t.typname AS type
    FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace JOIN pg_attribute a ON a.attrelid=c.oid
    JOIN pg_type t ON t.oid=a.atttypid WHERE n.nspname='public' AND c.relkind IN ('r','p')
    AND c.relname=ANY(${tables}::text[]) AND a.attnum>0 AND NOT a.attisdropped`;
  for (const table of tables)
    for (const [column, type] of Object.entries(requiredColumns[table]))
      if (!columns.some((row) => row.table === table && row.column === column && row.type === type))
        return false;
  const enabled = await db.$queryRaw<
    Array<{ table: string; name: string; identity_body: string | null; expected_identity: boolean }>
  >`SELECT c.relname AS table,t.tgname AS name,
    CASE WHEN c.relname='match' AND t.tgname='match_identity' THEN p.prosrc ELSE NULL END AS identity_body,
    t.tgfoid=to_regprocedure('public.preserve_match_identity()') AS expected_identity FROM pg_trigger t
    JOIN pg_proc p ON p.oid=t.tgfoid
    JOIN pg_class c ON c.oid=t.tgrelid JOIN pg_namespace n ON n.oid=c.relnamespace
    WHERE n.nspname='public' AND c.relname=ANY(${tables}::text[]) AND t.tgenabled IN ('O','A') AND NOT t.tgisinternal`;
  // Exact body signature from the published PHASE 5 integrity migration; normalize only line endings.
  if (
    tables.includes('match') &&
    !enabled.some(
      (row) =>
        row.table === 'match' &&
        row.name === 'match_identity' &&
        row.expected_identity &&
        row.identity_body &&
        createHash('sha256')
          .update(row.identity_body.replaceAll('\r\n', '\n').trim())
          .digest('hex') === '9611ce504d14f3bfa0e2caf046ec32ed3c9efdcde0dc7ae9cb6de1a189016800',
    )
  )
    return false;
  return tables.every((table) =>
    (requiredTriggers[table] ?? []).every((name) =>
      enabled.some((row) => row.table === table && row.name === name),
    ),
  );
}

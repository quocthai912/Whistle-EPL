import { randomUUID } from 'node:crypto';
import { setTimeout as delay } from 'node:timers/promises';
import { Client } from 'pg';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../../src/generated/prisma/client';
import { SecurityPrimitivesService } from '../../src/identity-access/security-primitives.service';
import { assertIsolatedTarget } from './isolated-target.guard';

/** Never imported by application startup or exposed through HTTP. */
export async function createPhase1Fixtures(databaseUrl: string) {
  assertIsolatedTarget(databaseUrl);
  const client = new PrismaClient({
    adapter: new PrismaPg({ connectionString: databaseUrl }),
    log: [],
  });
  try {
    const passwordHash = await new SecurityPrimitivesService().hashPassword(
      'Synthetic fixture credential 🦉 only',
    );
    return await client.$transaction(async (tx) => {
      const accounts = [];
      for (let i = 0; i < 5; i++) {
        const id = randomUUID();
        accounts.push(
          await tx.account.create({
            data: {
              id,
              personnelCode: `TEST_${id.replaceAll('-', '').slice(0, 24).toUpperCase()}`,
              fullName: `Nhân viên kiểm thử ${i + 1}`,
              username: `test.${id}`,
              passwordHash,
              mustChangePassword: true,
              temporaryPasswordExpiresAt: new Date(Date.now() + 86400000),
            },
          }),
        );
      }
      const seasons = [];
      for (let i = 0; i < 2; i++) {
        const id = randomUUID();
        seasons.push(
          await tx.season.create({
            data: {
              id,
              code: `TEST_${id.replaceAll('-', '').slice(0, 24).toUpperCase()}`,
              name: `Mùa giải kiểm thử ${i + 1}`,
              competitionName: 'Premier League Test Fixture',
              startDate: new Date(`${2026 + i}-08-01T00:00:00Z`),
              endDate: new Date(`${2027 + i}-05-31T00:00:00Z`),
            },
          }),
        );
      }
      const now = new Date();
      for (const admin of accounts.slice(0, 2))
        await tx.systemRoleAssignment.create({
          data: {
            accountId: admin.id,
            roleCode: 'SYSTEM_ADMINISTRATOR',
            grantedBy: accounts[0].id,
            grantedAt: now,
          },
        });
      await tx.seasonRoleAssignment.createMany({
        data: [
          {
            accountId: accounts[2].id,
            seasonId: seasons[0].id,
            roleCode: 'SEASON_MANAGER',
            grantedBy: accounts[0].id,
            grantedAt: now,
          },
          {
            accountId: accounts[3].id,
            seasonId: seasons[0].id,
            roleCode: 'SCHEDULING_OFFICER',
            grantedBy: accounts[0].id,
            grantedAt: now,
          },
          {
            accountId: accounts[4].id,
            seasonId: seasons[1].id,
            roleCode: 'RESULTS_OFFICER',
            grantedBy: accounts[0].id,
            grantedAt: now,
          },
        ],
      });
      // Return safe identifiers, never the reusable fixture credential/hash.
      return {
        accounts: accounts.map((a) => ({ id: a.id, username: a.username, fullName: a.fullName })),
        seasons: seasons.map((s) => ({ id: s.id, code: s.code, name: s.name })),
      };
    });
  } finally {
    await client.$disconnect();
  }
}

export async function resetPhase1Fixtures(
  databaseUrl: string,
  acknowledgement: string,
  onLockConflict?: () => void,
): Promise<void> {
  assertIsolatedTarget(databaseUrl);
  if (acknowledgement !== 'RESET_ISOLATED_TEST_DATABASE')
    throw new Error('Explicit isolated reset acknowledgement required.');
  const tables = `public.ranking_evidence_cancellation,public.ranking_scope_link,public.ranking_recheck,public.ranking_resolution_club,
      public.ranking_resolution_version_editor,public.ranking_resolution_version,public.ranking_resolution_case,
      public.ranking_obligation,public.match_actual_time_correction,public.account,public.season,public.club,public.stadium,public.player,public.media_asset,public.session,public.prelogin_csrf_context,
      public.login_throttle_key,public.login_failure,public.system_role_assignment,public.season_role_assignment,
      public.shared_master_grant,public.create_season_grant,public.delegation_case,public.delegation_version,
      public.delegation_version_editor,public.delegation_grant,public.delegation_boundary,public.audit_record,public.command_receipt,
      public.regulation_version_editor,public.regulation_change_version_editor,public.season_lifecycle_version_editor,
      public.season_summary_version_editor,public.registration_window,public.ranking_priority,public.goal_type,public.card_type,
      public.regulation_change_version,public.regulation_change_request,public.season_lifecycle_version,
      public.season_lifecycle_request,public.season_summary_version,public.season_summary_case,
      public.regulation_version,public.regulation_case,
      public.club_application,public.club_application_version,public.club_application_version_editor,public.proposed_player_item,
      public.player_registration,public.registration_version,public.transfer_operation,
      public.receipt_exception_case,public.receipt_exception_version,public.receipt_exception_version_editor,
      public.registration_correction_case,public.registration_correction_version,public.registration_correction_version_editor,
      public.registration_correction_segment,
      public.schedule_case,public.schedule_version,public.schedule_version_participation_basis,
      public.schedule_draft_item,public.schedule_version_editor,public.round,
      public.match,public.match_schedule_revision,public.schedule_change_case,public.schedule_change_version,
      public.schedule_change_item,public.schedule_change_version_editor,public.schedule_change_decision_evidence,public.match_report_case,public.match_report_version,public.match_report_version_editor,public.match_report_schedule_basis,public.appearance,public.goal_event,public.card_event,public.match_progression_correction_case,public.match_progression_correction_version,public.match_progression_correction_version_editor,public.match_report_progression_return,public.season_result_freeze,public.club_season_stats,public.player_season_stats,public.match_schedule_reconciliation,public.player_master_correction_basis,public.result_eligibility_review_case,public.result_eligibility_review_version,public.result_eligibility_review_version_editor,public.result_eligibility_review_registration_basis,public.season_summary_eligibility_hold`;
  const client = new Client({ connectionString: databaseUrl });
  await client.connect();
  try {
    // A previous request can still be completing after its test timed out.
    // Never wait on a later table while holding locks needed by that request.
    const deadline = performance.now() + 5_000;
    for (;;) {
      try {
        await client.query(`BEGIN;
          LOCK TABLE ${tables} IN ACCESS EXCLUSIVE MODE NOWAIT;
          TRUNCATE TABLE ${tables};
          COMMIT`);
        return;
      } catch (error) {
        await client.query('ROLLBACK');
        if (
          !(error instanceof Error && 'code' in error && error.code === '55P03') ||
          performance.now() >= deadline
        )
          throw error;
        onLockConflict?.();
        await delay(50);
      }
    }
  } finally {
    await client.end();
  }
}

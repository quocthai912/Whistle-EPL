import type { Prisma } from '../generated/prisma/client';
import type { LockResource } from '../platform/transaction-context';
import { denied, missing, systemRole } from './accounts.dto';

export const delegationRoles = {
  PREPARE_REGULATION_CHANGE: ['REGISTRATION_OFFICER', 'SCHEDULING_OFFICER', 'RESULTS_OFFICER'],
  APPROVE_SCHEDULE_ADJUSTMENT: ['SCHEDULING_OFFICER'],
  PREPARE_OFFICIAL_RESULT_CORRECTION: ['RESULTS_OFFICER'],
};
export type DelegationAction = keyof typeof delegationRoles;
export const sharedPrerequisite = {
  CLUB_MASTER: 'SEASON_MANAGER',
  STADIUM_MASTER: 'SCHEDULING_OFFICER',
  PLAYER_MASTER: 'REGISTRATION_OFFICER',
};
export const authorityGuard: LockResource = {
  kind: 'system',
  key: 'last-active-admin',
  mode: 'exclusive',
};
export const accountLock = (key: string): LockResource => ({
  kind: 'account',
  key,
  mode: 'exclusive',
});

export async function isAdministrator(db: Prisma.TransactionClient, accountId: string) {
  return !!(await db.systemRoleAssignment.count({
    where: { accountId, roleCode: systemRole, revokedAt: null },
  }));
}
export async function hasSeasonRole(
  db: Prisma.TransactionClient,
  accountId: string,
  roles: string[],
  seasonId?: string,
) {
  return !!(await db.seasonRoleAssignment.count({
    where: { accountId, seasonId, roleCode: { in: roles }, revokedAt: null },
  }));
}
export async function eligibleRecipient(
  db: Prisma.TransactionClient,
  accountId: string,
  seasonId: string,
  actionCode: DelegationAction,
) {
  return !!(await db.seasonRoleAssignment.count({
    where: {
      accountId,
      seasonId,
      roleCode: { in: delegationRoles[actionCode] },
      revokedAt: null,
      account: { state: 'ACTIVE' },
    },
  }));
}
/** Enforces actor and subject separation for operations that cannot target the caller. */
export function rejectSelf(actor: string, subject: string) {
  if (actor === subject) throw denied();
}

/** Allowed prior states, contributor and review requirement for each UC22 effect.
 * Creation eligibility belongs to the owner of the season or existing case. */
export const reportPolicy = {
  RANKING_CREATED: { states: [], actor: 'manager', basis: true },
  RANKING_EDITED: { states: ['DRAFT'], actor: 'preparer', basis: true },
  RANKING_SUBMITTED: { states: ['DRAFT'], actor: 'preparer', basis: true },
  RANKING_APPROVED: { states: ['SUBMITTED'], actor: 'independent', basis: true },
  RANKING_RETURNED: { states: ['SUBMITTED'], actor: 'independent', basis: false },
  RANKING_WITHDRAWN: { states: ['DRAFT', 'SUBMITTED'], actor: 'preparer', basis: false },
  SUMMARY_CREATED: { states: [], actor: 'manager', basis: true },
  SUMMARY_SUBMITTED: { states: ['DRAFT'], actor: 'preparer', basis: true },
  SUMMARY_CONFIRMED: { states: ['SUBMITTED'], actor: 'independent', basis: true },
  SUMMARY_RETURNED: { states: ['SUBMITTED'], actor: 'independent', basis: false },
  SUMMARY_WITHDRAWN: { states: ['SUBMITTED'], actor: 'preparer', basis: false },
  SUMMARY_DRAFT_WITHDRAWN: { states: ['DRAFT'], actor: 'manager', basis: false },
} as const;
export type ReportWrite = keyof typeof reportPolicy;
export const reportActions = [
  'REPORT_READ',
  'REPORT_EXPORT',
  ...(Object.keys(reportPolicy) as ReportWrite[]),
] as const;
export type ReportAction = (typeof reportActions)[number];

/** UC22 has no delegated actions, including preparation and draft withdrawal. */
export async function requireReportAction(
  db: Prisma.TransactionClient,
  accountId: string,
  seasonId: string,
  action: ReportAction,
) {
  if (!seasonId || !accountId || !reportActions.includes(action)) throw denied();
  const season = await db.season.findUnique({
    where: { id: seasonId },
    select: {
      state: true,
      roles: {
        where: { accountId, roleCode: 'SEASON_MANAGER', revokedAt: null },
        select: { id: true },
      },
    },
  });
  if (!season) throw missing();
  if (!season.roles.length) throw denied();
  return season.state;
}

export function requireReportContributor(
  action: ReportWrite,
  actor: string,
  version: { preparedBy: string; editors: readonly string[] },
) {
  const required = reportPolicy[action].actor;
  if (required === 'preparer' && actor !== version.preparedBy) throw denied();
  if (
    required === 'independent' &&
    (actor === version.preparedBy || version.editors.includes(actor))
  )
    throw denied();
}

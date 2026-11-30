import { conflict, denied, missing } from '../identity-access/accounts.dto';
import { hasSeasonRole } from '../identity-access/authority.policy';
import { assertAvailableForNewUse } from '../platform/master-availability';
import type { TransactionContext } from '../platform/transaction-context';

export async function canWritePlayerMaster(
  context: TransactionContext,
  accountId: string,
  now: Date,
): Promise<boolean> {
  return !!(await context.db.sharedMasterGrant.findFirst({
    where: { accountId, masterKind: 'PLAYER_MASTER', endedAt: null, grantedAt: { lte: now } },
    select: { id: true },
  }));
}

export async function requirePlayerMasterWrite(
  context: TransactionContext,
  accountId: string,
  now: Date,
): Promise<void> {
  if (!(await canWritePlayerMaster(context, accountId, now))) throw denied();
}

export async function requirePlayerMasterRead(
  context: TransactionContext,
  accountId: string,
  now: Date,
): Promise<void> {
  if (
    !(await canWritePlayerMaster(context, accountId, now)) &&
    !(await hasSeasonRole(context.db, accountId, ['REGISTRATION_OFFICER', 'SEASON_MANAGER']))
  )
    throw denied();
}

export async function requireSeasonRegistrationOfficer(
  context: TransactionContext,
  accountId: string,
  seasonId: string,
): Promise<void> {
  if (!(await hasSeasonRole(context.db, accountId, ['REGISTRATION_OFFICER'], seasonId)))
    throw denied();
}

export async function requireSeasonManager(
  context: TransactionContext,
  accountId: string,
  seasonId: string,
): Promise<void> {
  if (!(await hasSeasonRole(context.db, accountId, ['SEASON_MANAGER'], seasonId))) throw denied();
}

export async function requireSeasonRegistrationReader(
  context: TransactionContext,
  accountId: string,
  seasonId: string,
): Promise<void> {
  if (
    !(await hasSeasonRole(
      context.db,
      accountId,
      ['REGISTRATION_OFFICER', 'SEASON_MANAGER'],
      seasonId,
    ))
  )
    throw missing();
}

export function assertIndependentApprover(
  preparedBy: string,
  editorIds: readonly string[],
  actorAccountId: string,
): void {
  if (preparedBy === actorAccountId || editorIds.includes(actorAccountId)) throw denied();
}

// Preserve existing Registration callers while Season & Regulations owns the shared algorithm.
export {
  discoverSeasonWithDueRules,
  resolveEffectiveRegulationForWrite,
  resolveEffectiveRegulationWithInstant,
} from '../season-regulations/season-write-context';

export async function requireOpenSeason(
  context: TransactionContext,
  seasonId: string,
): Promise<void> {
  const season = await context.db.season.findUnique({
    where: { id: seasonId },
    select: { state: true },
  });
  if (!season) throw missing();
  if (season.state !== 'OPEN')
    throw conflict('STATE_CONFLICT', 'Mùa giải đã đóng và không thể chỉnh sửa hồ sơ.');
}

/** Verifies D099 master availability under the caller's exclusive Club/Stadium locks. */
export async function assertMastersAvailableForNewUse(
  context: TransactionContext,
  masters: { clubId?: string; stadiumId?: string },
): Promise<void> {
  if (masters.clubId) await assertAvailableForNewUse(context, 'club', masters.clubId);
  if (masters.stadiumId) await assertAvailableForNewUse(context, 'stadium', masters.stadiumId);
}

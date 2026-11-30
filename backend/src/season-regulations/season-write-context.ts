import type { Prisma } from '../generated/prisma/client';
import { conflict, missing } from '../identity-access/accounts.dto';
import type { LockResource, TransactionContext } from '../platform/transaction-context';
import {
  unresolvedRegulationBasis,
  type RegulationActivationService,
} from './regulation-activation.service';
import { loadRegulationContent } from './regulation-content';
import { validateCompleteRegulationContent } from './regulation-validation';

/** Discovers the season exclusive lock plus any due waiting regulation locks in D096 order. */
export async function discoverSeasonWithDueRules(
  db: Prisma.TransactionClient,
  seasonId: string,
  activation: RegulationActivationService,
): Promise<LockResource[]> {
  return [
    { kind: 'season', key: seasonId, mode: 'exclusive' },
    ...(await activation.discoverWaiting(db, seasonId)),
  ];
}

/**
 * Resolves any due approved-waiting regulation inside the caller's transaction, enforces that
 * the season is OPEN and has an effective regulation version, and returns it with its windows.
 */
export async function resolveEffectiveRegulationForWrite(
  context: TransactionContext,
  seasonId: string,
  activation: RegulationActivationService,
) {
  const season = await context.db.season.findUnique({
    where: { id: seasonId },
    select: { id: true, state: true, currentRegulationVersionId: true },
  });
  if (!season) throw missing();
  if (season.state !== 'OPEN')
    throw conflict('STATE_CONFLICT', 'Mùa giải đã đóng và không thể thực hiện thao tác này.');

  const waiting = await activation.findWaiting(context.db, seasonId);
  if (waiting) {
    await activation.resolveDue(context, waiting, async () =>
      validateCompleteRegulationContent(await loadRegulationContent(context, waiting.id)),
    );
  }

  const refreshed = await context.db.season.findUniqueOrThrow({
    where: { id: seasonId },
    select: { state: true, currentRegulationVersionId: true },
  });
  if (refreshed.state !== 'OPEN')
    throw conflict('STATE_CONFLICT', 'Mùa giải đã đóng và không thể thực hiện thao tác này.');
  if (!refreshed.currentRegulationVersionId)
    throw conflict(
      'STATE_CONFLICT',
      'Mùa giải chưa có quy định đang có hiệu lực để tiếp nhận hoặc xác nhận.',
    );

  const effective = await context.db.regulationVersion.findUnique({
    where: { id: refreshed.currentRegulationVersionId },
    include: { registrationWindows: { orderBy: [{ opensAt: 'asc' }, { id: 'asc' }] } },
  });
  if (
    !effective ||
    effective.seasonId.toLowerCase() !== seasonId.toLowerCase() ||
    effective.state !== 'EFFECTIVE'
  )
    throw conflict('BASIS_CHANGED', 'Không xác định được phiên bản quy định đang có hiệu lực.');
  return effective;
}

/**
 * Resolves due waiting regulations and samples a post-lock decision instant.
 * Ensures no waiting regulation crossed effectivity by that instant, then rechecks authority.
 */
export async function resolveEffectiveRegulationWithInstant(
  context: TransactionContext,
  seasonId: string,
  activation: RegulationActivationService,
) {
  let regulation = await resolveEffectiveRegulationForWrite(context, seasonId, activation);
  await context.recheckAuthority();
  let resolvedAt = await context.now();
  const lateDue = await context.db.regulationVersion.findFirst({
    where: { seasonId, state: 'APPROVED_WAITING', proposedEffectiveAt: { lte: resolvedAt } },
    select: { id: true },
  });
  if (lateDue) {
    regulation = await resolveEffectiveRegulationForWrite(context, seasonId, activation);
    await context.recheckAuthority();
    resolvedAt = await context.now();
    const stillDue = await context.db.regulationVersion.findFirst({
      where: { seasonId, state: 'APPROVED_WAITING', proposedEffectiveAt: { lte: resolvedAt } },
      select: { id: true },
    });
    if (stillDue) throw unresolvedRegulationBasis();
  }
  await context.recheckAuthority();
  return { regulation, resolvedAt };
}

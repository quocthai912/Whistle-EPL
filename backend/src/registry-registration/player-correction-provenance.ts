import type { TransactionContext } from '../platform/transaction-context';
import { conflict } from '../identity-access/accounts.dto';
import { formatDateOnly } from './registration-validation';

/** Registry alone records the genuine before/after facts of its Player mutation. */
export async function recordPlayerCorrection(
  context: TransactionContext,
  input: {
    playerId: string;
    sourceRevision: bigint;
    before: Record<string, string>;
    after: Record<string, string>;
    reason: string;
  },
) {
  if (context.executionActor?.kind !== 'ACCOUNT')
    throw new Error('A Player correction needs its Registry account actor.');
  context.assertLockCoverage([{ kind: 'player', key: input.playerId, mode: 'exclusive' }]);
  const current = await context.db.player.findUniqueOrThrow({ where: { id: input.playerId } });
  const facts: Record<string, string> = {
    fullName: current.fullName,
    birthDate: formatDateOnly(current.birthDate),
    nationalityCode: current.nationalityCode,
    positionCode: current.positionCode,
  };
  if (
    current.revision !== input.sourceRevision ||
    !Object.keys(input.before).length ||
    Object.keys(input.before).sort().join() !== Object.keys(input.after).sort().join() ||
    Object.entries(input.after).some(
      ([key, value]) => facts[key] !== value || input.before[key] === value,
    )
  )
    throw conflict('BASIS_CHANGED');
  return context.db.playerMasterCorrectionBasis.create({
    data: {
      playerId: input.playerId,
      sourcePlayerRevision: input.sourceRevision,
      correctedFacts: { schemaVersion: 1, before: input.before, after: input.after },
      correctionReason: input.reason,
      recordedBy: context.executionActor.accountId,
      recordedAt: await context.now(),
    },
  });
}

/** Results consumes a typed current proof, never caller-declared before/after or affected IDs. */
export async function requireCurrentPlayerCorrection(context: TransactionContext, basisId: string) {
  const basis = await context.db.playerMasterCorrectionBasis.findUniqueOrThrow({
    where: { id: basisId },
  });
  context.assertLockCoverage([{ kind: 'player', key: basis.playerId, mode: 'exclusive' }]);
  const player = await context.db.player.findUniqueOrThrow({ where: { id: basis.playerId } });
  if (player.revision !== basis.sourcePlayerRevision) throw conflict('BASIS_CHANGED');
  return { id: basis.id, playerId: basis.playerId, correctionReason: basis.correctionReason };
}

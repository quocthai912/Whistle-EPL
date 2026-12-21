import type { PublicReadContext } from '../platform/public-read-execution';
import { invalidPublicSource } from '../public-queries/public-query.dto';

export async function publishedScheduleCounts(context: PublicReadContext, seasonId: string) {
  context.assertLockCoverage([{ kind: 'season', key: seasonId, mode: 'shared' }]);
  const { db } = context;
  const schedule = await db.scheduleCase.findUnique({
    where: { seasonId },
    select: { currentApprovedVersionId: true },
  });
  const matches = await db.match.findMany({
    where: { seasonId },
    select: { roundId: true, initialVersionId: true, currentScheduleRevisionId: true },
  });
  if (
    matches.some(
      (m) =>
        !m.currentScheduleRevisionId || m.initialVersionId !== schedule?.currentApprovedVersionId,
    )
  )
    invalidPublicSource();
  return {
    publishedRoundCount: new Set(matches.map((m) => m.roundId)).size,
    publishedFixtureCount: matches.length,
  };
}

import type { PublicReadContext } from '../platform/public-read-execution';

export async function publishedScheduleVersion(
  context: Pick<PublicReadContext, 'db' | 'assertLockCoverage'>,
  seasonId: string,
) {
  context.assertLockCoverage([{ kind: 'season', key: seasonId, mode: 'shared' }]);
  const schedule = await context.db.scheduleCase.findUnique({
    where: { seasonId },
    select: { currentApprovedVersion: { select: { id: true, state: true, seasonId: true } } },
  });
  const version = schedule?.currentApprovedVersion;
  if (version && (version.state !== 'APPROVED' || version.seasonId !== seasonId))
    throw new Error('Invalid published schedule.');
  return version?.id ?? null;
}

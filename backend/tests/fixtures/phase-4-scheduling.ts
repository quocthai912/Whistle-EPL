import { setupPhase3HttpFixture } from '../integration/phase-3-fixtures';
import { phase3Workflows } from './phase-3-workflows';

export { resetPhase1Fixtures as resetPhase4Fixtures } from './phase-1-fixtures';

/** Registers guarded per-test DB/media reset and a controlled clock, using upstream owners. */
export function setupPhase4SchedulingFixture() {
  const fixture = setupPhase3HttpFixture('2026-08-10T10:00:00.000Z');
  const workflows = phase3Workflows(fixture);

  /** Real UC06/UC08 HTTP decisions; small fixtures do not claim D090 full-season scale. */
  async function prepareSeason(
    clubCount = 20,
    seasonId = fixture.seasons[0].id,
    preparationMinutes?: number,
  ) {
    if (!Number.isInteger(clubCount) || clubCount < 4 || clubCount > 20 || clubCount % 2 !== 0)
      throw new Error('Select an even test club count from 4 through 20.');
    const rule = await workflows.rule(seasonId, {
      clubCount,
      qualificationCount: 1,
      relegationCount: 1,
      ...(preparationMinutes === undefined ? {} : { preparationMinutes }),
    });
    if (rule.approved.status !== 200) throw new Error('Upstream test regulation approval failed.');
    const participations = [];
    for (let index = 1; index <= clubCount; index++) {
      const suffix = `${seasonId === fixture.seasons[0].id ? 'P4' : `P4_${seasonId.slice(0, 8)}`}_${String(index).padStart(2, '0')}`;
      const player = await workflows.player(suffix);
      participations.push(await workflows.participation(seasonId, player.id, suffix));
    }
    return { seasonId, regulationVersionId: rule.versionId, participations };
  }

  return Object.assign(fixture, { prepareSeason });
}

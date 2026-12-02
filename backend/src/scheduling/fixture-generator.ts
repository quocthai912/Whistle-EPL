import { invalid, uuid } from '../identity-access/accounts.dto';
import { masterCode } from '../platform/master-profile';

export type FixtureClub = { id: string; code: string };
export type Fixture = { roundNumber: number; homeClubId: string; awayClubId: string };
export type GenerationInput = {
  clubCount: number;
  formatCode: string;
  legs: number;
  clubs: readonly FixtureClub[];
};

/** D093: deterministic pairings only; allocation and persistence belong to the caller. */
export function generateFixtures(input: GenerationInput) {
  if (
    !Number.isInteger(input.clubCount) ||
    input.clubCount < 4 ||
    input.clubCount > 20 ||
    input.clubCount % 2 !== 0
  )
    throw invalid('Chỉ hỗ trợ số câu lạc bộ chẵn từ 4 đến 20.');
  if (
    input.formatCode !== 'DOUBLE_ROUND_ROBIN' ||
    input.legs !== 2 ||
    input.clubs.length !== input.clubCount
  )
    throw invalid('Thể thức hoặc số câu lạc bộ không được hỗ trợ.');
  const ordered = Array.from(input.clubs, (c) => {
    if (!c || typeof c.id !== 'string' || typeof c.code !== 'string') throw invalid();
    return { id: uuid(c.id), code: masterCode(c.code) };
  }).sort((a, b) => (a.code < b.code ? -1 : a.code > b.code ? 1 : 0));
  if (
    new Set(ordered.map((c) => c.id)).size !== input.clubCount ||
    new Set(ordered.map((c) => c.code)).size !== input.clubCount
  )
    throw invalid('Câu lạc bộ không được trùng lặp.');
  const rotation = ordered.map((c) => c.id);
  const firstLeg: Fixture[] = [];
  for (let r = 0; r < input.clubCount - 1; r++) {
    for (let i = 0; i < input.clubCount / 2; i++) {
      const pair = [rotation[i], rotation[input.clubCount - 1 - i]];
      firstLeg.push({
        roundNumber: r + 1,
        homeClubId: pair[(r + i) % 2],
        awayClubId: pair[1 - ((r + i) % 2)],
      });
    }
    rotation.splice(1, 0, rotation.pop()!);
  }
  return {
    algorithmVersion: 'CIRCLE_V1' as const,
    inputOrder: ordered.map((c) => c.id),
    fixtures: [
      ...firstLeg,
      ...firstLeg.map((f) => ({
        roundNumber: f.roundNumber + input.clubCount - 1,
        homeClubId: f.awayClubId,
        awayClubId: f.homeClubId,
      })),
    ],
  };
}

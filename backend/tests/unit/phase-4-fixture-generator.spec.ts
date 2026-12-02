import { generateFixtures } from '../../src/scheduling/fixture-generator';

const clubs = Array.from({ length: 20 }, (_, i) => ({
  id: `00000000-0000-4000-8000-${String(i + 1).padStart(12, '0')}`,
  code: `C${String(i + 1).padStart(2, '0')}`,
}));

describe('D093 deterministic fixture generation', () => {
  const input = {
    clubCount: 4,
    formatCode: 'DOUBLE_ROUND_ROBIN',
    legs: 2,
    clubs: clubs.slice(0, 4),
  };
  it.each([
    { clubs: Array<(typeof clubs)[number]>(4) },
    {
      clubs: Object.assign(Array<(typeof clubs)[number]>(4), {
        0: clubs[0],
        1: clubs[1],
        2: clubs[2],
      }),
    },
    { formatCode: 'SINGLE_ROUND_ROBIN' },
    { legs: 1 },
    { clubs: clubs.slice(0, 3) },
    { clubs: [clubs[0], clubs[0], clubs[2], clubs[3]] },
    { clubs: [clubs[0], { ...clubs[1], code: ' c01 ' }, clubs[2], clubs[3]] },
    { clubs: [clubs[0], { ...clubs[1], id: 'invalid' }, clubs[2], clubs[3]] },
  ])('rejects invalid generation input %j', (changes) => {
    expect(() => generateFixtures({ ...input, ...changes })).toThrow();
  });
  it.each([4, 6, 8, 10, 12, 14, 16, 18, 20])(
    'retains every structural invariant for N=%s',
    (clubCount) => {
      const selected = clubs.slice(0, clubCount);
      const result = generateFixtures({ ...input, clubCount, clubs: selected });
      expect(result).toEqual(
        generateFixtures({
          ...input,
          clubCount,
          clubs: [...selected].reverse().map((c) => ({ ...c, code: ` ${c.code.toLowerCase()} ` })),
        }),
      );
      expect(result.fixtures).toHaveLength(clubCount * (clubCount - 1));
      const firstLegCount = (clubCount * (clubCount - 1)) / 2;
      for (let i = 0; i < firstLegCount; i++) {
        const first = result.fixtures[i];
        expect(result.fixtures[firstLegCount + i]).toEqual({
          roundNumber: first.roundNumber + clubCount - 1,
          homeClubId: first.awayClubId,
          awayClubId: first.homeClubId,
        });
      }
      const directed = new Set(result.fixtures.map((f) => `${f.homeClubId}/${f.awayClubId}`));
      expect(directed.size).toBe(clubCount * (clubCount - 1));
      for (let round = 1; round <= 2 * (clubCount - 1); round++) {
        const fixtures = result.fixtures.filter((f) => f.roundNumber === round);
        expect(fixtures).toHaveLength(clubCount / 2);
        expect(new Set(fixtures.flatMap((f) => [f.homeClubId, f.awayClubId])).size).toBe(clubCount);
      }
      for (const club of selected) {
        expect(result.fixtures.filter((f) => f.homeClubId === club.id)).toHaveLength(clubCount - 1);
        expect(result.fixtures.filter((f) => f.awayClubId === club.id)).toHaveLength(clubCount - 1);
      }
      for (const f of result.fixtures) {
        expect(f.homeClubId).not.toBe(f.awayClubId);
        expect(directed.has(`${f.awayClubId}/${f.homeClubId}`)).toBe(true);
      }
    },
  );
  it.each([3, 5, 22, 0, 4.5])('rejects unsupported count %s without output', (clubCount) => {
    expect(() =>
      generateFixtures({
        clubCount,
        formatCode: 'DOUBLE_ROUND_ROBIN',
        legs: 2,
        clubs: clubs.slice(0, clubCount),
      }),
    ).toThrow();
  });
  it('reproduces the approved four-club circle/index example and reversed legs', () => {
    const result = generateFixtures({
      clubCount: 4,
      formatCode: 'DOUBLE_ROUND_ROBIN',
      legs: 2,
      clubs: clubs.slice(0, 4).reverse(),
    });
    expect(result.algorithmVersion).toBe('CIRCLE_V1');
    expect(result.inputOrder).toEqual(clubs.slice(0, 4).map((c) => c.id));
    expect(
      result.fixtures.map((f) => [
        f.roundNumber,
        Number(f.homeClubId.slice(-2)),
        Number(f.awayClubId.slice(-2)),
      ]),
    ).toEqual([
      [1, 1, 4],
      [1, 3, 2],
      [2, 3, 1],
      [2, 4, 2],
      [3, 1, 2],
      [3, 4, 3],
      [4, 4, 1],
      [4, 2, 3],
      [5, 1, 3],
      [5, 2, 4],
      [6, 2, 1],
      [6, 3, 4],
    ]);
  });
});

import {
  validateSchedule,
  type ScheduleValidationInput,
} from '../../src/scheduling/schedule-validation';
import { generateFixtures } from '../../src/scheduling/fixture-generator';

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const item = (n: number, at: string | null, home = 1, away = 2, stadium = 10) => ({
  id: id(n),
  roundNumber: n,
  homeClubId: id(home),
  awayClubId: id(away),
  scheduledAt: at,
  stadiumId: id(stadium),
});
const base: ScheduleValidationInput = {
  items: [item(30, '2026-08-20T10:00:00Z')],
  planning: { plannedMinutes: 90, preparationMinutes: 0, releaseMinutes: 0 },
  now: new Date('2026-08-10T10:00:00Z'),
  seasonStart: '2026-08-01',
  seasonEnd: '2027-05-31',
  approved: [],
};

describe('D061 whole-set schedule validation', () => {
  it('treats letter-containing UUID case consistently for structure and replacement sets', () => {
    const clubs = [1, 2, 3, 4].map((n) => ({
      id: id(n).replace('00000000', 'abcdefab'),
      code: `C${n}`,
    }));
    const generated = generateFixtures({
      clubCount: 4,
      formatCode: 'DOUBLE_ROUND_ROBIN',
      legs: 2,
      clubs,
    });
    const items = generated.fixtures.map((f, n) => ({
      ...f,
      id: id(n + 30),
      scheduledAt: null,
      stadiumId: null,
    }));
    const lower = validateSchedule({ ...base, items, structure: { clubs } });
    expect(
      validateSchedule({
        ...base,
        items,
        structure: { clubs: clubs.map((c) => ({ ...c, id: c.id.toUpperCase() })) },
      }),
    ).toEqual(lower);
    const matchId = clubs[0].id;
    const other = {
      ...base.items[0],
      id: id(99),
      matchId: matchId.toUpperCase(),
      readable: true,
      planning: base.planning,
    };
    expect(
      validateSchedule({ ...base, approved: [other], replacedMatchIds: [matchId] }).isValid,
    ).toBe(true);
  });
  it('keeps full fixture and related-finding order stable independently of input enumeration', () => {
    const items = [item(31, '2026-08-20T10:00:00Z'), base.items[0]];
    const approved = [98, 99].map((n) => ({
      ...item(n, '2026-08-20T10:00:00Z'),
      readable: true,
      planning: base.planning,
    }));
    expect(validateSchedule({ ...base, items, approved })).toEqual(
      validateSchedule({ ...base, items: [...items].reverse(), approved: [...approved].reverse() }),
    );
  });
  it('orders a partial round by normalized home Club code, then by item ID', () => {
    const sameRound = { roundNumber: 1 };
    const result = validateSchedule({
      ...base,
      items: [
        { ...item(30, '2026-08-20T10:00:00Z', 1, 2), ...sameRound },
        { ...item(32, '2026-08-22T10:00:00Z', 3, 4), ...sameRound },
        { ...item(31, '2026-08-21T10:00:00Z', 3, 4), ...sameRound },
      ],
      homeClubCodes: [
        { id: id(1), code: 'B' },
        { id: id(3), code: ' a ' },
      ],
    });
    expect(result.fixtures.map((fixture) => fixture.id)).toEqual([id(31), id(32), id(30)]);
    expect(result.isValid).toBe(true);
  });
  it.each([
    { items: [{ ...base.items[0], scheduledAt: '2026-02-30T10:00:00Z' }] },
    { items: [{ ...base.items[0], scheduledAt: '2026-08-20T10:00:00+07:00' }] },
    { items: [{ ...base.items[0], stadiumId: 'invalid' }] },
    { planning: { plannedMinutes: 0, preparationMinutes: 0, releaseMinutes: 0 } },
    { planning: { plannedMinutes: 90, preparationMinutes: -1, releaseMinutes: 0 } },
  ])('rejects invalid allocation field types/IDs/parameters %j', (changes) => {
    expect(() => validateSchedule({ ...base, ...changes })).toThrow();
  });
  it('identifies invalid whole-season structure without truncating any fixture findings', () => {
    const clubs = [1, 2, 3, 4].map((n) => ({ id: id(n), code: `C${n}` }));
    const generated = generateFixtures({
      clubCount: 4,
      formatCode: 'DOUBLE_ROUND_ROBIN',
      legs: 2,
      clubs,
    });
    const items = generated.fixtures.map((f, n) => ({
      ...f,
      id: id(n + 30),
      scheduledAt: null,
      stadiumId: null,
    }));
    expect(
      validateSchedule({ ...base, items, structure: { clubs } })
        .fixtures.flatMap((f) => f.findings)
        .some((f) => f.code === 'INVALID_STRUCTURE'),
    ).toBe(false);
    items[0] = { ...items[0], homeClubId: items[0].awayClubId };
    const result = validateSchedule({ ...base, items, structure: { clubs } });
    expect(result.fixtures[0].findings.map((f) => f.code)).toContain('INVALID_STRUCTURE');
    expect(result.isValid).toBe(false);
  });
  it('returns all 380 incomplete fixture groups with equality/past errors and Vietnam date warnings', () => {
    const items = Array.from({ length: 380 }, (_, n) => item(n + 30, null));
    const result = validateSchedule({ ...base, items });
    expect(result.fixtures).toHaveLength(380);
    expect(result.errorCount).toBe(380);
    expect(result.isComplete).toBe(false);
    const equality = validateSchedule({ ...base, items: [item(30, base.now.toISOString())] });
    expect(equality.fixtures[0].findings.map((x) => x.code)).toContain('KICKOFF_NOT_FUTURE');
    const outside = validateSchedule({
      ...base,
      seasonStart: '2026-08-21',
      items: [item(30, '2026-08-20T16:59:59Z')],
    });
    expect(outside.warningCount).toBe(1);
    expect(outside.isValid).toBe(true);
    expect(
      validateSchedule({
        ...base,
        seasonStart: '2026-08-21',
        items: [item(30, '2026-08-20T17:00:00Z')],
      }).warningCount,
    ).toBe(0);
  });
  it('uses the other season frozen duration and hides inaccessible conflicting identities', () => {
    const approved = {
      ...item(99, '2026-08-20T08:00:00Z', 2, 3, 11),
      matchId: id(100),
      planning: { plannedMinutes: 180, preparationMinutes: 0, releaseMinutes: 0 },
      readable: false,
      label: 'PRIVATE SEASON',
    };
    const result = validateSchedule({ ...base, approved: [approved] });
    expect(result.errorCount).toBe(1);
    expect(result.fixtures[0].findings[0]).toEqual({
      field: 'scheduledAt',
      code: 'CLUB_CONFLICT',
      severity: 'ERROR',
      message: 'Tài nguyên đã được sử dụng trong lịch đã duyệt.',
    });
    expect(JSON.stringify(result)).not.toContain(approved.id);
    expect(JSON.stringify(result)).not.toContain('PRIVATE');
    expect(
      validateSchedule({ ...base, approved: [approved], replacedMatchIds: [approved.matchId] })
        .isValid,
    ).toBe(true);
  });
  it('projects labels and both intervals only for an authorized conflicting fixture', () => {
    const other = {
      ...item(99, '2026-08-20T09:00:00Z', 2, 3),
      planning: { plannedMinutes: 120, preparationMinutes: 30, releaseMinutes: 15 },
      readable: true,
      label: 'Vòng 2: C2 – C3',
    };
    const result = validateSchedule({ ...base, approved: [other] });
    expect(result.fixtures[0].findings[0]).toMatchObject({
      relatedItemIds: [other.id],
      conflicts: [
        {
          itemId: other.id,
          label: other.label,
          clubInterval: ['2026-08-20T09:00:00.000Z', '2026-08-20T11:00:00.000Z'],
          stadiumInterval: ['2026-08-20T08:30:00.000Z', '2026-08-20T11:15:00.000Z'],
        },
      ],
    });
  });
  it('replaces the complete affected set before validating a two-match swap', () => {
    const a = { ...item(30, '2026-08-20T10:00:00Z', 1, 2), matchId: id(130) };
    const b = { ...item(31, '2026-08-20T13:00:00Z', 3, 4), matchId: id(131) };
    const approved = [a, b].map((x) => ({ ...x, readable: true, planning: base.planning }));
    expect(
      validateSchedule({
        ...base,
        items: [
          { ...a, scheduledAt: b.scheduledAt },
          { ...b, scheduledAt: a.scheduledAt },
        ],
        approved,
        replacedMatchIds: [a.matchId, b.matchId],
      }).isValid,
    ).toBe(true);
  });
  it.each([
    ['club overlap', item(31, '2026-08-20T11:29:00Z', 2, 3, 11), base.planning, 'CLUB_CONFLICT'],
    ['stadium overlap', item(31, '2026-08-20T11:29:00Z', 3, 4), base.planning, 'STADIUM_CONFLICT'],
    [
      'buffer-only overlap',
      item(31, '2026-08-20T11:30:00Z', 3, 4),
      { plannedMinutes: 90, preparationMinutes: 30, releaseMinutes: 30 },
      'STADIUM_CONFLICT',
    ],
  ] as const)('reports both affected items for %s', (_, next, planning, code) => {
    const result = validateSchedule({ ...base, planning, items: [...base.items, next] });
    expect(result.isValid).toBe(false);
    expect(result.fixtures.map((f) => f.findings.map((x) => x.code))).toEqual([[code], [code]]);
  });
  it('permits half-open club and stadium adjacency with zero buffers', () => {
    const result = validateSchedule({
      ...base,
      items: [...base.items, item(31, '2026-08-20T11:30:00Z')],
    });
    expect(result.isValid).toBe(true);
    expect(result.errorCount).toBe(0);
    expect(result.totalFixtures).toBe(2);
    expect(
      validateSchedule({
        ...base,
        planning: { plannedMinutes: 90, preparationMinutes: 30, releaseMinutes: 30 },
        items: [...base.items, item(31, '2026-08-20T12:30:00Z', 3, 4)],
      }).isValid,
    ).toBe(true);
    const other = {
      ...item(99, '2026-08-20T08:00:00Z', 3, 4),
      planning: { plannedMinutes: 90, preparationMinutes: 0, releaseMinutes: 31 },
      readable: false,
    };
    expect(validateSchedule({ ...base, approved: [other] }).fixtures[0].findings[0].code).toBe(
      'STADIUM_CONFLICT',
    );
  });
});

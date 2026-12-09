import type { Fixture, FixtureClub } from './fixture-generator';
import { isISO8601 } from 'class-validator';
import { invalid, uuid } from '../identity-access/accounts.dto';

/** Strict UTC input; JavaScript's normalization of impossible dates must never save a Draft. */
export function parseScheduleInstant(value: string): Date {
  if (
    typeof value !== 'string' ||
    !/^\d{4}-\d{2}-\d{2}T(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d{1,3})?Z$/.test(value) ||
    !isISO8601(value, { strict: true, strictSeparator: true })
  )
    throw invalid();
  return new Date(value);
}

export type PlanningMinutes = {
  plannedMinutes: number;
  preparationMinutes: number;
  releaseMinutes: number;
};
export type AllocationItem = Fixture & {
  id: string;
  scheduledAt: string | null;
  stadiumId: string | null;
  matchId?: string;
  label?: string;
};
export type ApprovedAllocation = AllocationItem & {
  planning: PlanningMinutes;
  readable: boolean;
  label?: string;
};
export type ScheduleValidationInput = {
  items: readonly AllocationItem[];
  planning: PlanningMinutes;
  now: Date;
  seasonStart: string;
  seasonEnd: string;
  approved: readonly ApprovedAllocation[];
  replacedMatchIds?: readonly string[];
  homeClubCodes?: readonly FixtureClub[];
  structure?: { clubs: readonly FixtureClub[] };
};
export type ScheduleFinding = {
  field: string;
  code: string;
  message: string;
  severity: 'ERROR' | 'WARNING';
  relatedItemIds?: string[];
  conflicts?: {
    itemId: string;
    label: string;
    clubInterval: string[];
    stadiumInterval: string[];
  }[];
};

function conflictProjection(item: AllocationItem, planning: PlanningMinutes, label?: string) {
  const start = Date.parse(item.scheduledAt!);
  return {
    itemId: item.id,
    label: label ?? `Vòng ${item.roundNumber}`,
    clubInterval: [
      new Date(start).toISOString(),
      new Date(start + planning.plannedMinutes * 60000).toISOString(),
    ],
    stadiumInterval: [
      new Date(start - planning.preparationMinutes * 60000).toISOString(),
      new Date(start + (planning.plannedMinutes + planning.releaseMinutes) * 60000).toISOString(),
    ],
  };
}

function checkPlanning(planning: PlanningMinutes) {
  if (
    ![planning.plannedMinutes, planning.preparationMinutes, planning.releaseMinutes].every(
      Number.isSafeInteger,
    ) ||
    planning.plannedMinutes <= 0 ||
    planning.preparationMinutes < 0 ||
    planning.releaseMinutes < 0
  )
    throw invalid();
}
function normalizedAllocation(item: AllocationItem): AllocationItem {
  if (
    !item ||
    typeof item !== 'object' ||
    !Number.isInteger(item.roundNumber) ||
    ![item.id, item.homeClubId, item.awayClubId].every((x) => typeof x === 'string') ||
    (item.stadiumId !== null && typeof item.stadiumId !== 'string')
  )
    throw invalid();
  return {
    ...item,
    ...(item.matchId ? { matchId: uuid(item.matchId) } : {}),
    id: uuid(item.id),
    homeClubId: uuid(item.homeClubId),
    awayClubId: uuid(item.awayClubId),
    stadiumId: item.stadiumId === null ? null : uuid(item.stadiumId),
    scheduledAt:
      item.scheduledAt === null ? null : parseScheduleInstant(item.scheduledAt).toISOString(),
  };
}

function overlaps(
  a: AllocationItem,
  ap: PlanningMinutes,
  b: AllocationItem,
  bp: PlanningMinutes,
  stadium: boolean,
) {
  if (!a.scheduledAt || !b.scheduledAt) return false;
  const startA = Date.parse(a.scheduledAt),
    startB = Date.parse(b.scheduledAt);
  return (
    startA - (stadium ? ap.preparationMinutes : 0) * 60000 <
      startB + (bp.plannedMinutes + (stadium ? bp.releaseMinutes : 0)) * 60000 &&
    startB - (stadium ? bp.preparationMinutes : 0) * 60000 <
      startA + (ap.plannedMinutes + (stadium ? ap.releaseMinutes : 0)) * 60000
  );
}

function conflicts(a: AllocationItem, ap: PlanningMinutes, b: AllocationItem, bp: PlanningMinutes) {
  const result: string[] = [];
  if (
    [a.homeClubId, a.awayClubId].some((c) => c === b.homeClubId || c === b.awayClubId) &&
    overlaps(a, ap, b, bp, false)
  )
    result.push('CLUB_CONFLICT');
  if (a.stadiumId && a.stadiumId === b.stadiumId && overlaps(a, ap, b, bp, true))
    result.push('STADIUM_CONFLICT');
  return result;
}

/** Pure complete-set findings; the caller supplies authorized current approved allocations. */
export function validateSchedule(input: ScheduleValidationInput) {
  checkPlanning(input.planning);
  const fixtures = Array.from(input.items, (item) => ({
    ...normalizedAllocation(item),
    findings: [] as ScheduleFinding[],
  }));
  const textOrder = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);
  const clubCodes = new Map(
    (input.homeClubCodes ?? input.structure?.clubs)?.map((c) => [
      uuid(c.id),
      c.code.trim().toUpperCase(),
    ]),
  );
  fixtures.sort(
    (a, b) =>
      a.roundNumber - b.roundNumber ||
      textOrder(
        clubCodes.get(a.homeClubId) ?? a.homeClubId,
        clubCodes.get(b.homeClubId) ?? b.homeClubId,
      ) ||
      textOrder(a.id, b.id),
  );
  if (new Set(fixtures.map((i) => i.id)).size !== fixtures.length) throw invalid();
  const approved = Array.from(input.approved, (other) => {
    checkPlanning(other.planning);
    return { ...other, ...normalizedAllocation(other) };
  });
  approved.sort((a, b) => textOrder(a.id, b.id));
  const replacedMatches = new Set(input.replacedMatchIds?.map(uuid));
  const generalFindings: ScheduleFinding[] = [];
  if (input.structure) {
    const clubs = new Set(input.structure.clubs.map((c) => uuid(c.id)));
    const n = clubs.size;
    const structureError: ScheduleFinding = {
      field: 'structure',
      code: 'INVALID_STRUCTURE',
      message: 'Cấu trúc vòng đấu hoặc cặp thi đấu không hợp lệ.',
      severity: 'ERROR',
    };
    if (
      n !== input.structure.clubs.length ||
      n < 4 ||
      n > 20 ||
      n % 2 ||
      fixtures.length !== n * (n - 1)
    )
      generalFindings.push(structureError);
    const pairs = new Map<string, number>();
    for (const f of fixtures)
      pairs.set(
        `${f.homeClubId}/${f.awayClubId}`,
        (pairs.get(`${f.homeClubId}/${f.awayClubId}`) ?? 0) + 1,
      );
    for (const f of fixtures) {
      const round = fixtures.filter((other) => other.roundNumber === f.roundNumber);
      if (
        !clubs.has(f.homeClubId) ||
        !clubs.has(f.awayClubId) ||
        f.homeClubId === f.awayClubId ||
        !Number.isInteger(f.roundNumber) ||
        f.roundNumber < 1 ||
        f.roundNumber > 2 * (n - 1) ||
        round.length !== n / 2 ||
        new Set(round.flatMap((x) => [x.homeClubId, x.awayClubId])).size !== n ||
        pairs.get(`${f.homeClubId}/${f.awayClubId}`) !== 1 ||
        pairs.get(`${f.awayClubId}/${f.homeClubId}`) !== 1
      )
        f.findings.push(structureError);
    }
  }
  for (const item of fixtures) {
    if (!item.scheduledAt)
      item.findings.push({
        field: 'scheduledAt',
        code: 'REQUIRED',
        message: 'Chưa nhập giờ thi đấu.',
        severity: 'ERROR',
      });
    else {
      if (Date.parse(item.scheduledAt) <= input.now.getTime())
        item.findings.push({
          field: 'scheduledAt',
          code: 'KICKOFF_NOT_FUTURE',
          message: 'Giờ thi đấu phải sau thời điểm hiện tại.',
          severity: 'ERROR',
        });
      const day = new Date(Date.parse(item.scheduledAt) + 7 * 3600000).toISOString().slice(0, 10);
      if (day < input.seasonStart || day > input.seasonEnd)
        item.findings.push({
          field: 'scheduledAt',
          code: 'OUTSIDE_SEASON',
          message: 'Ngày thi đấu nằm ngoài khoảng ngày mùa giải; cần được xem xét khi duyệt.',
          severity: 'WARNING',
        });
    }
    if (!item.stadiumId)
      item.findings.push({
        field: 'stadiumId',
        code: 'REQUIRED',
        message: 'Chưa chọn sân thi đấu.',
        severity: 'ERROR',
      });
    for (const other of approved) {
      if (other.matchId && replacedMatches.has(other.matchId)) continue;
      for (const code of conflicts(item, input.planning, other, other.planning))
        item.findings.push({
          field: 'scheduledAt',
          code,
          severity: 'ERROR',
          message: 'Tài nguyên đã được sử dụng trong lịch đã duyệt.',
          ...(other.readable
            ? {
                relatedItemIds: [other.id],
                conflicts: [conflictProjection(other, other.planning, other.label)],
              }
            : {}),
        });
    }
  }
  for (let i = 0; i < fixtures.length; i++) {
    for (let j = i + 1; j < fixtures.length; j++) {
      for (const code of conflicts(fixtures[i], input.planning, fixtures[j], input.planning)) {
        for (const [item, other] of [
          [fixtures[i], fixtures[j]],
          [fixtures[j], fixtures[i]],
        ])
          item.findings.push({
            field: 'scheduledAt',
            code,
            message: 'Lịch sử dụng câu lạc bộ hoặc sân bị trùng.',
            severity: 'ERROR',
            relatedItemIds: [other.id],
            conflicts: [conflictProjection(other, input.planning, other.label)],
          });
      }
    }
  }
  const errorCount = [...generalFindings, ...fixtures.flatMap((f) => f.findings)].filter(
    (f) => f.severity === 'ERROR',
  ).length;
  const warningCount = fixtures
    .flatMap((f) => f.findings)
    .filter((f) => f.severity === 'WARNING').length;
  return {
    totalFixtures: fixtures.length,
    errorCount,
    warningCount,
    isComplete: fixtures.every((f) => f.scheduledAt !== null && f.stadiumId !== null),
    isValid: errorCount === 0,
    fixtures,
    generalFindings,
  };
}

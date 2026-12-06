import type { Prisma, PrismaClient } from '../generated/prisma/client';

export type PublicClubLogo = {
  id: string;
  url: string;
  width: number;
  height: number;
};

export type PublicClub = {
  id: string;
  name: string;
  abbreviation: string;
  logo: PublicClubLogo | null;
};

export type PublicStadium = {
  id: string;
  code: string;
  name: string;
};

export type PublicMatchProjection = {
  id: string;
  roundNumber: number;
  state: string;
  scheduledAt: string | null;
  stadium: PublicStadium | null;
  homeClub: PublicClub;
  awayClub: PublicClub;
  scheduleStatusText: string | null;
  previousSchedule: {
    scheduledAt: string | null;
    stadium: PublicStadium | null;
  } | null;
};

type SnapshotLogoInput = {
  id: string;
  width: number;
  height: number;
} | null;

type SnapshotClub = {
  id: string;
  name: string;
  abbreviation: string;
};

type SnapshotObject = {
  homeClub?: unknown;
  awayClub?: unknown;
  stadium?: unknown;
};

function readClub(value: unknown, logo: SnapshotLogoInput): PublicClub {
  const raw =
    value && typeof value === 'object' && !Array.isArray(value)
      ? (value as Partial<SnapshotClub>)
      : {};
  return {
    id: typeof raw.id === 'string' ? raw.id : '',
    name: typeof raw.name === 'string' ? raw.name : '',
    abbreviation: typeof raw.abbreviation === 'string' ? raw.abbreviation : '',
    logo: logo
      ? {
          id: logo.id,
          url: `/api/v1/media/${logo.id}`,
          width: logo.width,
          height: logo.height,
        }
      : null,
  };
}

function readStadium(value: unknown): PublicStadium | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const raw = value as Partial<PublicStadium>;
  if (typeof raw.id !== 'string' || typeof raw.code !== 'string' || typeof raw.name !== 'string')
    return null;
  return { id: raw.id, code: raw.code, name: raw.name };
}

/** Projects a single official Match revision into the public UC15 allowlist without internal fields. */
export function projectPublicMatch(
  row: {
    id: string;
    roundNumber: number;
    state: string;
    scheduledAt: Date | null;
    allocationState: string;
    officialSnapshot: unknown;
  },
  homeLogo: SnapshotLogoInput,
  awayLogo: SnapshotLogoInput,
): PublicMatchProjection {
  const snapshot =
    row.officialSnapshot &&
    typeof row.officialSnapshot === 'object' &&
    !Array.isArray(row.officialSnapshot)
      ? (row.officialSnapshot as SnapshotObject)
      : {};
  const homeClub = readClub(snapshot.homeClub, homeLogo);
  const awayClub = readClub(snapshot.awayClub, awayLogo);
  const historicalStadium = readStadium(snapshot.stadium);
  const instant = row.scheduledAt?.toISOString() ?? null;
  const postponed = row.state === 'POSTPONED' || row.allocationState === 'RELEASED';

  if (postponed) {
    return {
      id: row.id,
      roundNumber: row.roundNumber,
      state: row.state,
      scheduledAt: null,
      stadium: null,
      homeClub,
      awayClub,
      scheduleStatusText: 'Hoãn thi đấu — chưa xác định lịch mới',
      previousSchedule: {
        scheduledAt: instant,
        stadium: historicalStadium,
      },
    };
  }

  return {
    id: row.id,
    roundNumber: row.roundNumber,
    state: row.state,
    scheduledAt: instant,
    stadium: historicalStadium,
    homeClub,
    awayClub,
    scheduleStatusText: null,
    previousSchedule: null,
  };
}

/** Reads the scheduling-owned public projection of published season Matches for UC15 consumers. */
export async function readPublicSeasonSchedule(
  db: PrismaClient | Prisma.TransactionClient,
  seasonId: string,
): Promise<PublicMatchProjection[]> {
  const matches = await db.match.findMany({
    where: { seasonId },
    include: { round: true, currentScheduleRevision: true },
    orderBy: [
      { round: { number: 'asc' } },
      { approvedDraftItem: { homeBasis: { club: { code: 'asc' } } } },
      { id: 'asc' },
    ],
  });
  if (matches.length === 0) return [];
  const clubIds = [...new Set(matches.flatMap((m) => [m.homeClubId, m.awayClubId]))];
  const clubs = await db.club.findMany({
    where: { id: { in: clubIds } },
    select: {
      id: true,
      currentLogo: { select: { id: true, width: true, height: true } },
    },
  });
  const logoByClubId = new Map(clubs.map((c) => [c.id, c.currentLogo]));
  return matches.map((m) => {
    const rev = m.currentScheduleRevision;
    if (!rev) throw new Error(`Published match ${m.id} is missing currentScheduleRevision.`);
    return projectPublicMatch(
      {
        id: m.id,
        roundNumber: m.round.number,
        state: m.state,
        scheduledAt: rev.scheduledAt,
        allocationState: rev.allocationState,
        officialSnapshot: rev.officialSnapshot,
      },
      logoByClubId.get(m.homeClubId) ?? null,
      logoByClubId.get(m.awayClubId) ?? null,
    );
  });
}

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

export type OfficialSnapshotClub = {
  id: string;
  name: string;
  abbreviation: string;
};

export type OfficialSnapshotDescriptors = {
  homeClub: OfficialSnapshotClub;
  awayClub: OfficialSnapshotClub;
  stadium: PublicStadium | null;
};

export type SnapshotLogoInput = {
  id: string;
  width: number;
  height: number;
  contentDeletedAt?: Date | null;
} | null;

type SnapshotObject = {
  homeClub?: unknown;
  awayClub?: unknown;
  stadium?: unknown;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

function parseClubDescriptor(value: unknown): OfficialSnapshotClub | null {
  if (!isRecord(value)) return null;
  const raw = value as Partial<OfficialSnapshotClub>;
  if (
    !isNonEmptyString(raw.id) ||
    !isNonEmptyString(raw.name) ||
    !isNonEmptyString(raw.abbreviation)
  )
    return null;
  return { id: raw.id, name: raw.name, abbreviation: raw.abbreviation };
}

function parseStadiumDescriptor(value: unknown): PublicStadium | null {
  if (!isRecord(value)) return null;
  const raw = value as Partial<PublicStadium>;
  if (!isNonEmptyString(raw.id) || !isNonEmptyString(raw.code) || !isNonEmptyString(raw.name))
    return null;
  return { id: raw.id, code: raw.code, name: raw.name };
}

/** Older schedule snapshots omitted home grounds that were never allocated. */
export function readApplicationHomeStadium(snapshot: unknown, homeStadiumId: string) {
  const stadium = isRecord(snapshot) ? parseStadiumDescriptor(snapshot.homeStadium) : null;
  return stadium?.id === homeStadiumId ? stadium : null;
}

function readClubDescriptor(value: unknown, field: 'homeClub' | 'awayClub'): OfficialSnapshotClub {
  const club = parseClubDescriptor(value);
  if (!club) throw new Error(`Published schedule snapshot has invalid ${field} descriptor.`);
  return club;
}

function readStadiumDescriptor(value: unknown): PublicStadium | null {
  if (value === undefined || value === null) return null;
  const stadium = parseStadiumDescriptor(value);
  if (!stadium) throw new Error('Published schedule snapshot has invalid stadium descriptor.');
  return stadium;
}

/** Extracts strictly allowlisted immutable Club/Stadium descriptors from an officialSnapshot. */
export function readOfficialSnapshotDescriptors(
  officialSnapshot: unknown,
): OfficialSnapshotDescriptors {
  if (!isRecord(officialSnapshot))
    throw new Error('Published schedule revision is missing officialSnapshot.');
  const snapshot = officialSnapshot as SnapshotObject;
  return {
    homeClub: readClubDescriptor(snapshot.homeClub, 'homeClub'),
    awayClub: readClubDescriptor(snapshot.awayClub, 'awayClub'),
    stadium: readStadiumDescriptor(snapshot.stadium),
  };
}

/** Extracts immutable Club and Stadium descriptors frozen on an approved initial ScheduleVersion. */
export function readApprovedVersionDescriptors(officialSnapshot: unknown): {
  clubsById: Map<string, OfficialSnapshotClub>;
  stadiumsById: Map<string, PublicStadium>;
} {
  const clubsById = new Map<string, OfficialSnapshotClub>();
  const stadiumsById = new Map<string, PublicStadium>();
  if (!isRecord(officialSnapshot)) return { clubsById, stadiumsById };
  const raw = officialSnapshot as { participationBasis?: unknown; stadiums?: unknown };
  if (Array.isArray(raw.participationBasis)) {
    for (const entry of raw.participationBasis) {
      const club = isRecord(entry) ? parseClubDescriptor(entry.club) : null;
      if (club) clubsById.set(club.id, club);
    }
  }
  if (Array.isArray(raw.stadiums)) {
    for (const entry of raw.stadiums) {
      const stadium = parseStadiumDescriptor(entry);
      if (stadium) stadiumsById.set(stadium.id, stadium);
    }
  }
  return { clubsById, stadiumsById };
}

function withCurrentLogo(club: OfficialSnapshotClub, logo: SnapshotLogoInput): PublicClub {
  return {
    ...club,
    logo:
      logo && !logo.contentDeletedAt
        ? {
            id: logo.id,
            url: `/api/v1/media/${logo.id}`,
            width: logo.width,
            height: logo.height,
          }
        : null,
  };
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
  const descriptors = readOfficialSnapshotDescriptors(row.officialSnapshot);
  const homeClub = withCurrentLogo(descriptors.homeClub, homeLogo);
  const awayClub = withCurrentLogo(descriptors.awayClub, awayLogo);
  const instant = row.scheduledAt?.toISOString() ?? null;
  const postponed = row.state === 'POSTPONED';

  if (postponed || row.allocationState === 'RELEASED') {
    return {
      id: row.id,
      roundNumber: row.roundNumber,
      state: row.state,
      scheduledAt: null,
      stadium: null,
      homeClub,
      awayClub,
      scheduleStatusText: postponed
        ? 'Hoãn thi đấu — chưa xác định lịch mới'
        : 'Đã thi đấu — lịch đã được đối soát',
      previousSchedule: {
        scheduledAt: instant,
        stadium: descriptors.stadium,
      },
    };
  }

  if (!instant || !descriptors.stadium)
    throw new Error(`Allocated match ${row.id} is missing scheduled time or stadium descriptor.`);

  return {
    id: row.id,
    roundNumber: row.roundNumber,
    state: row.state,
    scheduledAt: instant,
    stadium: descriptors.stadium,
    homeClub,
    awayClub,
    scheduleStatusText: null,
    previousSchedule: null,
  };
}

export type ScheduleRevisionOrigin = 'INITIAL' | 'CHANGE' | 'RECONCILIATION';

export type ScheduleRevisionSummary = {
  id: string;
  number: number;
  origin: ScheduleRevisionOrigin;
  scheduledAt: string | null;
  allocationState: string;
  stadiumName: string | null;
  createdAt: string;
  decidedAt: string | null;
};

export type ScheduleRevisionHistoryItem = ScheduleRevisionSummary & {
  reconciliation: {
    id: string;
    historicalScheduleRevisionId: string;
    erroneousScheduleRevisionId: string;
    authorizingReportVersionId: string;
    reconciledAt: string;
  } | null;
};

export type ScheduleReconciliationReviewProjection = {
  status: 'REQUESTED' | 'RECONCILED';
  historicalScheduleRevisionId: string | null;
  historicalSchedule: ScheduleRevisionSummary | null;
  erroneousScheduleRevisionId: string | null;
  erroneousSchedule: ScheduleRevisionSummary | null;
  noPlayEvidenceSummary: string | null;
  noPlayEvidenceReference: string | null;
  noPlayEvidenceCheckedAt: string | null;
  discrepancyReason: string | null;
  reconciliationId: string | null;
  reconciledAt: string | null;
  authorizingReportVersionId: string | null;
  authorizingReportVersionNumber: number | null;
  consequence: string;
};

export function scheduleRevisionOrigin(row: {
  initialVersionId: string | null;
  changeVersionId: string | null;
  reconciliationId: string | null;
}): ScheduleRevisionOrigin {
  if (row.reconciliationId) return 'RECONCILIATION';
  if (row.changeVersionId) return 'CHANGE';
  return 'INITIAL';
}

export function projectScheduleRevisionSummary(
  row: {
    id: string;
    number: number;
    scheduledAt: Date | null;
    allocationState: string;
    createdAt: Date;
    officialSnapshot: unknown;
    initialVersionId: string | null;
    changeVersionId: string | null;
    reconciliationId: string | null;
  },
  decidedAt: Date | null = null,
): ScheduleRevisionSummary {
  return {
    id: row.id,
    number: row.number,
    origin: scheduleRevisionOrigin(row),
    scheduledAt: row.scheduledAt?.toISOString() ?? null,
    allocationState: row.allocationState,
    stadiumName: readOfficialSnapshotDescriptors(row.officialSnapshot).stadium?.name ?? null,
    createdAt: row.createdAt.toISOString(),
    decidedAt: decidedAt?.toISOString() ?? null,
  };
}

/** Projects three-origin MatchScheduleRevision lineage without exposing private review evidence. */
export function projectScheduleRevisionHistory(
  revisions: readonly {
    id: string;
    number: number;
    scheduledAt: Date | null;
    allocationState: string;
    createdAt: Date;
    officialSnapshot: unknown;
    initialVersionId: string | null;
    changeVersionId: string | null;
    reconciliationId: string | null;
  }[],
  reconciliations: readonly {
    id: string;
    historicalScheduleRevisionId: string;
    erroneousScheduleRevisionId: string;
    authorizingReportVersionId: string;
    createdAt: Date;
  }[],
): ScheduleRevisionHistoryItem[] {
  const byId = new Map(reconciliations.map((row) => [row.id, row]));
  return revisions.map((row) => {
    const rec = row.reconciliationId ? (byId.get(row.reconciliationId) ?? null) : null;
    return {
      ...projectScheduleRevisionSummary(row, rec?.createdAt ?? null),
      reconciliation: rec
        ? {
            id: rec.id,
            historicalScheduleRevisionId: rec.historicalScheduleRevisionId,
            erroneousScheduleRevisionId: rec.erroneousScheduleRevisionId,
            authorizingReportVersionId: rec.authorizingReportVersionId,
            reconciledAt: rec.createdAt.toISOString(),
          }
        : null,
    };
  });
}

/** Scheduling-owned allowlisted reviewer projection for D109 schedule anomaly reconciliation. */
export function projectScheduleReconciliationReview(input: {
  reconciliationRequested: boolean;
  discrepancyReason: string | null;
  historical: {
    id: string;
    number: number;
    scheduledAt: Date | null;
    allocationState: string;
    createdAt: Date;
    officialSnapshot: unknown;
    initialVersionId: string | null;
    changeVersionId: string | null;
    reconciliationId: string | null;
  } | null;
  historicalApproval: Date | null;
  erroneous: {
    id: string;
    number: number;
    scheduledAt: Date | null;
    allocationState: string;
    createdAt: Date;
    officialSnapshot: unknown;
    initialVersionId: string | null;
    changeVersionId: string | null;
    reconciliationId: string | null;
  } | null;
  erroneousDecidedAt: Date | null;
  evidence: {
    summary: string;
    reference: string | null;
    checkedAt: Date;
  } | null;
  retained: {
    id: string;
    historicalScheduleRevisionId: string;
    erroneousScheduleRevisionId: string;
    authorizingReportVersionId: string;
    reason: string;
    supportingBasis: string;
    createdAt: Date;
  } | null;
  authorizingReportVersionNumber: number | null;
  isCorrection?: boolean;
}): ScheduleReconciliationReviewProjection | null {
  if (!input.reconciliationRequested && !input.retained) return null;
  const reconciled = !!input.retained;
  return {
    status: reconciled ? 'RECONCILED' : 'REQUESTED',
    historicalScheduleRevisionId:
      input.historical?.id ?? input.retained?.historicalScheduleRevisionId ?? null,
    historicalSchedule: input.historical
      ? projectScheduleRevisionSummary(input.historical, input.historicalApproval)
      : null,
    erroneousScheduleRevisionId:
      input.erroneous?.id ?? input.retained?.erroneousScheduleRevisionId ?? null,
    erroneousSchedule: input.erroneous
      ? projectScheduleRevisionSummary(input.erroneous, input.erroneousDecidedAt)
      : null,
    noPlayEvidenceSummary: input.evidence?.summary ?? input.retained?.supportingBasis ?? null,
    noPlayEvidenceReference: input.evidence?.reference ?? null,
    noPlayEvidenceCheckedAt: input.evidence?.checkedAt.toISOString() ?? null,
    discrepancyReason: input.discrepancyReason ?? input.retained?.reason ?? null,
    reconciliationId: input.retained?.id ?? null,
    reconciledAt: input.retained?.createdAt.toISOString() ?? null,
    authorizingReportVersionId: input.retained?.authorizingReportVersionId ?? null,
    authorizingReportVersionNumber: input.authorizingReportVersionNumber,
    consequence: reconciled
      ? input.isCorrection
        ? 'Lịch ghi nhầm sau trận đã được đối soát và giải phóng theo biên bản gốc đã xác nhận. Phiên bản điều chỉnh này xem xét căn cứ lịch hiện hành và giữ nguyên nguồn gốc đối soát lịch sử.'
        : 'Lịch ghi nhầm sau trận đã được đối soát và giải phóng theo biên bản này; toàn bộ lịch sử điều chỉnh trước đó được giữ nguyên.'
      : 'Phê duyệt biên bản này sẽ đồng thời ghi nhận kết quả chính thức và tạo bản ghi đối soát lịch ở thời điểm hiện tại (trạng thái giải phóng cam kết) cho phân bổ tương lai ghi nhầm, giữ nguyên toàn bộ các bản lịch và quyết định trước đó.',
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
      currentLogo: { select: { id: true, width: true, height: true, contentDeletedAt: true } },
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

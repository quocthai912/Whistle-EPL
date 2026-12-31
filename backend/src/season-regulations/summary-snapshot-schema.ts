export const SUMMARY_SNAPSHOT_SCHEMA_VERSION = 1;
export const ABSENT_LABEL = 'Không có' as const;

const UUID4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

export type SummaryBasis = Readonly<{
  regulationVersionId: string;
  officialReportVersionIds: readonly string[];
  rankingResolutionVersionIds: readonly string[];
}>;

export type SummaryVersionBasis = SummaryBasis &
  Readonly<{
    basisStatisticsRevision: string;
  }>;

export type SummaryClubRef = Readonly<{
  clubId: string;
  name: string;
}>;

export type SummaryPodiumSlot = Readonly<{
  position: 1 | 2 | 3;
  label: 'Vô địch' | 'Á quân' | 'Hạng ba';
  clubs: readonly SummaryClubRef[];
  absenceLabel: typeof ABSENT_LABEL | null;
}>;

export type SummaryRelegatedRow = Readonly<{
  no: number;
  rank: number;
  clubId: string;
  name: string;
}>;

export type SummaryRecipientContext = Readonly<{
  name: string;
  club: string;
}>;

export type SummaryRecipient = Readonly<{
  playerId: string;
  contexts: readonly SummaryRecipientContext[];
}>;

export type SummaryAward = Readonly<{
  value: number | null;
  recipients: readonly SummaryRecipient[];
  absenceLabel: typeof ABSENT_LABEL | null;
}>;

export type SummaryContent = Readonly<{
  schemaVersion: typeof SUMMARY_SNAPSHOT_SCHEMA_VERSION;
  seasonName: string;
  podium: readonly SummaryPodiumSlot[];
  relegated: readonly SummaryRelegatedRow[];
  relegatedAbsence: typeof ABSENT_LABEL | null;
  topScorer: SummaryAward;
  goldenGlove: SummaryAward;
  totalCompetitionGoals: number;
}>;

export type SeasonSummarySnapshot = Readonly<{
  basis: SummaryBasis;
  content: SummaryContent;
}>;

const podiumLabels: Readonly<Record<1 | 2 | 3, 'Vô địch' | 'Á quân' | 'Hạng ba'>> = {
  1: 'Vô địch',
  2: 'Á quân',
  3: 'Hạng ba',
};

/** UTF-8 byte comparator matching PostgreSQL COLLATE "C" order across BMP and supplementary characters. */
export const compareUtf8Bytes = (a: string, b: string): number =>
  Buffer.compare(Buffer.from(a, 'utf8'), Buffer.from(b, 'utf8'));
const isRecord = (v: unknown): v is Record<string, unknown> =>
  !!v && typeof v === 'object' && !Array.isArray(v);
const isUuid = (v: unknown): v is string => typeof v === 'string' && UUID4.test(v);
const isNonEmptyString = (v: unknown): v is string => typeof v === 'string' && v.trim().length > 0;
const isNonNegInt = (v: unknown): v is number => Number.isSafeInteger(v) && (v as number) >= 0;
const exactKeys = (obj: Record<string, unknown>, keys: readonly string[]) =>
  Object.keys(obj).length === keys.length && Object.keys(obj).every((k) => keys.includes(k));

function isSortedUniqueUuids(value: unknown): value is readonly string[] {
  if (!Array.isArray(value) || !value.every(isUuid)) return false;
  for (let i = 1; i < value.length; i++) {
    if (compareUtf8Bytes(value[i - 1].toLowerCase(), value[i].toLowerCase()) >= 0) return false;
  }
  return true;
}

function isSortedUniqueContexts(value: unknown): value is readonly SummaryRecipientContext[] {
  if (!Array.isArray(value) || value.length === 0) return false;
  for (let i = 0; i < value.length; i++) {
    const item = value[i];
    if (
      !isRecord(item) ||
      !exactKeys(item, ['name', 'club']) ||
      !isNonEmptyString(item.name) ||
      !isNonEmptyString(item.club)
    ) {
      return false;
    }
    if (i > 0) {
      const prev = value[i - 1] as SummaryRecipientContext;
      const clubCmp = compareUtf8Bytes(prev.club, item.club);
      const cmp = clubCmp !== 0 ? clubCmp : compareUtf8Bytes(prev.name, item.name);
      if (cmp >= 0) return false;
    }
  }
  return true;
}

function validAward(value: unknown): value is SummaryAward {
  if (!isRecord(value) || !exactKeys(value, ['value', 'recipients', 'absenceLabel'])) return false;
  if (!Array.isArray(value.recipients)) return false;
  if (value.value === null) {
    return value.recipients.length === 0 && value.absenceLabel === ABSENT_LABEL;
  }
  if (!Number.isSafeInteger(value.value) || (value.value as number) <= 0) return false;
  if (value.absenceLabel !== null || value.recipients.length === 0) return false;
  let prevPlayerId: string | null = null;
  return value.recipients.every((item) => {
    if (!isRecord(item) || !exactKeys(item, ['playerId', 'contexts'])) return false;
    if (!isUuid(item.playerId)) return false;
    const currentId = item.playerId.toLowerCase();
    if (prevPlayerId !== null && compareUtf8Bytes(prevPlayerId, currentId) >= 0) return false;
    prevPlayerId = currentId;
    return isSortedUniqueContexts(item.contexts);
  });
}

/** Strict calendar-date check for stored summary report dates. */
export function isValidStoredReportDate(value: unknown): boolean {
  if (value instanceof Date) return Number.isFinite(value.getTime());
  if (typeof value !== 'string' || !ISO_DATE.test(value)) return false;
  const [y, m, d] = value.split('-').map(Number);
  const parsed = new Date(Date.UTC(y, m - 1, d));
  return (
    parsed.getUTCFullYear() === y && parsed.getUTCMonth() === m - 1 && parsed.getUTCDate() === d
  );
}

/** Strict reader for stored BM5.3 JSON snapshots; returns null on legacy or malformed data. */
export function parseSummarySnapshot(value: unknown): SeasonSummarySnapshot | null {
  if (!isRecord(value) || !exactKeys(value, ['basis', 'content'])) return null;
  const { basis, content } = value;
  if (
    !isRecord(basis) ||
    !exactKeys(basis, [
      'regulationVersionId',
      'officialReportVersionIds',
      'rankingResolutionVersionIds',
    ]) ||
    !isUuid(basis.regulationVersionId) ||
    !isSortedUniqueUuids(basis.officialReportVersionIds) ||
    !isSortedUniqueUuids(basis.rankingResolutionVersionIds)
  ) {
    return null;
  }
  if (
    !isRecord(content) ||
    !exactKeys(content, [
      'schemaVersion',
      'seasonName',
      'podium',
      'relegated',
      'relegatedAbsence',
      'topScorer',
      'goldenGlove',
      'totalCompetitionGoals',
    ]) ||
    content.schemaVersion !== SUMMARY_SNAPSHOT_SCHEMA_VERSION ||
    !isNonEmptyString(content.seasonName) ||
    !isNonNegInt(content.totalCompetitionGoals) ||
    !Array.isArray(content.podium) ||
    content.podium.length !== 3 ||
    !Array.isArray(content.relegated) ||
    !validAward(content.topScorer) ||
    !validAward(content.goldenGlove)
  ) {
    return null;
  }
  const seenPodiumClubs = new Set<string>();
  const podiumValid = content.podium.every((slot, idx) => {
    const expectedPos = (idx + 1) as 1 | 2 | 3;
    if (
      !isRecord(slot) ||
      !exactKeys(slot, ['position', 'label', 'clubs', 'absenceLabel']) ||
      slot.position !== expectedPos ||
      slot.label !== podiumLabels[expectedPos] ||
      !Array.isArray(slot.clubs)
    ) {
      return false;
    }
    const clubsValid = slot.clubs.every((club) => {
      if (
        !isRecord(club) ||
        !exactKeys(club, ['clubId', 'name']) ||
        !isUuid(club.clubId) ||
        !isNonEmptyString(club.name)
      ) {
        return false;
      }
      const key = club.clubId.toLowerCase();
      if (seenPodiumClubs.has(key)) return false;
      seenPodiumClubs.add(key);
      return true;
    });
    if (!clubsValid) return false;
    return slot.clubs.length === 0
      ? slot.absenceLabel === ABSENT_LABEL
      : slot.absenceLabel === null;
  });
  if (!podiumValid) return null;
  if (content.relegated.length === 0) {
    if (content.relegatedAbsence !== ABSENT_LABEL) return null;
  } else {
    if (content.relegatedAbsence !== null) return null;
    const seenRelegated = new Set<string>();
    const relegatedValid = content.relegated.every((row, idx) => {
      if (
        !isRecord(row) ||
        !exactKeys(row, ['no', 'rank', 'clubId', 'name']) ||
        row.no !== idx + 1 ||
        !Number.isSafeInteger(row.rank) ||
        (row.rank as number) < 1 ||
        !isUuid(row.clubId) ||
        !isNonEmptyString(row.name)
      ) {
        return false;
      }
      const key = row.clubId.toLowerCase();
      if (seenRelegated.has(key)) return false;
      seenRelegated.add(key);
      return true;
    });
    if (!relegatedValid) return null;
  }
  return value as unknown as SeasonSummarySnapshot;
}

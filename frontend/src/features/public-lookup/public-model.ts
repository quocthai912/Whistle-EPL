export type PublicCollection =
  'seasons' | 'matches' | 'schedule' | 'clubs' | 'players' | 'standings' | 'player-statistics';
export type PublicListQuery = {
  page: number;
  pageSize: number;
  readBasis?: string;
  sort:
    | 'startDateAsc'
    | 'startDateDesc'
    | 'roundAsc'
    | 'scheduledAsc'
    | 'scheduledDesc'
    | 'nameAsc'
    | 'nameDesc'
    | 'rankAsc'
    | 'totalDesc';
  q?: string;
  clubId?: string;
  roundNumber?: number;
  scheduledFrom?: string;
  scheduledBefore?: string;
  kind?: 'scorers' | 'cleanSheets';
};
export type PublicReadMeta = { asOf: string; loadedAt: string; nextChangeAt?: string };
export type PublicListMeta = PublicReadMeta & {
  page: number;
  pageSize: number;
  total: number;
  readBasis: string;
  defaultSeasonId?: string | null;
};
export type PublicResponse<T, M extends PublicReadMeta = PublicReadMeta> = {
  data: T;
  meta: M;
  requestId: string;
};
export type SeasonSummary = {
  id: string;
  competitionName: string;
  name: string;
  state: 'OPEN' | 'CLOSED';
  startDate: string;
  endDate: string;
};
export type SeasonOverview = SeasonSummary & {
  approvedClubCount: number;
  publishedRoundCount: number;
  publishedFixtureCount: number;
  configuredSize?: number;
};
export type PublicMediaReference = {
  id: string;
  seasonId: string;
  url: string;
  width: number;
  height: number;
};
type Ground = { id: string; name: string };
type ClubLabel = { id: string; name: string; abbreviation: string };
type ClubReference = ClubLabel & { logo: PublicMediaReference | null };
export type PublicClub = ClubReference & {
  coach: string;
  homeGround: Ground;
  seasonalRegisteredPlayerCount: number;
};
type PlayerDescriptor = {
  fullName: string;
  birthDate: string;
  nationality: { code: string; label: string };
  position: {
    code:
      'GK' | 'LB' | 'CB' | 'RB' | 'CDM' | 'CM' | 'CAM' | 'LW' | 'LM' | 'RW' | 'RM' | 'ST' | 'CF';
    label: string;
  };
};
type OfficialContext = { club: ClubLabel; fullName: string };
type NameContext = OfficialContext & { playingStart: string; playingEnd: string | null };
export type IncludedMembership = NameContext &
  PlayerDescriptor & {
    status: 'upcoming' | 'active' | 'ended';
    shirtNumber: number;
    registrationCategory: { u21: boolean };
  };
type Contribution = { club: ClubLabel; goals: number };
export type PlayerSeasonEntry = {
  id: string;
  representative: PlayerDescriptor;
  memberships: IncludedMembership[];
  matchedNameContexts: NameContext[];
  seasonGoals: number;
  clubContributions: Contribution[];
  portrait: PublicMediaReference | null;
};
export type PublicMatch = {
  id: string;
  roundNumber: number;
  homeClub: ClubReference;
  awayClub: ClubReference;
  state: 'NOT_STARTED' | 'POSTPONED' | 'IN_PROGRESS' | 'ENDED';
  scheduledAt: string | null;
  stadium: Ground | null;
  previousSchedule?: { scheduledAt: string; stadium: Ground } | null;
  officialResult: {
    homeScore: number;
    awayScore: number;
    actualKickoff: string;
    actualEnd: string;
  } | null;
};
export type PublicStanding = {
  club: ClubLabel;
  rank: number;
  played: number;
  wins: number;
  draws: number;
  losses: number;
  goalsFor: number;
  goalsAgainst: number;
  goalDifference: number;
  points: string;
  sharedRank: boolean;
};
export type PublicPlayerStatistics = {
  id: string;
  officialDescriptionContexts: OfficialContext[];
  goals: number;
  cleanSheets: number;
  clubContributions: (Contribution & { cleanSheets: number })[];
  profileAvailable: boolean;
  portrait: PublicMediaReference | null;
};
export type PublicDashboardCounters = {
  published: number;
  official: number;
  unplayed: number;
  notStarted: number;
  postponed: number;
  inProgress: number;
  endedUnofficial: number;
};
export type PublicDashboardPreview<T> = {
  items: T[];
  total: number;
  remainingCount: number;
  fullViewPath: string;
};
export type PublicLeaderPreview = PublicDashboardPreview<PublicPlayerStatistics> & {
  tiedLeaderCount: number;
  omittedLeaderCount: number;
  leadingTotal: number | null;
};
export type PublicProfileNavigation = {
  clubsPath: string;
  playersPath: string;
};
export type UnavailableNews = { state: 'unavailable'; reason: 'CAPABILITY_NOT_IMPLEMENTED' };
export type PublicBlock<T> =
  | { state: 'ready' | 'empty'; data: T; meta: PublicReadMeta }
  | { state: 'error'; error: { code: string; message: string }; requestId: string }
  | { state: 'unavailable'; reason: 'STATISTICS_NOT_READY'; requestId: string }
  | UnavailableNews;
export type PublicDashboard = {
  season: PublicBlock<SeasonOverview>;
  counters: PublicBlock<PublicDashboardCounters>;
  upcoming: PublicBlock<PublicDashboardPreview<PublicMatch>>;
  postponed: PublicBlock<PublicDashboardPreview<PublicMatch>>;
  recentResults: PublicBlock<PublicDashboardPreview<PublicMatch>>;
  standings: PublicBlock<PublicDashboardPreview<PublicStanding>>;
  scoringLeaders: PublicBlock<PublicLeaderPreview>;
  cleanSheetLeaders: PublicBlock<PublicLeaderPreview>;
  profileNavigation: PublicBlock<PublicProfileNavigation>;
  news: UnavailableNews;
};

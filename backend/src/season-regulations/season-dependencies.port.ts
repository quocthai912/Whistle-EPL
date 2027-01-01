import type { Prisma } from '../generated/prisma/client';
import type { LockResource, TransactionContext } from '../platform/transaction-context';

export const dependencyKinds = [
  'registrationCompatibility',
  'scheduleFreeze',
  'schedulingPendingWork',
  'schedulingMasterImpact',
  'officialResultFreeze',
  'referencedCatalogUsage',
  'masterImpact',
  'publicMediaScope',
  'seasonSummary',
  'seasonClosingReadiness',
  'targetMatchResults',
  'resultImpactReviews',
  'seasonProjections',
] as const;

export type DependencyKind = (typeof dependencyKinds)[number];
export type DependencyWriter =
  | 'registry-registration'
  | 'scheduling'
  | 'match-results'
  | 'statistics-reporting'
  | 'public-queries';

export const closingRequestKinds = [
  'REGULATION',
  'REGULATION_CHANGE',
  'LIFECYCLE',
  'CLUB_APPLICATION',
  'PLAYER_REGISTRATION',
  'RECEIPT_EXCEPTION',
  'REGISTRATION_CORRECTION',
  'SCHEDULE_INITIAL',
  'SCHEDULE_CHANGE',
  'MATCH_REPORT',
  'MATCH_PROGRESSION_CORRECTION',
  'RESULT_ELIGIBILITY_REVIEW',
  'RANKING_RESOLUTION',
  'RANKING_REVIEW',
  'SEASON_SUMMARY',
] as const;
export type ClosingRequestKind = (typeof closingRequestKinds)[number];

export type DependencyRequestMap = {
  targetMatchResults: { seasonId: string; matchIds: readonly string[] };
  resultImpactReviews: { seasonId: string };
  seasonProjections: { seasonId: string };
  registrationCompatibility: { seasonId: string; candidateVersionId: string };
  scheduleFreeze: { seasonId: string; candidateVersionId: string };
  schedulingPendingWork: { seasonId: string };
  schedulingMasterImpact: {
    seasonId: string;
    resourceKind: 'CLUB' | 'STADIUM';
    resourceId: string;
  };
  officialResultFreeze: { seasonId: string; candidateVersionId: string };
  referencedCatalogUsage: {
    seasonId: string;
    candidateVersionId: string;
    catalogCodes: readonly string[];
  };
  masterImpact: {
    seasonId: string;
    candidateVersionId?: string;
    resourceKind: 'CLUB' | 'STADIUM' | 'PLAYER';
    resourceId: string;
  };
  publicMediaScope: { seasonId: string; ownerKind: 'CLUB' | 'PLAYER'; ownerId: string };
  seasonSummary: { seasonId: string };
  seasonClosingReadiness: { seasonId: string; excludeLifecycleRequestId?: string };
};

export interface ImmutableJsonObject {
  readonly [key: string]: ImmutableJsonValue;
}

export interface ImmutableJsonArray extends ReadonlyArray<ImmutableJsonValue> {
  readonly length: number;
}

export type ImmutableJsonValue =
  string | number | boolean | null | ImmutableJsonArray | ImmutableJsonObject;

/** Snapshot basis and content retained by an immutable confirmed summary version. */
export type SeasonSummarySourceSnapshot = Readonly<{
  basis: Readonly<{
    regulationVersionId: string;
    officialReportVersionIds: readonly string[];
    rankingResolutionVersionIds: readonly string[];
  }>;
  content: Readonly<Record<string, ImmutableJsonValue>>;
}>;

export type RegistrationIntervalComposition = {
  startsAt: string;
  endsAt: string | null;
  registrations: readonly {
    registrationId: string;
    versionId: string;
    playerId: string;
    clubId: string;
    source: 'VALIDATED_REGISTRATION' | 'CONFIRMED_FUTURE_PLAN';
    /** Null means the owning source lacks enough evidence to establish this classification. */
    u21: boolean | null;
    homegrown: boolean | null;
  }[];
};

export type SeasonSummaryFacts = {
  caseExists: boolean;
  caseId: string | null;
  currentConfirmedVersionId: string | null;
  currentVersionState: string | null;
  currentStatisticsRevision: string;
  basisStatisticsRevision: string | null;
  sourceSnapshot: SeasonSummarySourceSnapshot | null;
  needsReconfirmation: boolean;
  needsEligibilityReview: boolean;
};

export type DependencyFactsMap = {
  targetMatchResults: {
    matches: readonly {
      matchId: string;
      state: string;
      officialReportVersionId: string | null;
      revision: string;
    }[];
  };
  resultImpactReviews: {
    reviewRevision: string;
    causes: readonly {
      caseId: string;
      matchId: string;
      affectedReportVersionId: string;
      currentDecisionVersionId: string | null;
      disposition: string | null;
      unresolved: boolean;
    }[];
    holds: readonly { summaryCaseId: string; reviewCaseId: string; released: boolean }[];
  };
  seasonProjections: {
    statisticsRevision: string;
    reportVersionIds: readonly string[];
    clubIds: readonly string[];
    playerIds: readonly string[];
    complete: boolean;
  };

  schedulingMasterImpact: {
    affected: readonly {
      kind: 'SCHEDULE_VERSION' | 'SCHEDULE_CHANGE_VERSION' | 'MATCH';
      id: string;
    }[];
  };
  schedulingPendingWork: {
    pendingRequests: readonly { kind: 'SCHEDULE_INITIAL' | 'SCHEDULE_CHANGE'; id: string }[];
  };
  registrationCompatibility: {
    intervalCompositions: readonly RegistrationIntervalComposition[];
  };
  scheduleFreeze: {
    initialApprovalVersionId: string | null;
    frozenAt: string | null;
    structure: {
      clubCount: number;
      formatCode: 'DOUBLE_ROUND_ROBIN';
      legs: 2;
    } | null;
    planning: {
      plannedMinutes: number;
      preparationMinutes: number;
      releaseMinutes: number;
    } | null;
    affectedScheduleVersionIds: readonly string[];
  };
  officialResultFreeze: {
    firstOfficialReportVersionId: string | null;
    firstConfirmedAt: string | null;
    basisRegulationVersionId: string | null;
    frozenRules: {
      clubCount: number;
      winPoints: number;
      drawPoints: number;
      lossPoints: number;
      rankingPriority: readonly ('POINTS' | 'GOAL_DIFFERENCE' | 'GOALS_FOR')[];
      qualificationCount: number;
      relegationCount: number;
    } | null;
    confirmedReportVersionIds: readonly string[];
  };
  referencedCatalogUsage: {
    references: readonly {
      catalogCode: string;
      sourceVersionId: string;
      reportVersionId: string;
      catalogKind: 'GOAL' | 'CARD';
      catalogTypeId: string;
      enabledWhenRecorded: boolean;
    }[];
  };
  masterImpact: {
    affected: readonly { kind: 'REGISTRATION' | 'SCHEDULE' | 'RESULT'; id: string }[];
  };
  publicMediaScope: {
    public: boolean;
    basisReference: string | null;
  };
  seasonSummary: SeasonSummaryFacts;
  seasonClosingReadiness: {
    summary: SeasonSummaryFacts;
    unresolvedRequests: readonly { kind: ClosingRequestKind; id: string }[];
    waitingEffects: readonly { kind: 'REGULATION' | 'REGISTRATION'; versionId: string }[];
    playingIntervals: readonly { registrationId: string; playingEnd: string | null }[];
    unresolvedFuturePlans: readonly {
      registrationId: string;
      versionId: string;
      startsAt: string;
    }[];
  };
};

export type DependencyFactBasis = {
  owner: DependencyWriter;
  sourceRevision: string;
  references: readonly string[];
};

export type DependencyProviderResult<K extends DependencyKind> = {
  facts: DependencyFactsMap[K];
  basis: DependencyFactBasis;
};

export type DependencyProvider<K extends DependencyKind> = {
  discoverLocks(
    db: Prisma.TransactionClient,
    request: DependencyRequestMap[K],
  ): Promise<readonly LockResource[]>;
  read(
    context: TransactionContext,
    request: DependencyRequestMap[K],
  ): Promise<DependencyProviderResult<K>>;
};

export type DependencyProviderMap = {
  [K in DependencyKind]?: DependencyProvider<K>;
};

/** Compile-time application module registration consumed by the shared port factory. */
export type DependencyModuleRegistration = {
  writer: DependencyWriter;
  capabilities?: readonly DependencyKind[];
  providers?: DependencyProviderMap;
};

export type RelationCatalog = {
  verify?(db: Prisma.TransactionClient, expectedRelations: readonly string[]): Promise<boolean>;
  existing(
    db: Prisma.TransactionClient,
    expectedRelations: readonly string[],
  ): Promise<readonly string[]>;
};

export type DependencyUnavailableCause =
  | 'SCHEMA_CATALOG_FAILURE'
  | 'INVALID_SCHEMA_CATALOG'
  | 'PARTIAL_SOURCE_SCHEMA'
  | 'SOURCE_WRITER_WITHOUT_ADAPTER'
  | 'SOURCE_SCHEMA_WITHOUT_ADAPTER'
  | 'SOURCE_SCHEMA_ABSENT_WITH_ADAPTER'
  | 'PROVIDER_FAILURE'
  | 'INVALID_PROVIDER_RESULT';

export type DependencyBasis =
  | {
      owner: DependencyWriter;
      presentRelations: readonly string[];
      registeredWriters: readonly DependencyWriter[];
    }
  | {
      owner: DependencyWriter;
      absentRelations: readonly string[];
      registeredWriters: readonly [];
    }
  | {
      owner: DependencyWriter;
      cause: DependencyUnavailableCause;
      presentRelations: readonly string[];
      registeredWriters: readonly DependencyWriter[];
    }
  | DependencyFactBasis;

export type DependencyDiscovery =
  | {
      status: 'KNOWN';
      locks: readonly LockResource[];
      basis: Extract<DependencyBasis, { presentRelations: readonly string[] }>;
    }
  | {
      status: 'VERIFIED_NOT_INTRODUCED';
      locks: readonly [];
      basis: Extract<DependencyBasis, { absentRelations: readonly string[] }>;
    }
  | {
      status: 'UNAVAILABLE';
      locks: readonly [];
      basis: Extract<DependencyBasis, { cause: DependencyUnavailableCause }>;
    };

export type DependencyResult<K extends DependencyKind> =
  | {
      status: 'KNOWN';
      facts: DependencyFactsMap[K];
      basis: DependencyFactBasis;
      locks: readonly LockResource[];
    }
  | {
      status: 'VERIFIED_NOT_INTRODUCED';
      facts: null;
      basis: Extract<DependencyBasis, { absentRelations: readonly string[] }>;
      locks: readonly [];
    }
  | {
      status: 'UNAVAILABLE';
      facts: null;
      basis: Extract<DependencyBasis, { cause: DependencyUnavailableCause }>;
      locks: readonly [];
    };

/** Typed source contracts and static owner registrations; relation names are never request data. */
export const schedulingRelations = [
  'schedule_case',
  'schedule_version',
  'schedule_version_participation_basis',
  'schedule_draft_item',
  'schedule_version_editor',
  'round',
  'match',
  'match_schedule_revision',
  'schedule_change_case',
  'schedule_change_version',
  'schedule_change_item',
  'schedule_change_version_editor',
  'schedule_change_decision_evidence',
] as const;

export const dependencySources: Record<
  DependencyKind,
  {
    owner: DependencyWriter;
    relations: readonly string[];
    ownedRelations?: readonly string[];
    writers: readonly DependencyWriter[];
  }
> = {
  targetMatchResults: {
    owner: 'match-results',
    relations: [
      'match',
      'match_report_case',
      'match_report_version',
      'match_actual_time_correction',
    ],
    ownedRelations: ['match_report_case', 'match_report_version'],
    writers: ['match-results'],
  },
  resultImpactReviews: {
    owner: 'match-results',
    relations: [
      'appearance',
      'result_eligibility_review_case',
      'result_eligibility_review_version',
      'result_eligibility_review_registration_basis',
      'season_summary_eligibility_hold',
      'player_master_correction_basis',
      'season',
      'match',
      'registration_correction_version',
      'registration_version',
      'player',
    ],
    ownedRelations: [
      'result_eligibility_review_case',
      'result_eligibility_review_version',
      'result_eligibility_review_registration_basis',
      'season_summary_eligibility_hold',
      'player_master_correction_basis',
    ],
    writers: ['match-results'],
  },
  seasonProjections: {
    owner: 'statistics-reporting',
    relations: [
      'club_season_stats',
      'player_season_stats',
      'match',
      'match_report_version',
      'appearance',
      'season',
      'goal_event',
      'goal_type',
      'club_application',
      'club',
      'season_result_freeze',
      'regulation_version',
      'ranking_priority',
    ],
    ownedRelations: ['club_season_stats', 'player_season_stats'],
    writers: ['statistics-reporting'],
  },
  registrationCompatibility: {
    owner: 'registry-registration',
    relations: ['player_registration', 'registration_version'],
    writers: ['registry-registration'],
  },
  scheduleFreeze: {
    owner: 'scheduling',
    relations: [...schedulingRelations, 'season', 'regulation_version'],
    ownedRelations: schedulingRelations,
    writers: ['scheduling'],
  },
  schedulingPendingWork: {
    owner: 'scheduling',
    relations: schedulingRelations,
    ownedRelations: schedulingRelations,
    writers: ['scheduling'],
  },
  schedulingMasterImpact: {
    owner: 'scheduling',
    relations: [...schedulingRelations, 'club', 'stadium'],
    ownedRelations: schedulingRelations,
    writers: ['scheduling'],
  },
  officialResultFreeze: {
    owner: 'match-results',
    relations: [
      'season',
      'match',
      'match_report_case',
      'match_report_version',
      'season_result_freeze',
      'regulation_version',
      'ranking_priority',
    ],
    ownedRelations: ['match_report_case', 'match_report_version', 'season_result_freeze'],
    writers: ['match-results'],
  },
  referencedCatalogUsage: {
    owner: 'match-results',
    relations: [
      'match_report_version',
      'appearance',
      'goal_event',
      'card_event',
      'goal_type',
      'card_type',
      'season',
    ],
    writers: ['match-results'],
  },
  masterImpact: {
    owner: 'registry-registration',
    relations: [
      ...schedulingRelations,
      'season',
      'player',
      'club',
      'stadium',
      'club_application',
      'club_application_version',
      'proposed_player_item',
      'player_registration',
      'registration_version',
      'match_report_case',
      'match_report_version',
      'appearance',
      'match_report_schedule_basis',
    ],
    writers: ['registry-registration', 'scheduling', 'match-results'],
  },
  publicMediaScope: {
    owner: 'public-queries',
    relations: ['player', 'media_asset'],
    writers: ['public-queries', 'registry-registration'],
  },
  seasonSummary: {
    owner: 'statistics-reporting',
    relations: ['season_summary_case', 'season_summary_version', 'season_summary_version_editor'],
    writers: [],
  },
  seasonClosingReadiness: {
    owner: 'statistics-reporting',
    relations: [
      'season_summary_case',
      'season_summary_version',
      'season_summary_eligibility_hold',
      'ranking_resolution_case',
      'ranking_resolution_version',
      'ranking_obligation',
      'season_lifecycle_request',
      'season_lifecycle_version',
      'regulation_version',
      'regulation_change_request',
      'club_application',
      'club_application_version',
      'player_registration',
      'registration_version',
      'receipt_exception_case',
      'receipt_exception_version',
      'registration_correction_case',
      'registration_correction_version',
      'schedule_case',
      'schedule_version',
      'schedule_change_case',
      'schedule_change_version',
      'match',
      'match_report_case',
      'match_report_version',
      'match_progression_correction_case',
      'match_progression_correction_version',
      'result_eligibility_review_case',
      'result_eligibility_review_version',
    ],
    writers: ['registry-registration', 'scheduling', 'match-results', 'statistics-reporting'],
  },
};

export interface SeasonDependenciesPort {
  discover<K extends DependencyKind>(
    kind: K,
    db: Prisma.TransactionClient,
    request: DependencyRequestMap[K],
  ): Promise<DependencyDiscovery>;
  read<K extends DependencyKind>(
    kind: K,
    context: TransactionContext,
    request: DependencyRequestMap[K],
  ): Promise<DependencyResult<K>>;
}

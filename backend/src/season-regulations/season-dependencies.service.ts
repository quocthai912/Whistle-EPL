import { verifyResultsSourceSchema } from './results-schema-catalog';
import { parseSummarySnapshot } from './summary-snapshot-schema';
import type { Prisma } from '../generated/prisma/client';
import {
  normalizeLockResources,
  type LockResource,
  type TransactionContext,
} from '../platform/transaction-context';
import {
  closingRequestKinds,
  dependencyKinds,
  dependencySources,
  type DependencyDiscovery,
  type DependencyFactBasis,
  type DependencyFactsMap,
  type DependencyKind,
  type DependencyModuleRegistration,
  type DependencyProvider,
  type DependencyProviderMap,
  type DependencyRequestMap,
  type DependencyResult,
  type DependencyUnavailableCause,
  type DependencyWriter,
  type RelationCatalog,
  type SeasonSummaryFacts,
  type SeasonSummarySourceSnapshot,
  type SeasonDependenciesPort,
} from './season-dependencies.port';

const UUID4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const writers: readonly DependencyWriter[] = [
  'registry-registration',
  'scheduling',
  'match-results',
  'statistics-reporting',
  'public-queries',
];
const requestFields: Record<DependencyKind, readonly string[]> = {
  targetMatchResults: ['seasonId', 'matchIds'],
  resultImpactReviews: ['seasonId'],
  seasonProjections: ['seasonId'],
  registrationCompatibility: ['seasonId', 'candidateVersionId'],
  scheduleFreeze: ['seasonId', 'candidateVersionId'],
  schedulingPendingWork: ['seasonId'],
  schedulingMasterImpact: ['seasonId', 'resourceKind', 'resourceId'],
  officialResultFreeze: ['seasonId', 'candidateVersionId'],
  referencedCatalogUsage: ['seasonId', 'candidateVersionId', 'catalogCodes'],
  masterImpact: ['seasonId', 'candidateVersionId', 'resourceKind', 'resourceId'],
  publicMediaScope: ['seasonId', 'ownerKind', 'ownerId'],
  seasonSummary: ['seasonId'],
  seasonClosingReadiness: ['seasonId', 'excludeLifecycleRequestId'],
};

/** Reads only PostgreSQL's catalog for fixed, code-owned public table names. */
export class PostgresRelationCatalog implements RelationCatalog {
  verify = verifyResultsSourceSchema;
  async existing(
    db: Prisma.TransactionClient,
    expectedRelations: readonly string[],
  ): Promise<readonly string[]> {
    const rows = await db.$queryRaw<Array<{ relation: string }>>`
      SELECT relation FROM unnest(${[...expectedRelations]}::text[])
        WITH ORDINALITY AS names(relation, position)
      WHERE to_regclass('public.' || relation) IS NOT NULL
      ORDER BY position
    `;
    return rows.map((row) => row.relation);
  }
}

export type SeasonDependenciesOptions = {
  /** Static application module registration; never environment or request configuration. */
  registeredWriters: readonly DependencyWriter[];
  registeredCapabilities?: readonly DependencyKind[];
  providers?: DependencyProviderMap;
  relationCatalog?: RelationCatalog;
};
type SourceInspection<K extends DependencyKind> =
  | Exclude<DependencyDiscovery, { status: 'KNOWN' }>
  | {
      status: 'READY';
      provider: DependencyProvider<K>;
      presentRelations: readonly string[];
      registeredWriters: readonly DependencyWriter[];
    };

/** Combines writer/provider registrations from imported code modules; duplicate registrations fail. */
export function registerDependencyModules(
  modules: readonly DependencyModuleRegistration[],
): Pick<SeasonDependenciesOptions, 'registeredWriters' | 'registeredCapabilities' | 'providers'> {
  const registeredWriters = new Set<DependencyWriter>();
  const providers: Partial<Record<DependencyKind, unknown>> = {};
  for (const module of modules) {
    if (registeredWriters.has(module.writer))
      throw new Error('A dependency writer module can be registered only once.');
    registeredWriters.add(module.writer);
    for (const kind of dependencyKinds) {
      const provider = module.providers?.[kind];
      if (provider) {
        if (dependencySources[kind].owner !== module.writer)
          throw new Error(`A ${kind} provider must be registered by its owning writer.`);
        if (providers[kind]) throw new Error('A dependency provider can be registered only once.');
        providers[kind] = provider;
      }
    }
  }
  return {
    registeredWriters: [...registeredWriters],
    registeredCapabilities: modules.flatMap(
      (module) => module.capabilities ?? (Object.keys(module.providers ?? {}) as DependencyKind[]),
    ),
    providers: providers as DependencyProviderMap,
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

function isDenseArray<T>(value: readonly T[]): value is T[];
function isDenseArray(value: unknown): value is unknown[];
function isDenseArray(value: unknown): value is unknown[] {
  if (!Array.isArray(value)) return false;
  for (let index = 0; index < value.length; index++) if (!Object.hasOwn(value, index)) return false;
  return true;
}

function isStringMember(value: unknown, allowed: readonly string[]): value is string {
  return typeof value === 'string' && allowed.includes(value);
}

function isUuid(value: unknown): value is string {
  return typeof value === 'string' && UUID4.test(value);
}

function exactKeys(value: Record<string, unknown>, expected: readonly string[]): boolean {
  return (
    Object.keys(value).length === expected.length &&
    Object.keys(value).every((key) => expected.includes(key))
  );
}

function validRequest<K extends DependencyKind>(
  kind: K,
  value: unknown,
): value is DependencyRequestMap[K] {
  if (!isRecord(value)) return false;
  const fields =
    kind === 'masterImpact' && !Object.hasOwn(value, 'candidateVersionId')
      ? requestFields[kind].filter((field) => field !== 'candidateVersionId')
      : kind === 'seasonClosingReadiness' && !Object.hasOwn(value, 'excludeLifecycleRequestId')
        ? requestFields[kind].filter((field) => field !== 'excludeLifecycleRequestId')
        : requestFields[kind];
  if (!exactKeys(value, fields)) return false;
  if (!isUuid(value.seasonId)) return false;
  switch (kind) {
    case 'targetMatchResults':
      return validUniqueReferences(value.matchIds);
    case 'resultImpactReviews':
    case 'seasonProjections':
      return true;
    case 'registrationCompatibility':
    case 'scheduleFreeze':
    case 'officialResultFreeze':
      return isUuid(value.candidateVersionId);
    case 'referencedCatalogUsage':
      return (
        isUuid(value.candidateVersionId) &&
        isDenseArray(value.catalogCodes) &&
        value.catalogCodes.every(
          (code) => typeof code === 'string' && /^[A-Z0-9_-]{1,32}$/.test(code),
        )
      );
    case 'masterImpact':
    case 'schedulingMasterImpact':
      return (
        (value.candidateVersionId === undefined || isUuid(value.candidateVersionId)) &&
        isUuid(value.resourceId) &&
        isStringMember(
          value.resourceKind,
          kind === 'masterImpact' ? ['CLUB', 'STADIUM', 'PLAYER'] : ['CLUB', 'STADIUM'],
        )
      );
    case 'publicMediaScope':
      return isUuid(value.ownerId) && isStringMember(value.ownerKind, ['CLUB', 'PLAYER']);
    case 'seasonSummary':
    case 'schedulingPendingWork':
      return true;
    case 'seasonClosingReadiness':
      return (
        value.excludeLifecycleRequestId === undefined || isUuid(value.excludeLifecycleRequestId)
      );
  }
}

function validReferences(value: unknown): value is readonly string[] {
  return isDenseArray(value) && value.every(isUuid);
}

function validUniqueReferences(value: unknown): value is readonly string[] {
  return (
    validReferences(value) && new Set(value.map((id) => id.toLowerCase())).size === value.length
  );
}

function validInstant(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  const parsed = new Date(value);
  return Number.isFinite(parsed.getTime()) && parsed.toISOString() === value;
}

function validSafeInteger(value: unknown): value is number {
  return Number.isSafeInteger(value);
}

function validImmutableJson(value: unknown): boolean {
  if (value === null || typeof value === 'string' || typeof value === 'boolean') return true;
  if (typeof value === 'number') return Number.isFinite(value);
  if (isDenseArray(value)) return value.every(validImmutableJson);
  if (!isRecord(value)) return false;
  return Object.values(value).every(validImmutableJson);
}

export function validSummarySnapshot(value: unknown): value is SeasonSummarySourceSnapshot {
  return parseSummarySnapshot(value) !== null;
}

function validSummaryFacts(value: unknown): value is SeasonSummaryFacts {
  if (
    !isRecord(value) ||
    !exactKeys(value, [
      'caseExists',
      'caseId',
      'currentConfirmedVersionId',
      'currentVersionState',
      'currentStatisticsRevision',
      'basisStatisticsRevision',
      'sourceSnapshot',
      'needsReconfirmation',
      'needsEligibilityReview',
    ])
  )
    return false;
  if (
    typeof value.caseExists !== 'boolean' ||
    (value.caseId !== null && !isUuid(value.caseId)) ||
    (value.currentConfirmedVersionId !== null && !isUuid(value.currentConfirmedVersionId)) ||
    (value.currentVersionState !== null && typeof value.currentVersionState !== 'string') ||
    typeof value.currentStatisticsRevision !== 'string' ||
    !/^\d+$/.test(value.currentStatisticsRevision) ||
    (value.basisStatisticsRevision !== null &&
      (typeof value.basisStatisticsRevision !== 'string' ||
        !/^\d+$/.test(value.basisStatisticsRevision))) ||
    typeof value.needsReconfirmation !== 'boolean' ||
    typeof value.needsEligibilityReview !== 'boolean' ||
    (!value.caseExists && value.caseId !== null) ||
    (value.caseExists && !isUuid(value.caseId)) ||
    (!value.currentConfirmedVersionId &&
      (value.currentVersionState !== null ||
        value.basisStatisticsRevision !== null ||
        value.sourceSnapshot !== null))
  )
    return false;
  // Allow preserved historical confirmed rows with nullable or legacy JSON snapshots to be
  // reported honestly as non-usable facts instead of crashing dependency reads.
  return (
    value.currentConfirmedVersionId === null ||
    (value.currentVersionState === 'CONFIRMED' &&
      (value.sourceSnapshot === null ||
        (isRecord(value.sourceSnapshot) && validImmutableJson(value.sourceSnapshot))))
  );
}

function validRegistrationComposition(value: unknown): boolean {
  if (
    !isRecord(value) ||
    !exactKeys(value, ['startsAt', 'endsAt', 'registrations']) ||
    !validInstant(value.startsAt) ||
    (value.endsAt !== null && !validInstant(value.endsAt)) ||
    (value.endsAt !== null && Date.parse(value.endsAt) <= Date.parse(value.startsAt)) ||
    !isDenseArray(value.registrations) ||
    value.registrations.length === 0
  )
    return false;
  return value.registrations.every(
    (registration) =>
      isRecord(registration) &&
      exactKeys(registration, [
        'registrationId',
        'versionId',
        'playerId',
        'clubId',
        'source',
        'u21',
        'homegrown',
      ]) &&
      isUuid(registration.registrationId) &&
      isUuid(registration.versionId) &&
      isUuid(registration.playerId) &&
      isUuid(registration.clubId) &&
      isStringMember(registration.source, ['VALIDATED_REGISTRATION', 'CONFIRMED_FUTURE_PLAN']) &&
      (registration.u21 === null || typeof registration.u21 === 'boolean') &&
      (registration.homegrown === null || typeof registration.homegrown === 'boolean'),
  );
}

function validScheduleFreeze(value: Record<string, unknown>): boolean {
  if (
    !exactKeys(value, [
      'initialApprovalVersionId',
      'frozenAt',
      'structure',
      'planning',
      'affectedScheduleVersionIds',
    ])
  )
    return false;
  if (!validUniqueReferences(value.affectedScheduleVersionIds)) return false;
  if (value.initialApprovalVersionId === null)
    return (
      value.frozenAt === null &&
      value.structure === null &&
      value.planning === null &&
      value.affectedScheduleVersionIds.length === 0
    );
  const structure = value.structure;
  const planning = value.planning;
  return (
    isUuid(value.initialApprovalVersionId) &&
    validInstant(value.frozenAt) &&
    isRecord(structure) &&
    exactKeys(structure, ['clubCount', 'formatCode', 'legs']) &&
    validSafeInteger(structure.clubCount) &&
    structure.clubCount >= 4 &&
    structure.clubCount <= 20 &&
    structure.clubCount % 2 === 0 &&
    structure.formatCode === 'DOUBLE_ROUND_ROBIN' &&
    structure.legs === 2 &&
    isRecord(planning) &&
    exactKeys(planning, ['plannedMinutes', 'preparationMinutes', 'releaseMinutes']) &&
    validSafeInteger(planning.plannedMinutes) &&
    planning.plannedMinutes > 0 &&
    validSafeInteger(planning.preparationMinutes) &&
    planning.preparationMinutes >= 0 &&
    validSafeInteger(planning.releaseMinutes) &&
    planning.releaseMinutes >= 0
  );
}

function validOfficialResultFreeze(value: Record<string, unknown>): boolean {
  if (
    !exactKeys(value, [
      'firstOfficialReportVersionId',
      'firstConfirmedAt',
      'basisRegulationVersionId',
      'frozenRules',
      'confirmedReportVersionIds',
    ])
  )
    return false;
  if (!validUniqueReferences(value.confirmedReportVersionIds)) return false;
  if (value.firstOfficialReportVersionId === null)
    return (
      value.firstConfirmedAt === null &&
      value.basisRegulationVersionId === null &&
      value.frozenRules === null &&
      value.confirmedReportVersionIds.length === 0
    );
  const rules = value.frozenRules;
  if (
    !isUuid(value.firstOfficialReportVersionId) ||
    !value.confirmedReportVersionIds.some(
      (id) => id.toLowerCase() === (value.firstOfficialReportVersionId as string).toLowerCase(),
    ) ||
    !validInstant(value.firstConfirmedAt) ||
    !isUuid(value.basisRegulationVersionId) ||
    !isRecord(rules) ||
    !exactKeys(rules, [
      'clubCount',
      'winPoints',
      'drawPoints',
      'lossPoints',
      'rankingPriority',
      'qualificationCount',
      'relegationCount',
    ])
  )
    return false;
  return (
    validSafeInteger(rules.clubCount) &&
    rules.clubCount >= 4 &&
    rules.clubCount <= 20 &&
    rules.clubCount % 2 === 0 &&
    validSafeInteger(rules.winPoints) &&
    validSafeInteger(rules.drawPoints) &&
    validSafeInteger(rules.lossPoints) &&
    rules.winPoints > rules.drawPoints &&
    rules.drawPoints > rules.lossPoints &&
    isDenseArray(rules.rankingPriority) &&
    rules.rankingPriority.length === 3 &&
    rules.rankingPriority.every((code) =>
      isStringMember(code, ['POINTS', 'GOAL_DIFFERENCE', 'GOALS_FOR']),
    ) &&
    new Set(rules.rankingPriority).size === 3 &&
    validSafeInteger(rules.qualificationCount) &&
    rules.qualificationCount >= 0 &&
    validSafeInteger(rules.relegationCount) &&
    rules.relegationCount >= 0 &&
    rules.relegationCount < rules.clubCount &&
    rules.qualificationCount + rules.relegationCount <= rules.clubCount
  );
}

function validFacts<K extends DependencyKind>(
  kind: K,
  value: unknown,
): value is DependencyFactsMap[K] {
  if (!isRecord(value)) return false;
  switch (kind) {
    case 'targetMatchResults':
      return (
        exactKeys(value, ['matches']) &&
        isDenseArray(value.matches) &&
        value.matches.every(
          (row) =>
            isRecord(row) &&
            exactKeys(row, ['matchId', 'state', 'officialReportVersionId', 'revision']) &&
            isUuid(row.matchId) &&
            isStringMember(row.state, ['NOT_STARTED', 'POSTPONED', 'IN_PROGRESS', 'ENDED']) &&
            (row.officialReportVersionId === null || isUuid(row.officialReportVersionId)) &&
            typeof row.revision === 'string' &&
            /^[1-9][0-9]*$/.test(row.revision),
        )
      );
    case 'resultImpactReviews':
      return (
        exactKeys(value, ['reviewRevision', 'causes', 'holds']) &&
        typeof value.reviewRevision === 'string' &&
        /^(0|[1-9][0-9]*)$/.test(value.reviewRevision) &&
        isDenseArray(value.causes) &&
        value.causes.every(
          (row) =>
            isRecord(row) &&
            exactKeys(row, [
              'caseId',
              'matchId',
              'affectedReportVersionId',
              'currentDecisionVersionId',
              'disposition',
              'unresolved',
            ]) &&
            isUuid(row.caseId) &&
            isUuid(row.matchId) &&
            isUuid(row.affectedReportVersionId) &&
            (row.currentDecisionVersionId === null || isUuid(row.currentDecisionVersionId)) &&
            (row.disposition === null ||
              isStringMember(row.disposition, [
                'VERIFIED_NO_IMPACT',
                'UC19_REQUIRED',
                'UNRESOLVED_OUT_OF_SCOPE',
              ])) &&
            typeof row.unresolved === 'boolean',
        ) &&
        isDenseArray(value.holds) &&
        value.holds.every(
          (row) =>
            isRecord(row) &&
            exactKeys(row, ['summaryCaseId', 'reviewCaseId', 'released']) &&
            isUuid(row.summaryCaseId) &&
            isUuid(row.reviewCaseId) &&
            typeof row.released === 'boolean',
        )
      );
    case 'seasonProjections':
      return (
        exactKeys(value, [
          'statisticsRevision',
          'reportVersionIds',
          'clubIds',
          'playerIds',
          'complete',
        ]) &&
        typeof value.statisticsRevision === 'string' &&
        /^(0|[1-9][0-9]*)$/.test(value.statisticsRevision) &&
        validUniqueReferences(value.reportVersionIds) &&
        validUniqueReferences(value.clubIds) &&
        validUniqueReferences(value.playerIds) &&
        typeof value.complete === 'boolean'
      );
    case 'schedulingMasterImpact':
      return (
        exactKeys(value, ['affected']) &&
        isDenseArray(value.affected) &&
        value.affected.every(
          (row) =>
            isRecord(row) &&
            exactKeys(row, ['kind', 'id']) &&
            isStringMember(row.kind, ['SCHEDULE_VERSION', 'SCHEDULE_CHANGE_VERSION', 'MATCH']) &&
            isUuid(row.id),
        )
      );
    case 'schedulingPendingWork':
      return (
        exactKeys(value, ['pendingRequests']) &&
        isDenseArray(value.pendingRequests) &&
        value.pendingRequests.every(
          (row) =>
            isRecord(row) &&
            exactKeys(row, ['kind', 'id']) &&
            isStringMember(row.kind, ['SCHEDULE_INITIAL', 'SCHEDULE_CHANGE']) &&
            isUuid(row.id),
        )
      );
    case 'registrationCompatibility':
      return (
        exactKeys(value, ['intervalCompositions']) &&
        isDenseArray(value.intervalCompositions) &&
        value.intervalCompositions.every(validRegistrationComposition)
      );
    case 'scheduleFreeze':
      return validScheduleFreeze(value);
    case 'officialResultFreeze':
      return validOfficialResultFreeze(value);
    case 'referencedCatalogUsage':
      return (
        exactKeys(value, ['references']) &&
        isDenseArray(value.references) &&
        value.references.every(
          (reference) =>
            isRecord(reference) &&
            exactKeys(reference, [
              'catalogCode',
              'sourceVersionId',
              'reportVersionId',
              'catalogKind',
              'catalogTypeId',
              'enabledWhenRecorded',
            ]) &&
            typeof reference.catalogCode === 'string' &&
            reference.catalogCode.length > 0 &&
            isUuid(reference.sourceVersionId) &&
            isUuid(reference.reportVersionId) &&
            isUuid(reference.catalogTypeId) &&
            (reference.catalogKind === 'GOAL' || reference.catalogKind === 'CARD') &&
            typeof reference.enabledWhenRecorded === 'boolean',
        )
      );
    case 'masterImpact':
      return (
        exactKeys(value, ['affected']) &&
        isDenseArray(value.affected) &&
        value.affected.every(
          (row) =>
            isRecord(row) &&
            exactKeys(row, ['kind', 'id']) &&
            isStringMember(row.kind, ['REGISTRATION', 'SCHEDULE', 'RESULT']) &&
            isUuid(row.id),
        )
      );
    case 'publicMediaScope':
      return (
        exactKeys(value, ['public', 'basisReference']) &&
        typeof value.public === 'boolean' &&
        (value.basisReference === null || isUuid(value.basisReference)) &&
        (!value.public || value.basisReference !== null)
      );
    case 'seasonSummary':
      return validSummaryFacts(value);
    case 'seasonClosingReadiness': {
      if (
        !exactKeys(value, [
          'summary',
          'unresolvedRequests',
          'waitingEffects',
          'playingIntervals',
          'unresolvedFuturePlans',
        ]) ||
        !validSummaryFacts(value.summary) ||
        !isDenseArray(value.unresolvedRequests) ||
        !isDenseArray(value.waitingEffects) ||
        !isDenseArray(value.playingIntervals) ||
        !isDenseArray(value.unresolvedFuturePlans)
      )
        return false;
      return (
        value.unresolvedRequests.every(
          (request) =>
            isRecord(request) &&
            exactKeys(request, ['kind', 'id']) &&
            isStringMember(request.kind, closingRequestKinds) &&
            isUuid(request.id),
        ) &&
        value.waitingEffects.every(
          (effect) =>
            isRecord(effect) &&
            exactKeys(effect, ['kind', 'versionId']) &&
            isStringMember(effect.kind, ['REGULATION', 'REGISTRATION']) &&
            isUuid(effect.versionId),
        ) &&
        value.playingIntervals.every(
          (interval) =>
            isRecord(interval) &&
            exactKeys(interval, ['registrationId', 'playingEnd']) &&
            isUuid(interval.registrationId) &&
            (interval.playingEnd === null || validInstant(interval.playingEnd)),
        ) &&
        value.unresolvedFuturePlans.every(
          (plan) =>
            isRecord(plan) &&
            exactKeys(plan, ['registrationId', 'versionId', 'startsAt']) &&
            isUuid(plan.registrationId) &&
            isUuid(plan.versionId) &&
            validInstant(plan.startsAt),
        )
      );
    }
  }
}

function requiredFactReferences(
  kind: DependencyKind,
  value: DependencyFactsMap[DependencyKind],
): string[] {
  switch (kind) {
    case 'targetMatchResults':
      return (value as DependencyFactsMap['targetMatchResults']).matches.flatMap((row) => [
        row.matchId,
        ...(row.officialReportVersionId ? [row.officialReportVersionId] : []),
      ]);
    case 'resultImpactReviews': {
      const facts = value as DependencyFactsMap['resultImpactReviews'];
      return [
        ...facts.causes.flatMap((row) => [
          row.caseId,
          row.matchId,
          row.affectedReportVersionId,
          ...(row.currentDecisionVersionId ? [row.currentDecisionVersionId] : []),
        ]),
        ...facts.holds.flatMap((row) => [row.summaryCaseId, row.reviewCaseId]),
      ];
    }
    case 'seasonProjections': {
      const facts = value as DependencyFactsMap['seasonProjections'];
      return [...facts.reportVersionIds, ...facts.clubIds, ...facts.playerIds];
    }
    case 'schedulingPendingWork':
      return (value as DependencyFactsMap['schedulingPendingWork']).pendingRequests.map(
        (row) => row.id,
      );
    case 'registrationCompatibility':
      return (
        value as DependencyFactsMap['registrationCompatibility']
      ).intervalCompositions.flatMap((composition) =>
        composition.registrations.flatMap((registration) => [
          registration.registrationId,
          registration.versionId,
          registration.playerId,
          registration.clubId,
        ]),
      );
    case 'scheduleFreeze': {
      const facts = value as DependencyFactsMap['scheduleFreeze'];
      return [facts.initialApprovalVersionId, ...facts.affectedScheduleVersionIds].filter(isUuid);
    }
    case 'officialResultFreeze': {
      const facts = value as DependencyFactsMap['officialResultFreeze'];
      return [
        facts.firstOfficialReportVersionId,
        facts.basisRegulationVersionId,
        ...facts.confirmedReportVersionIds,
      ].filter(isUuid);
    }
    case 'referencedCatalogUsage':
      return (value as DependencyFactsMap['referencedCatalogUsage']).references.flatMap(
        (reference) => [
          reference.sourceVersionId,
          reference.reportVersionId,
          reference.catalogTypeId,
        ],
      );
    case 'masterImpact':
    case 'schedulingMasterImpact':
      return (value as DependencyFactsMap['masterImpact']).affected.map((record) => record.id);
    case 'publicMediaScope':
      return [(value as DependencyFactsMap['publicMediaScope']).basisReference].filter(isUuid);
    case 'seasonSummary': {
      const facts = value as DependencyFactsMap['seasonSummary'];
      const snapshot = validSummarySnapshot(facts.sourceSnapshot) ? facts.sourceSnapshot : null;
      return [
        facts.caseId,
        facts.currentConfirmedVersionId,
        snapshot?.basis.regulationVersionId,
        ...(snapshot?.basis.officialReportVersionIds ?? []),
        ...(snapshot?.basis.rankingResolutionVersionIds ?? []),
      ].filter(isUuid);
    }
    case 'seasonClosingReadiness': {
      const facts = value as DependencyFactsMap['seasonClosingReadiness'];
      return [
        ...requiredFactReferences('seasonSummary', facts.summary),
        ...facts.unresolvedRequests.map((request) => request.id),
        ...facts.waitingEffects.map((effect) => effect.versionId),
        ...facts.playingIntervals.map((interval) => interval.registrationId),
        ...facts.unresolvedFuturePlans.flatMap((plan) => [plan.registrationId, plan.versionId]),
      ];
    }
  }
}

function factBasis(value: unknown, expectedOwner: DependencyWriter): value is DependencyFactBasis {
  return (
    isRecord(value) &&
    value.owner === expectedOwner &&
    typeof value.sourceRevision === 'string' &&
    value.sourceRevision.trim().length > 0 &&
    validUniqueReferences(value.references)
  );
}

function violatesExcludedLifecycle(
  kind: DependencyKind,
  request: DependencyRequestMap[DependencyKind],
  facts: DependencyFactsMap[DependencyKind],
  basis: DependencyFactBasis,
): boolean {
  if (kind !== 'seasonClosingReadiness') return false;
  const excludeId = (
    request as DependencyRequestMap['seasonClosingReadiness']
  ).excludeLifecycleRequestId?.toLowerCase();
  if (!excludeId) return false;
  const closing = facts as DependencyFactsMap['seasonClosingReadiness'];
  return (
    closing.unresolvedRequests.some(
      (item) => item.kind === 'LIFECYCLE' && item.id.toLowerCase() === excludeId,
    ) || basis.references.some((ref) => ref.toLowerCase() === excludeId)
  );
}

function factBasisCovers<K extends DependencyKind>(
  kind: K,
  facts: DependencyFactsMap[K],
  basis: DependencyFactBasis,
): boolean {
  const references = new Set(basis.references.map((id) => id.toLowerCase()));
  return requiredFactReferences(kind, facts).every((reference) =>
    references.has(reference.toLowerCase()),
  );
}

function knownSummaryProvider(): DependencyProvider<'seasonSummary'> {
  return {
    async discoverLocks(db, request) {
      const summaryCase = await db.seasonSummaryCase.findUnique({
        where: { seasonId: request.seasonId },
        select: { id: true, currentConfirmedVersionId: true },
      });
      const locks: LockResource[] = [{ kind: 'season', key: request.seasonId, mode: 'shared' }];
      if (summaryCase) {
        locks.push({ kind: 'seasonSummaryCase', key: summaryCase.id, mode: 'shared' });
        if (summaryCase.currentConfirmedVersionId)
          locks.push({
            kind: 'seasonSummaryVersion',
            key: summaryCase.currentConfirmedVersionId,
            mode: 'shared',
          });
      }
      return locks;
    },
    async read(context, request) {
      const [season, summaryCase] = await Promise.all([
        context.db.season.findUnique({
          where: { id: request.seasonId },
          select: { statisticsRevision: true },
        }),
        context.db.seasonSummaryCase.findUnique({
          where: { seasonId: request.seasonId },
          select: {
            id: true,
            revision: true,
            currentConfirmedVersionId: true,
            needsReconfirmation: true,
            needsEligibilityReview: true,
            currentConfirmedVersion: {
              select: {
                id: true,
                revision: true,
                state: true,
                basisStatisticsRevision: true,
                sourceSnapshot: true,
              },
            },
          },
        }),
      ]);
      if (!season) throw new Error('Season summary source is unavailable.');
      if (summaryCase?.currentConfirmedVersionId && !summaryCase.currentConfirmedVersion)
        throw new Error('Season summary pointer is unavailable.');

      const currentVersion = summaryCase?.currentConfirmedVersion ?? null;
      const sourceSnapshotValue = currentVersion?.sourceSnapshot ?? null;
      const sourceSnapshot = sourceSnapshotValue as SeasonSummarySourceSnapshot | null;
      const sourceSnapshotReferences = validSummarySnapshot(sourceSnapshotValue)
        ? [
            sourceSnapshotValue.basis.regulationVersionId,
            ...sourceSnapshotValue.basis.officialReportVersionIds,
            ...sourceSnapshotValue.basis.rankingResolutionVersionIds,
          ]
        : [];
      return {
        facts: {
          caseExists: summaryCase !== null,
          caseId: summaryCase?.id ?? null,
          currentConfirmedVersionId: summaryCase?.currentConfirmedVersionId ?? null,
          currentVersionState: currentVersion?.state ?? null,
          currentStatisticsRevision: season.statisticsRevision.toString(),
          basisStatisticsRevision: currentVersion?.basisStatisticsRevision?.toString() ?? null,
          sourceSnapshot: sourceSnapshot ?? null,
          needsReconfirmation: summaryCase?.needsReconfirmation ?? false,
          needsEligibilityReview: summaryCase?.needsEligibilityReview ?? false,
        },
        basis: {
          owner: 'statistics-reporting',
          sourceRevision: `${season.statisticsRevision}:${summaryCase?.revision ?? 0n}:${currentVersion?.revision ?? 0n}`,
          references: [summaryCase?.id, currentVersion?.id, ...sourceSnapshotReferences].filter(
            isUuid,
          ),
        },
      };
    },
  };
}

function usableSummaryBasis(facts: SeasonSummaryFacts): boolean {
  return (
    facts.currentConfirmedVersionId !== null &&
    facts.currentVersionState === 'CONFIRMED' &&
    !facts.needsReconfirmation &&
    !facts.needsEligibilityReview &&
    facts.basisStatisticsRevision !== null &&
    facts.basisStatisticsRevision === facts.currentStatisticsRevision &&
    facts.sourceSnapshot !== null &&
    validSummarySnapshot(facts.sourceSnapshot)
  );
}

export function hasUsableSummaryBasisForClosure(
  result: DependencyResult<'seasonSummary'>,
): boolean {
  return (
    result.status === 'KNOWN' &&
    validFacts('seasonSummary', result.facts) &&
    factBasis(result.basis, 'statistics-reporting') &&
    factBasisCovers('seasonSummary', result.facts, result.basis) &&
    usableSummaryBasis(result.facts)
  );
}

/**
 * Derives closure from source facts at the caller's trusted instant; providers cannot choose the
 * cutoff. The owning command must sample TransactionContext.now() after acquiring the full lock set.
 */
export function isSeasonClosingReady(
  result: DependencyResult<'seasonClosingReadiness'>,
  trustedClosingAt: Date,
): boolean {
  if (
    result.status !== 'KNOWN' ||
    !validFacts('seasonClosingReadiness', result.facts) ||
    !factBasis(result.basis, 'statistics-reporting') ||
    !factBasisCovers('seasonClosingReadiness', result.facts, result.basis)
  )
    return false;
  const closingAt = trustedClosingAt instanceof Date ? trustedClosingAt.getTime() : Number.NaN;
  if (!Number.isFinite(closingAt)) return false;
  const facts = result.facts;
  return (
    usableSummaryBasis(facts.summary) &&
    facts.unresolvedRequests.length === 0 &&
    facts.waitingEffects.length === 0 &&
    facts.unresolvedFuturePlans.length === 0 &&
    facts.playingIntervals.every(
      (interval) => interval.playingEnd !== null && Date.parse(interval.playingEnd) <= closingAt,
    )
  );
}

export type RegulationsClosingFacts = {
  unresolvedRequests: readonly {
    kind: 'REGULATION' | 'REGULATION_CHANGE' | 'LIFECYCLE';
    id: string;
  }[];
  waitingEffects: readonly { kind: 'REGULATION'; versionId: string }[];
  sourceRevision: string;
  references: readonly string[];
};

/** Owner-scoped closing facts for regulations and lifecycle requests. */
export const regulationsClosingFactsProvider = {
  async discoverLocks(
    db: Prisma.TransactionClient,
    request: { seasonId: string; excludeLifecycleRequestId?: string },
  ): Promise<readonly LockResource[]> {
    const excludeId = request.excludeLifecycleRequestId?.toLowerCase();
    const [submittedRegs, waitingRegs, submittedRegChanges, submittedLifecycles] =
      await Promise.all([
        db.regulationVersion.findMany({
          where: { seasonId: request.seasonId, state: 'SUBMITTED' },
          select: { id: true },
        }),
        db.regulationVersion.findMany({
          where: { seasonId: request.seasonId, state: 'APPROVED_WAITING' },
          select: { id: true },
        }),
        db.regulationChangeRequest.findMany({
          where: { seasonId: request.seasonId, state: 'SUBMITTED' },
          select: { id: true },
        }),
        db.seasonLifecycleVersion.findMany({
          where: {
            seasonId: request.seasonId,
            state: 'SUBMITTED',
            ...(excludeId ? { caseId: { not: excludeId } } : {}),
          },
          select: { id: true, caseId: true },
        }),
      ]);
    return [
      ...[...submittedRegs, ...waitingRegs].map((r) => ({
        kind: 'regulationVersion' as const,
        key: r.id,
        mode: 'shared' as const,
      })),
      ...submittedRegChanges.map((r) => ({
        kind: 'regulationChangeRequest' as const,
        key: r.id,
        mode: 'shared' as const,
      })),
      ...submittedLifecycles
        .filter((r) => !excludeId || r.caseId.toLowerCase() !== excludeId)
        .flatMap((r) => [
          { kind: 'seasonLifecycleRequest' as const, key: r.caseId, mode: 'shared' as const },
          { kind: 'seasonLifecycleVersion' as const, key: r.id, mode: 'shared' as const },
        ]),
    ];
  },

  async read(
    context: TransactionContext,
    request: { seasonId: string; excludeLifecycleRequestId?: string },
  ): Promise<RegulationsClosingFacts> {
    const excludeId = request.excludeLifecycleRequestId?.toLowerCase();
    context.assertLockCoverage(await this.discoverLocks(context.db, request));
    const [submittedRegs, waitingRegs, submittedRegChanges, submittedLifecycles] =
      await Promise.all([
        context.db.regulationVersion.findMany({
          where: { seasonId: request.seasonId, state: 'SUBMITTED' },
          select: { id: true, revision: true },
          orderBy: { id: 'asc' },
        }),
        context.db.regulationVersion.findMany({
          where: { seasonId: request.seasonId, state: 'APPROVED_WAITING' },
          select: { id: true, revision: true },
          orderBy: { id: 'asc' },
        }),
        context.db.regulationChangeRequest.findMany({
          where: { seasonId: request.seasonId, state: 'SUBMITTED' },
          select: { id: true, revision: true },
          orderBy: { id: 'asc' },
        }),
        context.db.seasonLifecycleVersion.findMany({
          where: {
            seasonId: request.seasonId,
            state: 'SUBMITTED',
            ...(excludeId ? { caseId: { not: excludeId } } : {}),
          },
          select: { id: true, caseId: true, revision: true },
          orderBy: { id: 'asc' },
        }),
      ]);
    const filteredLifecycles = submittedLifecycles.filter(
      (r) => !excludeId || r.caseId.toLowerCase() !== excludeId,
    );
    return {
      unresolvedRequests: [
        ...submittedRegs.map((r) => ({ kind: 'REGULATION' as const, id: r.id })),
        ...submittedRegChanges.map((r) => ({ kind: 'REGULATION_CHANGE' as const, id: r.id })),
        ...filteredLifecycles.map((r) => ({ kind: 'LIFECYCLE' as const, id: r.caseId })),
      ],
      waitingEffects: waitingRegs.map((r) => ({ kind: 'REGULATION' as const, versionId: r.id })),
      sourceRevision: [
        `reg:${submittedRegs.map((r) => `${r.id}:${r.revision}`).join(',')}|${waitingRegs.map((r) => `${r.id}:${r.revision}`).join(',')}|${submittedRegChanges.map((r) => `${r.id}:${r.revision}`).join(',')}`,
        `lc:${filteredLifecycles.map((r) => `${r.caseId}:${r.id}:${r.revision}`).join(',')}`,
      ].join(';'),
      references: [
        ...submittedRegs.map((r) => r.id),
        ...waitingRegs.map((r) => r.id),
        ...submittedRegChanges.map((r) => r.id),
        ...filteredLifecycles.flatMap((r) => [r.caseId, r.id]),
      ],
    };
  },
};

export class SeasonDependenciesService implements SeasonDependenciesPort {
  private readonly registeredWriters: ReadonlySet<DependencyWriter>;
  private readonly registeredCapabilities: ReadonlySet<DependencyKind> | null;
  private readonly providers: DependencyProviderMap;
  private readonly relationCatalog: RelationCatalog;

  constructor(options: SeasonDependenciesOptions) {
    if (!options || !isDenseArray(options.registeredWriters))
      throw new Error('A static dependency writer catalog is required.');
    if (
      options.registeredWriters.some((writer) => !writers.includes(writer)) ||
      new Set(options.registeredWriters).size !== options.registeredWriters.length
    )
      throw new Error('The dependency writer catalog is invalid.');
    this.registeredWriters = new Set(options.registeredWriters);
    this.registeredCapabilities = options.registeredCapabilities
      ? new Set(options.registeredCapabilities)
      : null;
    this.providers = {
      seasonSummary: knownSummaryProvider(),
      ...options.providers,
    };
    this.relationCatalog = options.relationCatalog ?? new PostgresRelationCatalog();
  }

  /** Validates every installed source/provider pair before callers expose its dependent workflow. */
  async assertStartupCatalog(db: Prisma.TransactionClient): Promise<void> {
    for (const kind of dependencyKinds) {
      if (
        kind === 'seasonClosingReadiness' &&
        this.registeredCapabilities &&
        !this.registeredCapabilities.has(kind)
      )
        continue;
      const source = dependencySources[kind];
      const provider = this.provider(kind);
      const registeredSourceWriters = source.writers.filter((writer) =>
        this.registeredWriters.has(writer),
      );
      // Incomplete composite owners remain unavailable to their own callers. Individual owned
      // sources, including a schema introduced before writer registration, must fail startup.
      if (
        !provider &&
        source.writers.length > 1 &&
        registeredSourceWriters.length < source.writers.length
      )
        continue;
      const inspection = await this.inspectSource(kind, db);
      if (inspection.status === 'UNAVAILABLE') {
        const state =
          inspection.basis.cause === 'SCHEMA_CATALOG_FAILURE' ? 'unavailable' : 'incomplete';
        throw new Error(`Season dependency startup catalog is ${state} for ${kind}.`);
      }
    }
  }

  async discover<K extends DependencyKind>(
    kind: K,
    db: Prisma.TransactionClient,
    request: DependencyRequestMap[K],
  ): Promise<DependencyDiscovery> {
    this.assertKind(kind);
    if (!validRequest(kind, request)) throw new Error('Dependency request is invalid.');
    return this.discoverSource(kind, db, request);
  }

  async read<K extends DependencyKind>(
    kind: K,
    context: TransactionContext,
    request: DependencyRequestMap[K],
  ): Promise<DependencyResult<K>> {
    this.assertKind(kind);
    if (!validRequest(kind, request)) throw new Error('Dependency request is invalid.');
    const discovery = await this.discoverSource(kind, context.db, request);
    if (discovery.status !== 'KNOWN') return { ...discovery, facts: null } as DependencyResult<K>;
    context.assertLockCoverage(discovery.locks);

    const provider = this.provider(kind);
    if (!provider)
      return {
        ...this.unavailable(
          kind,
          'SOURCE_SCHEMA_WITHOUT_ADAPTER',
          discovery.basis.presentRelations,
        ),
        facts: null,
      } as DependencyResult<K>;
    try {
      const observed = await provider.read(context, request);
      if (
        !isRecord(observed) ||
        !validFacts(kind, observed.facts) ||
        (kind === 'targetMatchResults' &&
          JSON.stringify(
            (request as DependencyRequestMap['targetMatchResults']).matchIds
              .map((id) => id.toLowerCase())
              .sort(),
          ) !==
            JSON.stringify(
              (observed.facts as DependencyFactsMap['targetMatchResults']).matches
                .map((row) => row.matchId.toLowerCase())
                .sort(),
            )) ||
        !factBasis(observed.basis, dependencySources[kind].owner) ||
        !factBasisCovers(kind, observed.facts, observed.basis) ||
        violatesExcludedLifecycle(kind, request, observed.facts, observed.basis)
      )
        return {
          ...this.unavailable(kind, 'INVALID_PROVIDER_RESULT', discovery.basis.presentRelations),
          facts: null,
        } as DependencyResult<K>;
      return {
        status: 'KNOWN',
        facts: observed.facts,
        basis: observed.basis,
        locks: discovery.locks,
      } as DependencyResult<K>;
    } catch {
      return {
        ...this.unavailable(kind, 'PROVIDER_FAILURE', discovery.basis.presentRelations),
        facts: null,
      } as DependencyResult<K>;
    }
  }

  private assertKind(kind: string): asserts kind is DependencyKind {
    if (!(dependencyKinds as readonly string[]).includes(kind))
      throw new Error('Unknown season dependency.');
  }

  private provider<K extends DependencyKind>(kind: K): DependencyProvider<K> | undefined {
    return this.providers[kind] as DependencyProvider<K> | undefined;
  }

  private async discoverSource<K extends DependencyKind>(
    kind: K,
    db: Prisma.TransactionClient,
    request: DependencyRequestMap[K],
  ): Promise<DependencyDiscovery> {
    const inspection = await this.inspectSource(kind, db);
    if (inspection.status !== 'READY') return inspection;
    const { provider, presentRelations, registeredWriters } = inspection;
    let discoveredLocks: readonly LockResource[];
    try {
      discoveredLocks = await provider.discoverLocks(db, request);
    } catch {
      return this.unavailable(kind, 'PROVIDER_FAILURE', presentRelations);
    }
    let locks: LockResource[];
    try {
      locks = normalizeLockResources(discoveredLocks);
    } catch {
      return this.unavailable(kind, 'INVALID_PROVIDER_RESULT', presentRelations);
    }
    if (
      !locks.some(
        (lock) =>
          lock.kind === 'season' && lock.key.toLowerCase() === request.seasonId.toLowerCase(),
      )
    )
      return this.unavailable(kind, 'INVALID_PROVIDER_RESULT', presentRelations);
    return {
      status: 'KNOWN',
      locks,
      basis: { owner: dependencySources[kind].owner, presentRelations, registeredWriters },
    };
  }

  /** Shared static source classification prevents startup from concealing runtime unavailability. */
  private async inspectSource<K extends DependencyKind>(
    kind: K,
    db: Prisma.TransactionClient,
  ): Promise<SourceInspection<K>> {
    const source = dependencySources[kind];
    const registeredWriters = source.writers.filter((writer) => this.registeredWriters.has(writer));
    let presentRelations: readonly string[];
    try {
      presentRelations = await this.relationCatalog.existing(db, source.relations);
    } catch {
      return this.unavailable(kind, 'SCHEMA_CATALOG_FAILURE', []);
    }
    const allowed = new Set(source.relations);
    if (
      !isDenseArray(presentRelations) ||
      new Set(presentRelations).size !== presentRelations.length ||
      presentRelations.some((relation) => !allowed.has(relation))
    )
      return this.unavailable(kind, 'INVALID_SCHEMA_CATALOG', []);

    const provider = this.provider(kind);
    const ownedRelations = source.ownedRelations ?? source.relations;
    if (
      !ownedRelations.some((relation) => presentRelations.includes(relation)) &&
      registeredWriters.length === 0 &&
      !provider
    ) {
      return {
        status: 'VERIFIED_NOT_INTRODUCED',
        locks: [],
        basis: {
          owner: source.owner,
          absentRelations: ownedRelations,
          registeredWriters: [],
        },
      };
    }
    if (presentRelations.length === 0 && provider)
      return this.unavailable(kind, 'SOURCE_SCHEMA_ABSENT_WITH_ADAPTER', []);
    if (presentRelations.length > 0 && presentRelations.length < source.relations.length)
      return this.unavailable(kind, 'PARTIAL_SOURCE_SCHEMA', presentRelations);
    if (presentRelations.length === source.relations.length && this.relationCatalog.verify) {
      try {
        if (!(await this.relationCatalog.verify(db, source.relations)))
          return this.unavailable(kind, 'PARTIAL_SOURCE_SCHEMA', presentRelations);
      } catch {
        return this.unavailable(kind, 'SCHEMA_CATALOG_FAILURE', presentRelations);
      }
    }
    if (!provider) {
      return this.unavailable(
        kind,
        registeredWriters.length > 0
          ? 'SOURCE_WRITER_WITHOUT_ADAPTER'
          : 'SOURCE_SCHEMA_WITHOUT_ADAPTER',
        presentRelations,
      );
    }

    if (typeof provider.discoverLocks !== 'function' || typeof provider.read !== 'function')
      return this.unavailable(kind, 'INVALID_PROVIDER_RESULT', presentRelations);
    return { status: 'READY', provider, presentRelations, registeredWriters };
  }

  private unavailable<K extends DependencyKind>(
    kind: K,
    cause: DependencyUnavailableCause,
    presentRelations: readonly string[],
  ): Extract<DependencyDiscovery, { status: 'UNAVAILABLE' }> {
    const source = dependencySources[kind];
    return {
      status: 'UNAVAILABLE',
      locks: [],
      basis: {
        owner: source.owner,
        cause,
        presentRelations,
        registeredWriters: source.writers.filter((writer) => this.registeredWriters.has(writer)),
      },
    };
  }
}

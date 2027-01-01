import { businessText, invalid, uuid } from '../identity-access/accounts.dto';
import { scopeOf, type Scope } from './ranking-basis';

export type Fields = Record<string, unknown>;
export function fields(value: unknown, keys: string[]): Fields {
  if (
    !value ||
    typeof value !== 'object' ||
    Array.isArray(value) ||
    Object.keys(value).some((k) => !keys.includes(k))
  )
    throw invalid();
  return value as Fields;
}
export function id(value: unknown) {
  if (typeof value !== 'string') throw invalid();
  return uuid(value);
}
export function text(value: unknown, max = 2000) {
  if (typeof value !== 'string') throw invalid();
  const result = businessText(value, 'reason');
  if ([...result].length > max) throw invalid();
  return result;
}
function ids(value: unknown) {
  if (!Array.isArray(value)) throw invalid();
  return value.map(id);
}
export function parseScope(value: unknown) {
  const { clubIds, positions, stakes } = fields(value, ['clubIds', 'positions', 'stakes']);
  const clubs = ids(clubIds);
  if (
    !Array.isArray(positions) ||
    !Array.isArray(stakes) ||
    clubs.length < 2 ||
    positions.length !== clubs.length ||
    !stakes.length ||
    positions.some((p) => !Number.isSafeInteger(p) || p < 1) ||
    stakes.some((s) => !['CHAMPION', 'QUALIFICATION', 'RELEGATION'].includes(s)) ||
    [clubs, positions, stakes].some((list) => new Set(list).size !== list.length)
  )
    throw invalid();
  const scope = scopeOf({ clubIds: clubs, positions, stakes });
  if (scope.positions.some((p, i) => p !== scope.positions[0] + i)) throw invalid();
  return scope;
}
export function permutation(value: unknown, scope: Scope) {
  const order = ids(value);
  if (
    order.length !== scope.clubIds.length ||
    [...order].sort().some((club, i) => club !== scope.clubIds[i])
  )
    throw invalid();
  return order;
}
export function freshEvidence(body: Fields, today: string) {
  const playedOn = text(body.playedOn);
  const date = new Date(playedOn + 'T00:00:00Z');
  if (
    !/^\d{4}-\d\d-\d\d$/.test(playedOn) ||
    !Number.isFinite(date.getTime()) ||
    date.toISOString().slice(0, 10) !== playedOn ||
    playedOn > today
  )
    throw invalid();
  return {
    playedOn: date,
    playoffSummary: text(body.playoffSummary),
    originalReference: text(body.originalReference, 500),
  };
}
export const freshKeys = ['playedOn', 'playoffSummary', 'originalReference'];
export const actions = {
  create: 'RANKING_CREATED',
  edit: 'RANKING_EDITED',
  submit: 'RANKING_SUBMITTED',
  approve: 'RANKING_APPROVED',
  return: 'RANKING_RETURNED',
  withdraw: 'RANKING_WITHDRAWN',
} as const;
export type Action = keyof typeof actions;
type ParsedCommand = Fields & { expectedRevision?: string; sourceKey?: string; reason?: string };
export function parseCommand(action: Action, value: unknown): ParsedCommand {
  const body = { ...commandFields(action, value) };
  for (const key of [
    'reason',
    'playoffSummary',
    'originalReference',
    'applicabilityFinding',
    'playedOn',
  ]) {
    if (key in body) body[key] = text(body[key], key === 'originalReference' ? 500 : 2000);
  }
  for (const key of [
    'caseId',
    'predecessorVersionId',
    'priorDecisionVersionId',
    'originalEvidenceVersionId',
    'correctionVersionId',
  ]) {
    if (key in body) body[key] = id(body[key]);
  }
  if ('orderedClubIds' in body) body.orderedClubIds = ids(body.orderedClubIds);
  for (const key of ['expectedRevision', 'sourceKey']) {
    const field = body[key];
    if (field !== undefined && typeof field !== 'string') throw invalid();
  }
  return body;
}
function commandFields(action: Action, value: unknown) {
  const common = ['expectedRevision', 'sourceKey'];
  if (action === 'return' || action === 'withdraw')
    return fields(value, ['expectedRevision', 'reason']);
  if (action === 'edit')
    return fields(value, [...common, ...freshKeys, 'applicabilityFinding', 'reason']);
  if (action !== 'create') return fields(value, common);
  const b = fields(value, [
    ...common,
    'caseId',
    'scope',
    'kind',
    'predecessorVersionId',
    'reason',
    'evidenceMode',
    'orderedClubIds',
    ...freshKeys,
    'priorDecisionVersionId',
    'originalEvidenceVersionId',
    'applicabilityFinding',
    'correctionVersionId',
  ]);
  const keys = [
    ...common,
    'scope',
    'kind',
    ...(b.caseId !== undefined ? ['caseId', 'predecessorVersionId', 'reason'] : []),
  ];
  if (b.kind === 'DISPOSITION') {
    for (const key of [
      'caseId',
      'predecessorVersionId',
      'priorDecisionVersionId',
      'correctionVersionId',
      'reason',
    ]) {
      if (b[key] === undefined) throw invalid();
    }
    return fields(b, [...keys, 'priorDecisionVersionId', 'correctionVersionId']);
  }
  if (b.kind !== 'ORDER' || (b.evidenceMode !== 'FRESH' && b.evidenceMode !== 'REUSE'))
    throw invalid();
  return fields(b, [
    ...keys,
    'evidenceMode',
    'orderedClubIds',
    ...(b.evidenceMode === 'FRESH'
      ? freshKeys
      : ['priorDecisionVersionId', 'originalEvidenceVersionId', 'applicabilityFinding']),
  ]);
}

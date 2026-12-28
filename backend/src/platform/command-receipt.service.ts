import { createHash } from 'node:crypto';
import type { Prisma } from '../generated/prisma/client';
import { ApplicationError } from './application-error';
import { normalizeMultilineText } from './business-text';
import type { TransactionContext } from './transaction-context';

const UUID4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const creation = {
  target: 'uuid',
  required: ['seasonId', 'contentDigest', 'reviewedBasisDigest'],
  optional: ['expectedRevision', 'caseId'],
} as const;
const advance = {
  target: 'uuid',
  required: ['seasonId', 'caseId', 'expectedRevision', 'contentDigest', 'reviewedBasisDigest'],
} as const;
const release = {
  target: 'uuid',
  required: ['seasonId', 'caseId', 'expectedRevision', 'contentDigest', 'reason'],
} as const;
const rules = {
  RANKING_CREATED: creation,
  RANKING_SUBMITTED: advance,
  RANKING_APPROVED: advance,
  RANKING_RETURNED: release,
  RANKING_WITHDRAWN: release,
  SUMMARY_CREATED: creation,
  SUMMARY_SUBMITTED: advance,
  SUMMARY_CONFIRMED: advance,
  SUMMARY_RETURNED: release,
  SUMMARY_WITHDRAWN: release,
  SUMMARY_DRAFT_WITHDRAWN: release,
  MATCH_REPORT_DRAFT_CREATED: {
    target: 'uuid',
    required: ['seasonId', 'expectedMatchRevision', 'contentDigest'],
    optional: ['expectedCaseRevision', 'predecessorVersionId'],
  },
  MATCH_REPORT_DRAFT_SAVED: {
    target: 'uuid',
    required: ['seasonId', 'expectedRevision', 'expectedCaseRevision', 'contentDigest'],
    optional: ['expectedMatchRevision'],
  },
  MATCH_ACTUAL_STARTED: {
    target: 'uuid',
    required: [
      'seasonId',
      'reportVersionId',
      'expectedRevision',
      'expectedMatchRevision',
      'currentScheduleRevisionId',
      'actualKickoff',
      'contentDigest',
    ],
  },
  MATCH_ACTUAL_ENDED: {
    target: 'uuid',
    required: [
      'seasonId',
      'reportVersionId',
      'expectedRevision',
      'expectedMatchRevision',
      'currentScheduleRevisionId',
      'actualEnd',
      'contentDigest',
    ],
    optional: ['actualKickoff'],
  },
  MATCH_ACTUAL_COMPLETED: {
    target: 'uuid',
    required: [
      'seasonId',
      'reportVersionId',
      'expectedRevision',
      'expectedMatchRevision',
      'currentScheduleRevisionId',
      'actualKickoff',
      'actualEnd',
      'contentDigest',
    ],
  },
  MATCH_ACTUAL_TIMES_CORRECTED: {
    target: 'uuid',
    required: [
      'seasonId',
      'reportVersionId',
      'expectedRevision',
      'expectedMatchRevision',
      'currentScheduleRevisionId',
      'actualKickoff',
      'contentDigest',
      'reason',
    ],
    optional: ['actualEnd'],
  },
  OFFICIAL_RESULT_CONFIRMED: {
    target: 'uuid',
    required: [
      'seasonId',
      'submittedVersionId',
      'expectedRevision',
      'expectedCaseRevision',
      'expectedMatchRevision',
      'contentDigest',
      'reviewedBasisDigest',
    ],
  },
  OFFICIAL_RESULT_CORRECTION_CREATED: {
    target: 'uuid',
    required: [
      'seasonId',
      'baseOfficialReportVersionId',
      'expectedMatchRevision',
      'contentDigest',
      'reason',
    ],
    optional: ['expectedCaseRevision'],
  },
  OFFICIAL_RESULT_CORRECTION_SUCCESSOR_CREATED: {
    target: 'uuid',
    required: [
      'seasonId',
      'baseOfficialReportVersionId',
      'predecessorVersionId',
      'expectedCaseRevision',
      'contentDigest',
      'reason',
    ],
    optional: ['expectedRevision', 'expectedMatchRevision'],
  },
  OFFICIAL_RESULT_CORRECTED: {
    target: 'uuid',
    required: [
      'seasonId',
      'submittedVersionId',
      'baseOfficialReportVersionId',
      'expectedRevision',
      'expectedCaseRevision',
      'expectedMatchRevision',
      'contentDigest',
      'reviewedBasisDigest',
      'reason',
    ],
  },
  MATCH_PROGRESSION_CORRECTION_CREATED: {
    target: 'uuid',
    required: ['seasonId', 'expectedMatchRevision', 'contentDigest', 'reviewedBasisDigest'],
  },
  MATCH_PROGRESSION_CORRECTION_SUCCESSOR_CREATED: {
    target: 'uuid',
    required: [
      'seasonId',
      'predecessorVersionId',
      'expectedCaseRevision',
      'contentDigest',
      'reviewedBasisDigest',
    ],
    optional: ['expectedRevision', 'expectedMatchRevision'],
  },
  MATCH_PROGRESSION_CORRECTION_APPROVED: {
    target: 'uuid',
    required: [
      'seasonId',
      'submittedVersionId',
      'expectedRevision',
      'expectedMatchRevision',
      'contentDigest',
      'reviewedBasisDigest',
    ],
    optional: ['expectedCaseRevision'],
  },
  RESULT_ELIGIBILITY_REVIEW_CREATED: {
    target: 'uuid',
    required: ['seasonId', 'expectedRevision', 'contentDigest'],
    optional: ['reviewedBasisDigest'],
  },
  RESULT_ELIGIBILITY_REVIEW_DECIDED: {
    target: 'uuid',
    required: [
      'seasonId',
      'submittedVersionId',
      'expectedRevision',
      'contentDigest',
      'reviewedBasisDigest',
      'disposition',
    ],
    optional: ['expectedCaseRevision'],
  },
  ACCOUNT_LOCKED: { target: 'uuid', required: ['expectedRevision'] },
  ACCOUNT_UNLOCKED: { target: 'uuid', required: ['expectedRevision'] },
  SYSTEM_ROLE_GRANTED: { target: 'uuid', required: ['expectedRevision', 'roleCode'] },
  SYSTEM_ROLE_REVOKED: { target: 'uuid', required: ['expectedRevision', 'assignmentId'] },
  SEASON_ROLE_GRANTED: { target: 'uuid', required: ['expectedRevision', 'roleCode', 'seasonId'] },
  SEASON_ROLE_REVOKED: { target: 'uuid', required: ['expectedRevision', 'assignmentId'] },
  PERMISSION_GRANTED: { target: 'uuid', required: ['expectedRevision', 'kind'] },
  PERMISSION_REVOKED: { target: 'uuid', required: ['expectedRevision', 'kind', 'grantId'] },
  DELEGATION_GRANTED: { target: 'uuid', required: ['expectedRevision', 'versionId'] },
  DELEGATION_REVOKED: { target: 'uuid', required: ['expectedRevision', 'reason'] },
  SEASON_CREATED: {
    target: 'season-collection',
    required: ['code', 'name', 'competitionName', 'startDate', 'endDate'],
  },
  // The target/submittedVersionId names the immutable typed content; its expected revision is
  // part of the digest. T012 rechecks effectivity and external review bases under owning locks.
  REGULATION_APPROVED: {
    target: 'uuid',
    required: ['expectedRevision', 'submittedVersionId', 'effectiveMode'],
    optional: ['proposedEffectiveAt', 'reason', 'currentBasisVersionId'],
  },
  REGULATION_CHANGE_APPROVED: {
    target: 'uuid',
    required: ['expectedRevision', 'submittedVersionId', 'action', 'waitingVersionId', 'reason'],
    optional: ['replacementVersionId', 'currentBasisVersionId'],
  },
  SEASON_LIFECYCLE_APPROVED: {
    target: 'uuid',
    required: ['expectedRevision', 'submittedVersionId', 'action', 'reason'],
    optional: ['readinessBasisReference'],
  },
  CLUB_APPLICATION_APPROVED: {
    target: 'uuid',
    required: ['expectedRevision', 'submittedVersionId', 'reason'],
    optional: ['receiptExceptionVersionId'],
  },
  CLUB_APPLICATION_CORRECTION_APPROVED: {
    target: 'uuid',
    required: ['expectedRevision', 'submittedVersionId', 'baseAcceptedVersionId', 'reason'],
  },
  RECEIPT_EXCEPTION_APPROVED: {
    target: 'uuid',
    required: ['expectedRevision', 'submittedVersionId', 'targetVersionId', 'reason'],
  },
  PLAYER_REGISTRATION_CONFIRMED: {
    target: 'uuid',
    required: ['expectedRevision', 'submittedVersionId', 'playingStart'],
    optional: ['playingEnd', 'receiptExceptionVersionId', 'reason'],
  },
  PLAYER_REGISTRATION_TERMINATED: {
    target: 'uuid',
    required: ['expectedRevision', 'versionId', 'effectiveMode', 'reason'],
    optional: ['effectiveAt'],
  },
  PLAYER_TRANSFER_EXECUTED: {
    target: 'uuid',
    required: [
      'expectedRevision',
      'oldVersionId',
      'destinationSeasonId',
      'destinationClubId',
      'effectiveMode',
      'reason',
    ],
    optional: [
      'destinationCaseId',
      'destinationVersionId',
      'destinationExpectedRevision',
      'effectiveAt',
      'playingEnd',
      'shirtNumber',
      'receiptExceptionVersionId',
      'contentBasisDigest',
    ],
  },
  PLAYER_REGISTRATION_PLAN_CHANGED: {
    target: 'uuid',
    required: ['expectedRevision', 'versionId', 'playingEndMode', 'reason'],
    optional: ['transferOperationId', 'playingStart', 'playingEnd', 'shirtNumber'],
  },
  PLAYER_REGISTRATION_PLAN_CANCELLED: {
    target: 'uuid',
    required: ['expectedRevision', 'versionId', 'reason'],
    optional: ['transferOperationId'],
  },
  REGISTRATION_CORRECTION_APPROVED: {
    target: 'uuid',
    required: [
      'expectedRevision',
      'submittedVersionId',
      'targetVersionId',
      'proposedVersionId',
      'reason',
    ],
    optional: ['disposition'],
  },
  SCHEDULE_INITIAL_APPROVED: {
    target: 'uuid',
    required: [
      'expectedRevision',
      'submittedVersionId',
      'reviewedContentDigest',
      'reviewedBasisDigest',
      'decisionEvidenceDigest',
    ],
  },
  SCHEDULE_CHANGE_CREATED: {
    target: 'uuid',
    required: ['contentBasisDigest'],
  },
  SCHEDULE_CHANGE_EDITED: {
    target: 'uuid',
    required: ['versionId', 'expectedRevision', 'contentBasisDigest'],
  },
  SCHEDULE_CHANGE_COPIED: {
    target: 'uuid',
    required: ['predecessorVersionId', 'expectedRevision', 'contentBasisDigest'],
  },
  SCHEDULE_CHANGE_APPROVED: {
    target: 'uuid',
    required: [
      'expectedRevision',
      'submittedVersionId',
      'reviewedContentDigest',
      'reviewedBasisDigest',
      'decisionEvidenceDigest',
    ],
  },
} as const;
export type ReceiptAction = keyof typeof rules;
export type ReceiptCommand = {
  accountId: string;
  action: ReceiptAction;
  key: string;
  targetId: string;
  payload: Record<string, string>;
};
export type ReceiptOutcome = {
  status: 200 | 201;
  data: { id: string; revision: string; relatedId?: string };
};
export type SchedulingApprovalEvidence = {
  acknowledgedOutsideSeasonItemIds: readonly string[];
  noPlayEvidence?: readonly { matchId: string; summary: string; reference?: string }[];
};

function canonical(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`;
  if (value && typeof value === 'object')
    return `{${Object.keys(value)
      .sort()
      .map((key) => `${JSON.stringify(key)}:${canonical((value as Record<string, unknown>)[key])}`)
      .join(',')}}`;
  return JSON.stringify(value);
}

function safeOutcome(value: unknown): ReceiptOutcome {
  const result = value as ReceiptOutcome;
  if (
    !result ||
    ![200, 201].includes(result.status) ||
    Object.keys(result).some((k) => !['status', 'data'].includes(k)) ||
    !result.data ||
    Object.keys(result.data).some((k) => !['id', 'revision', 'relatedId'].includes(k)) ||
    !UUID4.test(result.data.id) ||
    !/^[1-9][0-9]*$/.test(result.data.revision) ||
    (result.data.relatedId !== undefined && !UUID4.test(result.data.relatedId))
  )
    throw new Error('Unsafe receipt response.');
  return result;
}

function invalidIntent(): never {
  throw new ApplicationError(400, 'INVALID_INPUT', 'Nội dung lệnh không hợp lệ.');
}

function normalizeDate(value: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return invalidIntent();
  const parsed = new Date(`${value}T00:00:00.000Z`);
  if (!Number.isFinite(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== value)
    return invalidIntent();
  return value;
}

function normalizeInstant(value: string): string {
  const match =
    /^(\d{4}-\d{2}-\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.(\d{1,3}))?(Z|[+-]\d{2}:\d{2})$/i.exec(value);
  if (!match) return invalidIntent();
  normalizeDate(match[1]);
  const hour = Number(match[2]);
  const minute = Number(match[3]);
  const second = Number(match[4]);
  if (hour > 23 || minute > 59 || second > 59) return invalidIntent();
  if (match[5] !== undefined && match[5].length > 3) return invalidIntent();
  const zone = match[6];
  if (zone.toUpperCase() !== 'Z') {
    const offsetHours = Number(zone.slice(1, 3));
    const offsetMinutes = Number(zone.slice(4, 6));
    if (offsetHours > 23 || offsetMinutes > 59) return invalidIntent();
  }
  const parsed = new Date(value);
  if (!Number.isFinite(parsed.getTime())) return invalidIntent();
  return parsed.toISOString();
}

function normalizeSingleLine(value: string, maximum: number): string {
  const normalized = value.normalize('NFC').trim().replace(/\s+/gu, ' ');
  if (!normalized || [...normalized].length > maximum) return invalidIntent();
  return normalized;
}

export class CommandReceiptService {
  /** Hashes request evidence only; actor/time/current publication state never enter intent. */
  schedulingEvidenceDigest(input: SchedulingApprovalEvidence): string {
    if (
      !input ||
      typeof input !== 'object' ||
      Object.keys(input).some(
        (key) => !['acknowledgedOutsideSeasonItemIds', 'noPlayEvidence'].includes(key),
      ) ||
      !Array.isArray(input.acknowledgedOutsideSeasonItemIds) ||
      input.acknowledgedOutsideSeasonItemIds.length > 380 ||
      (input.noPlayEvidence !== undefined && !Array.isArray(input.noPlayEvidence))
    )
      return invalidIntent();
    const ids = Array.from(input.acknowledgedOutsideSeasonItemIds, (id) => {
      if (typeof id !== 'string' || !UUID4.test(id)) return invalidIntent();
      return id.toLowerCase();
    }).sort();
    if (new Set(ids).size !== ids.length) return invalidIntent();
    const text = (value: string, maximum: number): string => {
      if (
        typeof value !== 'string' ||
        value.includes('\0') ||
        Buffer.from(value).toString() !== value
      )
        return invalidIntent();
      const normalized = normalizeMultilineText(value);
      if (!normalized || [...normalized].length > maximum) return invalidIntent();
      return normalized;
    };
    if ((input.noPlayEvidence?.length ?? 0) > 380) return invalidIntent();
    const evidence = Array.from(input.noPlayEvidence ?? [], (item) => {
      if (
        !item ||
        typeof item !== 'object' ||
        Object.keys(item).some((key) => !['matchId', 'summary', 'reference'].includes(key)) ||
        typeof item.matchId !== 'string' ||
        !UUID4.test(item.matchId)
      )
        return invalidIntent();
      return {
        matchId: item.matchId.toLowerCase(),
        summary: text(item.summary, 2000),
        ...(item.reference === undefined ? {} : { reference: text(item.reference, 500) }),
      };
    }).sort((left, right) =>
      left.matchId < right.matchId ? -1 : left.matchId > right.matchId ? 1 : 0,
    );
    if (new Set(evidence.map((item) => item.matchId)).size !== evidence.length)
      return invalidIntent();
    return createHash('sha256')
      .update(canonical({ acknowledgedOutsideSeasonItemIds: ids, noPlayEvidence: evidence }))
      .digest('hex');
  }

  /** Validates the receipt fields and canonicalizes values exactly as needed for an intent digest. */
  private normalize(command: ReceiptCommand): ReceiptCommand {
    if (
      !command ||
      typeof command !== 'object' ||
      Object.keys(command).some(
        (key) => !['accountId', 'action', 'key', 'targetId', 'payload'].includes(key),
      )
    )
      return invalidIntent();
    const rule = rules[command.action];
    if (!rule) return invalidIntent();
    const optional = 'optional' in rule ? rule.optional : [];
    const allowedFields = new Set<string>([...rule.required, ...optional]);
    if (
      !UUID4.test(command.accountId) ||
      !UUID4.test(command.key) ||
      !command.payload ||
      typeof command.payload !== 'object' ||
      Object.keys(command.payload).some((key) => !allowedFields.has(key)) ||
      rule.required.some((key) => typeof command.payload[key] !== 'string') ||
      (rule.target === 'uuid' && !UUID4.test(command.targetId)) ||
      (rule.target === 'season-collection' && command.targetId !== 'SeasonCollection')
    )
      return invalidIntent();
    const payload: Record<string, string> = {};
    for (const [key, value] of Object.entries(command.payload)) {
      if (typeof value !== 'string' || [...value].length > 2000) return invalidIntent();
      if (
        (key.startsWith('expected') && key.endsWith('Revision')) ||
        key === 'destinationExpectedRevision'
      ) {
        if (!/^[1-9][0-9]*$/.test(value)) return invalidIntent();
        payload[key] = value;
      } else if (key === 'shirtNumber') {
        if (!/^[1-9][0-9]?$/.test(value)) return invalidIntent();
        payload[key] = value;
      } else if (key === 'code') {
        const code = value.trim().toUpperCase();
        if (!/^[A-Z0-9][A-Z0-9_-]{0,31}$/.test(code)) return invalidIntent();
        payload[key] = code;
      } else if (key === 'name') {
        payload[key] = normalizeSingleLine(value, 200);
      } else if (key === 'competitionName') {
        payload[key] = normalizeSingleLine(value, 200);
      } else if (key === 'startDate' || key === 'endDate') {
        payload[key] = normalizeDate(value);
      } else if (
        key === 'proposedEffectiveAt' ||
        key === 'playingStart' ||
        key === 'playingEnd' ||
        key === 'effectiveAt' ||
        key === 'actualKickoff' ||
        key === 'actualEnd'
      ) {
        payload[key] = normalizeInstant(value);
      } else if (key === 'reason') {
        payload[key] = normalizeMultilineText(value);
      } else if (
        key === 'effectiveMode' ||
        key === 'playingEndMode' ||
        key === 'action' ||
        key === 'roleCode' ||
        key === 'kind' ||
        key === 'disposition'
      ) {
        payload[key] = value.trim().toUpperCase();
      } else if (key === 'readinessBasisReference') {
        if (!UUID4.test(value) && !/^[0-9a-f]{64}$/i.test(value)) return invalidIntent();
        payload[key] = value.toLowerCase();
      } else if (
        [
          'contentBasisDigest',
          'contentDigest',
          'reviewedContentDigest',
          'reviewedBasisDigest',
          'decisionEvidenceDigest',
        ].includes(key)
      ) {
        if (!/^[0-9a-f]{64}$/i.test(value)) return invalidIntent();
        payload[key] = value.toLowerCase();
      } else if (key.endsWith('Id')) {
        if (!UUID4.test(value)) return invalidIntent();
        payload[key] = value.toLowerCase();
      } else {
        payload[key] = value;
      }
    }

    if ('expectedRevision' in payload && !/^[1-9][0-9]*$/.test(payload.expectedRevision))
      return invalidIntent();
    if (command.action === 'SEASON_CREATED' && payload.startDate > payload.endDate)
      return invalidIntent();
    if (
      command.action === 'SCHEDULE_INITIAL_APPROVED' ||
      command.action === 'SCHEDULE_CHANGE_APPROVED'
    ) {
      if (payload.submittedVersionId !== command.targetId.toLowerCase()) return invalidIntent();
    }
    if (command.action === 'REGULATION_APPROVED') {
      if (payload.submittedVersionId !== command.targetId.toLowerCase()) return invalidIntent();
      if (payload.effectiveMode === 'SCHEDULED' && !payload.proposedEffectiveAt)
        return invalidIntent();
      if (payload.effectiveMode === 'IMMEDIATE' && payload.proposedEffectiveAt)
        return invalidIntent();
      if (!['IMMEDIATE', 'SCHEDULED'].includes(payload.effectiveMode)) return invalidIntent();
    }
    if (command.action === 'REGULATION_CHANGE_APPROVED') {
      if (!['CANCEL', 'REPLACE'].includes(payload.action)) return invalidIntent();
      if (payload.action === 'REPLACE' && !payload.replacementVersionId) return invalidIntent();
      if (payload.action === 'CANCEL' && payload.replacementVersionId) return invalidIntent();
      if (!payload.reason) return invalidIntent();
    }
    if (command.action === 'SEASON_LIFECYCLE_APPROVED') {
      if (!['CLOSE', 'REOPEN'].includes(payload.action) || !payload.reason) return invalidIntent();
      if (payload.action === 'CLOSE' && !payload.readinessBasisReference) return invalidIntent();
      if (payload.action === 'REOPEN' && payload.readinessBasisReference) return invalidIntent();
    }
    if (
      command.action === 'PLAYER_REGISTRATION_TERMINATED' ||
      command.action === 'PLAYER_TRANSFER_EXECUTED'
    ) {
      if (!['IMMEDIATE', 'SCHEDULED'].includes(payload.effectiveMode) || !payload.reason)
        return invalidIntent();
      if (payload.effectiveMode === 'SCHEDULED' && !payload.effectiveAt) return invalidIntent();
      if (payload.effectiveMode === 'IMMEDIATE' && payload.effectiveAt) return invalidIntent();
    }
    if (command.action === 'PLAYER_REGISTRATION_PLAN_CHANGED') {
      if (!['KEEP', 'CLEAR', 'SET'].includes(payload.playingEndMode) || !payload.reason)
        return invalidIntent();
      if (payload.playingEndMode === 'SET' && !payload.playingEnd) return invalidIntent();
      if (payload.playingEndMode !== 'SET' && payload.playingEnd) return invalidIntent();
    }
    if (
      /^(MATCH_REPORT_|MATCH_ACTUAL_|OFFICIAL_RESULT_|MATCH_PROGRESSION_CORRECTION_|RESULT_ELIGIBILITY_REVIEW_)/.test(
        command.action,
      )
    ) {
      if ('reason' in payload && !payload.reason.trim()) return invalidIntent();
      if (
        payload.actualEnd &&
        payload.actualKickoff &&
        Date.parse(payload.actualEnd) <= Date.parse(payload.actualKickoff)
      )
        return invalidIntent();
      if (
        payload.submittedVersionId &&
        payload.submittedVersionId !== command.targetId.toLowerCase()
      )
        return invalidIntent();
      if (
        command.action === 'RESULT_ELIGIBILITY_REVIEW_DECIDED' &&
        !['VERIFIED_NO_IMPACT', 'UC19_REQUIRED', 'UNRESOLVED_OUT_OF_SCOPE'].includes(
          payload.disposition,
        )
      )
        return invalidIntent();
    }
    return {
      ...command,
      accountId: command.accountId.toLowerCase(),
      key: command.key.toLowerCase(),
      targetId:
        rule.target === 'season-collection' ? 'SeasonCollection' : command.targetId.toLowerCase(),
      payload,
    };
  }

  private digest(command: ReceiptCommand): string {
    return createHash('sha256')
      .update(
        canonical({ action: command.action, targetId: command.targetId, payload: command.payload }),
      )
      .digest('hex');
  }

  /** Looks up a completed outcome for authority checks without changing receipt state. */
  async findMatchingOutcome(
    context: TransactionContext,
    input: ReceiptCommand,
    now: Date,
  ): Promise<ReceiptOutcome | null> {
    if (!UUID4.test(input.key)) return null;
    const existing = await context.db.commandReceipt.findUnique({
      where: {
        accountId_actionCode_requestKey: {
          accountId: input.accountId.toLowerCase(),
          actionCode: input.action,
          requestKey: input.key.toLowerCase(),
        },
      },
    });
    if (
      !existing ||
      existing.outcomeState !== 'COMPLETED' ||
      (existing.expiresAt && existing.expiresAt <= now) ||
      existing.contentDigest !== this.digest(this.normalize(input))
    ) {
      return null;
    }
    return safeOutcome({ status: existing.responseStatus, data: existing.responseData });
  }

  async execute(
    context: TransactionContext,
    input: ReceiptCommand,
    work: (context: TransactionContext, command: ReceiptCommand) => Promise<ReceiptOutcome>,
    project: (context: TransactionContext, outcome: ReceiptOutcome) => Promise<ReceiptOutcome>,
  ): Promise<ReceiptOutcome> {
    const normalized = this.normalize(input);
    const command = Object.freeze({
      ...normalized,
      payload: Object.freeze({ ...normalized.payload }),
    });
    const contentDigest = this.digest(command);
    await context.lockReceipt(`${command.accountId}:${command.action}:${command.key}`);
    // Use the authority check instant for the expiry decision as well.
    const now = await context.recheckAuthority();
    const where = {
      accountId_actionCode_requestKey: {
        accountId: command.accountId,
        actionCode: command.action,
        requestKey: command.key,
      },
    };
    let existing = await context.db.commandReceipt.findUnique({ where });
    if (existing?.expiresAt && existing.expiresAt <= now) {
      await context.db.commandReceipt.delete({ where });
      existing = null;
    }
    if (existing) {
      if (existing.contentDigest !== contentDigest)
        throw new ApplicationError(
          409,
          'IDEMPOTENCY_KEY_REUSED',
          'Định danh lệnh đã được dùng cho nội dung khác.',
        );
      if (existing.outcomeState !== 'COMPLETED')
        throw new ApplicationError(
          503,
          'TRANSACTION_UNAVAILABLE',
          'Chưa xác định được kết quả lệnh.',
        );
      const outcome = safeOutcome({ status: existing.responseStatus, data: existing.responseData });
      return safeOutcome(await project(context, outcome));
    }
    await context.db.commandReceipt.create({
      data: {
        accountId: command.accountId,
        actionCode: command.action,
        requestKey: command.key,
        contentDigest,
        outcomeState: 'PENDING',
      },
    });
    // The owning operation performs its fresh revision/state checks here, after replay lookup.
    const outcome = safeOutcome(await work(context, command));
    const projected = safeOutcome(await project(context, outcome));
    const completedAt = await context.now();
    await context.db.commandReceipt.update({
      where,
      data: {
        outcomeState: 'COMPLETED',
        responseStatus: outcome.status,
        responseData: outcome.data as Prisma.InputJsonObject,
        completedAt,
        expiresAt: new Date(completedAt.getTime() + 86400000),
      },
    });
    return projected;
  }
}

import {
  auditPayload,
  auditChangeSummary,
  validateAuditEvent,
} from '../../src/audit/audit-payload.policy';
import { savedContentDigest } from '../../src/scheduling/schedule-changes.service';
import { validateResultsAudit } from '../../src/audit/results-audit.policy';

describe('action-specific audit payload interface', () => {
  it('allows absent hold history only before opening a hold', () => {
    const id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
    const fields = { summaryCaseId: id, reviewCaseId: id, revision: '1', holdState: 'ABSENT' };
    expect(() =>
      validateResultsAudit('SUMMARY_ELIGIBILITY_HOLD_OPENED', fields, id, false),
    ).not.toThrow();
    expect(() => validateResultsAudit('SUMMARY_ELIGIBILITY_HOLD_OPENED', fields, id)).toThrow();
  });
  it.each([
    ['needsReconfirmation', 'false', false],
    ['holdState', 'UNKNOWN', 'OPEN'],
    ['allocationState', true, 'RELEASED'],
    ['contentDigest', 'not-a-digest', 'a'.repeat(64)],
  ])('validates the typed Results audit %s field', (field, invalidValue, validValue) => {
    const seasonId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
    expect(() =>
      validateResultsAudit(
        'SUMMARY_OFFICIAL_SOURCE_CHANGED',
        { [field]: invalidValue },
        seasonId,
        false,
      ),
    ).toThrow();
    expect(() =>
      validateResultsAudit(
        'SUMMARY_OFFICIAL_SOURCE_CHANGED',
        { [field]: validValue },
        seasonId,
        false,
      ),
    ).not.toThrow();
  });
  it('requires a seasonal reference even when a Results command is denied', () => {
    const event = {
      action: 'MATCH_ACTUAL_STARTED' as const,
      objectKind: 'Match',
      objectId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
      outcome: 'DENIED' as const,
    };
    expect(() => validateAuditEvent(event)).toThrow('season reference');
    expect(() => validateAuditEvent({ ...event, seasonId: event.objectId })).not.toThrow();
  });
  it('redacts retained raw time-correction evidence from audit/history reads', () => {
    const reference = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
    const payload = {
      revision: '3',
      state: 'ENDED',
      reportVersionId: reference,
      timeCorrectionId: reference,
      actualKickoff: '2026-08-20T10:05:00.000Z',
      actualEnd: '2026-08-20T12:05:00.000Z',
      supportingBasis: 'PRIVATE_LEGACY_CHRONOLOGY',
    };
    expect(auditChangeSummary('MATCH_ACTUAL_TIMES_CORRECTED', payload)).toEqual({
      revision: '3',
      state: 'ENDED',
      reportVersionId: reference,
      timeCorrectionId: reference,
      actualKickoff: '2026-08-20T10:05:00.000Z',
      actualEnd: '2026-08-20T12:05:00.000Z',
    });
    expect(() => auditPayload('MATCH_ACTUAL_TIMES_CORRECTED', payload)).toThrow();
  });
  it('accepts safe account summaries and rejects secrets, arbitrary actions and whole bodies', () => {
    expect(
      auditPayload('ACCOUNT_CREATED', {
        personnelCode: 'TEST_01',
        username: 'fixture.user',
        fullName: 'Nhân viên kiểm thử',
        state: 'ACTIVE',
      }),
    ).toEqual({
      personnelCode: 'TEST_01',
      username: 'fixture.user',
      fullName: 'Nhân viên kiểm thử',
      state: 'ACTIVE',
    });
    for (const payload of [
      { password: 'do-not-record' },
      { passwordHash: 'encoded' },
      { csrfToken: 'token' },
      { sessionToken: 'token' },
      { storageCredential: 'secret' },
      { request: { password: 'secret' } },
      { fullName: { password: 'nested' } },
    ])
      expect(() => auditPayload('ACCOUNT_CREATED', payload)).toThrow();
    expect(() => auditPayload('UNKNOWN_ACTION' as never, {})).toThrow();
    expect(() =>
      auditPayload('LOGIN_SUCCEEDED', { fullName: 'unrequested account snapshot' }),
    ).toThrow();
  });

  it('bounds PHASE 2 scalar payloads and excludes media paths and request snapshots', () => {
    const seasonId = '4b06e6c8-c1bf-4b0f-90f9-e5713fac0fce';
    expect(
      auditPayload('SEASON_CREATED', {
        code: '2027_TEST',
        name: 'Test season',
        competitionName: 'Premier League Test',
        startDate: '2027-08-01',
        endDate: '2028-05-31',
      }),
    ).toEqual({
      code: '2027_TEST',
      name: 'Test season',
      competitionName: 'Premier League Test',
      startDate: '2027-08-01',
      endDate: '2028-05-31',
    });
    expect(() =>
      auditPayload('MEDIA_ASSET_STORED', {
        ownerKind: 'Club',
        ownerId: seasonId,
        mimeType: 'image/webp',
        byteSize: 100,
        width: 10,
        height: 10,
        storagePath: 'private/secret.webp',
      }),
    ).toThrow();
  });

  it('requires exact version references, effectivity and reasons on successful decisions', () => {
    const versionId = '4b06e6c8-c1bf-4b0f-90f9-e5713fac0fce';
    const seasonId = '964e0e54-b376-4bb2-a678-7d1ca83e2a36';
    expect(() =>
      validateAuditEvent({
        action: 'REGULATION_APPROVED',
        objectKind: 'RegulationVersion',
        objectId: versionId,
        seasonId,
        outcome: 'SUCCESS',
        reason: 'Independent manager approval.',
        before: { state: 'SUBMITTED' },
        after: {
          versionId,
          versionNumber: 1,
          effectiveMode: 'SCHEDULED',
        },
      }),
    ).toThrow('required fields');
    expect(() =>
      validateAuditEvent({
        action: 'REGULATION_APPROVED',
        objectKind: 'RegulationVersion',
        objectId: seasonId,
        seasonId,
        outcome: 'SUCCESS',
        reason: 'Independent manager approval.',
        before: { state: 'SUBMITTED' },
        after: {
          versionId,
          versionNumber: 1,
          effectiveMode: 'SCHEDULED',
          effectiveAt: '2027-08-01T00:00:00.000Z',
        },
      }),
    ).toThrow('exact version');
    expect(() =>
      validateAuditEvent({
        action: 'REGULATION_CHANGE_APPROVED',
        objectKind: 'RegulationChangeRequest',
        objectId: seasonId,
        seasonId,
        outcome: 'SUCCESS',
        before: { state: 'SUBMITTED' },
        after: {
          requestId: seasonId,
          versionId,
          versionNumber: 1,
          action: 'CANCEL',
          waitingVersionId: versionId,
          approvedAt: '2027-08-01T00:00:00.000Z',
        },
      }),
    ).toThrow('reason');

    expect(() =>
      validateAuditEvent({
        action: 'REGULATION_APPROVED',
        objectKind: 'RegulationVersion',
        objectId: versionId,
        seasonId,
        outcome: 'SUCCESS',
        before: { state: 'SUBMITTED' },
        after: {
          versionId,
          versionNumber: 1,
          effectiveMode: 'SCHEDULED',
          effectiveAt: '2027-08-01T00:00:00.000Z',
        },
      }),
    ).toThrow('reason');
  });

  it('requires Club and Stadium corrections to carry a reason, bounded basis and matching field summaries', () => {
    const clubId = '4b06e6c8-c1bf-4b0f-90f9-e5713fac0fce';
    const correction = {
      action: 'CLUB_CORRECTED' as const,
      objectKind: 'Club',
      objectId: clubId,
      outcome: 'SUCCESS' as const,
      before: { name: 'Club Before' },
      after: { name: 'Club After', correctionBasis: 'Verified official source record' },
    };
    expect(() => validateAuditEvent(correction)).toThrow('reason');
    expect(() =>
      validateAuditEvent({ ...correction, reason: 'Correct a source error.' }),
    ).not.toThrow();
    expect(() =>
      validateAuditEvent({
        ...correction,
        reason: 'Correct a source error.',
        after: { name: 'Club After' },
      }),
    ).toThrow('required fields');
    expect(() =>
      validateAuditEvent({
        ...correction,
        reason: 'Correct a source error.',
        after: { abbreviation: 'NFC', correctionBasis: 'Official club confirmation' },
      }),
    ).toThrow('matching changed fields');
    expect(() =>
      validateAuditEvent({
        ...correction,
        reason: 'Correct a source error.',
        after: { name: 'Club After', correctionBasis: '  ' },
      }),
    ).toThrow('bounded typed fields');
    expect(() =>
      validateAuditEvent({
        ...correction,
        reason: 'Correct a source error.',
        before: { name: 'Club Before', correctionBasis: 'Old source' },
      }),
    ).toThrow('bounded basis');

    const stadiumId = '964e0e54-b376-4bb2-a678-7d1ca83e2a36';
    expect(() =>
      validateAuditEvent({
        action: 'STADIUM_CORRECTED',
        objectKind: 'Stadium',
        objectId: stadiumId,
        outcome: 'SUCCESS',
        reason: 'Correct a source error.',
        before: { location: 'Old location' },
        after: { location: 'New location', correctionBasis: 'Approved venue record' },
      }),
    ).not.toThrow();
  });

  it('requires update summaries to pair matching changed keys and valid typed values', () => {
    const seasonId = '4b06e6c8-c1bf-4b0f-90f9-e5713fac0fce';
    expect(() =>
      validateAuditEvent({
        action: 'SEASON_UPDATED',
        objectKind: 'Season',
        objectId: seasonId,
        seasonId,
        outcome: 'SUCCESS',
        before: { startDate: '2027-08-01' },
        after: { endDate: '2028-05-31' },
      }),
    ).toThrow('matching changed fields');
    expect(() =>
      validateAuditEvent({
        action: 'SEASON_UPDATED',
        objectKind: 'Season',
        objectId: seasonId,
        seasonId,
        outcome: 'SUCCESS',
        before: { startDate: '2027-08-01' },
        after: { startDate: '2027-02-30' },
      }),
    ).toThrow('bounded typed fields');
    expect(() =>
      validateAuditEvent({
        action: 'STADIUM_UPDATED',
        objectKind: 'Stadium',
        objectId: seasonId,
        outcome: 'SUCCESS',
        before: { location: 'Old venue' },
        after: { location: 'x'.repeat(501) },
      }),
    ).toThrow('bounded typed fields');
    expect(() =>
      validateAuditEvent({
        action: 'SEASON_UPDATED',
        objectKind: 'Season',
        objectId: seasonId,
        seasonId,
        outcome: 'SUCCESS',
        before: { name: 'Same name' },
        after: { name: 'Same name' },
      }),
    ).toThrow('matching changed fields');
  });

  it('retains canonical contentDigest on schedule-change audit summaries independently of item order', () => {
    const versionId = '4b06e6c8-c1bf-4b0f-90f9-e5713fac0fce';
    const itemA = {
      matchId: '00000000-0000-4000-8000-000000000101',
      expectedScheduleRevisionId: '00000000-0000-4000-8000-000000000201',
      expectedMatchRevision: '1',
      proposedAt: '2099-01-02T13:00:00.000Z',
      proposedStadiumId: '00000000-0000-4000-8000-000000000020',
    };
    const itemB = {
      matchId: '00000000-0000-4000-8000-000000000102',
      expectedScheduleRevisionId: '00000000-0000-4000-8000-000000000202',
      expectedMatchRevision: '2',
      proposedAt: '2099-01-03T13:00:00.000Z',
      proposedStadiumId: '00000000-0000-4000-8000-000000000020',
    };
    const first = savedContentDigest({
      action: 'ALLOCATE',
      reason: 'Điều chỉnh lịch.',
      supportingBasis: null,
      items: [itemA, itemB],
    });
    const reversed = savedContentDigest({
      action: 'ALLOCATE',
      reason: 'Điều chỉnh lịch.',
      supportingBasis: null,
      items: [
        { ...itemB, matchId: itemB.matchId.toUpperCase() },
        { ...itemA, proposedAt: new Date(itemA.proposedAt) },
      ],
    });
    expect(first).toBe(reversed);
    expect(first).toMatch(/^[0-9a-f]{64}$/);
    for (const action of [
      'SCHEDULE_CHANGE_CREATED',
      'SCHEDULE_CHANGE_EDITED',
      'SCHEDULE_CHANGE_COPIED',
    ] as const)
      expect(
        auditPayload(action, {
          versionId,
          state: 'DRAFT',
          revision: '2',
          reason: 'Điều chỉnh lịch.',
          supportingBasis: null,
          contentDigest: first,
          commandKey: versionId,
        }),
      ).toMatchObject({ contentDigest: first, commandKey: versionId });
  });

  it('enforces season scope, required transitions/reasons and private-field exclusion on scheduling audit events', () => {
    const seasonId = '964e0e54-b376-4bb2-a678-7d1ca83e2a36';
    const versionId = '4b06e6c8-c1bf-4b0f-90f9-e5713fac0fce';
    const caseId = '11111111-1111-4111-8111-111111111111';
    const digest = 'a'.repeat(64);

    // Both ScheduleVersion and ScheduleChangeCase must be season-scoped.
    expect(() =>
      validateAuditEvent({
        action: 'SCHEDULE_INITIAL_APPROVED',
        objectKind: 'ScheduleVersion',
        objectId: versionId,
        outcome: 'SUCCESS',
        before: { versionId, state: 'PENDING', revision: '2' },
        after: {
          versionId,
          state: 'APPROVED',
          revision: '3',
          totalFixtures: 12,
          reviewedContentDigest: digest,
          reviewedBasisDigest: digest,
          decisionEvidenceDigest: digest,
        },
      }),
    ).toThrow('season reference');

    expect(() =>
      validateAuditEvent({
        action: 'SCHEDULE_CHANGE_APPROVED',
        objectKind: 'ScheduleChangeCase',
        objectId: caseId,
        outcome: 'SUCCESS',
        reason: 'Điều chỉnh sân',
        before: { versionId, state: 'PENDING', revision: '2' },
        after: {
          versionId,
          state: 'APPROVED',
          revision: '3',
          reviewedContentDigest: digest,
          reviewedBasisDigest: digest,
          decisionEvidenceDigest: digest,
        },
      }),
    ).toThrow('season reference');

    // Required before/after/reason and state transition checks.
    expect(() =>
      validateAuditEvent({
        action: 'SCHEDULE_RETURNED',
        objectKind: 'ScheduleVersion',
        objectId: versionId,
        seasonId,
        outcome: 'SUCCESS',
        before: { versionId, state: 'PENDING', revision: '2' },
        after: { versionId, state: 'RETURNED', revision: '3' },
      }),
    ).toThrow('reason');

    expect(() =>
      validateAuditEvent({
        action: 'SCHEDULE_INITIAL_APPROVED',
        objectKind: 'ScheduleVersion',
        objectId: versionId,
        seasonId,
        outcome: 'SUCCESS',
        before: { versionId, state: 'DRAFT', revision: '2' },
        after: {
          versionId,
          state: 'APPROVED',
          revision: '3',
          totalFixtures: 12,
          reviewedContentDigest: digest,
          reviewedBasisDigest: digest,
          decisionEvidenceDigest: digest,
        },
      }),
    ).toThrow();

    expect(() =>
      validateAuditEvent({
        action: 'SCHEDULE_CHANGE_APPROVED',
        objectKind: 'ScheduleChangeCase',
        objectId: caseId,
        seasonId,
        outcome: 'SUCCESS',
        before: { versionId, state: 'PENDING', revision: '2' },
        after: {
          versionId,
          state: 'APPROVED',
          revision: '3',
          reviewedContentDigest: digest,
          reviewedBasisDigest: digest,
          decisionEvidenceDigest: digest,
        },
      }),
    ).toThrow('reason');

    expect(() =>
      validateAuditEvent({
        action: 'SCHEDULE_SUBMITTED',
        objectKind: 'ScheduleVersion',
        objectId: versionId,
        seasonId,
        outcome: 'SUCCESS',
        before: { versionId, state: 'DRAFT', revision: '1' },
        after: { versionId, state: 'PENDING', revision: '2' },
      }),
    ).not.toThrow();

    expect(() =>
      validateAuditEvent({
        action: 'SCHEDULE_CHANGE_SUBMITTED',
        objectKind: 'ScheduleChangeCase',
        objectId: caseId,
        seasonId,
        outcome: 'SUCCESS',
        reason: 'Nộp đề nghị điều chỉnh lịch',
        before: { versionId, state: 'DRAFT', revision: '1' },
        after: { versionId, state: 'PENDING', revision: '2' },
      }),
    ).not.toThrow();

    expect(() =>
      validateAuditEvent({
        action: 'SCHEDULE_INITIAL_APPROVED',
        objectKind: 'ScheduleVersion',
        objectId: versionId,
        seasonId,
        outcome: 'SUCCESS',
        before: { versionId, state: 'PENDING', revision: '2' },
        after: {
          versionId,
          state: 'APPROVED',
          revision: '3',
          totalFixtures: 12,
          reviewedContentDigest: digest,
          reviewedBasisDigest: digest,
          decisionEvidenceDigest: digest,
        },
      }),
    ).not.toThrow();

    // Private evidence, BM1 contacts and personnel fields must never enter scheduling audit payloads.
    for (const forbidden of [
      { noPlayEvidence: 'Giám sát xác nhận chưa thi đấu' },
      { representativePhone: '0901234567' },
      { contactAddress: '123 Đường Riêng Tư' },
      { coachName: 'HLV Riêng' },
      { personnelCode: 'STAFF_01' },
      { approverId: versionId },
    ]) {
      expect(() => auditPayload('SCHEDULE_CHANGE_APPROVED', forbidden)).toThrow();
      expect(() => auditPayload('SCHEDULE_INITIAL_APPROVED', forbidden)).toThrow();
    }
  });
});

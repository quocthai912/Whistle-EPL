import { setupPhase4SchedulingFixture } from '../fixtures/phase-4-scheduling';
import { randomUUID } from 'node:crypto';

describe('PHASE 4 initial schedule Draft HTTP interface', () => {
  const fixture = setupPhase4SchedulingFixture();
  async function prepare(n = 4) {
    const prepared = await fixture.prepareSeason(n);
    const officer = await fixture.authenticate(fixture.staff.stadiumMasterGrantee);
    return { ...prepared, officer, selectedClubIds: prepared.participations.map((p) => p.clubId) };
  }
  it('provides safe paged scheduling choices to responsible readers without exposing private BM1 data', async () => {
    const f = await prepare();
    const path = `/seasons/${f.seasonId}/schedule-references`;
    const result = await fixture.apiRequest(f.officer, 'get', `${path}?pageSize=20`);
    expect(result.status).toBe(200);
    expect(result.body.data).toHaveLength(4);
    expect(result.body.meta).toMatchObject({ page: 1, pageSize: 20, total: 4 });
    expect(result.body.data.map((item: { id: string }) => item.id).sort()).toEqual(
      f.selectedClubIds.sort(),
    );
    for (const item of result.body.data) {
      expect(Object.keys(item).sort()).toEqual(['code', 'homeStadium', 'id', 'name']);
      expect(Object.keys(item.homeStadium).sort()).toEqual(['code', 'id', 'name']);
    }
    const admin = await fixture.authenticate(fixture.staff.admin);
    expect((await fixture.apiRequest(admin, 'get', path)).status).toBe(404);
    expect((await fixture.apiRequest(f.officer, 'get', `${path}?pageSize=500`)).status).toBe(400);
    await fixture.database.client.club.update({
      where: { id: f.selectedClubIds[0] },
      data: { discontinuedAt: new Date() },
    });
    expect((await fixture.apiRequest(f.officer, 'get', path)).body.data).toHaveLength(3);
  });
  it('serializes competing initial generations and exposes only one saved Draft', async () => {
    const f = await prepare();
    const path = `/seasons/${f.seasonId}/schedule-versions`;
    const create = () =>
      fixture.apiRequest(f.officer, 'post', path, { selectedClubIds: f.selectedClubIds });
    const outcomes = await Promise.all([create(), create()]);
    expect(outcomes.map((r) => r.status).sort()).toEqual([201, 409]);
    expect((await fixture.apiRequest(f.officer, 'get', path)).body.data).toHaveLength(1);
  });
  it('rejects protected/invalid inputs and stale/Closed/nonresponsible writes without changing saved content', async () => {
    const f = await prepare();
    const url = `/seasons/${f.seasonId}/schedule-versions`;
    for (const selectedClubIds of [
      f.selectedClubIds.slice(0, 3),
      [...f.selectedClubIds.slice(0, 3), f.selectedClubIds[0]],
    ])
      expect((await fixture.apiRequest(f.officer, 'post', url, { selectedClubIds })).status).toBe(
        400,
      );
    expect(
      (
        await fixture.apiRequest(f.officer, 'post', url, {
          selectedClubIds: [...f.selectedClubIds.slice(0, 3), randomUUID()],
        })
      ).status,
    ).toBe(404);
    const created = await fixture.apiRequest(f.officer, 'post', url, {
      selectedClubIds: f.selectedClubIds,
    });
    const path = `/schedule-versions/${created.body.data.id}`;
    const item = (await fixture.apiRequest(f.officer, 'get', `${path}/items`)).body.data[0];
    for (const change of [
      { scheduledAt: false },
      { scheduledAt: '2026-02-30T10:00:00Z' },
      { scheduledAt: '2026-08-20T10:00:00' },
      { stadiumId: 'wrong' },
      { roundNumber: 2 },
      { homeClubId: f.selectedClubIds[0] },
      { state: 'APPROVED' },
    ]) {
      expect(
        (
          await fixture.apiRequest(f.officer, 'patch', path, {
            expectedRevision: '1',
            items: [{ itemId: item.id, ...change }],
          })
        ).status,
      ).toBe(400);
    }

    expect(
      (
        await fixture.apiRequest(f.officer, 'patch', path, {
          expectedRevision: '1',
          items: [
            { itemId: item.id, scheduledAt: null },
            { itemId: item.id, stadiumId: null },
          ],
        })
      ).status,
    ).toBe(400);
    expect(
      (
        await fixture.apiRequest(f.officer, 'patch', path, {
          expectedRevision: '1',
          items: [{ itemId: randomUUID(), scheduledAt: null }],
        })
      ).status,
    ).toBe(400);
    expect(
      (
        await fixture.apiRequest(f.officer, 'patch', path, {
          expectedRevision: '1',
          items: [{ itemId: item.id, stadiumId: randomUUID() }],
        })
      ).status,
    ).toBe(404);
    const input = { expectedRevision: '1', items: [{ itemId: item.id, scheduledAt: null }] };
    for (const account of [
      fixture.staff.admin,
      fixture.staff.unprivilegedUser,
      fixture.staff.registrationOfficerSeason2,
    ]) {
      const tokens = await fixture.authenticate(account);
      expect((await fixture.apiRequest(tokens, 'patch', path, input)).status).toBe(403);
      expect((await fixture.apiRequest(tokens, 'get', path)).status).toBe(404);
    }
    expect(
      (await fixture.apiRequest(f.officer, 'patch', path, input).set('X-CSRF-Token', 'wrong'))
        .status,
    ).toBe(403);
    expect(
      (
        await fixture
          .apiRequest(f.officer, 'patch', path, input)
          .set('Origin', 'https://invalid.test')
      ).status,
    ).toBe(403);
    expect(
      (await fixture.apiRequest({ ...f.officer, token: 'invalid' }, 'patch', path, input)).status,
    ).toBe(401);
    await fixture.database.client.season.update({
      where: { id: f.seasonId },
      data: { state: 'CLOSED' },
    });
    expect((await fixture.apiRequest(f.officer, 'patch', path, input)).status).toBe(409);
    expect((await fixture.apiRequest(f.officer, 'get', path)).body.data.revision).toBe('1');
    expect((await fixture.apiRequest(f.officer, 'get', `${path}/items`)).body.data[0]).toEqual(
      item,
    );
  });
  it('rolls back the entire replacement after the new items and pointer when required audit fails', async () => {
    const f = await prepare();
    const url = `/seasons/${f.seasonId}/schedule-versions`;
    const created = await fixture.apiRequest(f.officer, 'post', url, {
      selectedClubIds: f.selectedClubIds,
    });
    const path = `/schedule-versions/${created.body.data.id}`;
    const before = (await fixture.apiRequest(f.officer, 'get', path)).body.data;
    const beforeItems = (await fixture.apiRequest(f.officer, 'get', `${path}/items`)).body.data;
    await fixture.database.client.$executeRawUnsafe(
      `CREATE FUNCTION phase4_draft_audit_fault() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW.action_code='SCHEDULE_DRAFT_CREATED' THEN RAISE EXCEPTION 'Isolated audit fault'; END IF; RETURN NEW; END $$`,
    );
    try {
      await fixture.database.client.$executeRawUnsafe(
        'CREATE TRIGGER phase4_draft_audit_fault BEFORE INSERT ON audit_record FOR EACH ROW EXECUTE FUNCTION phase4_draft_audit_fault()',
      );
      const failed = await fixture.apiRequest(f.officer, 'post', `${path}/regenerate`, {
        expectedRevision: '1',
        selectedClubIds: f.selectedClubIds,
        replacementConfirmed: true,
        reason: 'Kiểm thử rollback',
      });
      expect(failed.status).toBe(500);
      expect((await fixture.apiRequest(f.officer, 'get', path)).body.data).toEqual(before);
      expect((await fixture.apiRequest(f.officer, 'get', `${path}/items`)).body.data).toEqual(
        beforeItems,
      );
      expect((await fixture.apiRequest(f.officer, 'get', url)).body.data).toHaveLength(1);
    } finally {
      await fixture.database.client.$executeRawUnsafe(
        'DROP TRIGGER IF EXISTS phase4_draft_audit_fault ON audit_record',
      );
      await fixture.database.client.$executeRawUnsafe('DROP FUNCTION phase4_draft_audit_fault()');
    }
  });
  it('copies a returned successor with saved allocations and all contributors while blocking a Pending successor', async () => {
    const f = await prepare();
    const created = await fixture.apiRequest(
      f.officer,
      'post',
      `/seasons/${f.seasonId}/schedule-versions`,
      { selectedClubIds: f.selectedClubIds },
    );
    const versionId = created.body.data.id;
    const path = `/schedule-versions/${versionId}`;
    await fixture.database.client.seasonRoleAssignment.create({
      data: {
        accountId: fixture.staff.registrationOfficerB,
        seasonId: f.seasonId,
        roleCode: 'SCHEDULING_OFFICER',
        grantedBy: fixture.staff.admin,
        grantedAt: await fixture.database.now(),
      },
    });
    const editor = await fixture.authenticate(fixture.staff.registrationOfficerB);
    const items = (await fixture.apiRequest(f.officer, 'get', `${path}/items`)).body.data;
    expect(
      (
        await fixture.apiRequest(editor, 'patch', path, {
          expectedRevision: '1',
          items: [
            {
              itemId: items[0].id,
              scheduledAt: '2026-08-20T10:00:00Z',
              stadiumId: items[1].stadiumId,
            },
          ],
        })
      ).status,
    ).toBe(200);
    // Controlled terminal states verify T012 copying, not the deferred T017 decision workflow.
    await fixture.database.client.scheduleVersion.update({
      where: { id: versionId },
      data: { state: 'PENDING', submittedAt: await fixture.database.now() },
    });
    const copy = {
      predecessorVersionId: versionId,
      replacementReason: 'Bổ sung lịch được trả lại',
    };
    expect(
      (await fixture.apiRequest(editor, 'post', `/seasons/${f.seasonId}/schedule-versions`, copy))
        .status,
    ).toBe(409);
    await fixture.database.client.scheduleVersion.update({
      where: { id: versionId },
      data: {
        state: 'RETURNED',
        decidedAt: await fixture.database.now(),
        decidedBy: fixture.staff.seasonManagerB,
        decisionReason: 'Bổ sung thời gian',
      },
    });
    const next = await fixture.apiRequest(
      editor,
      'post',
      `/seasons/${f.seasonId}/schedule-versions`,
      copy,
    );
    expect(next.status).toBe(201);
    const detail = (
      await fixture.apiRequest(editor, 'get', `/schedule-versions/${next.body.data.id}`)
    ).body.data;
    expect(detail.editorIds.sort()).toEqual([editor.accountId, f.officer.accountId].sort());
    const copiedItems = (
      await fixture.apiRequest(editor, 'get', `/schedule-versions/${next.body.data.id}/items`)
    ).body.data;
    expect(copiedItems[0]).toMatchObject({
      scheduledAt: '2026-08-20T10:00:00.000Z',
      stadiumId: items[1].stadiumId,
    });
    expect(copiedItems[0].id).not.toBe(items[0].id);
    expect((await fixture.apiRequest(editor, 'get', path)).body.data.state).toBe('RETURNED');
  });
  it('regenerates atomically into a successor with cleared allocations, preserved predecessor and inherited editors', async () => {
    const f = await prepare();
    const created = await fixture.apiRequest(
      f.officer,
      'post',
      `/seasons/${f.seasonId}/schedule-versions`,
      { selectedClubIds: f.selectedClubIds },
    );
    const path = `/schedule-versions/${created.body.data.id}`;
    const items = (await fixture.apiRequest(f.officer, 'get', `${path}/items`)).body.data;
    await fixture.apiRequest(f.officer, 'patch', path, {
      expectedRevision: '1',
      items: [
        { itemId: items[0].id, scheduledAt: '2026-08-20T10:00:00Z', stadiumId: items[1].stadiumId },
      ],
    });
    const input = {
      expectedRevision: '2',
      selectedClubIds: [...f.selectedClubIds].reverse(),
      replacementConfirmed: true,
      reason: '  Tạo lại lịch đã xem xét  ',
    };
    expect(
      (
        await fixture.apiRequest(f.officer, 'post', `${path}/regenerate`, {
          ...input,
          replacementConfirmed: false,
        })
      ).status,
    ).toBe(400);
    const regenerated = await fixture.apiRequest(f.officer, 'post', `${path}/regenerate`, input);
    expect(regenerated.status).toBe(201);
    const next = `/schedule-versions/${regenerated.body.data.id}`;
    const detail = (await fixture.apiRequest(f.officer, 'get', next)).body.data;
    expect(detail).toMatchObject({
      state: 'DRAFT',
      predecessorVersionId: created.body.data.id,
      versionNumber: 2,
      replacementReason: 'Tạo lại lịch đã xem xét',
      editorIds: [f.officer.accountId],
    });
    expect((await fixture.apiRequest(f.officer, 'get', path)).body.data.state).toBe('REPLACED');
    expect(
      (await fixture.apiRequest(f.officer, 'get', `${path}/items`)).body.data[0].scheduledAt,
    ).toBe('2026-08-20T10:00:00.000Z');
    const cleared = (await fixture.apiRequest(f.officer, 'get', `${next}/items`)).body.data;
    expect(cleared.every((i: { scheduledAt: unknown }) => i.scheduledAt === null)).toBe(true);
    expect(cleared[0].stadiumId).toBe(items[0].stadiumId);
    expect(
      (
        await fixture.apiRequest(f.officer, 'patch', path, {
          expectedRevision: '3',
          items: [{ itemId: items[0].id, scheduledAt: null }],
        })
      ).status,
    ).toBe(409);
    const history = await fixture.apiRequest(f.officer, 'get', `${path}/history`);
    expect(history.status).toBe(200);
    expect(JSON.stringify(history.body)).toContain('Tạo lại lịch đã xem xét');
  });
  it('generates and reloads a private complete fixture structure from real approved BM1', async () => {
    const f = await prepare();
    const created = await fixture.apiRequest(
      f.officer,
      'post',
      `/seasons/${f.seasonId}/schedule-versions`,
      { selectedClubIds: f.selectedClubIds },
    );
    expect(created.status).toBe(201);
    const versionId = created.body.data.id;
    const detail = await fixture.apiRequest(f.officer, 'get', `/schedule-versions/${versionId}`);
    expect(detail.status).toBe(200);
    const seasons = await fixture.apiRequest(f.officer, 'get', '/schedule-seasons');
    expect(seasons.status).toBe(200);
    expect(seasons.body.data.map((s: { id: string }) => s.id)).toContain(f.seasonId);
    expect(detail.body.data).toMatchObject({
      revision: '1',
      state: 'DRAFT',
      algorithmVersion: 'CIRCLE_V1',
      totalFixtures: 12,
      currentApprovedVersionId: null,
      capabilities: { canEdit: true, canRegenerate: true },
      sourceDriftFindings: [],
    });
    expect(
      detail.body.data.participationBasis
        .map((b: { approvedApplicationVersionId: string }) => b.approvedApplicationVersionId)
        .sort(),
    ).toEqual(f.participations.map((p) => p.versionId).sort());
    expect(
      (
        await fixture.apiRequest(
          f.officer,
          'get',
          `/schedule-versions/${versionId}/items?validationState=ERROR`,
        )
      ).body.data,
    ).toHaveLength(12);
    expect(
      (
        await fixture.apiRequest(
          f.officer,
          'get',
          `/schedule-versions/${versionId}/items?validationState=VALID`,
        )
      ).body.data,
    ).toHaveLength(0);
    expect(
      (
        await fixture.apiRequest(
          f.officer,
          'get',
          `/schedule-versions/${versionId}/items?pageSize=21`,
        )
      ).status,
    ).toBe(400);
    expect(
      (
        await fixture.apiRequest(
          f.officer,
          'get',
          `/seasons/${f.seasonId}/schedule-versions?pageSize=21`,
        )
      ).status,
    ).toBe(400);
    const items = await fixture.apiRequest(
      f.officer,
      'get',
      `/schedule-versions/${versionId}/items`,
    );
    expect(items.status).toBe(200);
    expect(items.body.data).toHaveLength(12);
    expect(
      items.body.data.every(
        (item: { scheduledAt: unknown; stadiumId: unknown }) =>
          item.scheduledAt === null && !!item.stadiumId,
      ),
    ).toBe(true);
    const list = await fixture.apiRequest(
      f.officer,
      'get',
      `/seasons/${f.seasonId}/schedule-versions`,
    );
    expect(list.body.data).toHaveLength(1);
    const outsider = await fixture.authenticate(fixture.staff.unprivilegedUser);
    const manager = await fixture.authenticate(fixture.staff.seasonManagerA);
    expect(
      (
        await fixture.apiRequest(manager, 'post', `/clubs/${f.selectedClubIds[0]}/discontinue`, {
          expectedRevision: '1',
          reason: 'Ngừng dùng sau khi lập nháp',
        })
      ).status,
    ).toBe(200);
    const drift = await fixture.apiRequest(f.officer, 'get', `/schedule-versions/${versionId}`);
    expect(drift.body.data.sourceDriftFindings.map((x: { code: string }) => x.code)).toContain(
      'BASIS_CHANGED',
    );
    expect(
      (
        await fixture.apiRequest(f.officer, 'post', `/schedule-versions/${versionId}/regenerate`, {
          expectedRevision: '1',
          selectedClubIds: f.selectedClubIds,
          replacementConfirmed: true,
          reason: 'Kiểm tra lại cơ sở',
        })
      ).status,
    ).toBe(409);
    expect(
      (await fixture.apiRequest(f.officer, 'get', `/schedule-versions/${versionId}`)).body.data
        .state,
    ).toBe('DRAFT');
    expect(
      (await fixture.apiRequest(outsider, 'get', `/schedule-versions/${versionId}`)).status,
    ).toBe(404);
  });
  it('saves sparse incomplete/conflicting allocations and validates all saved items for a read-only manager', async () => {
    const f = await prepare();
    const created = await fixture.apiRequest(
      f.officer,
      'post',
      `/seasons/${f.seasonId}/schedule-versions`,
      { selectedClubIds: f.selectedClubIds },
    );
    const versionId = created.body.data.id;
    const path = `/schedule-versions/${versionId}`;
    const items = (await fixture.apiRequest(f.officer, 'get', `${path}/items`)).body.data;
    const edited = await fixture.apiRequest(f.officer, 'patch', path, {
      expectedRevision: '1',
      items: [
        { itemId: items[0].id, scheduledAt: '2026-08-20T10:00:00Z' },
        { itemId: items[1].id, scheduledAt: '2026-08-20T10:00:00Z', stadiumId: items[0].stadiumId },
      ],
    });
    expect(edited.status).toBe(200);
    expect(edited.body.data.revision).toBe('2');
    const reloaded = (await fixture.apiRequest(f.officer, 'get', `${path}/items`)).body.data;
    expect(reloaded[0].scheduledAt).toBe('2026-08-20T10:00:00.000Z');
    expect(reloaded[0].stadiumId).toBe(items[0].stadiumId);
    const manager = await fixture.authenticate(fixture.staff.seasonManagerB);
    const validation = await fixture.apiRequest(manager, 'post', `${path}/validate`, {
      expectedRevision: '2',
    });
    expect(validation.status).toBe(200);
    expect(validation.body.data).toMatchObject({
      versionId,
      revision: '2',
      totalFixtures: 12,
      isValid: false,
      isComplete: false,
    });
    expect(validation.body.data.fixtures).toHaveLength(12);
    expect(
      validation.body.data.fixtures[0].findings.map((f: { code: string }) => f.code),
    ).toContain('STADIUM_CONFLICT');
    const blockedIncompleteSubmit = await fixture.apiRequest(f.officer, 'post', `${path}/submit`, {
      expectedRevision: '2',
    });
    expect(blockedIncompleteSubmit.status).toBe(409);
    expect(blockedIncompleteSubmit.body.error.code).toBe('BASIS_CHANGED');
    expect((await fixture.apiRequest(f.officer, 'get', path)).body.data).toMatchObject({
      state: 'DRAFT',
      revision: '2',
      submittedAt: null,
    });
    const allFilledWithConflict = await fixture.apiRequest(f.officer, 'patch', path, {
      expectedRevision: '2',
      items: items.slice(2).map((item: { id: string }, index: number) => ({
        itemId: item.id,
        scheduledAt: new Date(Date.UTC(2026, 7, 22 + index, 10, 0, 0)).toISOString(),
      })),
    });
    expect(allFilledWithConflict.status).toBe(200);
    const conflictValidation = await fixture.apiRequest(manager, 'post', `${path}/validate`, {
      expectedRevision: '3',
    });
    expect(conflictValidation.body.data).toMatchObject({ isComplete: true, isValid: false });
    const blockedConflictSubmit = await fixture.apiRequest(f.officer, 'post', `${path}/submit`, {
      expectedRevision: '3',
    });
    expect(blockedConflictSubmit.status).toBe(409);
    expect(blockedConflictSubmit.body.error.code).toBe('BASIS_CHANGED');
    expect((await fixture.apiRequest(f.officer, 'get', path)).body.data).toMatchObject({
      state: 'DRAFT',
      revision: '3',
      submittedAt: null,
    });
    expect(
      (
        await fixture.apiRequest(manager, 'patch', path, {
          expectedRevision: '3',
          items: [{ itemId: items[0].id, stadiumId: null }],
        })
      ).status,
    ).toBe(403);
    expect(
      (
        await fixture.apiRequest(f.officer, 'patch', path, {
          expectedRevision: '1',
          items: [{ itemId: items[0].id, stadiumId: null }],
        })
      ).status,
    ).toBe(409);
  });

  it('saves, pages, reloads, replaces and validates all 380 fixtures without truncating findings', async () => {
    const f = await prepare(20);
    const created = await fixture.apiRequest(
      f.officer,
      'post',
      `/seasons/${f.seasonId}/schedule-versions`,
      { selectedClubIds: f.selectedClubIds },
    );
    expect(created.status).toBe(201);
    const path = `/schedule-versions/${created.body.data.id}`;
    const all: { id: string; roundNumber: number; stadiumId: string }[] = [];
    for (let page = 1; page <= 4; page++) {
      const read = await fixture.apiRequest(
        f.officer,
        'get',
        `${path}/items?page=${page}&pageSize=100`,
      );
      expect(read.body.meta).toMatchObject({ page, pageSize: 100, total: 380 });
      all.push(...read.body.data);
    }
    expect(new Set(all.map((i) => i.id)).size).toBe(380);
    const saved = await fixture.apiRequest(f.officer, 'patch', path, {
      expectedRevision: '1',
      items: all.map((i) => ({
        itemId: i.id,
        scheduledAt: new Date(Date.UTC(2026, 7, 20 + i.roundNumber, 10)).toISOString(),
      })),
    });
    expect(saved.status).toBe(200);
    const valid = await fixture.apiRequest(f.officer, 'post', `${path}/validate`, {
      expectedRevision: '2',
    });
    expect(valid.status).toBe(200);
    expect(valid.body.data).toMatchObject({
      totalFixtures: 380,
      isComplete: true,
      isValid: true,
      errorCount: 0,
    });
    const replacement = await fixture.apiRequest(f.officer, 'post', `${path}/regenerate`, {
      expectedRevision: '2',
      selectedClubIds: f.selectedClubIds,
      replacementConfirmed: true,
      reason: 'Tạo lại toàn bộ 380 trận',
    });
    expect(replacement.status).toBe(201);
    const incomplete = await fixture.apiRequest(
      f.officer,
      'post',
      `/schedule-versions/${replacement.body.data.id}/validate`,
      { expectedRevision: '1' },
    );
    expect(incomplete.status).toBe(200);
    expect(incomplete.body.data).toMatchObject({
      totalFixtures: 380,
      errorCount: 380,
      isComplete: false,
      isValid: false,
    });
    expect(incomplete.body.data.fixtures).toHaveLength(380);
    expect(
      incomplete.body.data.fixtures.every((i: { findings: { code: string }[] }) =>
        i.findings.some((f) => f.code === 'REQUIRED'),
      ),
    ).toBe(true);
  }, 90000);
});

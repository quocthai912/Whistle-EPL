import {
  projectPublicMatch,
  readApplicationHomeStadium,
  readOfficialSnapshotDescriptors,
} from '../../src/scheduling/schedule-projection';

describe('Scheduling-owned public match projection', () => {
  const homeClub = {
    id: '11111111-1111-4111-8111-111111111111',
    name: 'Arsenal',
    abbreviation: 'ARS',
  };
  const awayClub = {
    id: '22222222-2222-4222-8222-222222222222',
    name: 'Chelsea',
    abbreviation: 'CHE',
  };
  const stadium = {
    id: '33333333-3333-4333-8333-333333333333',
    code: 'EMI',
    name: 'Emirates Stadium',
  };
  const homeLogo = { id: '44444444-4444-4444-8444-444444444444', width: 256, height: 256 };
  it('describes a reconciled ended match without presenting a live booking or postponement', () => {
    const projected = projectPublicMatch(
      {
        id: '55555555-5555-4555-8555-555555555555',
        roundNumber: 1,
        state: 'ENDED',
        scheduledAt: new Date('2026-08-20T10:00:00Z'),
        allocationState: 'RELEASED',
        officialSnapshot: { homeClub, awayClub, stadium },
      },
      null,
      null,
    );
    expect(projected).toMatchObject({
      state: 'ENDED',
      scheduledAt: null,
      stadium: null,
      scheduleStatusText: 'Đã thi đấu — lịch đã được đối soát',
      previousSchedule: { scheduledAt: '2026-08-20T10:00:00.000Z', stadium },
    });
  });

  it('uses only a matching home ground descriptor from the approved application snapshot', () => {
    const snapshot = { homeStadium: { ...stadium, location: 'Private detail' } };
    expect(readApplicationHomeStadium(snapshot, stadium.id)).toEqual(stadium);
    expect(readApplicationHomeStadium(snapshot, 'another-stadium')).toBeNull();
    expect(readApplicationHomeStadium({}, stadium.id)).toBeNull();
  });

  it('projects allocated scheduled matches with current logos and no historical postponement label', () => {
    const projected = projectPublicMatch(
      {
        id: '55555555-5555-4555-8555-555555555555',
        roundNumber: 1,
        state: 'NOT_STARTED',
        scheduledAt: new Date('2099-01-01T13:00:00.000Z'),
        allocationState: 'ALLOCATED',
        officialSnapshot: { homeClub, awayClub, stadium },
      },
      homeLogo,
      null,
    );

    expect(projected).toEqual({
      id: '55555555-5555-4555-8555-555555555555',
      roundNumber: 1,
      state: 'NOT_STARTED',
      scheduledAt: '2099-01-01T13:00:00.000Z',
      stadium,
      homeClub: { ...homeClub, logo: { ...homeLogo, url: `/api/v1/media/${homeLogo.id}` } },
      awayClub: { ...awayClub, logo: null },
      scheduleStatusText: null,
      previousSchedule: null,
    });
  });

  it('projects postponed matches with null live slot, undetermined wording, historical previousSchedule, and no internal fields', () => {
    const projected = projectPublicMatch(
      {
        id: '66666666-6666-4666-8666-666666666666',
        roundNumber: 2,
        state: 'POSTPONED',
        scheduledAt: new Date('2099-01-08T13:00:00.000Z'),
        allocationState: 'RELEASED',
        officialSnapshot: { homeClub, awayClub, stadium },
      },
      null,
      null,
    );

    expect(projected).toEqual({
      id: '66666666-6666-4666-8666-666666666666',
      roundNumber: 2,
      state: 'POSTPONED',
      scheduledAt: null,
      stadium: null,
      homeClub: { ...homeClub, logo: null },
      awayClub: { ...awayClub, logo: null },
      scheduleStatusText: 'Hoãn thi đấu — chưa xác định lịch mới',
      previousSchedule: {
        scheduledAt: '2099-01-08T13:00:00.000Z',
        stadium,
      },
    });
    expect(Object.keys(projected).sort()).toEqual([
      'awayClub',
      'homeClub',
      'id',
      'previousSchedule',
      'roundNumber',
      'scheduleStatusText',
      'scheduledAt',
      'stadium',
      'state',
    ]);
  });

  it('strips unexpected private fields from officialSnapshot descriptors and omits deleted logos', () => {
    const pollutedSnapshot = {
      homeClub: {
        ...homeClub,
        representativeName: 'Nguyễn Văn A',
        representativePhone: '0901234567',
        contactAddress: '123 Private St',
        coachName: 'Coach Private',
      },
      awayClub: {
        ...awayClub,
        notes: 'Private BM1 note',
      },
      stadium: {
        ...stadium,
        location: 'Internal stadium note',
      },
      noPlayEvidence: { summary: 'Restricted evidence' },
      decidedBy: '99999999-9999-4999-8999-999999999999',
    };

    const descriptors = readOfficialSnapshotDescriptors(pollutedSnapshot);
    expect(descriptors).toEqual({ homeClub, awayClub, stadium });

    const projected = projectPublicMatch(
      {
        id: '77777777-7777-4777-8777-777777777777',
        roundNumber: 3,
        state: 'NOT_STARTED',
        scheduledAt: new Date('2099-01-15T13:00:00.000Z'),
        allocationState: 'ALLOCATED',
        officialSnapshot: pollutedSnapshot,
      },
      { ...homeLogo, contentDeletedAt: new Date('2099-01-01T00:00:00.000Z') },
      { ...homeLogo, contentDeletedAt: null },
    );

    expect(projected.homeClub).toEqual({ ...homeClub, logo: null });
    expect(projected.awayClub).toEqual({
      ...awayClub,
      logo: { ...homeLogo, url: `/api/v1/media/${homeLogo.id}` },
    });
    expect(projected.stadium).toEqual(stadium);
    expect(JSON.stringify(projected)).not.toMatch(
      /representative|contactAddress|coachName|Private|noPlayEvidence|decidedBy/,
    );
  });

  it('fails closed when officialSnapshot is missing required club descriptors or an allocated match lacks time/venue', () => {
    expect(() =>
      readOfficialSnapshotDescriptors({ homeClub: { id: homeClub.id }, awayClub, stadium }),
    ).toThrow();
    expect(() =>
      projectPublicMatch(
        {
          id: '88888888-8888-4888-8888-888888888888',
          roundNumber: 4,
          state: 'NOT_STARTED',
          scheduledAt: null,
          allocationState: 'ALLOCATED',
          officialSnapshot: { homeClub, awayClub, stadium },
        },
        null,
        null,
      ),
    ).toThrow();
    expect(() =>
      projectPublicMatch(
        {
          id: '88888888-8888-4888-8888-888888888888',
          roundNumber: 4,
          state: 'NOT_STARTED',
          scheduledAt: new Date('2099-01-15T13:00:00.000Z'),
          allocationState: 'ALLOCATED',
          officialSnapshot: { homeClub, awayClub, stadium: null },
        },
        null,
        null,
      ),
    ).toThrow();
  });
});

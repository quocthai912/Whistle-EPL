import { projectPublicMatch } from '../../src/scheduling/schedule-projection';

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
});

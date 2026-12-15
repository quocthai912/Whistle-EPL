import { projectSessionPreparationCapabilities } from '../../src/identity-access/session.service';

test('projects existing result-correction preparation for managers and eligible delegated officers only', () => {
  const roles = [
    { seasonId: 'A', roleCode: 'SEASON_MANAGER' },
    { seasonId: 'B', roleCode: 'RESULTS_OFFICER' },
    { seasonId: 'C', roleCode: 'REGISTRATION_OFFICER' },
  ];
  expect(
    projectSessionPreparationCapabilities(roles, [
      { seasonId: 'B', actionCode: 'PREPARE_OFFICIAL_RESULT_CORRECTION' },
      { seasonId: 'C', actionCode: 'PREPARE_OFFICIAL_RESULT_CORRECTION' },
    ]),
  ).toEqual({
    direct: [
      { seasonId: 'A', actionCode: 'PREPARE_OFFICIAL_RESULT_CORRECTION' },
      { seasonId: 'A', actionCode: 'PREPARE_REGULATION_CHANGE' },
    ],
    delegated: [{ seasonId: 'B', actionCode: 'PREPARE_OFFICIAL_RESULT_CORRECTION' }],
  });
});

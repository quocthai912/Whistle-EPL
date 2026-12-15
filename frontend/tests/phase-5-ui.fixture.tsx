import { render } from '@testing-library/react';
import SessionContext from '../src/shared/http/session-context';
import { SessionStore } from '../src/shared/http/session-store';
import { HttpClient } from '../src/shared/http/client';
import type { ReactNode } from 'react';
import type { ReportDetail } from '../src/features/results/results-model';

export const resultIds = Array.from(
  { length: 10 },
  (_, n) => `20000000-0000-4000-8000-${String(n + 1).padStart(12, '0')}`,
);
export function reportFixture(): ReportDetail {
  return {
    id: resultIds[0],
    caseId: resultIds[1],
    matchId: resultIds[2],
    seasonId: resultIds[3],
    revision: '1',
    expectedCaseRevision: '1',
    expectedMatchRevision: '1',
    state: 'DRAFT',
    versionNumber: 1,
    predecessorVersionId: null,
    baseOfficialReportVersionId: null,
    correctionReason: null,
    actualKickoff: null,
    actualEnd: null,
    enteredHomeScore: null,
    enteredAwayScore: null,
    refereeName: null,
    originalReportReference: null,
    signatureCrossChecked: false,
    match: {
      id: resultIds[2],
      revision: '1',
      state: 'NOT_STARTED',
      actualKickoff: null,
      actualEnd: null,
      currentScheduleRevisionId: resultIds[4],
      roundNumber: 1,
      homeClub: { id: resultIds[5], abbreviation: 'MUN', name: 'Manchester United' },
      awayClub: { id: resultIds[6], abbreviation: 'ARS', name: 'Arsenal' },
      schedule: {
        id: resultIds[4],
        scheduledAt: '2026-08-20T10:00:00Z',
        allocationState: 'ACTIVE',
        stadium: { id: resultIds[7], code: 'OTF', name: 'Old Trafford' },
      },
    },
    officialVersionId: null,
    pendingVersionId: null,
    contentDigest: 'a'.repeat(64),
    currentBasisDigest: 'b'.repeat(64),
    derivedHomeScore: 0,
    derivedAwayScore: 0,
    allowedActions: ['SAVE', 'VALIDATE', 'START', 'RECORD_COMPLETED'],
    blockedReasons: [],
    contributors: [{ id: resultIds[8], fullName: 'Cán bộ kết quả', personnelCode: 'KQ01' }],
    signatureCheckedBy: null,
    signatureCheckedAt: null,
    appearances: [],
    goals: [],
    cards: [],
    choices: {
      players: [],
      goalTypes: [],
      cardTypes: [],
      positions: [{ code: 'GK', name: 'Thủ môn' }],
    },
  };
}
export function resultUi(fetcher: typeof fetch, children: ReactNode) {
  const store = new SessionStore();
  store.acceptSession({
    account: {
      id: resultIds[8],
      personnelCode: 'KQ01',
      username: 'officer',
      fullName: 'Cán bộ kết quả',
    },
    changeRequired: false,
  });
  store.acceptCsrf('a'.repeat(43), store.getSnapshot().epoch);
  const client = new HttpClient(store, fetcher);
  const rendered = render(
    <SessionContext.Provider
      value={{ store, client, ready: true, bootstrapError: null, retry: () => {} }}
    >
      {children}
    </SessionContext.Provider>,
  );
  return {
    ...rendered,
    store,
    client,
    rerender: (next: ReactNode) =>
      rendered.rerender(
        <SessionContext.Provider
          value={{ store, client, ready: true, bootstrapError: null, retry: () => {} }}
        >
          {next}
        </SessionContext.Provider>,
      ),
  };
}
export function resultResponse(data: unknown, status = 200) {
  return new Response(JSON.stringify({ data, requestId: 'result-test' }), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

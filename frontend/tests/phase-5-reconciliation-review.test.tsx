import { expect, test } from 'vitest';
import { fireEvent, screen, within } from '@testing-library/react';
import { MatchReportReview } from '../src/features/results/MatchReportReview';
import { OfficialCorrectionReview } from '../src/features/results/OfficialCorrectionReview';
import { reportFixture, resultResponse, resultUi } from './phase-5-ui.fixture';

const R1_ID = '55555555-5555-4555-8555-555555555551';
const R2_ID = '55555555-5555-4555-8555-555555555552';
const RECON_ID = '55555555-5555-4555-8555-555555555559';

test('renders structured reconciliation evidence and release consequence inside UC18 independent review without standalone schedule controls', async () => {
  const report = reportFixture();
  report.state = 'PENDING';
  report.allowedActions = ['CONFIRM', 'RETURN', 'REJECT'];
  report.scheduleBasis = {
    reviewedScheduleRevisionId: R2_ID,
    historicalScheduleRevisionId: R1_ID,
    discrepancyReason: 'Trận đã đá đúng R1; R2 ghi nhận nhầm sau trận',
    reconciliationRequested: true,
  };
  report.reconciliationReview = {
    status: 'REQUESTED',
    historicalScheduleRevisionId: R1_ID,
    historicalSchedule: {
      id: R1_ID,
      number: 1,
      origin: 'INITIAL',
      scheduledAt: '2026-08-20T10:00:00.000Z',
      allocationState: 'ALLOCATED',
      stadiumName: 'Sân Hàng Đẫy',
      createdAt: '2026-08-01T10:00:00.000Z',
      decidedAt: '2026-08-01T10:00:00.000Z',
    },
    erroneousScheduleRevisionId: R2_ID,
    erroneousSchedule: {
      id: R2_ID,
      number: 2,
      origin: 'CHANGE',
      scheduledAt: '2026-09-15T10:00:00.000Z',
      allocationState: 'ALLOCATED',
      stadiumName: 'Sân Hàng Đẫy',
      createdAt: '2026-08-21T10:00:00.000Z',
      decidedAt: '2026-08-21T10:00:00.000Z',
    },
    noPlayEvidenceSummary: 'Xác minh nhầm cho rằng trận chưa diễn ra',
    noPlayEvidenceReference: 'EV-NOPLAY-R2',
    noPlayEvidenceCheckedAt: '2026-08-21T10:00:00.000Z',
    discrepancyReason: 'Trận đã đá đúng R1; R2 ghi nhận nhầm sau trận',
    reconciliationId: null,
    reconciledAt: null,
    authorizingReportVersionId: null,
    authorizingReportVersionNumber: null,
    consequence:
      'Phê duyệt biên bản này sẽ đồng thời ghi nhận kết quả chính thức và tạo bản ghi đối soát lịch ở thời điểm hiện tại (trạng thái giải phóng cam kết) cho phân bổ tương lai ghi nhầm.',
  };

  resultUi(
    async (url) => {
      if (String(url).endsWith('/validate'))
        return resultResponse({
          versionId: report.id,
          validatedRevision: report.revision,
          contentDigest: report.contentDigest,
          basisDigest: report.currentBasisDigest,
          totalFindings: 0,
          blockingCount: 0,
          findings: [],
          countsByCategory: {},
          countsBySeverity: {},
        });
      return resultResponse(report);
    },
    <MatchReportReview
      detail={report}
      onUpdated={() => {}}
      onGuardChange={() => {}}
      onAccessLost={() => {}}
    />,
  );

  // Panel exposes historical R1, erroneous R2, no-play evidence, reason and consequence.
  const panel = screen.getByRole('region', { name: 'Căn cứ đối soát lịch thi đấu' });
  expect(within(panel).getByText(/Lịch 1 · 20\/08\/2026 17:00/)).toBeInTheDocument();
  expect(within(panel).getByText(/Lịch 2 · 15\/09\/2026 17:00/)).toBeInTheDocument();
  expect(within(panel).getByText(/Xác minh nhầm cho rằng trận chưa diễn ra/)).toBeInTheDocument();
  expect(within(panel).getByText(/EV-NOPLAY-R2/)).toBeInTheDocument();
  expect(
    within(panel).getByText(/tạo bản ghi đối soát lịch ở thời điểm hiện tại/),
  ).toBeInTheDocument();
  // No standalone reconcile button or schedule editor inside the reconciliation block.
  expect(within(panel).queryAllByRole('button')).toHaveLength(0);
  expect(within(panel).queryAllByRole('textbox')).toHaveLength(0);

  // Opening the independent confirmation dialog displays the same structured evidence block.
  fireEvent.click(screen.getByRole('button', { name: 'Xem xét xác nhận' }));
  const dialog = await screen.findByRole('dialog', { name: 'Xem xét biên bản · Phiên bản 1' });
  const dialogRecon = within(dialog).getByRole('region', { name: 'Căn cứ đối soát lịch thi đấu' });
  expect(within(dialogRecon).getByText(/EV-NOPLAY-R2/)).toBeInTheDocument();
  expect(
    await within(dialog).findByRole('button', { name: 'Xác nhận kết quả chính thức' }),
  ).toBeEnabled();
}, 20000);

test('renders retained immutable reconciliation provenance inside later ordinary UC19 review', async () => {
  const report = reportFixture();
  report.versionNumber = 2;
  report.state = 'PENDING';
  report.baseOfficialReportVersionId = '66666666-6666-4666-8666-666666666661';
  report.correctionReason = 'Điều chỉnh tỷ số thường sau đối soát lịch';
  report.allowedActions = ['APPROVE', 'RETURN', 'REJECT'];
  report.match.schedule = {
    id: '55555555-5555-4555-8555-555555555553',
    scheduledAt: '2026-08-20T10:00:00.000Z',
    allocationState: 'RELEASED',
    stadium: { id: '77777777-7777-4777-8777-777777777771', code: 'HD', name: 'Sân Hàng Đẫy' },
  };
  report.reconciliationReview = {
    status: 'RECONCILED',
    historicalScheduleRevisionId: R1_ID,
    historicalSchedule: {
      id: R1_ID,
      number: 1,
      origin: 'INITIAL',
      scheduledAt: '2026-08-20T10:00:00.000Z',
      allocationState: 'ALLOCATED',
      stadiumName: 'Sân Hàng Đẫy',
      createdAt: '2026-08-01T10:00:00.000Z',
      decidedAt: '2026-08-01T10:00:00.000Z',
    },
    erroneousScheduleRevisionId: R2_ID,
    erroneousSchedule: {
      id: R2_ID,
      number: 2,
      origin: 'CHANGE',
      scheduledAt: '2026-09-15T10:00:00.000Z',
      allocationState: 'ALLOCATED',
      stadiumName: 'Sân Hàng Đẫy',
      createdAt: '2026-08-21T10:00:00.000Z',
      decidedAt: '2026-08-21T10:00:00.000Z',
    },
    noPlayEvidenceSummary: 'Xác minh nhầm cho rằng trận chưa diễn ra',
    noPlayEvidenceReference: 'EV-NOPLAY-R2',
    noPlayEvidenceCheckedAt: '2026-08-21T10:00:00.000Z',
    discrepancyReason: 'Trận đã đá đúng R1',
    reconciliationId: RECON_ID,
    reconciledAt: '2026-08-21T12:00:00.000Z',
    authorizingReportVersionId: '66666666-6666-4666-8666-666666666661',
    authorizingReportVersionNumber: 1,
    consequence:
      'Lịch ghi nhầm sau trận đã được đối soát và giải phóng theo biên bản gốc đã xác nhận. Phiên bản điều chỉnh này xem xét căn cứ lịch hiện hành và giữ nguyên nguồn gốc đối soát lịch sử.',
  };

  resultUi(
    async (url) => {
      if (String(url).endsWith('/validate'))
        return resultResponse({
          versionId: report.id,
          validatedRevision: report.revision,
          contentDigest: report.contentDigest,
          basisDigest: report.currentBasisDigest,
          totalFindings: 0,
          blockingCount: 0,
          findings: [],
          countsByCategory: {},
          countsBySeverity: {},
        });
      return resultResponse(report);
    },
    <OfficialCorrectionReview
      detail={report}
      onUpdated={() => {}}
      onGuardChange={() => {}}
      onAccessLost={() => {}}
    />,
  );

  const provenance = screen.getByRole('region', { name: 'Nguồn gốc đối soát lịch đã ghi nhận' });
  expect(within(provenance).getByText(/Phiên bản 1/)).toBeInTheDocument();
  expect(within(provenance).getByText(/giữ nguyên nguồn gốc đối soát lịch sử/)).toBeInTheDocument();
  expect(within(provenance).queryAllByRole('button')).toHaveLength(0);

  fireEvent.click(screen.getByRole('button', { name: 'Xem xét phê duyệt điều chỉnh' }));
  const dialog = await screen.findByRole('dialog', { name: 'Xem xét điều chỉnh · Phiên bản 2' });
  expect(
    within(dialog).getByRole('region', { name: 'Nguồn gốc đối soát lịch đã ghi nhận' }),
  ).toBeInTheDocument();
}, 20000);

test('renders no reconciliation block on ordinary reports without discrepancy or reconciliation', () => {
  const report = reportFixture();
  report.state = 'PENDING';
  report.allowedActions = ['CONFIRM', 'RETURN', 'REJECT'];
  report.scheduleBasis = {
    reviewedScheduleRevisionId: R1_ID,
    historicalScheduleRevisionId: null,
    discrepancyReason: null,
    reconciliationRequested: false,
  };
  report.reconciliationReview = null;

  resultUi(
    async () => resultResponse(report),
    <MatchReportReview
      detail={report}
      onUpdated={() => {}}
      onGuardChange={() => {}}
      onAccessLost={() => {}}
    />,
  );

  expect(screen.queryByRole('region', { name: 'Căn cứ đối soát lịch thi đấu' })).toBeNull();
  expect(screen.queryByRole('region', { name: 'Nguồn gốc đối soát lịch đã ghi nhận' })).toBeNull();
  expect(screen.queryByRole('region', { name: 'Căn cứ chênh lệch lịch thi đấu' })).toBeNull();
});

test('renders read-only discrepancy block when only discrepancyReason is present without reconciliation', () => {
  const report = reportFixture();
  report.state = 'PENDING';
  report.allowedActions = ['CONFIRM', 'RETURN', 'REJECT'];
  report.scheduleBasis = {
    reviewedScheduleRevisionId: R1_ID,
    historicalScheduleRevisionId: null,
    discrepancyReason: 'Trận đấu bắt đầu muộn hơn 2 giờ do mưa lớn',
    reconciliationRequested: false,
  };
  report.reconciliationReview = null;

  resultUi(
    async () => resultResponse(report),
    <MatchReportReview
      detail={report}
      onUpdated={() => {}}
      onGuardChange={() => {}}
      onAccessLost={() => {}}
    />,
  );

  const discrepancy = screen.getByRole('region', { name: 'Căn cứ chênh lệch lịch thi đấu' });
  expect(
    within(discrepancy).getByText('Trận đấu bắt đầu muộn hơn 2 giờ do mưa lớn'),
  ).toBeInTheDocument();
  expect(within(discrepancy).queryAllByRole('button')).toHaveLength(0);
});

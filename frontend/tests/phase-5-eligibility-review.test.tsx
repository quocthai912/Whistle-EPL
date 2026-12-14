import { expect, test } from 'vitest';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { act } from '@testing-library/react';
import { EligibilityReview } from '../src/features/results/EligibilityReview';
import { ResultsWorkspace } from '../src/features/results/ResultsWorkspace';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { resultIds, resultResponse as rawResultResponse, resultUi } from './phase-5-ui.fixture';

function resultResponse(data: unknown, status = 200) {
  if (data && typeof data === 'object' && 'items' in data && 'total' in data) {
    const {
      total,
      page = 1,
      pageSize = 50,
      ...payload
    } = data as { total: number; page?: number; pageSize?: number; items: unknown[] };
    return new Response(
      JSON.stringify({ data: payload, meta: { total, page, pageSize }, requestId: 'result-test' }),
      { status, headers: { 'Content-Type': 'application/json' } },
    );
  }
  return rawResultResponse(data, status);
}

const cause = {
  id: resultIds[0],
  caseId: resultIds[0],
  seasonId: resultIds[3],
  matchId: resultIds[2],
  revision: '1',
  expectedCaseRevision: '1',
  affectedReportVersionId: resultIds[4],
  originalReportVersionNumber: 1,
  assessedReportVersionId: resultIds[4],
  matchLabel: 'Manchester United – Arsenal',
  player: { name: 'Nguyễn Văn An', code: 'AN01' },
  source: {
    kind: 'PLAYER_MASTER_CORRECTION',
    reason: 'Sửa ngày sinh theo giấy khai sinh',
    facts: { before: { birthDate: '2000-01-01' }, after: { birthDate: '1999-01-01' } },
  },
  sourceKind: 'PLAYER_MASTER_CORRECTION',
  holdState: 'OPEN',
  remainingCauses: 2,
  eligible: true,
  stale: false,
  currentBasisDigest: 'b'.repeat(64),
  contentDigest: null,
  proposedDisposition: null,
  evidence: '',
  rationale: '',
  state: null,
  versionNumber: null,
  versions: [],
  allowedActions: ['CREATE'],
};

test('distinguishes causes for the same match and displays a disposition-only registration correction', async () => {
  const registrationCause = {
    ...cause,
    id: resultIds[6],
    caseId: resultIds[6],
    player: { name: 'Trần Văn Bình', code: 'BINH02' },
    sourceKind: 'REGISTRATION_CORRECTION',
    source: {
      kind: 'REGISTRATION_CORRECTION',
      reason: 'Thu hồi đăng ký sai sót',
      facts: {
        before: { playingDisposition: 'ACTIVE' },
        after: { playingDisposition: 'RECORDED_ERRONEOUS' },
      },
    },
  };
  resultUi(
    async (url) =>
      resultResponse(
        String(url).includes('/seasons/')
          ? { items: [cause, registrationCause], total: 2 }
          : registrationCause,
      ),
    <EligibilityReview
      seasonId={cause.seasonId}
      onGuardChange={() => {}}
      onAccessLost={() => {}}
    />,
  );
  expect(
    await screen.findByRole('button', { name: /Xem ảnh hưởng · Nguyễn Văn An · AN01/ }),
  ).toBeEnabled();
  fireEvent.click(screen.getByRole('button', { name: /Xem ảnh hưởng · Trần Văn Bình · BINH02/ }));
  expect(await screen.findByText('Trạng thái hiệu lực')).toBeInTheDocument();
  expect(
    screen.getByText('Giữ hiệu lực hợp lệ → Thu hồi hiệu lực do quyết định sai sót'),
  ).toBeInTheDocument();
});

test('cancel retains review edits; confirmed discard clears the guard for subsequent tab changes', async () => {
  const router = createMemoryRouter(
    [{ path: '/workspace/seasons/:seasonId/results', element: <ResultsWorkspace /> }],
    {
      initialEntries: [
        `/workspace/seasons/${cause.seasonId}/results?match=${cause.matchId}&view=eligibility&eligibilityCase=${cause.id}`,
      ],
    },
  );
  resultUi(
    async (url) => {
      const path = String(url);
      if (path.includes('results-seasons'))
        return resultResponse([
          {
            id: cause.seasonId,
            name: 'EPL',
            code: 'EPL26',
            state: 'OPEN',
            capabilities: { canRead: true, canPrepare: true, canDecide: false },
          },
        ]);
      if (path.includes('result-matches')) return resultResponse([]);
      if (path.includes('official-statistics'))
        return resultResponse({
          currentOfficialReportVersionIds: [],
          consequentialTieGroups: [],
          clubRows: [],
          playerRows: [],
          positiveScoringLeaders: [],
          positiveCleanSheetLeaders: [],
          completeRegularSeason: false,
        });
      if (path.includes('/result-eligibility-reviews?'))
        return resultResponse({ items: [cause], total: 1 });
      if (path.includes('/result-eligibility-reviews/')) return resultResponse(cause);
      return resultResponse({ items: [], total: 0 });
    },
    <RouterProvider router={router} />,
  );
  fireEvent.change(await screen.findByLabelText('Bằng chứng'), {
    target: { value: 'Bằng chứng chưa lưu' },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Thống kê chính thức' }));
  await screen.findByRole('dialog', { name: 'Bỏ thay đổi chưa lưu?' });
  fireEvent.click(screen.getByRole('button', { name: 'Tiếp tục chỉnh sửa' }));
  expect(screen.getByLabelText('Bằng chứng')).toHaveValue('Bằng chứng chưa lưu');
  fireEvent.click(screen.getByRole('button', { name: 'Thống kê chính thức' }));
  fireEvent.click(await screen.findByRole('button', { name: 'Bỏ thay đổi và tiếp tục' }));
  await screen.findByRole('heading', { name: 'Thống kê chính thức' });
  await waitFor(() => expect(router.state.location.search).toContain('view=statistics'));
  fireEvent.click(screen.getByRole('button', { name: 'Ảnh hưởng tư cách' }));
  await screen.findByLabelText('Bằng chứng');
  expect(router.state.location.search).toContain('view=eligibility');
});

test('locks editable content and workspace navigation until detail reload completes', async () => {
  let reload: ((response: Response) => void) | undefined;
  let reads = 0;
  let guard = { dirty: false, locked: false };
  resultUi(
    async (url) => {
      if (String(url).includes('/seasons/')) return resultResponse({ items: [cause], total: 1 });
      if (++reads === 2)
        return new Promise<Response>((resolve) => {
          reload = resolve;
        });
      return resultResponse(cause);
    },
    <EligibilityReview
      seasonId={resultIds[3]}
      selection={{ id: cause.id, version: false }}
      onGuardChange={(value) => {
        guard = value;
      }}
      onAccessLost={() => {}}
    />,
  );
  expect(await screen.findByLabelText('Bằng chứng')).toBeEnabled();
  fireEvent.click(screen.getByRole('button', { name: 'Tải lại căn cứ' }));
  expect(screen.getByLabelText('Bằng chứng')).toBeDisabled();
  expect(screen.getByRole('button', { name: 'Lưu thẩm định' })).toBeDisabled();
  expect(guard.locked).toBe(true);
  await act(async () => {
    reload!(resultResponse(cause));
  });
  expect(screen.getByLabelText('Bằng chứng')).toBeEnabled();
  expect(guard.locked).toBe(false);
});

test('shows genuine source and original/current report separately, retains hold feedback and requires evidence', async () => {
  resultUi(
    async (url) =>
      resultResponse(
        String(url).includes('/seasons/')
          ? { items: [cause], total: 1, page: 1, pageSize: 50 }
          : cause,
      ),
    <EligibilityReview seasonId={resultIds[3]} onGuardChange={() => {}} onAccessLost={() => {}} />,
  );
  expect(await screen.findByText('Manchester United – Arsenal')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: /Xem ảnh hưởng/ }));
  expect(await screen.findByText('Sửa ngày sinh theo giấy khai sinh')).toBeInTheDocument();
  expect(screen.getByText(/Còn 2 nguyên nhân/)).toBeInTheDocument();
  expect(screen.queryByRole('checkbox')).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Lưu thẩm định' }));
  expect(await screen.findByRole('alert')).toHaveTextContent('Cần nhập bằng chứng và nhận định');
});

test.each(['lost response', 'null acknowledgement'])(
  'freezes an uncertain creation (%s) and reconciles the same key and payload without automatic replay',
  async (failure) => {
    const writes: { key: string | null; body: string }[] = [];
    resultUi(
      async (url, options) => {
        if (options?.method === 'POST') {
          writes.push({
            key: new Headers(options.headers).get('Idempotency-Key'),
            body: String(options.body),
          });
          if (writes.length === 1) {
            if (failure === 'null acknowledgement') return resultResponse(null);
            throw new TypeError('response lost');
          }
          return resultResponse({ id: resultIds[1], revision: '1' });
        }
        return resultResponse(
          String(url).includes('/seasons/')
            ? { items: [cause], total: 1 }
            : String(url).includes('/result-eligibility-review-versions/')
              ? {
                  ...cause,
                  id: resultIds[1],
                  state: 'DRAFT',
                  evidence: 'Chứng cứ hiện tại',
                  rationale: 'Không thay đổi tư cách',
                  proposedDisposition: 'UNRESOLVED_OUT_OF_SCOPE',
                  allowedActions: ['SAVE', 'SUBMIT'],
                }
              : cause,
        );
      },
      <EligibilityReview
        seasonId={resultIds[3]}
        onGuardChange={() => {}}
        onAccessLost={() => {}}
      />,
    );
    fireEvent.click(await screen.findByRole('button', { name: /Xem ảnh hưởng/ }));
    fireEvent.change(await screen.findByLabelText('Bằng chứng'), {
      target: { value: 'Chứng cứ hiện tại' },
    });
    fireEvent.change(screen.getByLabelText('Nhận định thẩm định'), {
      target: { value: 'Không thay đổi tư cách' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Lưu thẩm định' }));
    const retry = await screen.findByRole('button', { name: 'Đối chiếu kết quả đã gửi' });
    expect(writes).toHaveLength(1);
    expect(screen.getByLabelText('Bằng chứng')).toBeDisabled();
    fireEvent.click(retry);
    expect(await screen.findByText('Đã ghi nhận thẩm định.')).toBeInTheDocument();
    expect(writes).toHaveLength(2);
    expect(writes[1]).toEqual(writes[0]);
  },
);

test('a committed creation with failed detail refresh cannot reuse obsolete create controls', async () => {
  let writes = 0;
  resultUi(
    async (url, options) => {
      if (options?.method === 'POST') {
        writes++;
        return resultResponse({ id: resultIds[1], revision: '1' });
      }
      if (String(url).includes('/result-eligibility-review-versions/'))
        return resultResponse({}, 503);
      return resultResponse(
        String(url).includes('/seasons/') ? { items: [cause], total: 1 } : cause,
      );
    },
    <EligibilityReview seasonId={resultIds[3]} onGuardChange={() => {}} onAccessLost={() => {}} />,
  );
  fireEvent.click(await screen.findByRole('button', { name: /Xem ảnh hưởng/ }));
  fireEvent.change(await screen.findByLabelText('Bằng chứng'), {
    target: { value: 'Chứng cứ hiện tại' },
  });
  fireEvent.change(screen.getByLabelText('Nhận định thẩm định'), {
    target: { value: 'Không thay đổi tư cách' },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Lưu thẩm định' }));
  expect(await screen.findByRole('button', { name: 'Tải lại bản đã ghi nhận' })).toBeEnabled();
  expect(screen.getByRole('button', { name: 'Lưu thẩm định' })).toBeDisabled();
  expect(writes).toBe(1);
});

test('session loss clears source evidence and prevents late responses from restoring internal details', async () => {
  const ui = resultUi(
    async (url) =>
      resultResponse(String(url).includes('/seasons/') ? { items: [cause], total: 1 } : cause),
    <EligibilityReview seasonId={resultIds[3]} onGuardChange={() => {}} onAccessLost={() => {}} />,
  );
  fireEvent.click(await screen.findByRole('button', { name: /Xem ảnh hưởng/ }));
  expect(await screen.findByText(cause.source.reason)).toBeInTheDocument();
  act(() => ui.store.clear());
  expect(screen.queryByText(cause.source.reason)).not.toBeInTheDocument();
});

test('an exact saved-version link reloads that version and identifies current V2 separately from original V1', async () => {
  const paths: string[] = [];
  resultUi(
    async (url) => {
      paths.push(String(url));
      return resultResponse(
        String(url).includes('/seasons/')
          ? { items: [cause], total: 1 }
          : {
              ...cause,
              state: 'PENDING',
              versionNumber: 2,
              assessedReportVersionNumber: 2,
              allowedActions: [],
            },
      );
    },
    <EligibilityReview
      seasonId={resultIds[3]}
      selection={{ id: resultIds[0], version: true }}
      onGuardChange={() => {}}
      onAccessLost={() => {}}
    />,
  );
  expect(await screen.findByText('Phiên bản 2')).toBeInTheDocument();
  expect(screen.getByText('Phiên bản 1')).toBeInTheDocument();
  expect(
    paths.some((path) => path.endsWith(`/result-eligibility-review-versions/${resultIds[0]}`)),
  ).toBe(true);
  expect(screen.queryByRole('button', { name: 'Phê duyệt thẩm định' })).not.toBeInTheDocument();
});

test.each(['matching', 'report', 'prior digest', 'basis digest'])(
  'uncertain PATCH reconciliation checks the exact command proof (%s)',
  async (mismatch) => {
    let patched = false;
    const draft = {
      ...cause,
      state: 'DRAFT',
      proposedDisposition: 'UNRESOLVED_OUT_OF_SCOPE',
      contentDigest: 'a'.repeat(64),
      allowedActions: ['SAVE', 'SUBMIT'],
      savedAssessedReportVersionId: cause.assessedReportVersionId,
    };
    resultUi(
      async (url, options) => {
        if (options?.method === 'PATCH') {
          patched = true;
          throw new TypeError('response lost');
        }
        return resultResponse(
          String(url).includes('/seasons/')
            ? { items: [cause], total: 1 }
            : patched
              ? {
                  ...draft,
                  revision: '2',
                  evidence: 'Bằng chứng mới',
                  rationale: 'Nhận định mới',
                  savedAssessedReportVersionId:
                    mismatch === 'report' ? resultIds[5] : cause.assessedReportVersionId,
                  commandProof: {
                    action: 'RESULT_ELIGIBILITY_REVIEW_DRAFT_REVISED',
                    reason: null,
                    before: {
                      revision: '1',
                      contentDigest: (mismatch === 'prior digest' ? 'c' : 'a').repeat(64),
                    },
                    after: {
                      revision: '2',
                      reviewedBasisDigest: (mismatch === 'basis digest' ? 'c' : 'b').repeat(64),
                    },
                  },
                }
              : draft,
        );
      },
      <EligibilityReview
        seasonId={resultIds[3]}
        selection={{ id: cause.id, version: true }}
        onGuardChange={() => {}}
        onAccessLost={() => {}}
      />,
    );
    fireEvent.change(await screen.findByLabelText('Bằng chứng'), {
      target: { value: 'Bằng chứng mới' },
    });
    fireEvent.change(screen.getByLabelText('Nhận định thẩm định'), {
      target: { value: 'Nhận định mới' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Lưu thẩm định' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Đối chiếu kết quả đã gửi' }));
    if (mismatch === 'matching') {
      expect(await screen.findByText('Đã đối chiếu bản đã ghi nhận.')).toBeInTheDocument();
      expect(
        screen.queryByText('Bản hiện tại đã thay đổi. Cần tải lại và xem xét.'),
      ).not.toBeInTheDocument();
      return;
    }
    expect(
      await screen.findByText('Bản hiện tại đã thay đổi. Cần tải lại và xem xét.'),
    ).toBeInTheDocument();
    expect(screen.queryByText('Đã đối chiếu bản đã ghi nhận.')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Lưu thẩm định' })).toBeDisabled();
  },
);

# PR #209 Windows CI diagnosis and verification

Date: 2026-12-09 (Asia/Bangkok). Fix branch: `fix/phase-4-windows-ci`, created from clean live `origin/development` at `329dd1c8087ecf7fa9ca49d071ad32987913fac1`.

## 1. Root cause

The Slice 3b frontend recovery test races the workspace's asynchronous rendering and guard propagation. It sees the approved initial-schedule detail and immediately clicks the adjustment tab, although recovery has not yet released the parent workspace guard. A disabled button ignores that click. The test then waits for the UC14 approval button in a tab it never opened.

A separate cold-start weakness appeared before initial approval and in other cases in the same suite: the real `AdministrationLayout` lazy import starts after UI-query deadlines have begun. The failed full-suite DOM still showed `Đang tải trang quản trị…`; even Slice 2a's existing 5,000 ms query timed out once. `auth-routes.tsx` confirms this is the lazy route's Suspense fallback. The established `administration-list-state.spec.tsx` fixture already preloads this exact real module in `beforeAll`. This is distinguished from the original hosted failure at the UC14 transition.

No production change, merge-content regression, business-rule failure or platform API incompatibility was established. Physical CPU/resource contention is not proven; execution speed/interleaving affects manifestation, but elapsed time alone does not establish its physical cause.

## 2. CI evidence

- [PR #209](https://github.com/quocthai912/Whistle-EPL/pull/209): base `main`, head `development` at `329dd1c8087ecf7fa9ca49d071ad32987913fac1`.
- [Run 48323184309](https://github.com/quocthai912/Whistle-EPL/actions/runs/48323184309), event `pull_request`.
- Failing Windows job [148371028814](https://github.com/quocthai912/Whistle-EPL/actions/runs/48323184309/job/148371028814), step **Run unit tests**, command `pnpm test:unit`.
- File: `frontend/tests/phase-4-workspace-recovery.spec.tsx`; case: `Slice 3b: post-success lost approval response recovers via exact same Idempotency-Key for both initial and UC14 approval`.
- Error: `TestingLibraryElementError: Unable to find role="button" and name "Phê duyệt toàn bộ nhóm"`.
- Stack: Testing Library `wait-for.js:163:27` → `query-helpers.js:86:33` → test `1004:32` (original source).
- Windows backend: 16 suites / 135 tests PASS. Frontend: 24/25 files and 245/246 tests PASS; Slice 3b failed after 3,083 ms; frontend run 465.90 s. Root command exits 1; build is skipped after failure.
- Ubuntu: 25/25 frontend files / 246 tests PASS; the same case passed in 1,626 ms. PostgreSQL: 54 suites / 398 tests PASS.
- Required gate job [148378396342](https://github.com/quocthai912/Whistle-EPL/actions/runs/48323184309/job/148378396342) records `SOURCE_RESULT=failure`, `POSTGRES_RESULT=success` and exits 1. Its dependency enforcement is correct; this is not an independent gate defect.

Raw logs and temporary probes remain in ignored `.verification/phase4-windows-ci/`; no credentials or full DOM dumps are included here.

## 3. Failure classification and feedback loop

**Primary:** flaky test / asynchronous UI synchronization race. **Secondary:** cold lazy-module loading inside UI-query deadlines, followed by nested workspace startup. Testing Library's default async-query budget is 1,000 ms; Slice 2a already uses 5,000 ms for its empty-state query. Neither timeout is increased. This is not the 20-second test timeout or the 25-minute workflow timeout. No evidence supports weakening a guard, assertion or required gate.

Original red-capable command:

```text
pnpm --filter @whistle-epl/frontend exec vitest run tests/phase-4-workspace-recovery.spec.tsx -t "Slice 3b" --maxWorkers=1 --pool=threads --repeats=9
```

It exited 1 locally and reproduced both the exact hosted UC14 failure and the separate initial-action timeout. Temporary diagnostic instrumentation recorded a failing transition at approximately 3,054 ms: adjustment tab `disabled=true`, `aria-pressed=false` before the click, and still `disabled=true`, `aria-pressed=false` immediately afterward; the following UC14 button query timed out. This directly explains the missing control without inferring a failed UC14 API response.

Ranked hypotheses were: navigation before guard release; async lookup before rendering completes; persistent wrong guard/data in production. The captured ignored click supports the first; startup request traces support the second. A candidate that only awaited React work still reproduced the UC14 failure. Waiting for the tab to be enabled removed that failure in the next repeated run, which still exposed the separately handled startup checkpoint. Temporary `[DEBUG-phase4-ci]` instrumentation was removed before final verification.

## 4. Previous successful PRs and merge comparison

| PR | CI run / checkout | Slice 3b Windows result |
| --- | --- | --- |
| #207 | `48094783713` / `698ca4a411ece1e803701d5655f1c898874cd9f5` | PASS, 2,952 ms |
| #208 | `48319943246` / `ed23be08e9bb0b89f9b57140d9679815d2f90ba5` | PASS, 3,196 ms |
| #209 | `48323184309` / `c7fe976cec207593178f855b1d8378ae04312102` | FAIL, 3,083 ms |

The test blob is unchanged across the final #207 implementation and development: `bab36b09fe05344380854713dc9c6ac4d411e174`. Previous success therefore does not establish deterministic synchronization. The failing total test duration is even shorter than #208's passing duration; overall slowness alone is not the causal finding.

Development, #208's CI checkout and #209's simulated merge share complete tree `f920f90e415406b29b8d437200b41d6a7ef2b99f`. The simulated merge has parents `ea61197a3979c5e6324c9bd04c8dbbf40805519d` (main) and `329dd1c8087ecf7fa9ca49d071ad32987913fac1` (development); it adds no content difference. The #207 → #208 increment contains only 13 documentation files. Workflow, lockfile/toolchain and test configuration are not changed by targeting main.

#208 and #209 both used runner `2.338.2`, image `windows-2025-vs2026` version `20261129.326.1`, and pinned Node 24.14.0 / pnpm 10.33.2. No runner-image version change explains the failure. Local Linux probing also exposed the startup synchronization weakness; it is not a Windows-only API defect.

## 5. Changed files and minimal fix

- `frontend/tests/phase-4-workspace-recovery.spec.tsx`: preload the real lazy route in `beforeAll` using the existing list-state fixture pattern; make its shared workspace fixture await async React `act` and the real workspace heading, with all callers awaiting it; await Slice 3b's version checkpoint and explicitly assert that the adjustment tab is enabled before clicking it. Async `act` also settles the mocked-data transition into UC14.
- This report: retain diagnosis, source provenance, actual verification and remaining release gates.

All existing approval, cancellation, uncertain-outcome lock, UUIDv4 key, same-key, same-body and exactly-one-application assertions remain intact. No production file, workflow, package, timeout, accepted business decision or specification is changed. No test is deleted or disabled. Targeted `-t` filtering is diagnostic only; final verification includes the complete suite and root units without that filter.

## 6. Verification

Final test-source Git blob: `16911365a566a37c6afa4680941412a7597bbd1f` (uncommitted). All local verification commands below completed and their logs were checked. Both whole-root unit runs exited 1 for separate, unchanged draft tests; no all-gates-green result is claimed.

| Check on final source | Windows | Linux |
| --- | --- | --- |
| Slice 3b, `--repeats=19` (20 executions, no retry) | PASS, exit 0 | PASS, exit 0, 129.84 s |
| Complete recovery suite, no `-t` filter | PASS, 9/9, 30.95 s | PASS, 9/9, 60.31 s |
| `pnpm verify:native` / `pnpm db:validate` | PASS / PASS | PASS / PASS |
| `pnpm lint` / `pnpm typecheck` / `pnpm format:check` | PASS / PASS / PASS | PASS / PASS / PASS |
| `pnpm build` (including `verify:client`) | PASS | PASS |
| Root `pnpm test:unit` | FAIL, exit 1, 923.156 s: backend 135/135 PASS; frontend 245/246 PASS; recovery 9/9 PASS; one untouched draft test exceeded its existing 25 s limit | FAIL, exit 1: backend 135/135 PASS; frontend 245/246 PASS (746.04 s frontend); recovery 9/9 PASS; a different untouched draft test exceeded its existing 25 s limit |

An AST comparison confirms all 76 original complete assertion expressions (including matchers) and all nine test identities are retained; the only new assertion is `expect(changesTab).toBeEnabled()`. Manual diff review confirms payload/key comparisons, mutation counts and timeout values are unchanged. The final file's SHA-256 matches across Windows and Linux: `744559d6715d5dcf38709b5828357cb29c26327dc60cd18dcb16fd184f0f55b4`.

An intermediate Linux root-unit attempt used an earlier candidate and ran alongside other verification. It reached 7 failures in the untouched draft suite and was deliberately stopped (exit 137) before completion. Its raw partial log is retained and is not counted as final-source PASS. Fresh root runs are serialized to avoid conflating candidate versions or simultaneous verification workloads; no draft tests were changed in response.

The serialized final Windows root run completed with a separate timeout at `phase-4-schedule-drafts.spec.tsx:624`, `a lost save response freezes edits and retries the exact intent before explicit current-content review`: `Test timed out in 25000ms` (reported case duration 27,215 ms). That file is unchanged. In the original #209 CI it passed on both Windows (8,138 ms) and Ubuntu (4,282 ms). Root recovery 9/9 passed with the fix. The unchanged draft test then passed an isolated Windows recheck (exit 0, 1/1 selected test, 22.04 s including import/setup). Its timeout and assertions were not changed; this single recheck is not a clean root PASS or a general stability claim.

The final Linux root run instead timed out at the unchanged draft test `round and club filters retain edits while paging only the requested allocation set` (`phase-4-schedule-drafts.spec.tsx:778`): `Test timed out in 25000ms`, reported case duration 25,611 ms. It passed in the original #209 CI on Ubuntu (4,474 ms) and Windows (8,522 ms). An unchanged isolated Linux recheck then passed (exit 0, 13,258 ms case time; 16.11 s including setup/import). These are local timing failures outside the fixed recovery suite; their physical cause is not established. No timeout increase, fixture reduction or source change was made to the draft tests, and the failed root results remain FAIL. Its working file matches HEAD blob `b72df36cf0679d2a0844fb9bd529e36e4cff9dc9`.

Windows host: x64, Node 24.14.0, pnpm 10.33.2. Supplementary Linux: isolated Debian 12 container with the same pinned Node/pnpm and cached workspace dependencies, no network, ports or database; this is not a claim to reproduce the Ubuntu hosted runner image.

## 7. Regression and acceptance impact

The change affects only test synchronization in the PHASE 4 recovery suite (T032/T039). Its semantic assertions remain and the navigation-readiness assertion is stronger. PHASE 1–4 root units/source gates are the regression checks; fresh PostgreSQL/browser/ops reruns are not implied by this test-only change. The original #209 PostgreSQL success remains separately attributed to its executed revision.

PHASE 4 remains **COMPLETED for the explicitly accepted scope**. There is no established production defect invalidating acceptance, and no status/checklist/business-decision change is made. The T037 local-demo waiver, historical Windows command-probe limits, human TD-01 and later-scope obligations remain unchanged. PR #209 remains blocked until the fix is published and its own required CI succeeds.

## 8. Remaining blockers and next steps

There is no clean final whole-root unit result on either local OS: the independent, unchanged draft-case timeouts remain disclosed even though their isolated rechecks passed. No general all-gates-green claim is made. Fresh automatic CI on the published fix is required to verify the actual Windows/Ubuntu runners; isolated local rechecks do not replace that gate. Investigate any repeated draft timeout from new CI evidence rather than increasing its limit to hide it.

No commit, push, PR creation, rerun or merge was performed. After reviewing this local fix, the user can commit/push `fix/phase-4-windows-ci`, create a PR into `development`, and require automatic CI before a human merge. PR #209 will then receive the updated development head and must pass its own automatic `Required CI gate`. Rerunning the old failing head may pass by chance and does not publish this synchronization fix.

Final GitHub read-back: PR #209 is **OPEN/BLOCKED** at unchanged head `329dd1c`; run `48323184309`, attempt 1, remains completed/failure. Live development is `329dd1c`, main is `ea61197`. Raw final logs were retained under ignored `.verification/phase4-windows-ci/`; the dedicated verification container was stopped and removed. Other demo/database containers were not changed by this cleanup.

Suggested commit message:

```text
test(scheduling): synchronize approval recovery workspace transitions
```

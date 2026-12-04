# PHASE 4 — PR #197 review remediation

Date: 2026-12-04 (Asia/Bangkok). Source baseline:
`29f2bb1b1188887d084124491e64a566bbadc7e4`, branch
`feat/phase-4-initial-approval-ui`. Status: local fixes and scoped verification;
publication has not been verified for this follow-up.

The user supplied ten review findings and requested their audit and correction.
This follow-up preserves the approved Scheduling layout and the previously
approved public UI/HTTP-adapter test seam. Requirements remain owned by
[the Scheduling specification](../../../specs/004-phase-4-scheduling/spec.md)
and [T019–T020](../../../specs/004-phase-4-scheduling/tasks.md).

## Finding dispositions

| Finding | Correction and verification |
| --- | --- |
| 01: competing decision traps unknown recovery | Authorized history can establish a competing successful transition from the exact reviewed state/revision. The UI shows conflict, retains the original reason and requires explicit adoption of current data. Unknown results without sufficient proof stay locked. A UI regression and Chrome/Edge interactions cover another manager rejecting while the original return request is unresolved. |
| 02: concealed read loss leaves protected data | Detail, read-only validation and history 404 are treated like read-access 403. Protected state and the recovery dialog are removed. Three separate UI cases cover these paths; browser checks cover concealed validation. Backend concealment is unchanged. |
| 03: unseen review basis | Opening confirmation compares content and basis digests as well as displayed ID/revision. A changed basis requires explicit adoption before a new confirmation. Successful draft save refreshes full detail and digests; review actions remain disabled while those metadata are unavailable. The basis-only regression, existing saved-digest coverage and browser interactions pass. |
| 04: contributor assertion is not independent | The fixture includes Lê Hoàng Nam, who is neither preparer nor history actor. The assertion is scoped to the contributor group. |
| 05: CSRF mistaken for authorization loss | CSRF_INVALID/CSRF_REJECTED preserve the workspace and allow a retry through the shared client's token refresh. Frozen body/key remain unchanged; a previously unknown command stays unknown. Two regression cases cover known and unknown outcomes. |
| 06: stale recovery detail | Read-back requires the current revision to be strictly greater than the reviewed revision before adopting a successful history transition. A regression rejects stale detail, retains the lock and succeeds only after a fresh read. |
| 07: history stale after draft save | The history key includes revision. The editor key is unchanged, preserving its selected tab and state. A regression saves while history is visible and observes the new event. |
| 08: denied write destroys draft | PATCH failure displays a save error and retains inputs. Only an authorized read establishes read-access loss. A regression verifies the unsaved allocation survives a 403 write denial. |
| 09: mock replays unrelated commands | Receipts are scoped by action/target path, key and exact body. Other commands use ordinary revision/state handling; conflicting reuse returns 409. A submit-then-withdraw regression ensures a previous lost-response command cannot swallow a later command. |
| 10: history loads all fixtures | The version query selects Season ID only. Fixture and venue descriptors are fetched from IDs in the requested event page and indexed for projection. The real HTTP/PostgreSQL readable-history case passes with unchanged response fields. Static inspection confirms page-bounded related-record selection; no latency benchmark or SLA is claimed. |

## Verification

Pinned Node 24.14.0 / pnpm 10.33.2 were activated through the repository's local
verification tooling. Logs and screenshots are retained under ignored
`.verification/pr197/`; they are local artifacts, not fresh-clone prerequisites.

- Scheduling regression: **60/60** cases across Draft, initial review and the new
  PR #197 suite. The new suite contributes 11 cases. Existing budgets/assertions
  were preserved. Focused red/green logs record recovery, basis and access failures
  before their respective fixes. After strengthening the CSRF assertions to require
  a second token fetch, both selected CSRF cases passed again (nine skipped).
- Targeted HTTP/PostgreSQL history projection: **1/1 selected case**, with 16
  unrelated cases skipped. The first attempt could not connect because the isolated
  test container was stopped; after verifying its isolation label and loopback
  port, it was started and the case passed. No operational database was used.
- Browser interactions: **16/16** scenario/browser/viewport combinations —
  competing decision, basis-only conflict, CSRF retry and concealed read loss in
  Chrome 158.0.8127.89 and Edge 158.0.4370.45, at 1366×768 and 1600×1000.
  These run the real React UI with simulated HTTP and a 380-fixture season;
  they do not establish full-backend E2E behavior. Recovery screenshots were
  inspected for readable feedback, reachable adoption/retry controls and retained
  reason text, including the scrolled comparison panel.
- Workspace frontend/backend typecheck, root lint, root build/client verification
  and root format check: **PASS**. Build reports its existing large-chunk advisory;
  jsdom reports unsupported pseudo-element style inspection during UI tests.

Reproduce the principal regression checks with the pinned toolchain:

```powershell
pnpm --filter @whistle-epl/frontend exec vitest run tests/phase-4-schedule-drafts.spec.tsx tests/phase-4-initial-review.spec.tsx tests/phase-4-pr197-review.spec.tsx --maxWorkers=1 --pool=threads
# Requires the repository's isolated integration-test database environment:
pnpm --filter @whistle-epl/backend exec jest --config jest.integration.config.cjs --runInBand phase-4-initial-approval.spec.ts -t 'projects readable participants'
```

The source manifest in [pr-197-remediation.json](pr-197-remediation.json) identifies
the final changed application and test sources. Historical publication and test
manifests remain unchanged and describe their original snapshots. No GitHub Issue
or PR thread was modified. PHASE 4 remains `IN_PROGRESS`; T022–T040 and all
outstanding acceptance/operator gates remain open.

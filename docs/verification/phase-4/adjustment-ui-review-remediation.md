# Schedule adjustment UI review remediation

Date: 2026-12-06 (Asia/Bangkok). Review base:
`f8b778b76f51fb5c76c82864aba6d1422e5959cb`. This is a local follow-up to the
published T025–T026 milestone, not a replacement for its historical test pins,
publication or Issue closure. No commit/push, PR comment or Issue mutation is
performed by this remediation.

The user confirmed there are ten supplied findings, and selected **frontend-only**
remediation, leaving work that requires backend changes open. Existing route/user
interaction tests through the shared mocked HTTP adapter remain the confirmed
test seam. Existing layout approval is reused; no new layout is introduced.

## Findings and disposition

| # | Supplied finding | Disposition |
| --- | --- | --- |
| 1 | Preserve validation findings when basis changes | Fixed: response completeness checks proposal identity/revision and exact fixture coverage independently of basis freshness. Complete stale findings are retained; review enters explicit conflict/adoption flow and decisions remain blocked. |
| 2 | Uncertain save never reaches server, leaving editor locked | OPEN, backend dependency; user deferred backend changes. No unsafe retry/unlock was added. |
| 3 | Reconcile committed revision rather than latest edited content | OPEN, backend dependency; user deferred backend changes. No unsupported success inference from the current draft was added. |
| 4 | Definitive approval rejection after unknown outcome remains locked | Fixed: same-key non-unknown `409 BASIS_CHANGED` and `400 INVALID_INPUT`/`VALIDATION_FAILED` leave unknown mode, clear frozen intent and require fresh comparison/review. `STATE_CONFLICT`, other conflicts and unresolved outcomes retain the frozen intent and lock. |
| 5 | Validation pagination submits decision form | Fixed in shared Pagination: both buttons explicitly use `type="button"`; explicit confirmation remains the submit action. |
| 6 | Selecting active case clears detail permanently | Fixed: active-case click is a no-op; selecting a different case still clears/reloads detail. |
| 7 | New proposal survives confirmed tab discard | Fixed: confirmed tab changes remount the adjustment workspace, disposing creation/copy/editor state; cancellation preserves input and guard. |
| 8 | Revalidation on later page hides smaller result | Fixed: rendered page is clamped to the current available findings before slicing/pagination. |
| 9 | Active tab clears guard without disposing edited Draft | Fixed: active tabs are ignored. Real tab changes reset the discarded editor; later edits restore navigation protection. Child case/version navigation retains its own callback/state ownership. |
| 10 | Ordinary successor fixture edits predecessor in place | Fixed: every successor creates version 3 with a distinct ID, revision reset, exact predecessor link and updated current pointers/validation/history IDs. The predecessor remains available read-only. |

## Why two findings remain open

Current create/save/successor HTTP commands have no replay receipt identifying a
single frozen save. Failure to find a saved candidate is not proof that the write
cannot still commit. Releasing the lock and resubmitting can create a duplicate
case; inferring that the write failed from one read would weaken the approved
exact-target recovery policy. A safe retry requires backend coordination, such as
an exact-key receipt with a defined lifetime and explicit expiry behavior.

`ScheduleChangesService.event()` retains revision transition, actor, reason and
supporting basis. It does not retain the entire immutable item set of an edited
Draft revision. If revision 3 committed and revision 4 changed its contents,
the current detail cannot prove the frozen revision-3 item values. A complete
committed-revision snapshot/digest or equivalent command receipt must be exposed
before frontend reconciliation can verify the full original write. Neither
incomplete audit metadata nor current mutable content is substituted for proof.

These are unresolved recovery limitations, not completed fixes. T027–T040 and
PHASE 4 acceptance/operational gates remain separate and unchanged.

## Verification

Each fix was driven by a failing public-route regression, followed by its focused
passing check. The existing successor test now expects version 3 and navigates
back to the retained returned predecessor. Approval regressions distinguish the
two definitive rejection codes from the state-conflict case without changing
backend behavior. The T025 file now contains 40 cases (previously 30).

Final checks: **40/40 Scheduling cases passed** (102.33 seconds), plus **2/2
successor scenarios** on the final fixture after its item-identity refinement.
The broad frontend run reported **212 passed / 0 failed**; it started before
the last small source/fixture refinements, which the later focused checks cover.
Frontend lint, TypeScript/build and repository format checks PASS. The first
build exposed unsupported `exact` test-query options; those were removed and the
final build passed. Existing JSDOM pseudo-style diagnostics and the build chunk
warning remain non-fatal. See the [source/evidence manifest](adjustment-ui-review-remediation.json).
Raw red/green logs remain under ignored `.verification/phase-4-adjustment-design/`
with `review-*` filenames. Browser HTTP is simulated; no new real HTTP/PostgreSQL,
native browser, hosted CI or full-backend E2E result is claimed for this follow-up.

# PHASE 4 T025–T026 adjustment UI verification

Date: 2026-12-05 (Asia/Bangkok). Baseline:
`3702a8889b4037f40aeb78b824329f48e5fd19d5`,
`feat/phase-4-schedule-adjustments-ui`. This record covers local work only.
Implementation and scoped verification are now published at [24bca9d](https://github.com/quocthai912/Whistle-EPL/commit/24bca9d8fe7462b9df9f589068fd16fc5396a602) on `refs/heads/feat/phase-4-schedule-adjustments-ui`. See [publication and tracker reconciliation](t025-t026-publication.md). Issues #173/#174 were verified CLOSED/COMPLETED with 2/2 checked criteria and correct labels/comments; no Phase acceptance is established. New synchronization edits remain local until separately committed/pushed.

## Authorization and scope

The Team Leader requested T025 / #173 and T026 / #174, approved the concrete
[layout and audit](t025-t026-ui-design.md) with “Duyệt”, confirmed the public UI
seam and baseline, and approved the additional scoped HTTP/PostgreSQL read seam.
The 16-item requirements checklist was read without modification and passed.
No `.specify/extensions.yml` exists; implementation/convergence hooks are absent.

The existing schedule route now includes current official Matches and adjustment
requests alongside the accepted initial-schedule workflow. The Scheduling-owned
editor/reviewer preserves same-season Match identity, the exact saved allocation
basis, all selected records across pages, full validation and independent decisions.
No postponement/return-specific workflow, full public UC15 or new library is added.

## Implemented behavior

- Bounded current-schedule selection, round/club/HCM-date filtering, pagination and
  selection retained across pages. Proposal and version navigation stay above the
  complete canvas; historical versions remain read-only.
- Readable preparer/contributors, submitted/decision time and decision reason;
  exact before/proposed allocations, reason and optional supporting basis.
  Scoped backend read projections supply names/current facts and competing-Match
  indicators without administrator account-list access or public disclosure.
- Saved-only complete validation binds version/revision/basis and checks every
  returned identity. Truncated/wrong-target results cannot enable approval; all
  findings, including fixture 380, remain reachable and can focus the selected row.
- Independent direct/delegated review follows server capabilities. Every overdue
  affected Match needs a positive approver summary, with an optional reference;
  this decision evidence does not alter the submitted proposal. Outside-season
  warnings require explicit acknowledgement of the whole affected set.
- Submit/withdraw/return/reject/approve confirmations bind the saved target.
  Unknown approval freezes evidence/payload/key/navigation and retries the same
  intent. Noncritical uncertainty uses exact history transitions; known success
  with a failed refresh retries reads. Current read/session loss clears protected
  content. Definite validation rejection permits correction without losing input.
- Draft and review 409 recovery preserves entered content until explicit adoption.
  Comparison includes saved proposal time/venue/basis, version/revision, added or
  removed Matches, and current official allocation drift. Successors are explicit,
  retain their predecessor and use the current reviewed Match basis.
- Optional supporting basis uses `null` for an explicit clear; omitted PATCH
  values retain their previous meaning. This nullable transport clarification is
  recorded in the owning REST contract and verified through actual HTTP.
- Shared `DateTimePicker` retains raw invalid date/clock text through blur and
  failed save. Its supported native-input adapter forwards handlers/ref and keeps
  valid calendar values separate. Compact clear-button styling preserves the
  accepted control size and its centering transform against broad workspace
  `button:active` rules; otherwise mousedown moved the icon outside the click.
  Explicit clearing, valid correction and millisecond precision remain available.

## Independent review

The confirmed baseline resolves. Since no commit was requested, the reviewed
comparison is `git diff 3702a8889b4037f40aeb78b824329f48e5fd19d5 --` plus the
new Scheduling/test files; the baseline-to-HEAD commit range is empty.

### Standards

Final source recheck: **0 outstanding findings**. Initial findings covered lost-save
recovery for other editors/successors, immediate read-access loss, correction after
known rejection and duplicated completeness checks. The fixes use mode-specific
exact evidence and one shared completeness predicate.

### Spec

Final source recheck: **0 outstanding findings**. Initial findings additionally
covered confirmed discard, stale Draft comparison, explicit metadata clearing,
historical successor targeting, date filters and readable review metadata. Added
red→green regressions cover those corrections. The final comparison recheck
confirmed saved proposal and membership drift are visible before adoption.
Both axes also rechecked the shared native-input adapter and invalid-clock
normalization. Independent final-delta rechecks also report **0 Standards / 0 Spec
findings** for the clear-control CSS correction, verified through actual Chrome/Edge
interaction; no callbacks or public interfaces changed for that fix.

## Verification ledger

Pinned Windows toolchain: Node 24.14.0 / pnpm 10.33.2 through the existing ignored
`.verification/tools/activate.ps1`. App-provided defaults were rejected by the
repository engine checks; no pins or engine checks were weakened.

| Check | Actual result |
|---|---|
| `pnpm lint` | PASS after moving client-clock reading to its event handler |
| `pnpm typecheck` | PASS, backend/frontend and e2e TypeScript |
| `pnpm build` | PASS, including CommonJS Prisma client verification; existing chunk-size warning retained |
| `pnpm format:check` | PASS |
| T025 UI suite | 30/30 passed on the final source after clear-control CSS, 98.70 seconds. Includes invalid date/clock preservation and explicit clearing. |
| Scoped HTTP read/nullable-clear checks | 2/2 passed with real isolated PostgreSQL |
| Full adjustment integration suite, first run | **24/28 passed**; four tests exceeded the unchanged 20-second budget during concurrent heavy checks. This result is retained, not reported as green. |
| Root unit regression | 328/328 passed: backend 128, frontend 200. This run predates the final shared input-adapter/clock refinement; later focused checks below cover that refinement. It is not an exact-final-tree whole-root claim. |
| Full adjustment integration, isolated repeat | 28/28 passed with the original assertions and 20-second budget; real isolated PostgreSQL 17.11 |
| Existing date-input callers | Four focused checks passed initially; two other checks timed out under concurrent heavy execution and passed 2/2 in isolation. Original assertions/budgets retained; skipped tests are not counted as passes. |
| Native Chrome/Edge review/recovery | **8/8 configurations passed**, 1600×1000, 1366×768, 768×1024, 360×800, device timezone America/Los_Angeles; exact-intent recovery, no page errors or page overflow |
| Native Draft/current/conflict paths | 8/8 paths passed: Chrome/Edge, desktop 1600×1000 and mobile 360×800, officer/delegate; invalid date retained, correction/discard/off-page selection and exact stale comparison |
| Native clock/clear/precision | 2/2 passed: Chrome/Edge at 1366×768, device timezone America/Los_Angeles; invalid 99:99 retained after blur/failed save, normal clear-icon click, valid millisecond correction |

The first four integration timeouts were optional-basis clear, readable projection,
two-item overlapping approval and disjoint proposal preservation. Their assertions
and the 20-second test budget remain unchanged. The read/clear tests also have
passing focused evidence. Initial broad UI execution encountered 1-second detail
query races under load; tests now await the requested detail explicitly before
looking for its commands, retaining the original 20-second overall test budget.
The final raw-input tests were extended to require explicit clearing. JSDOM passed
that interaction while native Chrome/Edge exposed the active-transform collision;
the actual-browser failure and passing correction are retained separately. Existing
JSDOM pseudo-style messages and the build chunk-size warning remain non-fatal.

Browser HTTP responses are simulated through the shared transport contract. Native
rendering/interaction checks do not establish a real backend E2E workflow. Raw
logs, safe fixture screenshots and reports stay in ignored
`.verification/phase-4-adjustment-design/`; committed source identities and the
final reconciled results are recorded in the [companion manifest](t025-t026-adjustment-ui.json).
Installed browser versions were Chrome 158.0.8127.108 and Edge 158.0.4370.61 on
Windows. No hosted CI, production database or full backend browser E2E is claimed.

## Scoped convergence and retained work

Convergence is restricted to the requested T025–T026 intent: nine task-traced FRs
(020–024, 031, 035–037), the six US3 acceptance scenarios at their UI/integration
seams, two tasks, five applicable Plan decisions and five Constitution principles.
Later T027–T040 remain separate existing work; no duplicate tasks or whole-feature
convergence claim is appropriate for this increment.

### Convergence Findings

**Converged for T025–T026:** 9 requirements, 6 US3 scenarios, 2 tasks,
5 Plan decisions and 5 Constitution principles checked; 0 missing, 0 partial,
0 contradictory and 0 unrequested actionable findings, at every severity.
No convergence tasks or empty phase were appended. Task completion checkboxes
were updated separately under the implementation workflow.

T001–T026 are implemented and published (26/40). T027–T040 remain unchecked.
Issues #173/#174 were verified CLOSED/COMPLETED, each with its criterion checked,
`completed`, no `ready-for-agent` and one pinned completion comment.

PHASE 4 stays `IN_PROGRESS`; Phase acceptance checkboxes, operational inputs,
previous publication/approval evidence remain preserved. Tracker changes are recorded
in the publication report; no Phase acceptance is inferred.

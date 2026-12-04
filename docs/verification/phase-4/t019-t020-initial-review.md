# PHASE 4 T019–T020 — initial schedule review UI

Date: 2026-12-04 (Asia/Bangkok). Baseline:
`d5f37f7d3a9222617a2cfc32460b9bede39438e7`, branch
`feat/phase-4-initial-approval-ui`. Status: implementation and scoped verification
complete, including final frontend lint/build and Chrome/Edge confirmation after
the render optimization. T019 and T020 are marked `[X]` locally.
Implementation publication is now verified; see [publication and criterion evidence](t019-t020-publication.md). Original verification provenance and PHASE acceptance limits remain unchanged.

## Authorized scope and approvals

The Team Leader requested T019/#167 and T020/#168, approved the public UI test
seam with “Duyệt seam UI như đề xuất”, the working-tree review baseline with
“Dùng HEAD hiện tại”, and the concrete layout with “Duyệt”. The
[design audit](t019-t020-ui-design.md) records the layout and shared callers.
The read-only requirements gate remained 16/16 checked. No extension-hook
configuration exists at `.specify/extensions.yml`.

The [approved tasks](../../../specs/004-phase-4-scheduling/tasks.md), specification,
reviewed Plan and REST/UI contracts own intent. Scope is the initial review,
submission/withdrawal/independent decisions, version/history display and outcome
recovery. Current Match browsing, UC14 and T022–T040 remain outside this increment.

## Implementation

- `InitialScheduleReview.tsx` captures fresh saved content for the exact displayed
  ID/revision before confirmation; a changed revision cannot silently retarget it.
  Server capabilities control preparation and independent decision actions.
- Complete validation binds that saved revision and observed source basis. Every
  current outside-Season fixture is listed and explicitly acknowledged for approval,
  including off-page fixture 380. Invalid, truncated or wrong-target results cannot
  enable confirmation. Unsaved allocation edits block submission.
- Unknown approval retains account/session identity, body and command key, blocks
  navigation/input, and retries the same intent. A known successful command followed
  by failed refresh retries reads rather than repeating the mutation.
- Noncritical unknown commands can be resolved against paginated protected history:
  exact object, actor, action, before/after revisions, state and applicable reason.
  Later legitimate decisions do not erase proof of the original transition.
- Conflict recovery preserves the reviewed target/input while displaying current
  versus reviewed facts. Only explicit adoption replaces the view. Session loss
  clears protected state; forbidden object access presents authenticated no-access
  with return navigation. The shared list helper exposes an additive status fact
  while retaining its prior data/error behavior.
- Existing full-width Draft allocation and validation remain in their owner.
  Added facts/history use Vietnamese labels and readable staff/fixture/venue names.
  The initial-approved pointer identifies official initial content, independently
  of version ordering. Safe Scheduling projections provide contributor name/code
  and history fixture/venue descriptors without administrator account-list access.
  Venue descriptors label the referenced retained master identities; this does not
  add a new historical-name snapshot policy or change approved Match snapshots.

No schema, migration, dependency, primary library, public route or business policy
was changed. The original brand/theme/shared controls remain in their existing owners.

## TDD and executed checks

Tests cross the approved Scheduling route/user-interaction seam through the actual
shared HTTP/session adapter with simulated responses. Existing authorized Scheduling
HTTP/PostgreSQL coverage is reused, with a new real projection regression. Eight
initial vertical red → green slices were followed by review-regression slices for
saved digest, subsequent decisions, access loss, venue history and conflict comparison.
Raw safe logs are under ignored `.verification/phase4-initial-review-design/`.

| Check | Actual result |
|---|---|
| T019 `phase-4-initial-review.spec.tsx` | 25/25 PASS, including editor/delegated-only exclusion, full validation, cancel, dirty submission, exact-intent replay, known-success refresh, 401/403, source/revision conflict and history recovery |
| HTTP/PostgreSQL `phase-4-initial-approval.spec.ts` | 17/17 PASS; real upstream fixture workflows, existing authority/rollback/receipt/freeze regressions and new permitted contributor/fixture/venue projections |
| `pnpm lint` | PASS after declarative handling of forbidden list state |
| `pnpm typecheck` | PASS; final build also checks the subsequent small guard change |
| `pnpm build` | PASS, including CommonJS Prisma/client construction verification |
| `pnpm format:check`, `git diff --check` | PASS |
| Unit regression, reconciled across runs | 287 unique tests verified: backend 127 PASS; 111 other frontend cases PASS in the full run, and final Scheduling rerun 49/49 PASS (24 Draft + 25 review) |

The 20-second timeout is local to the new UI suite: initial Windows lazy-route work
exceeded the default five seconds. Existing assertions were retained. No global test
budget or production behavior was relaxed. Existing JSDOM pseudo-element and pg
deprecation warnings are present; expected injected server-fault logs are not failed
assertions.

The first `pnpm test:unit` run **failed**: backend 127 passed, frontend 156 passed
and four Draft cases timed out while checks ran concurrently. The isolated Draft
suite then passed 23/24; Back/Forward passed individually. The final change caches
the dense editor element by saved content/editor epoch/review lock, avoiding its
reconstruction for unrelated navigation-guard updates. Both Scheduling suites then
passed together, **49/49 in 245.54 seconds**, with all original budgets/assertions
intact. The initial full command is not relabelled PASS; the 287 count reconciles
unchanged other suites with this final scoped rerun.

## Browser and visual verification

Installed Chrome and Edge each passed normal review/history/approval/unknown-result
recovery at 1600×1000, 1366×768, 768×1024 and 360×800 (eight viewport configurations).
Each browser also passed conflict/adoption and forbidden-refresh cases at 1600 and
360 pixels (eight additional cases), then preparation submit/withdraw, reasoned
return, reasoned rejection and no-access return navigation at 1366×768 (eight cases).
Total: 24 executed browser cases, all PASS.

After the render optimization, two further Chrome/Edge desktop regression cases
passed actual dirty Back/Forward, cancellation/discard, cross-page edits, save,
HCM conversion, validation, regeneration and predecessor reading using the existing
`.verification/phase4-ui/browser-check.cjs` with a 1600×1000 viewport. Frontend lint
and build passed again. Vite was restarted after the interrupted chat before these
checks; the first refused loopback connection was not an application assertion.

Real React rendering uses simulated HTTP with 20 named Clubs/380 generated fixtures;
the app server is loopback Vite. This is not real-backend browser E2E. Main scenarios
use `America/Los_Angeles` device time and retain HCM business display. Geometry checks
confirm no page-width overflow in the eight primary configurations and bounded
approval dialogs. Captures include dialog top/bottom, comparison, recovery, history
and access-loss states. Rendered images were inspected at readable scale, including
desktop and mobile confirmation, explicit comparison and the cleared no-access view.
Shared calendar behavior was unchanged; no new calendar design or performance claim
is made.

Commands: `node .verification/phase4-initial-review-design/browser.cjs` and
`node .verification/phase4-initial-review-design/browser-actions.cjs` after starting
the frontend at `http://127.0.0.1:5179`. Safe results and captures remain local in
`browser-results.json`, `browser-actions-results.json` and adjacent PNG files.

## Standards

Independent review initially reported three P2 documented-standard findings:
unreadable venue history, recovery trapped after later transitions, and retained
protected content on 403; it also reported the naming judgement that `approve()`
executed all actions. All were remediated. The scoped independent recheck returned
**0 remaining Standards findings**, explicitly as a source review rather than an
independent test execution.

## Spec

Independent review initially reported two P1 recovery findings (stale digest after
save and subsequent-decision recovery) and two P2 findings (fixture/venue history
and missing current-versus-reviewed comparison). No unrequested scope was found.
All four were remediated and the scoped independent recheck returned
**0 remaining Spec findings**, without claiming to have executed the tests.

## Convergence

Scoped convergence checked 12 relevant FR references (the 11 Task references plus
adjacent FR-033 history), 12 UI acceptance scenarios (US2/AC1–5, US5/AC1–5 and
US1/AC2/5), six Plan obligations and all five Constitution principles. Scoped code
findings: missing 0, partial 0, contradicts 0, unrequested 0; all severity counts 0.
No convergence task or empty header was appended; tasks.md was byte-for-byte
unchanged during that read-only assessment (SHA-256
`a361bec31da2c23ffffee0c4ee99ebf0e98aacc8416fcbcdfb52689d898b7ddb`).
Task checkbox synchronization is the separate implementation handoff below.
Full-feature convergence is not claimed while T022–T040 remain unbuilt.

## Environment and limitations

Actual Windows runtime: Node 24.14.0, pnpm 10.33.2; the app-provided defaults differ,
so commands activate the existing pinned `.verification/tools/activate.ps1`.
PostgreSQL reports `17.11 (Debian 17.11-1.pgdg12+2)` on
`127.0.0.1:55444/whistle_test_phase4_integration`, under the guarded test environment.
Credentials/connection strings remain in protected ignored configuration.

This increment does not claim full PHASE regression, hosted CI, load/usability
acceptance, a 600-profile acceptance dataset, full UC15, deployment, merge or Phase
acceptance. The original implementation session performed no commit/push or Issue mutation. Publication is now verified at `e26ed89b2bd2cc152ac7974b8f3c6bc629c24556`; Issues #167/#168 are verified CLOSED/COMPLETED in the linked publication record.

The [source/environment/browser/log manifest](t019-t020-initial-review.json)
pins the final tested files. All 21/40 implemented tasks are now published; the earlier
19/40 publication milestone remains historical evidence. No PHASE acceptance checkbox was changed.

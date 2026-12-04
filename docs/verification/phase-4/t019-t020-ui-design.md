# PHASE 4 T019–T020 initial review design

Implementation handoff: [T019–T020 verification](t019-t020-initial-review.md)
records the final implementation, actual checks and retained publication gates.

Status: **APPROVED** by the Team Leader on 2026-12-04 (Asia/Bangkok), with the
explicit response “Duyệt” to the concrete proposal. UI test seam and review
baseline are approved by the Team Leader in this chat.
Baseline: `d5f37f7d3a9222617a2cfc32460b9bede39438e7` on
`feat/phase-4-initial-approval-ui`; the working tree was initially clean.
At the proposal milestone no application code or T019 tests had been changed.
Implementation and actual checks follow this approval; it is not task completion.

## Sources and readiness

The selected scope is [T019/#167 and T020/#168](../../../specs/004-phase-4-scheduling/tasks.md),
US2 and FR-001/009–011/016–018/031/035–037 in the
[approved specification](../../../specs/004-phase-4-scheduling/spec.md).
The reviewed Plan, REST/UI contracts, verification contract, Constitution and
English Context scheduling owner govern behavior. Requirements checklist:
16 checked / 0 unchecked, read without mutation. No `.specify/extensions.yml`
exists. Both Issues were read through `gh issue view`; their criteria and
dependencies match tasks.md. T013/T015/T018 prerequisites are recorded complete.

The [previous approved design](ui-design.md) expressly excludes later independent
review layouts. The user authorized implementation of T019/T020 and subsequently
approved this concrete arrangement with “Duyệt”. The Team Leader also explicitly confirmed
“Duyệt seam UI như đề xuất” and “Dùng HEAD hiện tại” for the proposed public UI
seam and pinned review baseline respectively.

## Audit and layout decisions

| Area inspected | Reuse and decision | Scope and verification |
|---|---|---|
| `SchedulingWorkspace.tsx`, `ScheduleDraftEditor.tsx`, `scheduling-model.ts`, complete `Scheduling.module.css` | Preserve season picker, horizontal version cards, full-width canvas, read-only allocation and complete validation navigation. Add review facts and a history view within this family. | Existing Draft preparation, dirty navigation, 380 findings and paging must keep working. |
| `RegulationReview.tsx`, review/history portions of `RegulationVersionsPage.tsx`, final rules in `RegulationVersionsPage.module.css` | Use readable saved facts, separate current validation, explicit saved-version confirmations and history event cards. No regulation business form imports or shared style edits are proposed. | Read-only Pending, returned/rejected/withdrawn predecessors and explicit initial-approved marker. Never equate newest version with official. |
| `WorkspaceDialog.tsx` and its full CSS; `Administration.module.css` final rules; component ownership/layout references | Reuse bounded modal, internally scrolling body, pinned commands, inherited typography and original-color logo. Existing AdminSelect/Pagination/date and feedback owners remain unchanged. | Approve confirmation; required reason for return/reject; submit/withdraw confirmations; cancel changes no saved content. |
| Actual `schedules.service.ts` detail/list/history/decision projections and REST contract | Bind decisions to exact saved ID/revision/content and basis digests. Capabilities determine visible actions; server retains final authority. Readable contributors are required, but current detail returns only account IDs: a safe scoped projection or existing permitted names must supply them, never an administrator account-list privilege or UUID fallback. | Direct independent manager can decide; preparer/editor/delegated-only actor cannot approve initial work. Preparation actor may withdraw only when capability permits. |
| Shared HTTP/session seam and existing recovery analogues | Capture account/session epoch with immutable intent/key. Block duplicate commands and navigation during busy/unknown results. Same-intent approval retry resolves the receipt; a changed basis requires explicit reload/review. | Unknown outcome, 409 changed basis/revision/state, validation failure, lost access/session and failed read. No automatic retarget or new key while outcome is unknown. |

Reading order: selected season and version → saved review facts → allocation,
complete validation or history → scoped commands. Pending content is read-only.
The independent manager command row has secondary return/reject and primary
**Duyệt và công bố**. The preparer sees submit or withdraw according to capability.
Return/reject reuse the same exact-target dialog with a required reason field.
Draft submit requires saved content; the existing unsaved-change guard remains.
After success refresh the exact version, version markers and history. Full current
Match browsing/UC14 remains in later tasks; this delivery distinguishes the
initial-approved version from pending/history without adding those workflows.

Approval confirmation names the season/version/fixture count and states immediate
publication. Current out-of-Season warnings list all affected fixtures and require
explicit acknowledgement. A valid response for a different revision/basis cannot
authorize the original confirmation. Technical digests/keys remain internal.

## Concrete proposal and inspection

Ignored local artifact:
`.verification/phase4-initial-review-design/mockup.html`.
It includes Pending review, exact approval confirmation, uncertain-result recovery,
changed-basis feedback and version-history variants. These are illustrative fixture
data and static presentation, **not application screenshots or workflow evidence**.
Names in the proposal describe required readable presentation, not proof that the
current detail projection already supplies them.

Rendered with installed Chrome through Playwright at 1600×1000, 1366×768,
768×1024 and 360×800. The review, confirmation, recovery, history and responsive
captures were visually inspected; logo/font load succeeded and document width
equalled viewport width in all six recorded configurations. Tablet fixture tables
scroll inside their container; the mobile confirmation fits the viewport with
actions visible. This proposal uses illustrative controls; implementation will
reuse actual shared React controls. Safe geometry output is in the local
`render-report.json`. No Edge or application test success is claimed here.

## Approval-dependent next work

- Approved public UI seam: Scheduling route/user interactions through the shared
  HTTP adapter with simulated responses. It covers capability display, exact saved
  target, current deviations, cancellation and same-key recovery; it cannot prove
  PostgreSQL atomicity or browser rendering quality.
- Approved pinned baseline above for a working-tree review. Review Standards
  and Spec independently through the requested code-review workflow after changes.
- After layout/seam approval, execute vertical red → green slices for T019/T020,
  then actual Chrome/Edge scoped inspection and relevant quality/regression checks.
- Assess convergence within the requested T019/T020 increment; leave later tasks
  open and avoid duplicate tasks or a full-feature convergence claim.

Layout approval is recorded above. No Issue state, Phase acceptance marker,
specification or plan was changed by this design preparation.

## Publication handoff

The approved implementation is published at `e26ed89b2bd2cc152ac7974b8f3c6bc629c24556`. [Publication evidence](t019-t020-publication.md) owns tracker synchronization; the layout approval above retains its original scope.

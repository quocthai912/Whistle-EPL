# PHASE 4 T025–T026 adjustment UI design

Date: 2026-12-05 (Asia/Bangkok). Status: **APPROVED** by the Team Leader
with the explicit chat response “Duyệt” to this concrete proposal.
Baseline: `3702a8889b4037f40aeb78b824329f48e5fd19d5` on
`feat/phase-4-schedule-adjustments-ui`; working tree initially clean.

## Scope and gates

Selected work: T025 / Issue #173 and T026 / Issue #174 in
[tasks.md](../../../specs/004-phase-4-scheduling/tasks.md), US3,
FR-020–024/031/035–037. The approved Specification, reviewed Plan,
REST/UI contracts, Constitution and English Context scheduling owner govern
behavior. T013/T015/T024 prerequisites are marked complete with published evidence.
The requirements checklist was read without mutation: 16 checked, 0 unchecked.
No `.specify/extensions.yml` exists at this baseline. Both Issues were read through
GitHub CLI; their task identities, criteria and dependencies match tasks.md.

The Team Leader explicitly confirmed the proposed public UI seam with
“Đồng ý seam đề xuất” and the review baseline with “Dùng HEAD hiện tại” in this
chat. Tests will exercise the Scheduling route and user interactions through the
shared HTTP adapter with simulated responses. This covers off-page selections,
saved whole-set comparisons, independent delegated review, evidence and recovery;
it does not prove actual backend transactions or browser rendering quality.

[US1 approval](ui-design.md) and [US2 approval](t019-t020-ui-design.md) retain their
original scope. Neither approves the new UC14 arrangement. Application code and
T025 tests have not been changed at this proposal milestone. Task checkboxes,
Issue states and Phase acceptance remain unchanged.

## Audit and layout decisions

| Inspected owner | Reuse and decision | Affected behavior / evidence |
|---|---|---|
| `SchedulingWorkspace.tsx`, `scheduling-model.ts`, complete `Scheduling.module.css`, existing initial review | Keep readable season selector and full-width canvas. Add Current schedule / Initial versions / Adjustment requests navigation in the same route family; selected cases/versions stay above the canvas. | Existing initial Draft/review/validation and dirty navigation must remain usable. No shared theme change. |
| `AdministrationLayout.tsx`, final `Administration.module.css`, actual router | Retain shell, current role/delegated scope, original-color logo and responsive navigation. Scheduling remains the route owner. | No administrator-only business access; no new public lookup route. |
| `RegulationChangeReview.tsx`, `use-regulation-review-content.ts`, final `RegulationVersionsPage.module.css`, `OfficialCorrectionsPanel.module.css` | Reuse saved-versus-current comparison, resolved readable identities, exact review target and complete canvas patterns. Keep domain implementation in Scheduling. | Pending content is read-only. Explicit reload/review follows stale content; no silent retarget or valid-subset decision. |
| `AdminSelect.tsx`, `AdminLists.tsx`, `DatePickers.tsx` | Use real shared controls for implementation. Server-backed current Match filters/page counts; independent pagination for selected set and complete validation. Explicit HCM time conversion remains at the existing interface. | Selection and edits survive page/filter changes; all selected same-season Matches are reviewed, including off-page records. |
| `WorkspaceDialog.tsx` and complete CSS, current `InitialScheduleReview.tsx` | Reuse bounded dialog/pinned commands, focused feedback, immutable command intent/key/account/session epoch and post-success refresh. | Cancel preserves saved data; unknown outcomes freeze changes and navigation until resolved. Return/reject require reasons; only applicable capabilities expose commands. |
| Actual change controller/DTOs/detail projection and REST contract | Preserve exact case/version/revision and expected Match/allocation references. Decision evidence is separate from proposal content. Capability hints never replace server checks. | Current detail supplies account IDs and snapshot-based before facts; readable contributors, Match identity, new venue and current drift must resolve via permitted scoped data, without requiring admin account-list privileges or exposing UUID fallbacks. Any necessary projection addition stays in the owning backend module and requires appropriate verification. |

Common risks: page-local selection, comparisons based on unsaved values, unresolved
off-page metadata, compressed side panels, duplicated command recovery logic and
stale proposals being silently updated. Keep the selection/edit/review state in
Scheduling-owned modules behind small interfaces; use the existing HTTP/session
seam rather than creating a parallel command framework.

## Proposed reading order

1. Season and workflow navigation; current official schedule has round/club/date
   filters and stable pagination. A selection count includes records on other pages.
2. Proposal/version cards, saved state, readable preparer/contributors and timestamps.
3. Reason and optional supporting basis, then complete selected Match comparison:
   immutable round/pairing, reviewed current time/venue and proposed time/venue.
   Draft fields edit only allowed allocation values; Pending/history are read-only.
4. Complete saved-version validation counts and reachable findings. Unsaved edits
   invalidate decision readiness; prior results remain explicitly saved-content results.
5. Approver-only current positive no-play evidence for each overdue affected Match,
   separate from immutable proposal. Out-of-season warnings require the existing
   explicit approval acknowledgement when applicable.
6. Capability-based commands and exact-object confirmation. Successful decisions
   refresh proposal/current schedule/history. A competitor changing the basis blocks
   the entire set and exposes saved-versus-current comparison and successor correction.
   Unknown approval offers same-intent recovery without editing the frozen evidence.

Creation, save, submit, withdraw, return, reject and eligible successor correction
belong to the selected allocation workflow. Postponement/return-specific UI belongs
to T029 after its backend prerequisites; do not expose working unsupported commands.

## Concrete proposal and inspection

Local illustrative artifact: `.verification/phase-4-adjustment-design/mockup.html`.
It provides `#pick`, `#draft`, `#review`, `#evidence`, `#conflict`, `#unknown` and
the exact-target confirmation dialog. These are static mockups using coherent
fictional fixtures; displayed validation results are illustrative, not test passes.
Names illustrate required readable presentation, not proof the existing projection
already provides them. Actual implementation will use the shared React controls.

Installed Chrome rendered eight configurations: selection/Draft/evidence at
1600×1000, review/conflict/unknown at 1366×768, Draft at 768×1024 and review at
360×800; confirmation was also captured at 1366×768. The local render report records
loaded fonts/logo and document width equal to viewport width for all eight.
Visual inspection included Draft/review, confirmation, evidence, stale/unknown and
mobile table containment. No application tests, Edge verification or actual workflow
success is claimed by this proposal.

## Approval-dependent implementation and checks

- T025: one failing behavioral test then minimal implementation per vertical slice
  at the confirmed route/HTTP seam. Cover off-page selection/edit preservation,
  complete saved comparison/validation, competing proposals, independent delegated
  actor and editor exclusion, required evidence, cancellation, stale/unknown recovery,
  post-success refresh and access/session loss.
- T026: `ScheduleChangesPage.tsx`, `ScheduleChangeEditor.tsx`,
  `ScheduleChangeReview.tsx`, scoped model/CSS and workspace integration. Preserve
  accepted initial workflow callers. No new library, shared theme or public UC15.
- Run appropriate quality/build and scoped regression checks; inspect actual Chrome
  and Edge rendering at the scoped desktop/tablet/mobile viewports, including long
  validation, dialog bottom and HCM versus device timezone.
- Run independent Standards/Spec reviews against the confirmed baseline after code
  exists. Convergence follows implementation; clearly separate scoped T025–T026
  completeness from outstanding T027–T040 and whole-Phase acceptance.

The concrete UI arrangement is approved; implementation and actual verification
follow this approval and do not imply Phase acceptance.

## Shared date-input correction found during rendering

Native Draft inspection found invalid date text was erased or replaced by the
last valid value on blur/save. The shared `DateTimePicker` owner now retains the
calendar value separately from the caller's raw invalid text and uses the installed
picker's supported `components.input` seam to display that text. It forwards the
native input props/ref and preserves the existing calendar, locale, format, timezone
conversion, precision and explicit clearing. A compact clear-control rule reuses
the accepted 16px control treatment and preserves its centering transform against
the workspace's broad button active effect; the input hierarchy stays unchanged.

Affected callers were inspected: `AdminDialog`, `SeasonDetail`,
`RegulationDraftForm`, `PlayerRegistrationForm`, `RegistrationPlansPanel`,
`OfficialCorrectionsPanel`, `ScheduleDraftEditor` and `ScheduleChangeEditor`.
All use the same controlled wall-time-string interface. Applicable final rules
in `Administration.module.css`, registration modal CSS and `WorkspaceDialog`
continue to target the same native input hierarchy. The correction remains in
the existing owner rather than introducing a Scheduling-only calendar.

The new public-route invalid-input regression was red before the correction and
green afterward; native Chrome/Edge verify retained invalid text, valid correction,
dirty-navigation cancellation and off-page selection. Final source/check coverage
and any subsequent clock-text refinement belong to the implementation evidence.

Implementation and scoped verification are published at [24bca9d](https://github.com/quocthai912/Whistle-EPL/commit/24bca9d8fe7462b9df9f589068fd16fc5396a602); see the
[final evidence and limitations](t025-t026-adjustment-ui.md) and
[publication reconciliation](t025-t026-publication.md). Issues #173/#174 were verified
CLOSED/COMPLETED; PHASE 4 acceptance remains unchanged. New synchronization edits are local.

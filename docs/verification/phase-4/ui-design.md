# PHASE 4 scheduling UI design — T013–T015

Date: 2026-12-02 (Asia/Bangkok). Audited baseline:
`164d09abd234f03eab134f3e5182b21c26765d39`; working tree initially clean.
Scope: US1 initial schedule preparation, T013 / #161, T014 / #162 and T015 / #163.
**Layout approval: APPROVED** by the Team Leader on 2026-12-02 (Asia/Bangkok),
with the explicit chat response “Duyệt” to the concrete mockups above. Approval
covers the proposed US1 arrangement and variants. This record and the local mockups do not establish
implementation, successful workflow verification, publication or Phase acceptance.
T013's layout gate is satisfied. T014–T015 completion requires their actual test
and rendering evidence; [implementation verification](t013-t015-ui.md) owns those results.

## Sources and current gates

- [Specification](../../../specs/004-phase-4-scheduling/spec.md): FR-007/008/015/035–037,
  SC-009; [tasks](../../../specs/004-phase-4-scheduling/tasks.md) define dependencies.
- [UI contract](../../../specs/004-phase-4-scheduling/contracts/ui.md),
  [REST contract](../../../specs/004-phase-4-scheduling/contracts/rest.md),
  [verification](../../../specs/004-phase-4-scheduling/verification.md),
  [Context scheduling owner](../../../context/use-cases/scheduling.md).
- Requirements checklist read-only gate: 16 checked, 0 unchecked. No extension-hook
  configuration exists at `.specify/extensions.yml` at this baseline.
- Issues #161–#163 read through GitHub CLI; their criteria match the selected tasks.
- User explicitly approved both TDD seams and the baseline above in this chat:
  workspace route/user interactions through the shared HTTP adapter (simulated
  responses), and HCM wall-time/UTC conversion through the scheduling model interface.
  These checks cannot establish real backend execution or visual calendar quality.
- T012 is implemented and published. Submit/approval routes belong to T016–T018;
  do not offer working submit/approve commands in this delivery before capability
  and backend support exist. Later review/adjustment layouts need their own scoped audit.

## Audit and reuse decisions

Actual TSX and applicable CSS, including later overrides, were inspected before
creating the proposal. No application source has been edited for this proposal.

| Owner inspected | Relevant findings and decision | Affected callers |
|---|---|---|
| `frontend/src/app/router.tsx`, `features/auth/auth-routes.tsx`, `features/accounts/AdministrationLayout.tsx` and final `Administration.module.css` | Add chooser `/workspace/seasons/schedules` and selected `/workspace/seasons/:seasonId/schedules` to actual router and both page allowlists. Reuse shell, logo, navigation, no-access and responsive rules. Scheduling Officer/assigned manager/current delegated UC14 scope determines readable navigation; administrator alone grants no business access. | All protected workspace pages share the shell; changes must be additive, with no restyling of accepted pages. |
| `features/regulations/RegulationWorkspace.tsx`, `RegulationVersionsPage.tsx` and final `RegulationVersionsPage.module.css` | Reuse readable season selector, dirty-switch confirmation and complete canvas. Final `.contentGrid.draftWorkspace` is single-column and version cards sit above the editor; a side drawer would reduce fixture editing width. Copy presentation patterns, never import regulation workflow forms. | Regulation workspace stays unchanged; new scheduling files own domain state. |
| `features/accounts/AdminSelect.tsx`, `AdminLists.tsx`, `use-admin-list.ts`, final `Administration.module.css` | Reuse Vietnamese selects, list feedback, page counts and 20/50/100 preferences. Query loading must not discard local edits. Fixture pagination and full-result validation pagination have separate state. | Account/master/season/registration lists share these controls; no shared behavior change proposed. |
| `shared/DatePickers.tsx`, `shared/date-format.ts`, regulation model conversion and `features/seasons/season-model.ts` | Use existing DateTimePicker; label HCM zone once per editing group. Convert explicitly at the interface; preserve seconds/milliseconds, invalid text and null clearing. Never parse offset-free input using device-local time. | Existing calendars and date displays remain accepted; prefer reuse of proven conversion without a second divergent algorithm. |
| `features/accounts/WorkspaceDialog.tsx` / CSS and `use-dialog-feedback.ts` | Bounded regeneration/dirty-navigation dialogs with pinned actions, focusable dynamic feedback and explicit affected version. Cancel preserves draft. | Shared dialogs across accepted features remain unchanged. |
| `features/regulations/RegulationReview.tsx`, `use-regulation-review-content.ts`, `features/registrations/OfficialCorrectionsPanel.module.css`, shared HTTP client/session | Preserve saved identity/revision, readable basis drift and recovery. Full validation is data, never the shared truncated 64-field error channel. Unknown writes freeze intent and require result resolution before editing/repeating destructive commands. | Shared HTTP/session contract remains unchanged. Later approval UI is outside T015. |
| `app/App.tsx`, `main.tsx`, `features/accounts/AdminIcon.tsx` | Existing violet theme, Be Vietnam Pro, local vectors and unchanged original-color logo. No new library/theme. | Global theme/assets remain unchanged. |

Common risks across the family: narrow side panels, omitted off-page findings,
page-local state losing edits, device-time parsing and technical IDs in ordinary
copy. Address these in scheduling-owned modules; avoid unrelated redesign.

## Proposed reading order and surfaces

1. Shared shell, title **Lập lịch thi đấu**, readable season picker and season state.
2. Horizontal version cards, newest/current editable version identified. Historical
   versions are read-only and distinguishable by Vietnamese state. Pagination keeps
   old versions reachable. Version switching uses the same dirty guard as season switching.
3. Full-width version heading: **Bản nháp · Phiên bản 2**, 20 clubs / 38 rounds /
   380 fixtures and saved/unsaved state. Approved BM1 club selection is an explicit
   generation step; after generation it is summarized and edited through regeneration.
4. Two local tabs **Phân bổ trận đấu** and **Kết quả kiểm tra**. Allocation tab has
   round/club filters, display options and table-contained horizontal scroll. Immutable
   columns: round/home/away; editable columns: HCM kickoff and Stadium. Stadium labels
   use code/name and registered-ground suggestions. No raw UUID/enum copy.
5. Validation tab shows saved-version scope and separate error/warning counts, then
   severity/round/club filters and a separately paginated complete finding list. Every
   affected fixture, including number 380, is reachable. **Đến trận đấu** changes the
   allocation page/filter and focuses that exact row without losing other edits.
6. Canvas command row: **Sinh lại lịch** secondary, **Kiểm tra toàn bộ lịch**
   secondary and **Lưu bản nháp** primary when dirty. A validation request checks saved
   content; when dirty, offer explicit save-and-check or cancellation. Never imply
   that unsaved edits are covered by an older result. After edits, label earlier
   findings as referring to the saved content.

Initial empty state offers approved-club selection and **Sinh lịch nháp** only when
the current capability allows creation. Read-only actors see content/validation
without writer actions. Historical predecessor allocations and replacement reason
remain readable. Empty/failed/no-access and source-unavailable are distinct states.

Regeneration dialog names the current version, permits the approved-club selection,
requires a reason and explicit replacement confirmation, and states that all manually
entered kickoff/venue values will be cleared and the predecessor retained read-only.
Failure leaves the current draft intact. Dirty version/season navigation asks to
continue editing or explicitly discard; cancel retains all cross-page corrections.

On stale revision, preserve input and show saved-versus-current context before an
explicit reload/review. On uncertain write, freeze the exact payload and navigation
until resolved; do not retry a generation as a fresh command without checking its
outcome. Session/permission loss clears protected content through the shared owner.

## Mockup and approval scope

Local illustrative artifact: `.verification/phase-4-ui-design/mockup.html`.
Screenshots are mockups, not implemented application captures or test evidence.
They show the desktop allocation canvas, full-result validation and regeneration
dialog; responsive checks cover table containment and wrapped commands. These local
artifacts are ignored and do not become runtime dependencies.

Rendered proposal inspected in headless installed Chrome on 2026-12-02: allocation
and validation at 1600×1000, regeneration at 1366×768, allocation at 768×1024 and
360×800. Fonts and original logo loaded. Document width equals viewport width;
the narrow allocation table scrolls inside its container. Inspected desktop table
bottoms, finding 380, command rows, the complete regeneration dialog and both sides
of mobile table scroll. These observations concern the static proposal only;
actual shared React controls and real Chrome/Edge workflow remain unverified.
Safe local render details: `.verification/phase-4-ui-design/render-report.json`.
Mockup HTML SHA-256:
`43db05abfcbc66faec117d5d680c98fdf77331e94c77546778a7b0f0c2ec5f4b`.

Approval recorded for this US1 arrangement and its empty/read-only/recovery variants.
Future published schedule, independent decisions and UC14 screens retain the shared
family vocabulary, but their substantial new arrangements are not approved implicitly.

## Verification planned after approval

| Area | Required evidence |
|---|---|
| T014 workspace seam | Vertical red→green slices for create/save/reload, 380 complete reachable findings, filters/pagination, edits across pages, dirty season/version cancel/discard, regeneration reason/confirmation/failure, read-only/error/access/session and stale/uncertain response preservation. |
| T014 time seam | Explicit HCM conversion under a non-HCM device timezone; known literal UTC results, invalid dates, clearing, seconds and milliseconds. |
| T015 integration | Actual router/allowlists and backend-shaped responses, capability-based actions, shared controls and no regression of affected navigation callers. |
| T015 browser inspection | Actual Chrome/Edge; 1366×768 and 1600×1000 desktop, 768×1024 and 360×800 accessibility/contained scroll. Inspect normal/invalid/long results, focused affected row, dialog top/bottom and date popup. |
| Review/convergence | Standards and Spec review separately against the user-approved baseline after implementation; convergence reports only scoped T013–T015 gaps, with later tasks remaining open. No full-feature convergence claim while T016–T040 are unbuilt. |

No application tests have been written or run at this design gate. No Issue state,
Phase status or checklist marker is changed by this proposal.

## Implementation handoff — 2026-12-02

The approved layout is implemented in the Scheduling-owned modules. Real rendering
inspection caught and corrected absolute hidden-select labels escaping the tablet
table scroll container; the fix is local to Scheduling. Version cards, non-wrapping
status badges and dialog fieldset typography retain the approved hierarchy. The
shared theme, select/calendar behavior and accepted sibling layouts are preserved.

Review required history-aware blocking. The existing React Router entry now uses
`createBrowserRouter`/`RouterProvider`, enabling `useBlocker` before link, programmatic
and Back/Forward transitions unmount a dirty or frozen workspace. No library change
or new workflow is introduced. Exact verified scope, source identities, results and
limitations belong to the linked implementation record.

## Publication synchronization — 2026-12-03

The approved design and implementation are published at [d003cdc](https://github.com/quocthai912/Whistle-EPL/commit/d003cdcb3f48cb95c2b81b46be996df6a61eacfb).
[Publication and criterion evidence](t013-t015-publication.md) owns current tracker
synchronization. The proposal-stage observations and explicit layout approval above
retain their historical scope; no new design or Phase acceptance is inferred.

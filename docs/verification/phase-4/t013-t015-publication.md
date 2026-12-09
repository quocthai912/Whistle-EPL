# PHASE 4 T013–T015 publication and Issue completion

Verified 2026-12-03 (Asia/Bangkok). Implementation [d003cdcb3f48cb95c2b81b46be996df6a61eacfb](https://github.com/quocthai912/Whistle-EPL/commit/d003cdcb3f48cb95c2b81b46be996df6a61eacfb) is published on `refs/heads/feat/phase-4-scheduling-draft-ui`. The live remote resolved to that SHA; all 23 changed/added blobs and all 16 exact tested-source SHA-256 identities match. Original review baseline: `164d09abd234f03eab134f3e5182b21c26765d39`.

[Machine-readable publication and full criterion snapshots](t013-t015-publication.json) retain publication separately from the [original tested-source manifest](t013-t015-ui.json). No material source mismatch requires another test run. Existing completed evidence is reused: 259/259 root units, 9/9 focused Draft HTTP/PostgreSQL cases, 8/8 actual Chrome/Edge viewport configurations and lint/typecheck/build/format PASS. Browser HTTP is simulated; this does not establish real-backend browser E2E or a full PostgreSQL regression for this UI increment.

## Acceptance evidence

### T013 — [#161](https://github.com/quocthai912/Whistle-EPL/issues/161)

- **T013/AC1 — satisfied.** Audit actual affected TSX/final CSS/shared callers and record Scheduling family mockup/layout approval in `docs/verification/phase-4/ui-design.md` before implementing new layouts.
  Evidence: The published UI design record audits actual TSX, final CSS and shared callers, with the concrete mockup and explicit Team Leader approval before implementation.
  [Pinned source](https://github.com/quocthai912/Whistle-EPL/blob/d003cdcb3f48cb95c2b81b46be996df6a61eacfb/docs/verification/phase-4/ui-design.md)

- **T013/AC2 — satisfied.** Use the sources in contracts/ui.md; no new theme/library.
  Evidence: The audit cites contracts/ui.md and the approved sibling controls. The implementation reuses existing theme, controls and libraries; no dependency change appears in the published tree.
  [Pinned source](https://github.com/quocthai912/Whistle-EPL/blob/d003cdcb3f48cb95c2b81b46be996df6a61eacfb/docs/verification/phase-4/ui-design.md)

- **T013/AC3 — satisfied.** This task remains blocked until the user explicitly approves the concrete new layout, not the whole backend effort.
  Evidence: The Team Leader explicitly approved the concrete layout with “Duyệt” on 2026-12-02. The design record distinguishes that approval from Task/backend approval and Phase acceptance.
  [Pinned source](https://github.com/quocthai912/Whistle-EPL/blob/d003cdcb3f48cb95c2b81b46be996df6a61eacfb/docs/verification/phase-4/ui-design.md)

### T014 — [#162](https://github.com/quocthai912/Whistle-EPL/issues/162)

- **T014/AC1 — satisfied.** Write draft UI/date/validation/dirty-navigation tests in `frontend/tests/phase-4-schedule-drafts.spec.tsx` after layout approval, covering all 380 reachable findings, pages/filters and explicit HCM conversion under non-HCM device time.
  Evidence: 21 Scheduling frontend tests pass through the actual App/router and simulated shared HTTP seam after layout approval, including all 380 reachable findings, pagination/filters, dirty navigation and explicit HCM conversion with seconds/milliseconds under America/Los_Angeles. Root unit regression: backend 127 + frontend 132 = 259/259.
  [Pinned source](https://github.com/quocthai912/Whistle-EPL/blob/d003cdcb3f48cb95c2b81b46be996df6a61eacfb/frontend/tests/phase-4-schedule-drafts.spec.tsx) · [Pinned source](https://github.com/quocthai912/Whistle-EPL/blob/d003cdcb3f48cb95c2b81b46be996df6a61eacfb/docs/verification/phase-4/t013-t015-ui.md)

### T015 — [#163](https://github.com/quocthai912/Whistle-EPL/issues/163)

- **T015/AC1 — satisfied.** Implement `frontend/src/features/scheduling/SchedulingWorkspace.tsx`, `ScheduleDraftEditor.tsx`, `scheduling-model.ts`, `Scheduling.module.css` and actual `frontend/src/app/router.tsx`/workspace allowlists using existing controls/HTTP/theme.
  Evidence: Published SchedulingWorkspace, ScheduleDraftEditor, GenerationDialog, model and CSS are wired into the actual router and workspace allowlists. Existing controls, HTTP/session owner and theme are reused. The safe approved-club/home-ground read has 9/9 real PostgreSQL Draft cases, including authority/projection checks.
  [Pinned source](https://github.com/quocthai912/Whistle-EPL/blob/d003cdcb3f48cb95c2b81b46be996df6a61eacfb/frontend/src/features/scheduling/SchedulingWorkspace.tsx) · [Pinned source](https://github.com/quocthai912/Whistle-EPL/blob/d003cdcb3f48cb95c2b81b46be996df6a61eacfb/frontend/src/features/scheduling/ScheduleDraftEditor.tsx) · [Pinned source](https://github.com/quocthai912/Whistle-EPL/blob/d003cdcb3f48cb95c2b81b46be996df6a61eacfb/frontend/src/app/router.tsx) · [Pinned source](https://github.com/quocthai912/Whistle-EPL/blob/d003cdcb3f48cb95c2b81b46be996df6a61eacfb/docs/verification/phase-4/t013-t015-ui.md)

- **T015/AC2 — satisfied.** Keep whole validation independent of visible page and preserve edits across pages/season change; pass T014 and scoped browser inspection.
  Evidence: Complete validation is independent of visible allocation pages. Sparse edits survive pagination/filters, and season/version/link/Back/Forward transitions require explicit discard or remain blocked while uncertain. All 21 T014 cases and 8/8 actual Chrome/Edge viewport checks pass; browser HTTP responses are simulated, not real-backend E2E.
  [Pinned source](https://github.com/quocthai912/Whistle-EPL/blob/d003cdcb3f48cb95c2b81b46be996df6a61eacfb/frontend/src/features/scheduling/SchedulingWorkspace.tsx) · [Pinned source](https://github.com/quocthai912/Whistle-EPL/blob/d003cdcb3f48cb95c2b81b46be996df6a61eacfb/frontend/src/features/scheduling/ScheduleDraftEditor.tsx) · [Pinned source](https://github.com/quocthai912/Whistle-EPL/blob/d003cdcb3f48cb95c2b81b46be996df6a61eacfb/frontend/src/app/router.tsx) · [Pinned source](https://github.com/quocthai912/Whistle-EPL/blob/d003cdcb3f48cb95c2b81b46be996df6a61eacfb/docs/verification/phase-4/t013-t015-ui.md)

## Tracker synchronization

All three Issues were read back **CLOSED / COMPLETED**, with all **6/6 Acceptance Criteria checked**, `completed` present and `ready-for-agent` absent. Exactly one completion comment per Task/commit was verified. Full acceptance text, out-of-section body text, titles, other labels and assignees were preserved; no native dependency mutation was performed.

| Task | Issue | Criteria | Evidence comment |
|---|---|---|---|
| T013 | [#161](https://github.com/quocthai912/Whistle-EPL/issues/161) | 3/3 checked | [Verified comment](https://github.com/quocthai912/Whistle-EPL/issues/161#issuecomment-7353434582) |
| T014 | [#162](https://github.com/quocthai912/Whistle-EPL/issues/162) | 1/1 checked | [Verified comment](https://github.com/quocthai912/Whistle-EPL/issues/162#issuecomment-7353443672) |
| T015 | [#163](https://github.com/quocthai912/Whistle-EPL/issues/163) | 2/2 checked | [Verified comment](https://github.com/quocthai912/Whistle-EPL/issues/163#issuecomment-7353461591) |

The user confirmed the coordinated edit window with “Xác nhận, không ai khác sửa ba Issues” on 2026-12-03. The body path had no established enforced revision precondition, so that window protected the replacement. Each Issue had fresh live-ref/full-criteria checks before body/comment changes, completion labels and closure; each mutation was read back. Final independent read-back again resolved the live ref and verified all 23 blobs/16 tested identities and all three Issue states. No criterion drift or concurrent-edit conflict was detected.

## Scope and remaining gates

T001–T015 (15/40) are published; T016–T040 remain open. PHASE 4 stays IN_PROGRESS. Concrete layout approval is recorded in [the design audit](ui-design.md); it is not whole-Phase acceptance. Publication on this feature branch establishes neither merge, hosted CI nor deployment. This workflow does not commit/push. New synchronization edits remain local until separately committed/pushed.

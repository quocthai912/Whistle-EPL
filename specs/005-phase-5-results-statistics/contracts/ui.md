# PHASE 5 UI Responsibility and Interaction Contract

**Concrete design update, 2026-12-10:** The Team Leader separately approved the
[T002 seven-view proposal and state variants](../../../docs/verification/phase-5/ui-design.md#approval-record).
It is published at `01123f808db055dc09df7f5c73382eb337a9ef53`; the
[publication record](../../../docs/verification/phase-5/t001-t003-publication.md)
retains source verification. The behavioral contract below is unchanged; approval
of the proposal does not establish frontend implementation or browser acceptance.

**Status**: APPROVED behavioral contract under the Team Leader's Plan approval on 2026-12-10; see [approval evidence](../approval.md). This document does not approve a new layout, complete mockup or UI implementation. Apply [build-ui-ux](../../../.agents/skills/build-ui-ux/SKILL.md), audit affected component families and obtain the required concrete design approval before implementing a new or substantially rearranged surface.

Owners: [Specification](../spec.md), [Results](../../../context/use-cases/results.md), [UI conventions](../../../.agents/skills/build-ui-ux/references/component-map.md). [REST](rest.md) owns transport/DTOs and [execution](execution.md) owns command/transaction semantics. Presentation cannot grant authority or replace server validation.

## Routes, ownership and capability projection

Use a Results-owned family under `frontend/src/features/results`. Add a readable season chooser at `/workspace/seasons/results` and selected-season workspace at `/workspace/seasons/:seasonId/results`, consistent with the existing scheduling/regulation families. Saved Match/report/proposal identity may be encoded in subordinate routes or query state after the layout audit; refreshing a link must resolve the same permitted saved object, not silently select another version. Full public lookup/dashboard remains PHASE 6; full UC22 reports, playoff resolution and summary authoring remain PHASE 7.

Coordinate `frontend/src/app/router.tsx`, `features/auth/auth-routes.tsx` and the page union/navigation/rendering in `features/accounts/AdministrationLayout.tsx`. Preserve authentication bootstrap, forced password-change and no-access handling. Administrator status alone does not expose business commands.

The existing session role projection recognizes `RESULTS_OFFICER`, but `frontend/src/shared/http/session-view.ts` currently projects only `PREPARE_REGULATION_CHANGE` preparation capabilities. Extend the actual backend/session DTO and frontend capability allowlists coherently for already-approved delegated official-result correction preparation. Do not assume the new delegation hint is already available; do not create a new grant or treat a hint as final authority. Object responses must supply current permitted actions/decision exclusions, including all preparers/editors, seasonal closure, pending gates and source availability.

| Responsibility | Permitted actor/action boundary |
|---|---|
| Initial report, appearances/events and actual progression | Assigned Results Officer for the selected season; ordinary Save is distinct from explicit actual start/end recording |
| Initial official confirmation | Independent assigned Season Manager, excluding all report preparers/editors; exact complete submitted version only |
| Official correction preparation | Assigned Season Manager or currently valid D019 delegated Results Officer; never delegated approval |
| Official correction approval | Independent assigned Season Manager excluding all correction preparers/editors |
| Factual progression correction | Results Officer proposes with reason/evidence; independent assigned Manager decides before an Official Result |
| Schedule reconciliation | Explicit evidence/decision responsibility within independent UC18/UC19; Scheduling executes its protected effect; no direct historical schedule editor |
| Eligibility-impact review | Results Officer prepares the exact cause/source/report assessment; independent assigned Manager decides the approved dispositions |
| Statistics/history | Authorized read responsibility; no manual points/aggregate editor, generic Resolve toggle or public internal-evidence view |

## Workflow responsibilities without a fixed arrangement

| Surface | Required information and behavior |
|---|---|
| Match selection | Readable season/round/two-club identity, published schedule/current Match state and official/pending distinctions; server filters/counts/pagination, no draft fixture substituted for Match |
| Incomplete BM3 preparation | Retain valid partial input; show milestone-specific missing data. Appearances use kickoff registration, historical shirt and separately selected match position. Do not require an unsupported eleven-player count or substitutions. |
| Appearance/event editing | Identify each appearance/event independently. Select applicable catalog values; main/added minute retain `45+2` notation and order. Keep identical-looking legitimate events separate; show goal-derived versus entered final score. |
| Actual progression | Explicit recording action and actual start/end, including after-match recording of both. Show planned versus actual time and required discrepancy evidence separately. Save/submit/return/withdraw does not imply or undo actual play. |
| Referee/source basis | Referee full name, original-report reference and signature cross-check evidence/person/time before submission. No mandatory scanned attachment/digital-signature control. |
| Exact submitted review | Read-only saved report, contributors, validation/source basis and requested decision; identify the exact Match/version and relevant changes before confirmation. Return/reject reasons and withdrawal follow owning permissions. |
| Current Official Result and pending correction | Keep the still-effective official version/score/statistics distinct from the proposed successor, baseline, mandatory correction reason and before/after differences. Pending/rejected/returned/withdrawn correction is not a new official outcome. |
| Progression-correction proposal | Explain the falsely recorded fact and supported replacement, reason/evidence and reviewed basis. Draft alone does not block; submitted proposal blocks UC18/new report submission/reviewed-fact changes. Approval returns a pending initial report without changing its submitted content; a successor must be revalidated. |
| Discrepancy/reconciliation review | Show actual times, historical valid schedule basis, erroneous later current revision and decision/no-play evidence, reason and proposed release consequence. Unresolved validity/Postponed bypass remains blocked. Later corrections retain immutable reconciliation origin and review the current schedule. |
| Eligibility-impact cause and review | Identify corrected source and affected report/current assessment basis separately from review proposals. Explain verified no impact, UC19 required or unresolved/out of scope. Returned/rejected/withdrawn proposals do not clear the underlying hold. |
| Readiness feedback | Explain genuine unresolved causes independently of statistical freshness. PHASE 5 provides readiness facts; absent PHASE 7 capability is not an invented summary. Exact unchanged-basis hold removal cannot clear another hold or changed-source reconfirmation. |
| Statistics and history | Show current official source freshness, standings/individual contributions and readable before/after/reason/person/time/version history within current access. Historical report-club attribution survives transfers; regular-season totals exclude playoffs. |

## Reuse audit and integration seams

Reuse presentation primitives, not another feature's business forms or permission predicates.

| Concern | Actual existing owner to inspect/reuse |
|---|---|
| Theme, Vietnamese locale and fonts | `frontend/src/app/App.tsx`, `frontend/src/main.tsx`; existing Be Vietnam Pro/Ant Design/CSS Modules |
| Workspace/navigation/access state | `features/accounts/AdministrationLayout.tsx` and its CSS; current session capabilities |
| Lists/filtering/pagination | `AdminLists.tsx`, `use-admin-list.ts`, `use-search-term.ts`; use server totals and stable IDs across pages |
| Selects and bounded workflow dialogs | `AdminSelect.tsx`, `WorkspaceDialog.tsx`/CSS, `use-dialog-feedback.ts`; preserve keyboard focus, internal scroll and reachable actions |
| Dense saved-version comparison | `features/regulations/RegulationReview.tsx`, `use-regulation-review-content.ts`; `features/registrations/OfficialCorrectionsPanel.tsx`/CSS as presentation analogues |
| Dirty navigation and command recovery | `features/scheduling/SchedulingWorkspace.tsx`, `InitialScheduleReview.tsx`, `ScheduleChangeEditor.tsx`; inspect their current command proof and final CSS before extracting any shared piece |
| Date/time | `shared/DatePickers.tsx`, `shared/date-format.ts`, `shared/hcm-time.ts`; display operational instants in Asia/Ho_Chi_Minh, preserve supported seconds/milliseconds and invalid text |
| Transport/session | `shared/http/client.ts`, `session-store.ts`, `session-view.ts`, `use-session.ts`; synchronize CSRF/epoch and safe current-access behavior |
| Managed media/history labels | Existing `ClubLogo`, `PlayerPortrait`, audit field/action label owners and feature-specific history; preserve fallback and selective historical identity |

The current scheduling CSS has later overrides for tabs, inline actions, selection bars and mobile overflow; earlier declarations alone are not the audited design. Reusing an example does not impose its dimensions/columns on BM3. Shared changes require checking their actual callers.

## Validation, exact decisions and recovery

Treat current recorded Match facts, saved report content and unsaved candidates as separate values. Load every required name/source/version before enabling a decision; never substitute a UUID or guess off-page identity. Use Vietnamese required-field/rule guidance and distinguish errors, warnings, immutable content, unavailable actions and no-access.

Capture the reviewed object/version/revisions/source basis, current account/session epoch, normalized frozen payload and critical request key. Prevent duplicate in-flight decisions. A field/milestone error retains valid input. A 409 presents changed versus reviewed facts and requires explicit reload/review; it never retargets approval or silently overwrites. An uncertain write outcome freezes that intent and offers explicit same-intent reconciliation using permitted server proof; do not edit its payload, mint a replacement key or replay automatically. A successful receipt remains one decision after state/time advances, subject to current access. Session/account/authority loss clears internal data and prevents late responses from repopulating another session.

Successful decisions refresh the affected current report/official version, Match state/schedule context, projections, proposal state, readiness/history and permitted actions consistently. A failed refresh is displayed as a refresh problem, not permission to resubmit a committed business decision. Confirmation identifies exact content and affected objects; Cancel leaves saved data unchanged. Dirty navigation requires deliberate discard; unresolved in-flight/unknown outcomes cannot be discarded as though nothing happened.

## Accessibility, viewports and future evidence

Provide meaningful loading, empty, failed-read/retry, no-access, editable, invalid, pending/read-only, stale, busy, unknown-result and session-loss states where supported. Link labels and field errors, keep visible keyboard focus, use descriptive controls/text alternatives and avoid color-only status. Dynamic rows retain sibling values and stable identity. Long names/reasons/source evidence and every event/appearance row remain reachable with stable pagination or contained scrolling; a visible page is not the full submitted aggregate.

Verify actual Google Chrome and Microsoft Edge at 360×800, 768×1024 and 1366×768 for the specified operations. Desktop administration remains prioritized; dense tables may scroll within their container, while page-wide overflow/clipped commands are failures. Later visual inspection must include expanded feedback and lower dialog content, another device timezone, keyboard/dirty-navigation and conflict/unknown states. A mockup proves design approval only; API tests and bundled Chromium do not establish browser readiness. This planning document runs no browser or screenshot capture.

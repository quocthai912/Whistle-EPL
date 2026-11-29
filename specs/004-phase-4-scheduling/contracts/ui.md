# PHASE 4 UI Contract

**Status**: Proposed interaction design; new layouts require later explicit approval under [build-ui-ux](../../../.agents/skills/build-ui-ux/SKILL.md). No new screen/mockup is implemented or approved here.

## Routes and screen family

Retain the approved `/workspace/seasons/:seasonId/schedules` family and add `/workspace/seasons/schedules` chooser. Subordinate deep links may identify saved initial versions/change cases. Do not add the full public UC15 route family. Navigation derives current assigned Scheduling Officer/Season Manager or valid UC14 delegated scope; administrator status alone is insufficient.

One selected-season workspace has Current published schedule, Initial versions and Adjustment requests. Reuse readable season identity/picker and dirty-switch confirmation from `RegulationWorkspace.tsx`. A full-width dense editor has version navigation above the canvas; do not compress 380 fixtures into a narrow drawer. Domain components belong in `frontend/src/features/scheduling`, not imported regulation business forms.

## Current workflow behavior

| Surface | Content / actions / states |
|---|---|
| Initial Draft | Approved-club selection, generated round/home-away read-only structure, editable time/venue, registered-ground suggestion, save/validate/submit. Incomplete/conflicting allocations can save; submission cannot pass. |
| Regeneration | Confirmation states manual allocations will be cleared and predecessor retained. Reason required. Failure keeps old Draft; success switches to new exact successor. |
| Initial Pending/review | Exact saved full version, contributors, source basis, missing/conflict findings, outside-Season deviations; independent direct manager approve/return/reject, preparer withdraw where permitted. Read-only content. |
| Current schedule | Current approved allocation/status with round/club/date filters and stable pagination. Match selection enters UC14; no direct time/venue/status write. |
| Adjustment Draft/review | Complete selected same-season item set, current/proposed time/Stadium, reason, state/source drift. One ALLOCATE or POSTPONE family; whole-set review and decision. |
| Postponed | Text states new schedule undetermined; old time explicitly previous schedule. Approved return is ALLOCATE with future time/currently available venue. |
| Decision evidence | Approver's positive current no-play summary/reference for overdue affected Matches separate from immutable proposal. Explicit acknowledgement of out-of-Season deviations; no staff policy manual or technical digest exposed in normal copy. |
| History | Read-only exact before/after/reason/person/time/version context; accessible only within current read responsibility. Initial structure differs from current allocation history. |

## Reuse sources and presentation

- `frontend/src/features/accounts/AdministrationLayout.tsx`/CSS: workspace/navigation, no-access; update actual router in `frontend/src/app/router.tsx` and existing AuthRoute page allowlists. App.tsx owns theme, not the actual router definition.
- `AdminSelect`, `AdminLists`/`use-admin-list`, `WorkspaceDialog`/CSS and `use-dialog-feedback`: existing Vietnamese controls, list feedback, counts/pagination, bounded scrolling and pinned actions.
- `RegulationVersionsPage.tsx` and final CSS rules: full-canvas version navigation and exact review/conflict/unknown-operation state. `RegulationReview`/`use-regulation-review-content`: saved basis readiness. `OfficialCorrectionsPanel` CSS: before/after comparison presentation.
- Reuse `DateTimePicker`; explicitly convert wall-time strings using existing proven HCM conversion in `regulation-model.ts` and display convention in `season-model.ts`. Never interpret an offset-free input with device-local new Date. Preserve seconds/milliseconds supported by controls and label timezone.
- Use existing fonts/theme/CSS Modules and current managed logos/fallbacks. Provide Vietnamese schedule state labels rather than raw backend enum fallback. Names/business codes are ordinary labels; UUIDs remain technical identity.

## Validation and command state

Dedicated validation data contains whole counts, exact version/revision/basis and all bounded fixture groups. Show errors versus warnings separately, allow filtering/paging and navigation to affected row, retain selected item identity across pages. The visible page never determines schedule completeness. Unrelated inaccessible-season conflict details remain generic.

Capture object/version/revision/review content, account/session epoch and critical command key. While busy prevent duplicates. Validation failure preserves entered corrections; 409 displays changed current versus reviewed facts and requires explicit reload/review without retarget. Unknown outcome freezes payload/key and offers same-intent recovery; do not create a new key/edit frozen payload before resolution. Success refreshes current schedule, proposal/version state and history consistently. Existing authentication-only `use-auth-command` is not a replacement for the fuller regulation business-command recovery analogue.

Every surface includes meaningful Loading/Empty/Error/no-access, saved versus unsaved, read-only Pending/history and session-loss handling. Confirmation names affected changes/objects; cancel changes no saved data and unsaved edits may be discarded. Use labels/focus/keyboard errors/text alternatives/non-color-only state/readable contrast. Retain table-contained horizontal scroll and scoped TT-02 operations at 360x800, 768x1024, 1366x768; desktop administration stays prioritized.

## Design and verification gate

Before UI implementation audit affected TSX and final CSS plus shared callers, produce the new-family layout/mockup and obtain explicit approval. The contract above defines behavior/reuse, not approved arrangement. Test actual Chrome/Edge, different device timezone, dirty navigation/pages, 380-fixture feedback, independent/delegated review, stale/unknown results, no-play evidence and postponed historical time. Full public lookup remains PHASE 6.

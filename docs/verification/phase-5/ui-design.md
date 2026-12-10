# PHASE 5 results UI proposal — T002

Date: 2026-12-10 (Asia/Bangkok). Audited source/review baseline:
`fd7c77314771f925289b8b17c0308f98ab59e9ef`, initially clean on
`chore/phase-5-implementation-setup`.

**Layout approval: APPROVED by the Team Leader on 2026-12-10 (Asia/Bangkok).**
The concrete seven-view proposal and its documented state variants are approved. No Results frontend has been implemented.
The [approved behavioral contract](../../../specs/005-phase-5-results-statistics/contracts/ui.md)
does not approve this arrangement. Trace: T002 / Issue #212, FR-060, SC-008;
[specification](../../../specs/005-phase-5-results-statistics/spec.md),
[plan](../../../specs/005-phase-5-results-statistics/plan.md).

## Screen-family audit

Current TSX and applicable CSS, including final scheduling/registration overrides,
were inspected before preparing this proposal. Shared owners receive no changes in
T001–T003; their existing callers retain accepted presentation and behavior.

| Inspected owner | Finding and reuse decision | Affected family / later integration |
|---|---|---|
| `app/App.tsx`, `main.tsx` | Violet #552cb6, Be Vietnam Pro, Vietnamese Ant Design locale, 40px controls and 8px control radius; retain original logo colors. | All workspace pages; no new theme/dependency. |
| `app/router.tsx`, `features/accounts/AdministrationLayout.tsx` / final `Administration.module.css`, `shared/http/session-view.ts` | Existing Results Officer hint does not supply delegated correction preparation. Later extend backend/session allowlists, auth page union, navigation and rendering coherently. Administrator alone grants no result authority. | All protected routes; additive Results integration, no restyling. |
| `features/scheduling/SchedulingWorkspace.tsx` / `Scheduling.module.css` including final `.tabs`, `.inlineActions`, `.commandRow`, mobile overrides | Full-width canvas, scope first, tabs above dense content; preserve dirty-navigation and frozen unknown-write intent. Narrow side panels would compress BM3. | Results owns its state/CSS; never reuse scheduling business predicates/forms. |
| `features/accounts/AdminSelect.tsx`, `AdminLists.tsx` / shared CSS | Reuse localized labeled selection, server counts/pagination and list feedback. Page changes must preserve edits by stable appearance/event identity. | Shared lists remain unchanged; no client-only truncation or inferred total. |
| `features/accounts/WorkspaceDialog.tsx` / full CSS | Bounded 100dvh layout, 24px body padding, stable bilateral scrollbar gutters, pinned action rows and focusable feedback. | Use for concise reasons, explicit decisions and navigation guards; BM3 gets a full canvas. |
| `features/regulations/RegulationReview.tsx` / `RegulationVersionsPage.module.css`, `features/registrations/OfficialCorrectionsPanel.tsx` / final CSS | Saved read-only basis and 3-column before/after comparison; long evidence spans full width, short paired fields stack on narrow viewports. | Reuse presentation vocabulary, not another domain's permissions. |
| `shared/DatePickers.tsx`, `date-format.ts`, `hcm-time.ts` | Existing date picker preserves invalid text; operational time is Asia/Ho_Chi_Minh. Show DD/MM/YYYY HH:mm with supported precision. | Planned and actual times stay distinct; no device-local parsing. |
| `shared/http/client.ts`, session owners; scheduling recovery analogue | Exact identity, reviewed basis, command intent and session epoch must survive recovery. Clear protected state on access loss. | Later implementation uses actual owners and server permitted actions. |

Common risks: compressing dynamic tables, losing off-page events, confusing Draft
with actual play/official outcome, hiding still-current official scores during a
correction, and using presentation order as sporting rank. Results-owned views
address these together; no unrelated redesign is proposed.

## Concrete proposal and approval scope

Reviewable static [mockup](ui-design.html) has seven selectable illustrations:
match list, BM3 editor, initial independent review, official correction comparison,
progression correction, eligibility-impact review, and statistics/history. It is
an illustration with synthetic data and disabled business controls, not the app.
The local PNG contact sheet and responsive captures are linked in the chat.

1. **Scope/list:** existing shell and **Kết quả thi đấu** heading, readable season
   chooser, season open/closed badge. Routes `/workspace/seasons/results` and
   `/workspace/seasons/:seasonId/results`. Server round/club/state filters and
   independent official/pending columns; no schedule Draft as a Match.
2. **Selected Match:** full-width header with round, both clubs, planned schedule,
   actual state and current official score. Saved deep link uses
   `?match=<id>&version=<id>&view=<view>`; reload resolves that exact permitted
   object or explicit unavailable state. IDs stay out of ordinary labels.
3. **BM3 editor:** horizontal saved-version strip, then tabs **Biên bản**,
   **Diễn biến**, **Lịch sử**. Reading order: current actual facts and explicit
   recording action; candidate actual-time/source discrepancy evidence; historical
   appearances; identified goal/card events; entered versus goal-derived score;
   referee/original-reference/signature-check basis. Save remains separate from
   recording play and submitting. Two responsive field columns, full-width tables
   and evidence. Report goalkeeper is selected match position, not master position;
   no eleven-player/substitution rule. No required scan/digital signature.
4. **Independent review:** same saved read-only canvas with contributors, exact
   version, validation/catalog/registration/schedule basis and separate evidence
   blocks. When triggered, reconciliation shows valid historical schedule,
   erroneous later revision, actual facts, no-play evidence and release consequence.
   The final bounded confirmation names exact content and effect; Return requires
   a reason. Incomplete loading blocks decisions.
5. **Official correction:** current official score remains visible above a
   **Nội dung / Đang chính thức / Đề xuất** comparison. Mandatory correction
   reason and changed kickoff basis precede independent decision. Valid delegated
   preparation never reveals approval. No optimistic replacement of official facts.
6. **Progression correction:** false fact, reviewed current basis, proposed reversal,
   required reason/evidence and pending-report consequence. Draft does not block;
   pending blocks the stated operations. Approval returns a pending initial report
   with unchanged content; no generic override or allocation release control.
7. **Eligibility-impact review:** corrected source/cause and current report/assessment
   basis appear separately. Explicit dispositions: verified no impact, UC19 required,
   unresolved/out of scope. Independent review excludes every contributor. Show
   remaining readiness holds; a returned/rejected/withdrawn proposal does not clear
   its cause. No invented PHASE 7 summary authoring/resolution command.
8. **Local statistics/history:** read-only current official source and freshness,
   shared ranks, historical club contributions, tied positive awards and safe
   before/after/person/time/reason/version history. Full standings/awards remain
   reachable through contained scrolling/pagination. No manual points editor,
   public dashboard, playoff editor or report export.

## Actors, states and commands

| Surface / source | Eligible actors | Primary command / exclusions |
|---|---|---|
| Initial report and actual progression; FR-001–022 | Assigned Results Officer | Save Draft, explicit record start/end, then submit exact saved version; Postponed/Closed/pending gates apply. |
| Initial confirmation; FR-023–027 | Independent assigned Season Manager | Confirm exact pending version; exclude every actual/inherited editor. |
| UC19; FR-028–035 | Manager or valid delegated Results Officer prepares; independent Manager approves | Prepare or approve by current object capability; original official remains effective pending. |
| Progression correction; FR-045–048 | Officer prepares; independent Manager decides | Submit/approve supported factual reversal before official result only. |
| Reconciliation; FR-049–052 | Independent UC18/UC19 reviewer | Explicit evidence-backed consequence within result decision; Scheduling owns release. |
| Impact review/readiness; FR-053–059 | Officer prepares; independent Manager decides | Submit/review exact assessment; no direct resolve toggle. |
| Internal statistics/history; FR-036–044/061 | Current responsibility-based readers | Read only, preserving source freshness and seasonal isolation. |

Every surface has loading, empty, failed-read/retry, no-access and unavailable-source
states. Editors additionally cover partial Draft, validation errors retaining input,
busy, stale basis, unknown write outcome, session loss, closed season and historical
read-only. On stale basis, preserve candidate input and require explicit reload and
review; never silently rebase a decision. Unknown outcome freezes exact intent and
offers explicit same-intent reconciliation, with no fresh key or automatic replay.
Dirty navigation offers keep editing/discard; unknown/busy navigation cannot discard
an unresolved command. Committed action + failed refresh is a refresh problem.

## Responsive and later implementation evidence

Approval covers the seven illustrated arrangements plus the above state variants,
shared-control reuse and route/deep-link choice. At 1366×768 use the complete canvas;
at 768×1024 stack short facts as needed; at 360×800 stack fields/actions, retain
table-local scrolling and keep primary controls reachable. No page-wide overflow.
Labels/errors, keyboard focus, text status and meaningful media alternatives are
mandatory. A lengthy submitted aggregate remains fully reachable, not just its
first visible page. No capture contains credentials or real personnel.

Static mockup inspection is design evidence only. Actual Chrome/Edge execution at
all three viewports, real backend commands, keyboard/focus/dirty navigation, another
device timezone, expanded feedback/lower dialogs and conflict/unknown states belong
to the later story tasks. No application UI or browser acceptance is claimed here.

## Approval record

The Team Leader explicitly replied in this chat on 2026-12-10 (Asia/Bangkok):

> Duyệt bố cục T002 như đề xuất

This approves the seven illustrated arrangements, documented state variants and
reuse/route choices above. T002 is complete and its approved proposal is published at
`01123f808db055dc09df7f5c73382eb337a9ef53`; see [publication evidence](t001-t003-publication.md).
This synchronization note remains local. This is design approval only;
it is not frontend implementation, publication, workflow verification or PHASE
acceptance. Existing PHASE checklist markers and operational gates are preserved.

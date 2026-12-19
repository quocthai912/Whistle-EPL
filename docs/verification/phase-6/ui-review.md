# T002 · Public lookup design review

**Approved 2026-12-19 (+07)**. User response in the implementation session to the 12 paired desktop/mobile [mockups](mockups.html), season bar, two-column desktop overview, single-column mobile flow, separate detail pages and preserved administration UI: “Duyệt bố cục T002”. These are static design examples with abbreviated rows and illustrative values. They document layout only. No application UI, rendered-state verification or acceptance is claimed.

## Audit at f5706c13 before rendering

Paths below are relative to frontend/src. [UI contract](../../../specs/006-phase-6-competition-lookup/contracts/ui.md) and [specification](../../../specs/006-phase-6-competition-lookup/spec.md) own actions and fields. Guest and signed-in readers see the same public data.

| Boards and routes under /seasons/:seasonId | Reading order and primary action | Reuse and risks |
|---|---|---|
| 1, 11 · / and season root (FR-011–019, 065–073) | Choose season, overview and partition, up to five upcoming and recent rows each, standings and leaders, profiles, News capability. Open full list. | app/router.tsx currently has a placeholder. Use app/App.tsx theme, main.tsx Be Vietnam Pro, accounts/AdminSelect.tsx and paged discovery with explicit off-page label. Invalid selection never silently defaults. |
| 2–4 · schedule, matches, matches/:matchId (FR-021–032) | Round, either club, inclusive start and exclusive end via shared/DatePickers.tsx, apply then open published match. Separate previous slot, actual result and unknown score. | Keep scheduling/SchedulingWorkspace.tsx and results/ResultsWorkspace.tsx commands private. No report drawer. |
| 5–8 · clubs, players and their ID routes (FR-033–054, D121) | Search then open seasonal detail. Count opens unfiltered club roster. Distinguish representative, matched alias, each interval and club contribution. Only U21 category. | clubs/ClubsPage.tsx and players/PlayersPage.tsx use ClubLogo.tsx and PlayerPortrait.tsx. Retain exact protected URL, epoch/blob disposal, fallback and meaningful alt. Validate public season/object/media path separately. Preserve upload/remove actions only internally. |
| 9–10 · standings, statistics (FR-055–064, 069) | Scan shared ranks, goals and clean sheets then open all tied rows. Label omitted ties. | results/OfficialStatisticsPanel.tsx and Results.module.css tableScroll/statisticsTable rules and 760px treatment. Avoid protected selectors or stats-only profile links. |
| 12 · all routes (FR-073–081) | Inline loading, Empty, retry, unavailable, insufficient basis, missing target and changed population are independent examples. | accounts/AdminLists.tsx feedback and Pagination presentation only. use-admin-list.ts can retain invalid rows. Clear 404, restart once per 409 with filters, suppress obsolete responses and label valid previous data. |

## Shared effects and verification handoff

AdministrationLayout.tsx uses capability navigation. Preserve auth/auth-routes.tsx, login/change-password, internal accounts, grants, delegations, audit, seasons, regulations, master lists, registrations, scheduling and results. No shared edit proposed. Public GET must work despite bootstrap failure. shared/http/session-context.tsx keys children by epoch. Recheck private clearing and page restart without a token after remount. Keep protected image and pagination regressions.

Administration.module.css includes later 760/400px breakpoints, fixed tables, final row/button rules and 600px controls. Keep the public shell independent of the sidebar and last-column action styling. Preserve ClubsPage.module.css mark sizing and PlayersPage.module.css narrow behavior. At 1366×768 use 6% gutters, full-width scope and paired sections. At 768×1024 collapse crowded controls and use a single column where necessary. At 360×800 use 16px gutters, menu, visible season control and stacked content. Keep table overflow inside its own region with filters and pagination outside. Verify keyboard order, focus, labels, Vietnamese DD/MM/YYYY, long names, fallback media and every board 12 state in Chrome and Edge at all three sizes during implementation.

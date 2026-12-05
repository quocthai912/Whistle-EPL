# Schedule adjustment UI review remediation

Date: 2026-12-06 (Asia/Bangkok). Review base:
`f8b778b76f51fb5c76c82864aba6d1422e5959cb`. This is a local follow-up to the
published T025–T026 milestone, not a replacement for its historical test pins,
publication or Issue closure. No commit/push, PR comment or Issue mutation is
performed by this remediation.

The earlier frontend-only pass addressed eight of ten findings and deferred the
two save-recovery findings pending backend coordination. On 2026-12-06, the user
requested resolving the two remaining Major save-recovery findings alongside two
additional Minor published-schedule filter findings raised in PR review. Both
backend and frontend seams are now remediated locally. Existing layout approval
is reused; no new layout is introduced.

## Findings and disposition

| # | Supplied finding | Disposition |
| --- | --- | --- |
| 1 | Preserve validation findings when basis changes | Fixed: response completeness checks proposal identity/revision and exact fixture coverage independently of basis freshness. Complete stale findings are retained; review enters explicit conflict/adoption flow and decisions remain blocked. |
| 2 | Uncertain save never reaches server, leaving editor locked | Fixed: backend create/draft/successor endpoints support optional UUID v4 `Idempotency-Key` receipts (`SCHEDULE_CHANGE_CREATED`, `SCHEDULE_CHANGE_EDITED`, `SCHEDULE_CHANGE_COPIED`). The editor sends a frozen command key, offers same-key retry (`Xác minh lại kết quả`) alongside read-only reconciliation (`Đối chiếu bản đã gửi`), updates recovery copy to align with the policy, and exits unknown cleanly on replay, first commit, or definitive pre-write 400/409 rejection without creating duplicates. |
| 3 | Reconcile committed revision rather than latest edited content | Fixed: backend audit events for `SCHEDULE_CHANGE_CREATED`, `SCHEDULE_CHANGE_EDITED`, and `SCHEDULE_CHANGE_COPIED` retain canonical `contentDigest` for the committed revision. Reconciliation verifies the frozen payload against the committed revision's audit evidence without repeating the write; when later edits exist, the editor exits unknown, unlocks cancel/navigation, and displays a separate comparison before explicit current-draft adoption. |
| 4 | Definitive approval rejection after unknown outcome remains locked | Fixed: same-key non-unknown `409 BASIS_CHANGED` and `400 INVALID_INPUT`/`VALIDATION_FAILED` leave unknown mode, clear frozen intent and require fresh comparison/review. `STATE_CONFLICT`, other conflicts and unresolved outcomes retain the frozen intent and lock. |
| 5 | Validation pagination submits decision form | Fixed in shared Pagination: both buttons explicitly use `type="button"`; explicit confirmation remains the submit action. |
| 6 | Selecting active case clears detail permanently | Fixed: active-case click is a no-op; selecting a different case still clears/reloads detail. |
| 7 | New proposal survives confirmed tab discard | Fixed: confirmed tab changes remount the adjustment workspace, disposing creation/copy/editor state; cancellation preserves input and guard. |
| 8 | Revalidation on later page hides smaller result | Fixed: rendered page is clamped to the current available findings before slicing/pagination. |
| 9 | Active tab clears guard without disposing edited Draft | Fixed: active tabs are ignored. Real tab changes reset the discarded editor; later edits restore navigation protection. Child case/version navigation retains its own callback/state ownership. |
| 10 | Ordinary successor fixture edits predecessor in place | Fixed: every successor creates version 3 with a distinct ID, revision reset, exact predecessor link and updated current pointers/validation/history IDs. The predecessor remains available read-only. |
| 11 | Active date filter disappears when DateOnlyPicker remounts on tab return | Fixed: `ScheduleChangesPage` passes `initialDate={parseDisplayDate(date) \|\| null}` to `DateOnlyPicker` so the visible date matches the retained active filter after switching tabs and returning. |
| 12 | Published schedule club filter renders `undefined` in option labels | Fixed: `PublishedClub` matches the backend `{ id, name, abbreviation }` shape (removing `code`), the club filter uses `c.name`, and the test fixture matches the real backend response shape. |

## Save-recovery resolution

- **Idempotent save commands:** `ScheduleChangesService` create, draft edit and
  successor creation now support an optional `Idempotency-Key` header via
  `CommandReceiptService` (24-hour exact-intent replay, `409 IDEMPOTENCY_KEY_REUSED`
  on changed payload, `400 INVALID_INPUT` on invalid key, backward-compatible when
  omitted). `ScheduleChangeEditor` generates one key per frozen save intent so
  `Xác minh lại kết quả` can complete a save that never reached the server or
  replay a lost commit without risking duplicate cases or versions.
- **Committed-revision proof:** `SCHEDULE_CHANGE_CREATED`, `SCHEDULE_CHANGE_EDITED`
  and `SCHEDULE_CHANGE_COPIED` audit summaries retain canonical `contentDigest`
  (`savedContentDigest` over normalized action, reason, supporting basis and
  match-sorted items). `reconcileSave` verifies the frozen save against its exact
  committed revision in history without repeating the write; if later edits exist
  (detected via history or post-replay refresh), the editor clears `unknown`,
  unlocks cancel/navigation, and renders `ScheduleChangeComparison` against the
  committed save before explicit adoption of the current draft.

T027–T040 and PHASE 4 acceptance/operational gates remain separate and unchanged.

## Verification

Each fix was driven by a failing public-route or contract regression, followed by
its focused passing check. The T025–T026 frontend suite now contains **48/48
passing Scheduling cases** (adding `savedContentDigest` parity, same-key recovery
for saves that never reached the server, 409 unlock on same-key retry,
committed-revision reconciliation after later edits via both read-only history
and same-key replay, cross-tab `commandKey` proof for create reconciliation,
stale-detail protection behind verified history, review-panel lock while
`laterEdits` is pending, serialized reload protection, version-1 create fixture
alignment, date filter remount restoration, and published club option labeling).
All **22/22 other frontend unit suites (172/172 cases across PHASE 1–4)** passed
with zero regressions.

Backend verification: **15/15 unit suites (129/129 tests) passed**, plus the
targeted real PostgreSQL integration test (`replays idempotent create/edit/successor
saves without duplication and retains committed-revision contentDigest in history`,
including `after.commandKey`) in
`backend/tests/integration/phase-4-adjustments.spec.ts` **passed (1/1)**.
Playwright E2E `tests/e2e/phase-4-environment.spec.ts` **passed (2/2, installed
Chrome and Edge)** after migrating the isolated `whistle_test_browser_phase4`
database, and native Chrome/Edge Playwright checks against the built
`frontend/dist` verified all 6 review-fix flows with 0 page errors.
Workspace `pnpm lint`, `pnpm typecheck`, `pnpm build` (including `verify:client`),
and `pnpm format:check` all PASS. Existing JSDOM pseudo-style diagnostics and the
Vite chunk-size warning remain non-fatal. Historical frontend-only evidence
remains in [the prior remediation manifest](adjustment-ui-review-remediation.json).
No commit/push, hosted CI, or Phase acceptance is claimed.

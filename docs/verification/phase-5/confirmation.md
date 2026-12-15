# T027–T028 — US2 Official Confirmation Races, Fault Probes, and Real Browser Verification

Baseline commit: `24da52c0d8f49d4515205eb2810f38ed519af910`; merged into live `refs/heads/development` at [`7c3110a50255d79040dcc0cfa8b50e506541ff33`](https://github.com/quocthai912/Whistle-EPL/commit/7c3110a50255d79040dcc0cfa8b50e506541ff33) (PR #294, implementation commits `e347047`, `1a6ac39`, `ef45622`).
Scope: US2 official confirmation concurrency/fault verification (**T027**, [#237](https://github.com/quocthai912/Whistle-EPL/issues/237)) and real browser confirmation/return/successor/lost-response recovery flow (**T028**, [#238](https://github.com/quocthai912/Whistle-EPL/issues/238)). See [t027-t033-publication.md](t027-t033-publication.md) for the verified Issue closure record; PHASE 5 remains `IN_PROGRESS` with no Phase acceptance claimed.

## Executed evidence

- **Pinned toolchain**: Node `v24.14.0` / pnpm `10.33.2` (`.verification/tools/activate.ps1`). No lockfile or manifest relaxation.
- **Real browsers**: Google Chrome `158.0.8127.108` and Microsoft Edge `159.0.4402.55` against freshly built `backend/dist` + `frontend/dist` served behind local HTTPS (`https://localhost:9448`) on isolated PostgreSQL database `whistle_test_browser_phase5_t027` (`.verification/t027-t033/run-browser.ps1`).
- **Playwright E2E (`tests/e2e/phase-5-results.spec.ts`)**: **4/4 PASS** (Chrome US1 + US2, Edge US1 + US2, 2.2 m on final merged tree, exit `0`; per-viewport trial clicks, pre-confirm `firstOfficial: null`, and exact `submittedV2Id` pointer/freeze match verified).
  - **US2 scenario verified in both Chrome and Edge**:
    1. Results Officer authenticates, prepares a 2–0 ended Match report (1 ordinary goal by Home player + 1 own goal by Away player crediting Home), validates completely, and submits Version 1.
    2. Match list displays `Chưa chính thức` alongside `Chờ xác nhận`, and independent PostgreSQL reader confirms zero official pointer, zero `SeasonResultFreeze`, `statistics_revision = 0`, and zero club/player projections before confirmation.
    3. Independent Season Manager authenticates, reviews Version 1, and returns it with a mandatory Vietnamese reason.
    4. Results Officer creates successor Version 2, updates the original-report reference, saves, validates, and submits Version 2.
    5. Independent Season Manager opens the review dialog for Version 2 across **1366×768**, **768×1024**, and **360×800** (device timezone `America/New_York`, operational display in `Asia/Ho_Chi_Minh`) with zero page overflow and visually inspected screenshots under `.verification/t027-t033/captures/us2-confirm-{chrome,edge}-{1366,768,360}.png`.
    6. The first confirmation HTTP `200` response is aborted at the network boundary to simulate response loss; the UI freezes the exact decision intent and explicitly reconciles via `Xác minh cùng quyết định` using the identical `Idempotency-Key` and payload without duplicating effects.
    7. Match list updates to official `2 – 0` with `Không có` pending report.
- **Manual-oracle PostgreSQL comparison after real confirmation**:
  - `match.official_report_version_id === version2Id`, `season.statistics_revision === '1'`, exactly 1 `SeasonResultFreeze` pointing to `version2Id`.
  - Home club: `played = 1, wins = 1, draws = 0, losses = 0, goals_for = 2, goals_against = 0, goal_difference = 2, points = '3', source_revision = '1'`.
  - Away club: `played = 1, wins = 0, draws = 0, losses = 1, goals_for = 0, goals_against = 2, goal_difference = -2, points = '0', source_revision = '1'`.
  - Home scorer/GK: `goals = 1, clean_sheets = 1, source_revision = '1'` (own goal credited to Home club without adding to personal goals).
  - Away own-goal scorer/GK: `goals = 0, clean_sheets = 0, source_revision = '1'`.
- **PostgreSQL integration & concurrency verification (T027)**:
  - `backend/tests/integration/phase-5-confirmation.spec.ts` (**14/14 PASS**): includes replay-after-role-revocation denial and 7 PostgreSQL trigger fault probes (`season_result_freeze`, `match` official pointer, `club_season_stats`, `player_season_stats`, `command_receipt` insert + `BEFORE UPDATE COMPLETED`, `season_summary_case` source-change) asserting HTTP `500` with safe redacted errors, full independent-reader rollback equality, and clean same-key retry.
  - `backend/tests/integration/phase-5-races.spec.ts` (**7/7 PASS**): competing Managers on same Match (`[200, 409]`), same-account same-intent concurrent confirmation (`[200, 200]` identical receipt), two distinct Matches serialized cleanly (`statistics_revision = '2'`), concurrent Season-lock race with due waiting regulation activation + freeze, Season closure during Season-lock wait (`409`), account lock + session revocation during security-lock wait (`401`/`403`), and FR-059 UC14 target-Match official boundary.

## Retained limits

- Fresh isolated upstream registration/scheduling fixtures establish prerequisites for the browser scenario; they do not certify prior UC workflows.
- T034 (US3 browser E2E) and T035–T069 (US4–US7, UC22/PHASE 7 `seasonClosingReadiness`) remain out of scope for this record.
- PHASE 1–4 acceptance and all PHASE 5 acceptance checkboxes remain unchanged.

# PHASE 4 T031 — Scoped Schedule History, Public Projection and Cross-Season Conflict Privacy

Date: 2026-12-06 (Asia/Bangkok). Review baseline: `1cc6f4f93dbc14bd508be34387950ff35f1a9779` (`Merge pull request #201 from quocthai912/feat/phase-4-match-postponement-ui`); published branch/commit: `refs/heads/feat/phase-4-schedule-history` at [`d1bff25`](https://github.com/quocthai912/Whistle-EPL/commit/d1bff25f98e539bf5d609c36105feea79fff68a9) (all 11/11 published blobs and SHA-256 checksums match the live tree). Status: implemented, reviewed, converged, verified, and published for **T031**; Issue `#179` was freshly read back `CLOSED`/`COMPLETED` with `1/1` criterion checked, `completed` label, no `ready-for-agent`, and one pinned evidence comment ([publication and per-criterion evidence](t031-publication.md)). Documentation synchronization edits remain local until separately committed/pushed; hosted CI, PR merge, remaining tasks (`T032–T040`), and final PHASE 4 acceptance remain separate gates.

## Scope and confirmed seams

Before writing any tests, the user confirmed the three TDD seams and fixed review baseline (`1cc6f4f93dbc14bd508be34387950ff35f1a9779`):

- **Seam 1 (Real HTTP + PostgreSQL integration)**: `backend/tests/integration/phase-4-history-projection.spec.ts` driving real NestJS HTTP endpoints (`/seasons/:seasonId/schedule`, `/seasons/:seasonId/schedule-references`, `/schedule-versions/:id`, `/schedule-versions/:id/items`, `/schedule-versions/:id/history`, `/schedule-versions/:id/validate`, `/schedule-adjustment-requests/:id`, `/schedule-adjustment-requests/:id/history`, `/schedule-adjustment-requests/:id/validate`, `/audit-logs`) plus direct `readPublicSeasonSchedule` against isolated PostgreSQL `17.11` (`whistle-phase4-tests`, `127.0.0.1:55444`).
- **Seam 2 (Projection & audit-policy unit seam)**: `backend/tests/unit/phase-4-public-projection.spec.ts` and `backend/tests/unit/audit-payload.spec.ts`.
- **Seam 3 (Audit label UI seam)**: `frontend/tests/audit-page.spec.tsx` verifying `AuditPage.tsx` Vietnamese labels and Vietnam-time (`UTC+7`) formatting for scheduling audit fields and states.

Checklist status: `specs/004-phase-4-scheduling/checklists/requirements.md` passed **16/16**; `.specify/extensions.yml` is absent.

## Implementation and traceability

| Requirement / task | Implemented owner & observable behavior |
| --- | --- |
| T031; FR-028, FR-029 | Hardened `backend/src/scheduling/schedule-projection.ts` (`readOfficialSnapshotDescriptors`, `readApprovedVersionDescriptors`, `projectPublicMatch`, `readPublicSeasonSchedule`) with shared strict allowlist parsers, fail-closed checks on missing/malformed descriptors or incomplete `ALLOCATED` rows, and soft-deleted logo exclusion (`contentDeletedAt != null`). Wired shared frozen-snapshot projection into `SchedulesService.published()`, `SchedulesService.detail()`, `SchedulesService.items()`, `SchedulesService.history()`, and `ScheduleChangesService.project()` so approved initial versions and approved UC14 revisions never substitute live mutable Club/Stadium master names after approval, while current managed Club logos reflect current media state/fallback and D100 BM1 corrections never relocate approved Matches. |
| T031; FR-033 | Tightened `backend/src/audit/audit-payload.policy.ts` to require valid UUID `seasonId` for `ScheduleVersion` and `ScheduleChangeCase`, plus `requiredAfterFields`, `reasonRequired`, `beforeRequired`, and exact transition/reference validation for all 20 `SCHEDULE_*` actions while keeping private evidence, BM1 contacts, and personnel metadata outside allowlists. Verified D094 `/api/v1/audit-logs` redaction (System Administrator receives traceability metadata with `reason: null`, `before: null`, `after: null`, `objectName: null`; private search returns `0`; business `objectKind` filters reject with `400`) and `404`/`401` denial on object history for unauthorized/admin-only/wrong-season/anonymous readers. |
| T031; FR-035 | Completed Vietnamese scheduling field/state labels (`scheduledAt`, `stadiumId`, `totalFixtures`, `successorVersionId`, `DRAFT: 'Bản nháp'`, `PENDING: 'Chờ duyệt'`) and `UTC+7` formatting for `scheduledAt` in `frontend/src/features/audit/AuditPage.tsx` alongside existing 20 action labels and object kinds in `frontend/src/features/audit/audit-filters.ts`. Verified generic private cross-season conflicts (omitting `relatedItemIds` and `conflicts` for inaccessible seasons) versus detailed historical-label conflicts for authorized dual-season readers across both initial and UC14 validation, plus conflict clearing after approved postponement release. |

## Environment and TDD progression

- Windows 11 checkout; Node `24.14.0`, pnpm `10.33.2`, Prisma `7.10.1`, PostgreSQL `17.11` in isolated container `whistle-phase4-tests` (`127.0.0.1:55444`).
- Vertical TDD progression (Red → Green):
  - **Slice 1 (`phase-4-public-projection.spec.ts`)**: Failed Red on missing `readOfficialSnapshotDescriptors` and `contentDeletedAt` handling → Green (**4/4 PASS**) after hardening `schedule-projection.ts`.
  - **Slice 2 (`audit-payload.spec.ts`)**: Failed Red because `ScheduleVersion`/`ScheduleChangeCase` did not enforce required `seasonId` or `SCHEDULE_*` transition/reason invariants → Green (**7/7 PASS**) after updating `audit-payload.policy.ts`.
  - **Slice 3 (`audit-page.spec.tsx`)**: Failed Red exposing raw `scheduledAt`, ISO timestamp, `totalFixtures`, `stadiumId`, `successorVersionId`, and `Nháp`/`Chờ xử lý` → Green (**3/3 PASS**) after updating `AuditPage.tsx`.
  - **Slice 4 (`phase-4-history-projection.spec.ts`)**: Failed Red catching mutable live Club/Stadium names in `SchedulesService.history()` after master renames → Green (**3/3 PASS**) after wiring frozen `officialSnapshot` descriptors into `schedules.service.ts` and `schedule-changes.service.ts`.

## Verification results

| Check | Scope / command | Result |
| --- | --- | --- |
| Final T031 + Audit PostgreSQL integration | `tests/integration/phase-4-history-projection.spec.ts`, `audit-access.spec.ts`, `audit-changes.spec.ts` (post-review final tree) | **3/3 suites, 8/8 tests PASS** (`71.06 s`) |
| Impacted PHASE 4 PostgreSQL regression | `phase-4-drafts.spec.ts`, `phase-4-initial-approval.spec.ts`, `phase-4-postponement.spec.ts`, `phase-4-adjustments.spec.ts` (27/29 under parallel build load + 2/2 isolated rerun PASS) | **PASS** (all cases passed) |
| Full backend unit suite | `pnpm --filter @whistle-epl/backend run test:unit` (post-review final tree) | **16/16 suites, 134/134 tests PASS** (`23.31 s`) |
| Frontend audit unit suites | `vitest run --root frontend tests/audit-page.spec.tsx tests/audit-query.spec.tsx` (post-review final tree) | **2/2 files, 10/10 tests PASS** (`19.83 s`) |
| Formatter & lint | `pnpm format:check`, `pnpm lint` (post-review final tree) | **PASS** (exit 0) |
| Typecheck & production build | `pnpm typecheck`, `pnpm build` (includes `verify:client`, post-review final tree) | **PASS** (exit 0) |

## Two-axis code review & remediation

Independent parallel Standards and Spec sub-agents reviewed the working tree against `1cc6f4f93dbc14bd508be34387950ff35f1a9779`:

- **Standards**: **0 documented-standard violations**; 4 judgement-call code smells (duplicated schedule lifecycle/outside-season audit validation in `audit-payload.policy.ts`, duplicated record/descriptor checks in `schedule-projection.ts`, `total: 2` mock typo in `audit-page.spec.tsx`, repeated rename/approve boilerplate in `phase-4-history-projection.spec.ts`). All 4 were refactored cleanly; post-refactor integration testing caught and fixed `expectedAfter` for `SCHEDULE_SUBMITTED`/`SCHEDULE_CHANGE_SUBMITTED` (`'PENDING'`), covered by new unit assertions in `audit-payload.spec.ts`.
- **Spec**: **0 scope-creep additions, 0 wrong implementations, 2 partial FR-028 findings**:
  1. `SchedulesService.detail()` (`participationBasis`) and `items()` (`allocation()`) still returned live mutable Club/Stadium names for an already-`APPROVED` `ScheduleVersion`.
  2. `ScheduleChangesService.project()` still returned live mutable `proposedStadium` for an already-`APPROVED` UC14 version.
  Both were remediated using frozen `officialSnapshot` / `resultingRevisions[0].officialSnapshot` descriptors and verified with explicit post-rename assertions in `phase-4-history-projection.spec.ts`.

## Scoped convergence & final file checksums

Scoped convergence against `spec.md` (FR-028/029/033/035, US5 AC1), `data-model.md`, `contracts/rest.md`, `contracts/execution.md`, `tasks.md` (`T031`), and Constitution I–V found **0 missing / 0 partial / 0 contradicting / 0 unrequested gaps** within T031. `T032–T040` remain open planned tasks; no duplicate Convergence phase was appended to `tasks.md`.

| File | SHA-256 |
| --- | --- |
| `backend/src/scheduling/schedule-projection.ts` | `af596670ddfc50c7b4a87e33947ff8f4b504e8ee464eb7fe85a91e03cb276add` |
| `backend/src/scheduling/schedules.service.ts` | `978636cdce33457f540dad3baf3c8e65e83e3a7fbdc38750e2ddc6d24a11c8aa` |
| `backend/src/scheduling/schedule-changes.service.ts` | `62222187dab2a6f7988146ebe9dd04460d1342148c0a41cdb326493437a66aa8` |
| `backend/src/audit/audit-payload.policy.ts` | `1c4fe92c504fa9208b7a6af20cb9549fd9b17a57df2b403f11e7834e514d21a6` |
| `frontend/src/features/audit/AuditPage.tsx` | `8f1354f99917f7c44e1f0dd15ab0cb4bbefc2c5f09a8e71dc6265f103b345a3f` |
| `backend/tests/unit/phase-4-public-projection.spec.ts` | `d144679dec6f24f2f20ece6cc8452e2f2740ad2e1144a31140bfdbc62014e123` |
| `backend/tests/unit/audit-payload.spec.ts` | `97cd11ae9f08e092501f933b8520ce0fcca961e023cc9e23af2064cc3f5cbcda` |
| `frontend/tests/audit-page.spec.tsx` | `994521f808251be0c426fccac6274e3ba770b1d2c06c4ea9e55729275542cfbc` |
| `backend/tests/integration/phase-4-history-projection.spec.ts` | `2438979261e10feceb3659abb2f8f798ca27db4023d7ffeb0bf019958dc89d41` |
| `specs/004-phase-4-scheduling/tasks.md` | `0b4175bd7ea8d1431cf2454683239919491eae74278d843ab24f97b33cbe340a` |

PHASE 4 remains `IN_PROGRESS`; no Phase acceptance checkbox is advanced.

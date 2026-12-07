# PHASE 4 T037 — Scheduling Scale Fixture, HQ-01 Load & Usability Verification

Date: `2026-12-07` (Asia/Bangkok). Review baseline: `ebc5fbe` (`Merge pull request #205 from quocthai912/refactor/phase-4-ui-polish`). Task: **T037** (Issue `#185`). Trace: `FR-035`, `FR-036`, `FR-037`, `FR-038`, `SC-009`, `SC-010`, `SC-011`.

## 1. Guarded D090 / D097 scale fixture (`backend/scripts/prepare-phase4-scheduling.cjs`)

- **Isolation guards**: Enforces `NODE_ENV=test`, loopback `TEST_DATABASE_URL` targeting dedicated empty database `/whistle_test_phase4_scheduling` (distinct from `DATABASE_URL`), canonical empty isolated `MEDIA_ROOT` under `tmpdir()` or `.verification`, `MEDIA_STORAGE_PROFILE=local`, exclusive manifest creation (`O_EXCL`, mode `0600`), and rollback cleanup of created manifest/media on failure.
- **D090 full-season dataset prepared and verified**:
  - **20 synthetic users** (`p4.load.01`..`p4.load.20`) with `SCHEDULING_OFFICER` + `SEASON_MANAGER` roles on `EPL-TEST-2026`.
  - **1 `OPEN` season** `EPL-TEST-2026` (`2026-08-01`..`2027-05-31`) with approved `EFFECTIVE` regulation (`clubCount: 20`, `DOUBLE_ROUND_ROBIN`, `legs: 2`, `120/30/30` minutes, `25/17` squad limits, `u21Cutoff: 2005-01-01`).
  - **20 clubs + 20 managed WebP club logos** (`LocalMediaStore` with SHA-256 checksums), **20 stadiums**, **20 approved BM1 club applications** (30 proposed players each), **600 Player Profiles**, and **600 valid seasonal registrations** (30/club: 8 homegrown + 17 non-homegrown + 5 U21).
  - **Approved initial schedule** generated via approved `generateFixtures` (`CIRCLE_V1`): **38 Rounds**, **380 `ScheduleDraftItem`s**, **380 official `Match` rows**, **380 initial `MatchScheduleRevision` rows** with schema-versioned `officialSnapshot`, plus **25 `ScheduleChangeCase` adjustment requests** (exercising `>20` pagination across 2 pages, including 1 approved revision #2) and scheduling `AuditRecord` entries.
- **Actual execution**: Passed on both Windows host (`whistle_test_phase4_scheduling` on `127.0.0.1:55444`) and isolated Linux container (`whistle-phase4-t037-pg`, PostgreSQL `17.11-bookworm`):
  `Prepared 20 synthetic users, 1 season (EPL-TEST-2026), 20 clubs + 20 logos, 600 players/registrations, 380 official matches and 25 adjustment requests.`

## 2. HQ-01 API load scenario (`tests/performance/phase-4-scheduling.js`) & diagnosed bottleneck

- **Declared D097 4.0 vCPU / 8.0 GiB container stack verified**:
  - `whistle-phase4-t037-pg`: `NanoCpus=2000000000` (`2.0 vCPU`), `Memory=4294967296` (`4.0 GiB`)
  - `whistle-phase4-t037-backend`: `NanoCpus=1500000000` (`1.5 vCPU`), `Memory=3221225472` (`3.0 GiB`)
  - `whistle-phase4-t037-caddy`: `NanoCpus=500000000` (`0.5 vCPU`), `Memory=1073741824` (`1.0 GiB`)
  - `grafana/k6:1.6.1` with strict TLS verification (`SSL_CERT_FILE` pointing to Caddy's local root CA), **20 concurrent VUs**, **1-minute warm-up** + **10-minute measured window**, measuring **6 independent scheduling list/detail groups** (`>=95% <=2s` each):
    1. `p4_published_schedule_paging_ms` (`GET /seasons/:seasonId/schedule` p1 + p2 of 380, 40 unique IDs)
    2. `p4_schedule_items_filter_ms` (`GET /schedule-versions/:versionId/items?round=1` [10] + `?clubId=...` [38])
    3. `p4_schedule_versions_detail_ms` (`GET /schedule-versions` list + detail + history)
    4. `p4_draft_items_paging_ms` (`GET /schedule-versions/:versionId/items` p1 + p2 of 380, 40 unique IDs)
    5. `p4_change_requests_paging_ms` (`GET /schedule-adjustment-requests` p1 [20] + p2 [5] = 25 unique IDs)
    6. `p4_change_request_detail_refs_ms` (`GET /schedule-adjustment-requests/:id` + history + `schedule-references`)
- **Real performance defect diagnosed and remediated during initial 4vCPU/8GiB benchmark**:
  - Initial 20-VU run saturated `whistle-phase4-t037-backend` CPU at `103.35%` and caused warmup iteration interruptions because:
    1. `SchedulesService.detail()` invoked full 380-fixture conflict validation (`this.validation(...)`) even on terminal/immutable `APPROVED` schedule versions.
    2. `SchedulesService.items()` loaded all 380 `draftItems` and nested relations into Node memory before slicing 20 rows even when `validationState` filtering was not requested.
  - **Remediation in `backend/src/scheduling/schedules.service.ts`**:
    1. `detail()` skips `this.validation()` on terminal states (`state !== 'DRAFT' && state !== 'PENDING'`).
    2. `items()` uses indexed SQL `count()` + `findMany({ where, skip, take })` directly in PostgreSQL when `validationState` is absent.
  - Full 11-minute re-execution of `tests/performance/phase-4-scheduling.js` plus negative fault probes on the optimized build is deferred to the T039 final verification pass (no unexecuted throughput numbers are claimed here).

## 3. Separate UI scale & TD-01 usability gate

- **UI scale evidence (separate from API)**: Real Chrome `158.0.8127.108` and Edge `158.0.4370.61` 380-fixture workspace scale, 19/19 validation-page traversal (`380/380` findings), `>20` pagination (`100+100+100+80=380` and `pageSize=20`), HCM timezone conversion, and all three viewports (`1366x768`, `768x1024`, `360x800`) were verified in [browser-workflows.md](browser-workflows.md) (**2/2 PASS**).
- **TD-01 live human usability gate**: Retained open for live 5-human-participant × 4-task observation (`>=80%` within `30 s` and `<=3` navigation actions). Automated browser runs do not substitute for live human usability evidence.
- PHASE 4 remains `IN_PROGRESS`; no Phase acceptance checkbox is advanced.

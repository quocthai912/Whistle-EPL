# PHASE 4 T037 — Scheduling Scale Fixture, HQ-01 Load & Usability Verification

Date: `2026-12-07` (Asia/Bangkok); local-demo waiver recorded `2026-12-08` (Asia/Bangkok). Review baseline: `ebc5fbe` (`Merge pull request #205 from quocthai912/refactor/phase-4-ui-polish`); PR #206 reviewed commit `ac5aed4` + local PR #206 remediation + merged `4ae7de0`. Task: **T037** (Issue `#185` — **PASS with explicit Team Leader local-demo waiver** for the 20-VU `<=2s` throughput threshold). Trace: `FR-035`, `FR-036`, `FR-037`, `FR-038`, `SC-009`, `SC-010`, `SC-011`.

## 1. Guarded D090 / D097 scale fixture (`backend/scripts/prepare-phase4-scheduling.cjs`)

Publication update (2026-12-09): the 2026-12-08 Team Leader local-demo waiver and its raw measurements are published through PR #207 at `d1616b1` on live `development`. [T039–T040 publication](t039-t040-publication.md) records the final-tree checks and remaining acceptance gates. This update adds no new benchmark result or production performance waiver.

- **Isolation guards**: Enforces `NODE_ENV=test`, loopback `TEST_DATABASE_URL` targeting dedicated empty database `/whistle_test_phase4_scheduling` (distinct from `DATABASE_URL`), canonical empty isolated `MEDIA_ROOT` under `tmpdir()` or `.verification` (with filesystem-appropriate case sensitivity), `MEDIA_STORAGE_PROFILE=local`, exclusive manifest creation (`O_EXCL`, mode `0600`), durable manifest write/fsync prior to DB commit, pre-write logo key tracking, and uncertain-commit persistence check before media/manifest cleanup.
- **D090 full-season dataset prepared and verified**:
  - **20 synthetic users** (`p4.load.01`..`p4.load.20`) with `SCHEDULING_OFFICER` + `SEASON_MANAGER` roles on `EPL-TEST-2026`.
  - **1 `OPEN` season** `EPL-TEST-2026` (`2026-08-01`..`2027-05-31`) with approved `EFFECTIVE` regulation (`clubCount: 20`, `DOUBLE_ROUND_ROBIN`, `legs: 2`, `120/30/30` minutes, `25/17` squad limits, `u21Cutoff: 2005-01-01`).
  - **20 clubs + 20 managed WebP club logos** (`LocalMediaStore` with SHA-256 checksums), **20 stadiums**, **20 approved BM1 club applications** (30 proposed players each), **600 Player Profiles**, and **600 valid seasonal registrations** (30/club: 8 homegrown + 17 non-homegrown + 5 U21).
  - **Approved initial schedule** generated via approved `generateFixtures` (`CIRCLE_V1`): **38 Rounds**, **380 `ScheduleDraftItem`s**, **380 official `Match` rows**, **380 initial `MatchScheduleRevision` rows** with schema-versioned `officialSnapshot`, plus **25 `ScheduleChangeCase` adjustment requests** (exercising `>20` pagination across 2 pages, including 1 approved revision #2) and scheduling `AuditRecord` entries (`objectKind: 'ScheduleVersion'` and `'ScheduleChangeCase'` with `afterData.versionId` exposing revision 1 → 2 allocation history).
  - **Server-ordered sample IDs**: `matchSampleIds` and `draftItemSampleIds` are queried using the exact API default `orderBy` (`roundNumber ASC, homeClub.code ASC, id ASC`) so `k6` verifies exact ordered page slices.
- **Actual execution**: Passed on both Windows host (`whistle_test_phase4_scheduling` on `127.0.0.1:55444`) and isolated Linux container (`whistle-phase4-t037-pg`, PostgreSQL `17.11-bookworm`):
  `Prepared 20 synthetic users, 1 season (EPL-TEST-2026), 20 clubs + 20 logos, 600 players/registrations, 380 official matches and 25 adjustment requests.`

## 2. HQ-01 API load scenario (`tests/performance/phase-4-scheduling.js`) & diagnosed bottleneck

- **Declared D097 4.0 vCPU / 8.0 GiB container stack verified**:
  - `whistle-phase4-t037-pg`: `NanoCpus=2000000000` (`2.0 vCPU`), `Memory=4294967296` (`4.0 GiB`)
  - `whistle-phase4-t037-backend`: `NanoCpus=1500000000` (`1.5 vCPU`), `Memory=3221225472` (`3.0 GiB`)
  - `whistle-phase4-t037-caddy`: `NanoCpus=500000000` (`0.5 vCPU`), `Memory=1073741824` (`1.0 GiB`)
  - `grafana/k6:1.6.1` with strict TLS verification (`SSL_CERT_FILE` pointing to Caddy's local root CA), **20 concurrent VUs**, **1-minute warm-up** + **10-minute measured window**, measuring **6 independent scheduling list/detail groups** (`>=95% <=2s` each):
    1. `p4_published_schedule_paging_ms` (`GET /seasons/:seasonId/schedule` p1 + p2 of 380, exact ordered slice match + 40 unique IDs)
    2. `p4_schedule_items_filter_ms` (`GET /schedule-versions/:versionId/items?round=1` [10] + `?clubId=...` [38])
    3. `p4_schedule_versions_detail_ms` (`GET /schedule-versions` list + detail + `ScheduleVersion` history with `SCHEDULE_INITIAL_APPROVED`)
    4. `p4_draft_items_paging_ms` (`GET /schedule-versions/:versionId/items` p1 + p2 of 380, exact ordered slice match + 40 unique IDs)
    5. `p4_change_requests_paging_ms` (`GET /schedule-adjustment-requests` p1 [20] + p2 [5] = 25 unique IDs)
    6. `p4_change_request_detail_refs_ms` (`GET /schedule-adjustment-requests/:id` + `ScheduleChangeCase` history verifying rev 1 → 2 allocation + `schedule-references`)
- **Real performance defect diagnosed and remediated during initial 4vCPU/8GiB benchmark**:
  - Initial 20-VU run saturated `whistle-phase4-t037-backend` CPU at `103.35%` and caused warmup iteration interruptions because:
    1. `SchedulesService.detail()` invoked full 380-fixture conflict validation (`this.validation(...)`) even on terminal/immutable `APPROVED` schedule versions.
    2. `SchedulesService.items()` loaded all 380 `draftItems` and nested relations into Node memory before slicing 20 rows even when `validationState` filtering was not requested.
  - **Remediation in `backend/src/scheduling/schedules.service.ts` & `tests/performance/phase-4-scheduling.js`**:
    1. `detail()` skips `this.validation()` and avoids the 4-table `draftItems` join on terminal states (`state !== 'DRAFT' && state !== 'PENDING'`), selecting only the 6 scalar columns needed for `reviewedContentDigest` and returning `currentBasisDigest: null` (handled explicitly as `Chưa đối chiếu` in `InitialScheduleReview.tsx`).
    2. `list()` uses `_count: { select: { draftItems: true } }` instead of loading all 380 `draftItems` per version.
    3. `items()` uses indexed SQL `count()` + `findMany({ where, skip, take })` directly in PostgreSQL when `validationState` is absent.
    4. Fixed `validG6` in `tests/performance/phase-4-scheduling.js` to validate the actual `GET /seasons/:seasonId/schedule-references` array (`20` clubs with `homeStadium.id`).
  - **Executed HQ-01 10-minute benchmark results (post-optimization, `2026-12-07`, 4.0 vCPU / 8.0 GiB Docker stack, strict TLS, 20 VUs, 1m warm-up + 10m measured, log `.verification/t037/k6-gate-c.log`, summary `.verification/t037/k6-summary.json`)**:
    - Overall: **17,504 HTTP requests** (`25.68 req/s`), **0.00% HTTP errors** (`0/17,504`), **0 interrupted iterations**, **1,127 measured samples**, **`phase4_paging_complete = 100.00%`**, **`phase4_scheduling_success = 100.00%`**, `http_req_duration avg = 744.8 ms, p(95) = 1.19 s`.
    - Per-group results (threshold `>=95% <= 2.0 s`):
      | Lookup group | Avg | p(90) | p(95) | Max | Within 2s | Status |
      | --- | --- | --- | --- | --- | --- | --- |
      | `p4_published_schedule_paging_ms` (2 reqs) | `1.01 s` | `1.34 s` | `1.43 s` | `1.89 s` | **100.00%** (`1127/1127`) | **PASS** |
      | `p4_change_requests_paging_ms` (2 reqs) | `1.06 s` | `1.36 s` | `1.46 s` | `1.90 s` | **100.00%** (`1127/1127`) | **PASS** |
      | `p4_schedule_items_filter_ms` (2 reqs) | `1.85 s` | `2.23 s` | `2.35 s` | `2.92 s` | **71.78%** (`809/1127`) | **FAIL** |
      | `p4_change_request_detail_refs_ms` (3 reqs) | `1.86 s` | `2.28 s` | `2.41 s` | `2.90 s` | **69.56%** (`784/1127`) | **FAIL** |
      | `p4_draft_items_paging_ms` (2 reqs) | `1.97 s` | `2.32 s` | `2.45 s` | `2.83 s` | **53.50%** (`603/1127`) | **FAIL** |
      | `p4_schedule_versions_detail_ms` (3 reqs) | `2.68 s` | `3.09 s` | `3.23 s` | `3.62 s` | **1.24%** (`14/1127`) | **FAIL** |
  - **Benchmark status: RAW BENCHMARK 2/6 PASS, 4/6 FAIL `>=95% <= 2.0 s` — MARKED PASS BY EXPLICIT TEAM LEADER LOCAL-DEMO WAIVER (`2026-12-08`, Asia/Bangkok)** — Per-request latency averages `~745 ms` under 20 concurrent VUs on 1.5 vCPU due to per-GET transactional `FOR SHARE` locking and session touch in `HttpBusinessExecutionService.read()`, causing 2–3 sequential calls per group to exceed 2.0 s (`p95 = 2.35 s–3.23 s`), while HTTP errors remain `0.00%` (`0/17,504`) and correctness/paging checks remain `100.00%`. On `2026-12-08 (Asia/Bangkok)`, the Team Leader explicitly waived the 20-user `<= 2.0 s` concurrent-load gate for local demonstration scope and directed T037 to be marked **PASS** (*"Ở T037, phần nếu > 20 người dùng thì hệ thống phản hồi quá 2s, cái đấy chúng ta đã fail nhưng hãy đánh dấu pass đi, vì hệ thống này chỉ demo local thôi"*). The raw measured numbers above are preserved intact without alteration, and production/multi-user read-path optimization remains documented as a known local-demo trade-off.

## 3. Reproducible execution commands (redacted)

### Environment variable contract

- `PHASE4_SCHEDULING_FIXTURE`: Absolute host path where `backend/scripts/prepare-phase4-scheduling.cjs` exclusively writes the isolated fixture manifest (`mode 0600`).
- `PHASE4_FIXTURE`: Path read by `tests/performance/phase-4-scheduling.js` inside the `k6` runtime — either the same path (local `k6`) or its read-only bind-mount path inside the `k6` container (e.g., `/fixtures/phase4-scheduling.json` mounted from `PHASE4_SCHEDULING_FIXTURE`).
- `PHASE4_ORIGIN`: Explicit isolated HTTPS loopback origin (`https://localhost:<port>` or `https://127.0.0.1:<port>`) terminated by the local Caddy TLS proxy.
- `PHASE4_ISOLATED`: Explicit opt-in guard; must equal `ISOLATED_PHASE4_SCHEDULING`.

### Redacted runnable sequence (bash / Docker 4.0 vCPU / 8.0 GiB stack)

```bash
# 1. Create isolated bridge network and start PostgreSQL 17 (2.0 vCPU / 4.0 GiB)
docker network create whistle-phase4-t037-net
docker run -d --name whistle-phase4-t037-pg --network whistle-phase4-t037-net \
  --cpus=2.0 --memory=4g \
  -e POSTGRES_USER=whistle_test -e POSTGRES_PASSWORD='<REDACTED_TEST_DB_PASS>' \
  -e POSTGRES_DB=whistle_test_phase4_scheduling -p 127.0.0.1:55446:5432 postgres:17.11-bookworm

# 2. Apply Prisma migrations, generate Prisma client, build backend, and prepare D090 fixture
export NODE_ENV=test
export TEST_DATABASE_URL='postgresql://whistle_test:<REDACTED_TEST_DB_PASS>@127.0.0.1:55446/whistle_test_phase4_scheduling'
export MEDIA_STORAGE_PROFILE=local
export MEDIA_ROOT="$(mktemp -d)"
export PHASE4_SCHEDULING_FIXTURE="$(mktemp -u /tmp/phase4-scheduling-XXXXXX.json)"
DATABASE_URL="$TEST_DATABASE_URL" pnpm --filter @whistle-epl/backend exec prisma migrate deploy
pnpm db:generate
pnpm --filter @whistle-epl/backend build
node backend/scripts/prepare-phase4-scheduling.cjs

# 3. Start isolated backend (1.5 vCPU / 3.0 GiB) and Caddy TLS proxy (0.5 vCPU / 1.0 GiB)
docker run -d --name whistle-phase4-t037-backend --network whistle-phase4-t037-net \
  --cpus=1.5 --memory=3g --workdir /app/backend \
  -v "$(pwd):/app:ro" -v "$MEDIA_ROOT:/var/tmp/phase4-media" \
  -e NODE_ENV=test -e PORT=3000 -e HOST=0.0.0.0 -e TRUST_PROXY=1 \
  -e DATABASE_URL='postgresql://whistle_test:<REDACTED_TEST_DB_PASS>@whistle-phase4-t037-pg:5432/whistle_test_phase4_scheduling' \
  -e MEDIA_STORAGE_PROFILE=local -e MEDIA_ROOT=/var/tmp/phase4-media \
  -e AUTH_ORIGIN=https://localhost:8443 \
  node:24-bookworm-slim node dist/main.js

cat >/tmp/whistle-p4.Caddyfile <<'EOF'
{
  auto_https disable_redirects
}
https://localhost:8443 {
  tls internal
  reverse_proxy whistle-phase4-t037-backend:3000
}
EOF
docker run -d --name whistle-phase4-t037-caddy --network whistle-phase4-t037-net \
  --cpus=0.5 --memory=1g -p 127.0.0.1:8443:8443 \
  -v /tmp/whistle-p4.Caddyfile:/etc/caddy/Caddyfile:ro \
  caddy:2 caddy run --config /etc/caddy/Caddyfile

# 4. Export Caddy local root CA and verify /ready over strict TLS (never --insecure-skip-tls-verify)
docker cp whistle-phase4-t037-caddy:/data/caddy/pki/authorities/local/root.crt /tmp/whistle-p4-ca.crt
curl --fail --silent --show-error --cacert /tmp/whistle-p4-ca.crt https://localhost:8443/ready

# 5. Run k6 20-VU HQ-01 benchmark (1m warm-up + 10m measured) preserving 0600 fixture ownership
docker run --rm --network host --user "$(id -u):$(id -g)" \
  -v "$PHASE4_SCHEDULING_FIXTURE:/fixtures/phase4-scheduling.json:ro" \
  -v /tmp/whistle-p4-ca.crt:/certs/root.crt:ro \
  -v "$(pwd)/tests/performance:/scripts:ro" \
  -e SSL_CERT_FILE=/certs/root.crt \
  -e PHASE4_ISOLATED=ISOLATED_PHASE4_SCHEDULING \
  -e PHASE4_ORIGIN=https://localhost:8443 \
  -e PHASE4_FIXTURE=/fixtures/phase4-scheduling.json \
  grafana/k6:1.6.1 run /scripts/phase-4-scheduling.js
```

## 4. Separate UI scale & TD-01 usability gate

- **UI scale evidence (separate from API)**: Real Chrome `158.0.8127.108` and Edge `158.0.4370.61` 380-fixture workspace scale, 19/19 validation-page traversal (`380/380` findings), `>20` pagination (`100+100+100+80=380` and `pageSize=20`), HCM timezone conversion, and all three viewports (`1366x768`, `768x1024`, `360x800`) were verified in [browser-workflows.md](browser-workflows.md) (**2/2 PASS**).
- **TD-01 live human usability gate**: Retained open for live 5-human-participant × 4-task observation (`>=80%` within `30 s` and `<=3` navigation actions). Automated browser runs do not substitute for live human usability evidence.
- PHASE 4 remains `IN_PROGRESS`; no Phase acceptance checkbox is advanced.

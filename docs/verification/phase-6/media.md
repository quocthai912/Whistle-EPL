# PHASE 6 public media and recovery

[T066 / #371](https://github.com/quocthai912/Whistle-EPL/issues/371) · 2026-12-25 (+07) · `e512be2f0390db9cde5ffa17355d50da6817a212` · FR-007/018/038/051/080/083/084/086, SC-009/012/014

## Public delivery

Local log intervals in UTC were 06:17:44–06:20:53 for integration, 06:20:32–06:21:18 for public media reads and 06:19:55–06:24:45 for the successful drill. Each used its own database and media root. See the [environment record](hq01.md) for host and tool versions.

The [full manifest](hq01.md) uses authorized synthetic, single-pixel WebP content. Each reference has its own managed asset ID. The 320 files share one 66-byte payload with SHA-256 `e28b49ecf36cb9f212bb6513db2044b824f206f5a4652eeb89925de7e19bfcb9`. These data measure reference handling and delivered bytes. They cannot predict bandwidth for production photography.

Before k6, Node 24.14.0 fetched the selected season's public clubs and players over trusted HTTPS on port 9464. Use `GET /api/v1/public/seasons/{seasonId}/{clubs|players}` in nameAsc order with pageSize 20 and the preceding readBasis for subsequent pages. Follow only the returned same-season media paths without redirects. All 31 list reads returned 200. Comparing the owner, kind, reference ID and delivered digest to the manifest produced zero differences.

| Public observation | Count | Result |
|---|---:|---|
| Club logos | 20 | 20 HTTP 200, image/webp, no-store |
| Player portraits | 300 | 300 HTTP 200, image/webp, no-store |
| Players without portraits | 300 | Null references, no media fetch |

Sequential Node fetch through body completion took 26.79–789.02 ms, nearest-rank median 53.59 ms and p95 120.26 ms. This diagnostic overlapped separate fixture activity and is outside both load denominators. The [browser matrix](browser.md) covers successful portrait decode and rejected old, deleted, statistics-only and erroneous images. Anonymous and signed denials matched absent targets without disclosing private storage fields.

## Current references and contention

The following selection passed both tests (four other dashboard cases filtered out, 171.77 s). Use NODE_ENV=test, REQUIRE_PHASE6_INTEGRATION=true and the dedicated migrated `whistle_test_phase6_integration66` with a fresh integration media root.

```sh
pnpm --filter @whistle-epl/backend test:integration --runTestsByPath tests/integration/phase-6-media.integration.spec.ts tests/integration/phase-6-dashboard.integration.spec.ts -t 'serves only qualified|invokes StatisticsQueryService'
```

Damaged size/checksum returned 503, unqualified assets 404. A read blocked behind a competing replacement returned 404 for the old portrait. The replacement served correct bytes until removal, then returned 404. Cleanup waited for shared lock release, removed the detached file and left the current logo readable. The protected route retained separate authorization.

## Same-set recovery

The ops container selected `available-phase-5` for the unchanged migrations. PostgreSQL 17.11 `pg_dump -Fc` of the synthetic full profile and `pg_restore --no-owner --no-privileges` populated an empty, dedicated `whistle_test_phase6_restore66`. The original media directory was mounted read-only and copied into a separate private directory. Only the clone was used for maintenance and restore. It had separate state, backup and app directories, the maintenance guard and singleton, test profile, OPS_ISOLATED=yes, UID 1000 and matching libpq/Node targets verified by `verify-target.cjs isolated`.

The first attempt stopped with APPLICATION_ERROR before publication. Copying from the Windows mount preserved mode 0777. Applying 0700 **after** copy and 0600 to the files fixed the setup. In the isolated Linux container with PostgreSQL 17 tools, protected OPS_CONFIG_FILE and local media, run from the installed ops/backup directory:

```bash
backup_output=$(bash backup.sh 'PHASE 6 isolated synthetic media recovery') || exit 1
set_id=${backup_output##*$'\n'}
[[ $set_id =~ ^[0-9]{8}T[0-9]{6}Z-[0-9a-f-]{36}$ ]] || exit 1
# On the isolated copy only, move one WebP into private state after backup.
bash restore.sh "$set_id" "RESTORE:whistle_test_phase6_restore66:$set_id"
```

Set `20261225T062020Z-45f25eba-90dd-4252-85f8-ba6b754fdf00` logged BACKUP_SUCCESS at 06:21:45 UTC and RESTORE_SUCCESS at 06:24:45 UTC. Exit 0 included archive verification, restored inventory comparison, database checks and maintenance release. The backup and restored directory each contained 320 WebPs. The withheld and recovered files had the same digest listed above.

## Rollback and fallback regressions

After both campaigns, the integration target was reset through the existing PHASE 2 fixture with separate temporary media. From 06:48:49 to 06:50:25 UTC the backend passed 3/3 in 90.862 s. Twenty distinct synthetic logos were uploaded. Injected storage and audit errors produced the expected two HTTP 500 responses and preserved prior content. Failed cleanup audit rolled back deletion, interrupted staging recovered according to committed metadata and orphan cleanup respected the observation period. Vitest 5.0.5 passed 2/2 in 52.17 s from 06:50:33 UTC, including fallback without fetching a mismatched portrait.

```sh
pnpm --filter @whistle-epl/backend test:integration --runTestsByPath tests/integration/phase-2-media.spec.ts
pnpm --filter @whistle-epl/frontend exec vitest run --maxWorkers=1 --pool=threads tests/phase-6-media.test.tsx
```

Ignored local outputs in `.verification/phase-6/` include `66-observations.jsonl`, `66-integration.log`, `66-ops.log`, `66-ops-b.log`, `66-rollback.log` and `66-front.log`. The disposable containers and their databases were removed after use. No deployment host, operator authorization for production, licensed live assets or off-host storage was supplied. PHASE 10 still owns operational cleanup, scheduling, retention, off-host recovery and restore drills.

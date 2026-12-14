# PR #302 — CodeRabbit remediation

Date: 2026-12-14 (Asia/Bangkok). Reviewed PR head:
`1c5799b937408625229dc7144d366a0d18083f9a`.
Original T062–T067 review base `08afc7c` and published evidence remain historical.
These follow-up edits are local until separately committed and pushed.
The [follow-up source identities](pr302-sources.json) pin this working-tree
validation separately from the original published evidence.

## Local-demo assessment

The review contains two major and nine minor comments. The timing and source-ID
bugs can make verification inaccurate even on a lecturer's local demo. Fixture
admission, export and reproducible instructions also merit small fixes. The FIFO
case is defensive tooling hardening, not a demonstrated application failure; its
small fix prevents a Linux recovery drill hanging on an invalid input.

The proposed blanket rejection of recovery media under `.verification` is not
needed for the delivered Windows-to-Linux handoff: that directory is protected
staging, while actual Linux execution already requires private system-temp media.
Keep both controls and document the copy/configuration step rather than removing
the supported staging path. No production infrastructure or new architecture is
required by these findings.

| CodeRabbit comment | Decision and resulting behavior |
|---|---|
| [4914435397](https://github.com/quocthai912/Whistle-EPL/pull/302#discussion_r4914435397) | Fixed: warm-up requires the measured season's 20 current managed logos, exact keys and valid sizes/checksums; empty, unrelated and corrupt media are refused before generating warm-up data. |
| [4914435419](https://github.com/quocthai912/Whistle-EPL/pull/302#discussion_r4914435419) | Clarified handoff: retain canonical protected staging, explicitly copy matching media/manifest into private Linux temp and update config; Linux preflight remains unchanged on allowed roots. |
| [4914435430](https://github.com/quocthai912/Whistle-EPL/pull/302#discussion_r4914435430) | Fixed false coverage: admitted recovery DB/path setup now exercises both IPv4 and IPv6 operational aliases; the invalid-name test is named accurately. |
| [4914435449](https://github.com/quocthai912/Whistle-EPL/pull/302#discussion_r4914435449) | Fixed instructions: build backend before invoking the fixture CLI that loads `dist`. |
| [4914435469](https://github.com/quocthai912/Whistle-EPL/pull/302#discussion_r4914435469) | Added the [sanitized historical result](t067-postgres-result.json), exact 20-suite argv and replay instructions; no secret URL or private log is committed. |
| [4914435486](https://github.com/quocthai912/Whistle-EPL/pull/302#discussion_r4914435486) | Fixed: require a regular fixture file before checking its private mode and reading it; an actual Linux FIFO is rejected immediately. |
| [4914435498](https://github.com/quocthai912/Whistle-EPL/pull/302#discussion_r4914435498) | Fixed quickstart: export variable, generated filename, complete browser run, clone-before-reset ordering, and private Linux staging handoff. |
| [4914435516](https://github.com/quocthai912/Whistle-EPL/pull/302#discussion_r4914435516) | Fixed: valid temp export does not require `.verification` to exist; canonical parent, exclusive creation and mode 0600 remain enforced. |
| [4914435535](https://github.com/quocthai912/Whistle-EPL/pull/302#discussion_r4914435535) | Fixed: write pre-decision ledger before timing; preserve its delay in launch lag and record the actual request completion offset. |
| [4914435551](https://github.com/quocthai912/Whistle-EPL/pull/302#discussion_r4914435551) | Fixed: bounded application/transport categories with counts, tagged samples and separate latency Trends in the summary; never emit raw bodies/messages. |
| [4914435567](https://github.com/quocthai912/Whistle-EPL/pull/302#discussion_r4914435567) | Fixed: require all 20 VU-local last-acknowledged source proofs, unchanged starting sources and 380 unique IDs; confirmation also checks the complete known final set. Independent totals checks remain. |

## Focused verification

Pinned tools: Node 24.14.0, pnpm 10.33.2, PostgreSQL 17.11 and k6 1.6.1.
The public seams confirmed earlier in the session remain in use.

| Check | Result and qualification |
|---|---|
| Benchmark public callbacks + protected filesystem export | PASS, 9/9: request clock/launch lag, old equal-score source rejection, final correction identity, no post-window helper writes, application/transport categories, missing actor proofs and planned-denominator accounting; fresh-checkout temp export stays private and exclusive. SDK/clock adapter checks are not a timed HTTP campaign. |
| Actual full-season fixture CLI | PASS on a new disposable loopback PostgreSQL container: empty media, 20 unrelated files and corrupted original bytes refused; restored measured logos allow the complete warm-up. Demo and prior evidence databases were not modified. |
| Fixture admission Jest suite | PASS, 7/7. |
| Linux backup tools | PASS, 29/29 including real FIFO rejection. |
| Native k6 `inspect` | PASS for both existing protected campaign manifests, networking disabled; no load campaign executed. |
| Playwright registration | PASS, 10 cases across Chrome/Edge. This is collection/import validation, not a rerun of historical browser workflows. |
| Required root quality gates | `pnpm lint`, `pnpm typecheck`, `pnpm format:check` PASS; `git diff --check` PASS. |

Reproduction commands from the repository root after pinned dependency installation:

```powershell
node --test tests/performance/phase-5-results.test.mjs tests/e2e/protected-recovery-fixture.test.mjs
pnpm --filter @whistle-epl/backend exec jest --runInBand --runTestsByPath tests/unit/phase-5-fixture-guards.spec.ts
```

For `node --test backend/tests/cli/phase-5-media.test.cjs`, first provision an empty,
newly migrated **disposable** PostgreSQL instance with the dedicated
`whistle_test_phase5_results` database and supply its secret `TEST_DATABASE_URL`
privately. The test creates real full-season measured/warm-up data and does not
reset an occupied target. Stop that disposable instance afterwards. Do not reuse
the demo database or a protected campaign input.

On the existing Linux verifier image, all backup contracts can be reproduced with:

```powershell
docker run --rm --mount "type=bind,source=${PWD},target=/repo,readonly" whistle-t038-ops python3 -m unittest discover -s /repo/ops/backup/tests -p 'test_*.py' -v
```

Native inspection requires `k6 inspect --include-system-env-vars` when variables
are supplied via the container environment. Playwright `--list` still requires
`NODE_ENV=test`, an admitted `E2E_TEST_DATABASE_URL` and strict loopback HTTPS
`E2E_BASE_URL`; it does not connect to the synthetic listing target.

## Review and retained scope

The first root lint attempt found a missing explicit `node:url` import in the new
CLI test; corrected without changing gate definitions. Initial native inspection
and browser listing omitted required environment settings and were refused by the
existing guards; qualified reruns above passed. The export test emits Node's
existing module-type detection warning when importing TypeScript directly; it
passes without changing the project's package module type.

Independent Standards review caught k6 HTTP error-code classification: HTTP 409
can carry `error_code: 1409`, so a nonzero code alone must not imply transport
failure. A realistic RED→GREEN regression now preserves `BASIS_CHANGED`.
[k6's documented error ranges](https://grafana.com/docs/k6/latest/javascript-api/error-codes/)
distinguish HTTP status errors from network failures.

Independent Spec review caught correction helpers escaping a late window. The
regression reproduced 42 post-window helper writes; preparation now stops at the
deadline and rechecks before each mutating helper request. Decisions retain the
600-second boundary; only final read-only source proofs use the extra allowance.

Standards recheck: **0 residual findings**. Spec recheck: **0 residual findings**.
No runtime business service, schema/migration, authorization, UI layout, Task
definition, acceptance checkbox or PHASE status is changed. T068 reference-host
campaigns and T069 acceptance remain outstanding; local demo scope does not waive
D105/HQ-02. Historical 302-test PostgreSQL and browser/recovery evidence retains
its original scope and is not claimed as a rerun of this remediation.

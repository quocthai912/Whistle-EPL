# PHASE 6 verification index

[T063–T066 publication and Issue status](t063-t066-publication.md) · 66/69 Tasks complete. T064 and T065 count for the approved local demo only. GitHub verified 66 CLOSED / 3 OPEN.

**2026-12-25 local lecturer demo.** The [repair and retest record](local-demo.md) covers public read admission, pagination recovery and the [approved HQ-01/HQ-03 demo exception](../../../context/quality.md#phase-6-lecturer-demo-exception-for-hq-01-and-hq-03). The earlier T063–T066 evidence below predates these changes.

[T001–T003 publication and Issue evidence](t001-t003-publication.md) records the merged setup. PHASE 6 is IN_PROGRESS.

[T004–T008 publication and criterion evidence](t004-t008-publication.md) covers the public read foundation, verification limits and tracker read-back.

[T009–T012 publication and criterion evidence](t009-t012-publication.md) covers approved registry facts, temporal membership, statistics public readiness/projection, verification limits and tracker read-back.

[T013–T019 publication and criterion evidence](t013-t019-publication.md) covers scoped media, public navigation, read recovery and repeatable browser setup.

[T020–T024 publication and criterion evidence](us1.md) covers public season discovery, selection and general information.

[T025–T030 publication and criterion evidence](us2.md) covers public schedules, match details and approved changes.

[T031–T036 publication and criterion evidence](us3.md) covers seasonal clubs, distinct registered-player counts and concurrency races.

[T055–T058 publication and verification](t055-t058.md) covers direct HTTP access, database races, media locking and synthetic fixture preparation.

[T059–T062 publication and automated verification](automated.md) covers browser journeys, security, load driver validation and functional test results.

[T063 browser verification](browser.md) records Chrome and Edge results, navigation times and the three initial failures.

[T064 HQ-01](hq01.md) and [T065 HQ-03](hq03.md) both failed all five performance groups locally. The Team Leader accepted both Tasks for the demo only. Reference verification still requires Ubuntu Server 24.04 on D097. T070 and T071 are proposed remediation only. [T066 media](media.md) covers delivery, privacy, races and isolated recovery. Task execution does not grant software acceptance.

Before the demo repairs, Codex ran these local checks on 2026-12-25 (UTC), starting from clean `e512be2f0390db9cde5ffa17355d50da6817a212`, migration tree `e262b11a6caa1affd6c97a4cb59172bd68e58bdd`. No application, migration, fixture or test source changed. Full and historical normalized facts digests matched the earlier [T058](t055-t058.md) outputs. Both new manifests were complete. The earlier files served only for digest comparison. Human review, T067–T069 and the PHASE 10 operational gates remain open.

### Local evidence identity for T063–T066

The runtime and driver diff was empty throughout (empty SHA-256 `e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855`). Only documentation changed. The following SHA-256 values identify the reconstructed LF-normalized working files during load, based on the edit sequence and local creation times. No live whole-tree snapshot was taken. Ignored local outputs are separate.

| File | When present (UTC) | SHA-256 |
|---|---|---|
| Untracked browser.md | From 06:18:32, both runs | `69017889a7a42a4aae85b3ae8ebc94289d8917f817da0ab28f9c09187d33189a` |
| Verification README with browser link | Both runs | `4fd1b6e97f840a3d63e13524311b0252e8f263563f07d25117ecfcfb6a56863e` |
| tasks.md through T063 | HQ-01 and start of HQ-03 | `383e19436b8320a6a49544c2a31205fbcff9cb12a1e7a055562cff73590d6e4a` |
| Untracked media.md | From 06:27:59, during HQ-01 | `5e52ef88a434be31730afcaad05d3ae831c9fd896ece3ac5ee18f302d8a2b82b` |
| Untracked hq01.md | From 06:38:44, during HQ-03 | `425cb655344aff7dafd63cccc00583888546b74114f54fd23920b95b921a532a` |
| tasks.md with provisional T064 mark | During HQ-03, corrected after host review | `a02b2f6fdf8312acce1e8818242716b4a1010856555f415cd25852f35365022a` |

## T001 · inspection before edits · 2026-12-19 (+07)

Branch `chore/phase-6-implementation-setup`, HEAD `f5706c133a9499e402220c5bdf9a617a854498ed`, tree `c046b5a189d5bea7c289aacc8cc0c252ecd9bc95`. Initial `git status --porcelain` empty. Reproduce with `git rev-parse 'HEAD^{tree}' HEAD:backend/src HEAD:frontend/src HEAD:backend/prisma/migrations HEAD:backend/prisma/schema.prisma HEAD:specs/006-phase-6-competition-lookup HEAD:context/quality.md` at that revision.

| Inspected object | Git identity |
|---|---|
| Backend source | 42ed304874a4a78dfe75959d59baa66584758a9c |
| Frontend source | df116b271d5e48181080335166267a17225b4a5b |
| Migrations (33 tracked files, 32 migration.sql) | e262b11a6caa1affd6c97a4cb59172bd68e58bdd |
| Prisma schema | 23d96a2756f8b1143119385d78f33f0e08e502fa |
| Approved package with Q131 amendment | fc8ac7b13f25536c551141064c927f8c7dc50683 |
| Quality requirements | be51f8d13b81ce389f837725a1921b04b09cf5c7 |

C20: "No write endpoint, new sporting entity, persistent lookup snapshot or schema migration is introduced."
This is a tracked-source baseline, with no database deployment inference. FR-010 keeps bulk export and PHASE 7–10 workflows outside scope.

## Authority and gates

[Context](../../../context/README.md) v2 Q98 and subsequent decisions preserve Vietnamese PDF authority. [Approval register](../../../specs/006-phase-6-competition-lookup/approval.md) covers the December 17 spec, plan and tasks. [D121](../../../context/use-cases/publication.md#d121---public-u21-category) amends category disclosure under Q131-A. [UI review](ui-review.md) records separate layout approval before rendering. [Quality](../../../context/quality.md), D097/D098 and [verification protocol](../../../specs/006-phase-6-competition-lookup/verification.md) govern FR-083–086 and SC-014.

No inherited PHASE 4 or D105 waiver. HQ-02 remains FAIL. HQ-01 full (20 clubs, 38 rounds, 380 matches, ≥600 profiles) and HQ-03 historical (≥10 seasons, ≥3,800 matches) each require 20 total VUs, 1 minute warm-up and 10 measured minutes. Each named group requires ≥95% correct within 2 seconds including errors in its denominator. Require actual Ubuntu 24.04, 4 vCPU, 8 GiB, SSD, Docker Engine/Compose v2 and Caddy 2. Local Windows inspection (Node 24.14.0, pnpm 10.33.2) does not qualify.

## Per-run record schema

- Identity — task, FR/SC, UTC interval, operator/reviewer, commit, working diff and untracked file digests, migration tree, environment purpose, OS/resources, runtime/tool/database/browser versions and trusted HTTPS setup.
- Input — isolated target aliases, reset sequence and ownership, profile, seed, codes, regulation/version and totals, clock mode/trustedNow, normalized facts and counts, independent expected cases, source revision, manifest digest and authorized synthetic/licensed media provenance, sizes and checksums (20 logos, 300 chosen portraits). Compare two cycles. Simulated terminal facts prove no approval workflow.
- Execution — exact safe commands and variable names, actual outcomes and denominators, sanitized artifacts, defects, interruptions, failed attempts and linked reruns, separate source/browser timings and dashboard/media cost, decision and residual gates. Omit secrets, connection strings and sensitive captures.
- Pending — root CI and PHASE 1–5 regressions, PostgreSQL races, U01–U12 UI/direct probes, real Chrome/Edge at 360×800, 768×1024 and 1366×768, four ≤30 s/≤3 action journeys, authorized assets, reference load, operator inputs, explicit acceptance and PHASE 10 five-user observation. See [quickstart](../../../specs/006-phase-6-competition-lookup/quickstart.md). No acceptance or status change.

## T003 · local functional preparation · 2026-12-19 (+07)

At the T001 revision plus the working changes in phase-6-lookup.ts, phase-6-expected-results.ts, phase-6-fixture-guards.spec.ts and phase-5-schema.ts. Synthetic source facts only. The shared PHASE 5 schema builder accepts an optional slot and retains its original fixed time by default.

- In an isolated test process set NODE_ENV=test. Use TEST_DATABASE_URL (whistle_test_phase6_integration*) with PHASE6_MEDIA_ROOT=.verification/phase-6/media-integration or PHASE6_TEST_DATABASE_URL (whistle_test_phase6_functional*) with .verification/phase-6/media-functional. Optional lowercase alphanumeric run suffix after a hyphen. Leave DATABASE_URL unset or distinct. Never pass an operational connection to seed.
- After the foundation reset, integration and browser profiles seed two synthetic accounts internally. Provide two accounts for standalone functional preparation. For integration or standalone runs, call `const fixture = prepareLookup(process.env)` and `const run = await fixture.seed()`. The returned bindings supply actual season, club, player, match and report IDs. Use them in place of normalized codes/IDs for database reads. Preserve fixture.manifest and run.bindings together. The fixture refuses existing seasons or nonempty media roots. The acknowledged reset replaces the in-process scenario, clock and one-shot barriers. It cannot erase a database or media root. Independent suites own foundation resets. Scenario mutations, unavailable sources and races are controlled inputs for follow-up tests, not simultaneous baseline database states.
- Local `pnpm --filter @whistle-epl/backend test:unit --runTestsByPath tests/unit/phase-6-fixture-guards.spec.ts` passed 8/8 including two normalized reset comparisons. ESLint and Prettier ran on the changed fixtures/test. Initial sandbox realpath refusal required an unrestricted rerun. Red runs included missing fixture, clock and oracle, followed by corrected circular typing and a transient malformed path expression.
- Local smoke via an ephemeral driver calling the interface above on two fresh loopback PostgreSQL 17 databases with 32 migrations. First seed and refusal on repeat succeeded. Final run additionally verified 103 seasons, 8 approved clubs and 1 pending, 1 unpublished draft item, 23 qualifying registrations for 21 distinct players, 21 published matches, 6 official reports, 8 media records and 7 synthetic WebP files. Synthetic pixel SHA-256 e28b49ecf36cb9f212bb6513db2044b824f206f5a4652eeb89925de7e19bfcb9. Intentional corrupt metadata and deleted bytes are denial inputs. Earlier smoke failures included invalid synthetic account hash, missing pending report transition and missing draft participation basis. Corrected without changing schema or disabling constraints.
- No upstream workflow, public HTTP, managed delivery, browser, performance, full regression or acceptance result is inferred. [T019](t013-t019-publication.md) supplies browser binding and T058 owns the full/historical CLI.

## PR #376 · T003 regression checks · 2026-12-19 (+07)

Tested changes recorded in a63a82406654e0cac3a81a242a7bf507f1f4b0a9. Reviewed against d711d62f52dbe2df295eb24bf6667965b534873e. Scope covers fixture preparation and its tests. No change to application source, migrations, business rules, phase acceptance or public reads.

The initial snapshot failed with 503 DEPENDENCY_UNAVAILABLE. After preparing the statistics basis the regression test exposed missing keeper IDs. The stadium test initially found one shared ground instead of eight. The fixes reuse the PHASE 5 exclusive-lock initialization step, map KA–KH to the seeded players and supply each home ground before the immutable schedule snapshots are created. PHASE 5 callers still default to one shared ground. Expected results remain independent.

The fixture returns only after both source commit and statistics preparation succeed. Before commit it attempts rollback and every owned file cleanup, preserving the original error. A lost commit response requires reconciliation before deleting files. After confirmed commit, CommittedLookupSeedError.run carries the seed identities if statistics initialization fails. The suite uses these identities and its dedicated reset for teardown.

Local Windows with Node 24.14.0, pnpm 10.33.2 and disposable loopback PostgreSQL 17.11. Use NODE_ENV=test and the dedicated migrated TEST_DATABASE_URL (whistle_test_phase6_integration*). The PHASE 6 suite skips generic targets. No operational URL or credentials are needed in this document.

- `pnpm --filter @whistle-epl/backend test:integration --runTestsByPath tests/integration/phase-6-fixture-seed.spec.ts` passed 4/4 on the final fixture. Covers post-commit failure recovery under maintenance, all eight venues across 21 matches, all goalkeeper bindings and the verified StatisticsQueryService snapshot for six reports, ranks, points, goals and clean sheets.
- The combined run with the earlier three T003 tests, phase-5-statistics.spec.ts and phase-5-schema.spec.ts passed 74/75. PHASE 5 statistics passed 12/12. The schema lost-CREATE-response probe timed out dropping a child database. Rerunning `pnpm --filter @whistle-epl/backend test:integration --runTestsByPath tests/integration/phase-5-schema.spec.ts` on separate PostgreSQL 17.11 tmpfs storage passed 60/60 with unchanged checks and timeouts. This is local correctness evidence only.
- `pnpm --filter @whistle-epl/backend test:unit --runTestsByPath tests/unit/phase-6-fixture-guards.spec.ts tests/unit/phase-5-schema-cleanup.spec.ts tests/unit/phase-5-fixture-guards.spec.ts` passed 19/19, including simultaneous rollback and unlink failures. Backend typecheck and targeted ESLint and Prettier checks on the five changed TypeScript files passed. No hosted CI, browser or full regression result is inferred.

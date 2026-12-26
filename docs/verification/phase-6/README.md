# PHASE 6 verification index

## T068 · Evidence map for the 26 December review

Read [regression](regression.md) for the current checkout and [acceptance](acceptance.md) for the decision record. The [Task coverage table](../../../specs/006-phase-6-competition-lookup/tasks.md#requirement-coverage) maps each of the 86 FRs and 14 SCs to individual Tasks. Join by Task ID to the [Issue register](../../../specs/006-phase-6-competition-lookup/approval.md) for dependencies and to the runs below for observed results. Ranges are inclusive. A report identifies its own tested revision. Later changes do not inherit earlier passes.

**Current published review.** T067–T069 evidence is published at `fb5d1ba` on `refs/heads/chore/phase-6-final-acceptance` ([T067–T069 publication](t067-t069-publication.md)); `#372`–`#374` are verified `CLOSED`/`COMPLETED` (**69 CLOSED / 0 OPEN**). Across attempts, [10 prior workflows and 22 lookup cases](regression.md) passed on the production build from `2ae4825`. The latter include two UC19 repeats using the corrected test. Retain the interrupted local suites, diagnostic time limits and intermittent waits. Review narrowed the U21 disclosure statement to registration category and separated the missing US4 example from the observed split below.

| Requirements and business cases | Tasks / Issues | Evidence and limits |
|---|---|---|
| FR-001–010, public access, safe responses and source ownership | T001–019 / #306–324 | [Setup and designs](t001-t003-publication.md), [admission and queries](t004-t008-publication.md), [projections](t009-t012-publication.md), [media and shell](t013-t019-publication.md). Test authorization separately from navigation. |
| FR-011–020, BM4.1 across UC15/21/23 | T020–024 / #325–329 | [US1](us1.md) season choice, general information, publication and empty states |
| FR-021–032, BM4.4, UC15 and UC21 | T025–030 / #330–335 | [US2](us2.md) filters, venue, schedule changes and current official match details |
| FR-033–040, BM4.2, UC23 | T031–036 / #336–341 | [US3](us3.md) seasonal clubs, roster counts, names and links |
| FR-041–054, BM4.3, UC23 | T037–042 / #342–347 | [US4](us4.md) representative membership, aliases, history, attribution and exclusions |
| FR-055–064, UC21/23 | T043–048 / #348–353 | [US5](us5.md) standings, achievements, ties and correction visibility |
| FR-065–072, DASHBOARD-01 across all three UCs | T049–054 / #354–359 | [US6](us6.md) previews, counters, block isolation and aggregation cost |
| FR-073–082, all journeys | T055–062 / #360–367 | [Direct access, races, media, reset](t055-t058.md) and [automated checks](automated.md), including timeouts and repeats |
| FR-083–086, verification | T063–066 / #368–371 | [Publication](t063-t066-publication.md), browser, both failed local campaigns and media drill below |
| FR-083–086, review | T067–069 / #372–374 | [Prior owners](regression.md), this index, [decision record](acceptance.md) and [publication and closure](t067-t069-publication.md). GitHub read-back on 26 December verified 69 closed and 0 open (`#372`–`#374` closed as `COMPLETED`, up from 66/3 prior to closure). |

### Success criteria and reproducibility

| Criterion | Observation | Outstanding limit |
|---|---|---|
| SC-001, SC-003, SC-006, SC-007, SC-011 | [T062](automated.md) reports 102 backend, 51 frontend and 45 PostgreSQL cases across attempts. Use the six story reports for field oracles, temporal membership, literal search, pagination restart, old/new official reads and unavailable versus empty data. [T063](browser.md) exercises publication and correction. | Counts span retries and revisions. |
| SC-002, SC-008 | [U01–U12 and journeys](browser.md) covered Chrome and Edge at 360×800, 768×1024 and 1366×768. 17/20 initially passed, then three targeted repeats passed. | Keep the retry alert, HTTP 502 and delayed profile link in the record. |
| SC-004, SC-005 | [Full](hq01.md) and [historical](hq03.md) each failed all five groups, exit 99. Complete manifest SHA-256 values start with `0790a5ebf4e2` and `da0416ce8f0b` respectively. | [Local fix and retest](local-demo.md) covers one to three viewers. D097 remains open. |
| SC-009, SC-012 | [Reset comparison](t055-t058.md) and [delivery](media.md) cover matching synthetic facts, 20 logos, 300 portraits, 300 null references and isolated recovery. | Repeated tiny WebP bytes establish delivery, not production bandwidth or asset rights. |
| SC-010, SC-013 | [Dashboard](us6.md) and [browser N1–N4](browser.md) separate source work from browser elapsed time. Navigation used 2/1/3/2 actions within 30 seconds on successful observations. | PHASE 10 owns five actual users × four tasks at ≥80%. |
| SC-014 | [Commands and environment](../../../specs/006-phase-6-competition-lookup/quickstart.md), [regression](regression.md) and [acceptance](acceptance.md) | Local runs, hosted CI and human approval are separate decisions. |

### Scenario and review cross-check

Scenario numbers follow the [Specification](../../../specs/006-phase-6-competition-lookup/spec.md#edge-cases). The links identify the story runs and supporting scenarios. They do not imply a separate test invocation per row.

| Scenarios | Cases to inspect | Run |
|---|---|---|
| US1/1–6 · EC01 | No seasons, future/default ties, explicit selection, Vietnam date boundary, empty versus unavailable sources and Closed history | [Season](us1.md) |
| US2/1–8 · EC02–04 | Combined filters, invalid targets, null and returned slots, stable fixture identity, unofficial scores, pending and approved UC19, changed pages | [Match](us2.md), [workflow](browser.md) |
| US3/1–6 · EC05, EC10 | Approved season snapshots, zero and over-25 counts, repeated stints, current logo removal and count/list agreement | [Club](us3.md), [media](media.md) |
| US4/1–9 · EC05–07, EC09 | No appearance, half-open transfer instant, same-season aliases and accents, invalidated membership, corrections and temporal restarts | [Player](us4.md), [races](t055-t058.md). T072 adds the AC6 HTTP example of 6 goals split 3/3 after A → B → A to the earlier 2-goal case. |
| US5/1–7 · EC04, EC07–08 | Current results only, shared ranks, no positive leader, own goals, goalkeeper attribution, corruption versus insufficient data, statistical identity without media rights | [Statistics](us5.md) |
| US6/1–7 · EC09, EC11–12 | Preview cutoffs, tied leaders, absent news capability, independent refresh/error states, mobile and internal authority | [Dashboard](us6.md), [denial matrix](browser.md). Actual news publication remains deferred. |

Review history includes [PR #388](t055-t058.md#pr-388-revision-checks) on Allow headers, session timing and incomplete resets, [PR #389](automated.md#pr-389-follow-up--2026-12-25-07) on unexpected fields and standings identity, and the [post-campaign repairs](local-demo.md). Preserve the earlier 502s and timeouts even where repeats passed. The [current regression record](regression.md) covers the subsequent admission and presentation changes.

### Earlier checkpoints

[T067–T069 publication and Issue status](t067-t069-publication.md) · 69/69 approved Tasks complete and published at `fb5d1ba`. GitHub verified 69 CLOSED / 0 OPEN.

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

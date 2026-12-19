# PHASE 6 verification index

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

[Context](../../../context/README.md) v2 Q98 and subsequent decisions preserve Vietnamese PDF authority. [Approval register](../../../specs/006-phase-6-competition-lookup/approval.md) covers the December 17 spec, plan and tasks. [D121](../../../context/use-cases/publication.md#d121---public-u21-category) amends category disclosure under Q131-A. [UI review](ui-review.md) requires separate explicit approval before rendering. [Quality](../../../context/quality.md), D097/D098 and [verification protocol](../../../specs/006-phase-6-competition-lookup/verification.md) govern FR-083–086 and SC-014.

No inherited PHASE 4 or D105 waiver. HQ-02 remains FAIL. HQ-01 full (20 clubs, 38 rounds, 380 matches, ≥600 profiles) and HQ-03 historical (≥10 seasons, ≥3,800 matches) each require 20 total VUs, 1 minute warm-up and 10 measured minutes. Each named group requires ≥95% correct within 2 seconds including errors in its denominator. Require actual Ubuntu 24.04, 4 vCPU, 8 GiB, SSD, Docker Engine/Compose v2 and Caddy 2. Local Windows inspection (Node 24.14.0, pnpm 10.33.2) does not qualify.

## Per-run record schema

- Identity — task, FR/SC, UTC interval, operator/reviewer, commit, working diff and untracked file digests, migration tree, environment purpose, OS/resources, runtime/tool/database/browser versions and trusted HTTPS setup.
- Input — isolated target aliases, reset sequence and ownership, profile, seed, codes, regulation/version and totals, clock mode/trustedNow, normalized facts and counts, independent expected cases, source revision, manifest digest and authorized synthetic/licensed media provenance, sizes and checksums (20 logos, 300 chosen portraits). Compare two cycles. Simulated terminal facts prove no approval workflow.
- Execution — exact safe commands and variable names, actual outcomes and denominators, sanitized artifacts, defects, interruptions, failed attempts and linked reruns, separate source/browser timings and dashboard/media cost, decision and residual gates. Omit secrets, connection strings and sensitive captures.
- Pending — root CI and PHASE 1–5 regressions, PostgreSQL races, U01–U12 UI/direct probes, real Chrome/Edge at 360×800, 768×1024 and 1366×768, four ≤30 s/≤3 action journeys, authorized assets, reference load, operator inputs, explicit acceptance and PHASE 10 five-user observation. See [quickstart](../../../specs/006-phase-6-competition-lookup/quickstart.md). No acceptance or status change.

## T003 · local functional preparation · 2026-12-19 (+07)

At the T001 revision plus the working changes in phase-6-lookup.ts, phase-6-expected-results.ts, phase-6-fixture-guards.spec.ts and phase-5-schema.ts. Synthetic source facts only. The shared PHASE 5 schema builder accepts an optional slot and retains its original fixed time by default.

- In an isolated test process set NODE_ENV=test. Use TEST_DATABASE_URL (whistle_test_phase6_integration*) with PHASE6_MEDIA_ROOT=.verification/phase-6/media-integration or PHASE6_TEST_DATABASE_URL (whistle_test_phase6_functional*) with .verification/phase-6/media-functional. Optional lowercase alphanumeric run suffix after a hyphen. Leave DATABASE_URL unset or distinct. Never pass an operational connection to seed.
- After suite foundation reset with two synthetic accounts, use `const fixture = prepareLookup(process.env)` and `const run = await fixture.seed()`. The returned bindings supply actual season, club, player, match and report IDs. Use them in place of normalized codes/IDs for database reads. Preserve fixture.manifest and run.bindings together. The fixture refuses existing seasons or nonempty media roots. The acknowledged reset replaces the in-process scenario, clock and one-shot barriers. It cannot erase a database or media root. Independent suites own foundation resets. Scenario mutations, unavailable sources and races are controlled inputs for follow-up tests, not simultaneous baseline database states.
- Local `pnpm --filter @whistle-epl/backend test:unit --runTestsByPath tests/unit/phase-6-fixture-guards.spec.ts` passed 8/8 including two normalized reset comparisons. ESLint and Prettier ran on the changed fixtures/test. Initial sandbox realpath refusal required an unrestricted rerun. Red runs included missing fixture, clock and oracle, followed by corrected circular typing and a transient malformed path expression.
- Local smoke via an ephemeral driver calling the interface above on two fresh loopback PostgreSQL 17 databases with 32 migrations. First seed and refusal on repeat succeeded. Final run additionally verified 103 seasons, 8 approved clubs and 1 pending, 1 unpublished draft item, 23 qualifying registrations for 21 distinct players, 21 published matches, 6 official reports, 8 media records and 7 synthetic WebP files. Synthetic pixel SHA-256 e28b49ecf36cb9f212bb6513db2044b824f206f5a4652eeb89925de7e19bfcb9. Intentional corrupt metadata and deleted bytes are denial inputs. Earlier smoke failures included invalid synthetic account hash, missing pending report transition and missing draft participation basis. Corrected without changing schema or disabling constraints.
- No upstream workflow, public HTTP, managed delivery, browser, performance, full regression or acceptance result is inferred. T019 owns browser binding and T058 owns the full/historical CLI.

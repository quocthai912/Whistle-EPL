# T004 — Results schema test-first authoring

Date: 2026-12-10 (Asia/Bangkok). Review base:
`d0463816e8721a5aa7bf6fa3a147c027023fd91f` on
`feat/phase-5-results-foundation-t004`. T004 test authoring for
[#214](https://github.com/quocthai912/Whistle-EPL/issues/214) is verified published at
[`0ca104824cf96c7dba9901662140f495d1bb133c`](https://github.com/quocthai912/Whistle-EPL/commit/0ca104824cf96c7dba9901662140f495d1bb133c) on live `refs/heads/feat/phase-5-results-foundation-t004`;
see [publication verification](t004-publication.md). This is published test authoring,
not installed Results schema or PHASE 5 software acceptance. T005–T010 remain responsible for schema,
integrity guards and real providers.

## Intent and agreed interfaces

[T004](../../../specs/005-phase-5-results-statistics/tasks.md) explicitly asks for
failing scoped-FK/immutable-content/source-catalog migration tests. Its approved
completion criterion is authoring the behavioral tests and observing their
expected initial failure, not implementing their dependencies early. Sources:
[spec](../../../specs/005-phase-5-results-statistics/spec.md),
[data model](../../../specs/005-phase-5-results-statistics/data-model.md),
[plan](../../../specs/005-phase-5-results-statistics/plan.md),
[verification](../../../specs/005-phase-5-results-statistics/verification.md).

Before test authoring, the user explicitly confirmed both seams and HEAD as the
review base: SQL against actually migrated PostgreSQL, and the existing source
catalog/discovery interface. SQL checks expose local relational integrity and
retention, not HTTP authorization or end-to-end business workflows. Source
discovery checks expose installed/absent/partial/failed schema evidence, not
working Results providers or future UC22 functionality. No production code,
Prisma schema or published migration is changed.

## Isolation and reproduction

Windows host; Node 24.14.0, pnpm 10.33.2, PostgreSQL
17.11 (Debian 17.11-1.pgdg12+2). A new disposable PostgreSQL container uses the
already installed image
`sha256:839fbb5a4942a7758dd93e18b42ea5649807491a0545b5eeeb8f0b8bb11857a5`,
random protected credentials, an ephemeral loopback-only port and the dedicated
`whistle_test_phase5_integration` control database. The operational/demo database
is not used. Credentials are omitted from this evidence and test output.

Set `NODE_ENV=test` and a protected `TEST_DATABASE_URL` admitted by
`selectPhase5TestProfile('integration')`. The test role needs CREATE DATABASE.
The suite admits a separate random `whistle_test_phase5_integration_schema_*`
database, applies every published migration before `202612100001`, populates
two synthetic seasons with four stable published Matches and retained schedule
snapshots, then applies all later migration directories in order. SQL runs
unmodified in the disposable database's real `public` schema, including the
PHASE 4 restore/search-path amendment. No published SQL is rewritten or skipped.

Each test rolls back its own writes. Rejection probes use savepoints and flush
deferred constraints. Only integrity SQLSTATEs are accepted: missing relation
`42P01` and missing column `42703` cannot pass a rejection test. The suite closes
connections and drops only its admitted, randomly named database; it neither
resets the control database nor changes operational data.

From the repository root, with that protected environment selected:

```powershell
pnpm --filter @whistle-epl/backend run test:integration --runTestsByPath tests/integration/phase-5-schema.spec.ts
pnpm exec eslint backend/tests/integration/phase-5-schema.spec.ts
pnpm --filter @whistle-epl/backend run typecheck
pnpm exec prettier --check backend/tests/integration/phase-5-schema.spec.ts
```

Safe local raw output is retained under ignored `.verification/t004/`.

## Behavioral inventory and observed RED

| Contract | Coverage |
|---|---|
| FR-001 / C03 | Existing wrong-season Match, wrong-Match version parent, other-case Draft pointer/predecessor/correction baseline, other-Match schedule basis. |
| FR-005 / C04/C08/C10 | Incomplete Draft allowed, one case per Match, duplicate pending rejection, immutable submitted scalar/child/editor content and retained withdrawal history. |
| FR-014 / C14/C15/C18/C20 | Exact player/club/season/registration-version links; same-report events; goal/card catalog context; distinct equal-looking event IDs; retained schedule basis. |
| FR-026 / C03/C12/C13 | Nonconfirmed official-pointer rejection plus independent PostgreSQL catalog assertions for the scoped Match official pointer and same-case predecessor/correction baseline. State-only guards cannot substitute for these scoped FKs. |
| FR-058 / C41 | Real installed Results table inventory, installed schema without adapter unavailable; absent/partial/failed discovery fault cases with no fabricated successful provider. |
| FR-062 / C05/C40/C42 | Populated PHASE 4 identity and null defaults after upgrade, six immutable Match structure fields, retained Match/schedule history. |
| FR-065 / SC-004/010/014 | Guarded real PostgreSQL migrations, savepoint/rollback rejection checks, explicit source availability and legacy regression evidence. These are scoped schema checks, not full official-transaction fault or later acceptance campaigns. |

Initial execution: **31 tests: 21 expected RED, 10 PASS; Jest exit 1**.
The 21 RED results are 18 missing `match_report_case`/report schema cases, one
missing Match actual-field case, one empty Results-owned catalog and one actual
source still correctly reporting `VERIFIED_NOT_INTRODUCED` rather than the
future installed-without-adapter state. The 10 passing checks are six legacy
Match identity checks, one retained Match/schedule-history check and three
source-discovery absence/partial/failure controls. Setup and teardown completed;
there was no connection, fixture, syntax or cleanup failure.

Full integration will remain RED until the dependent implementation exists.
No skip, expected-failure wrapper, artificial production stub or weakened
assertion converts this authoring milestone into a software PASS.

## Quality, review and convergence

The initial Standards review found one medium issue; Spec found three medium
issues (one shared with Standards). All were corrected and independently
rechecked: a separate PostgreSQL catalog assertion proves the scoped official,
predecessor and baseline FKs without relying on Draft state rejection; both
event families now reject an alternate approved catalog in the same season;
the Pending fixture uses an approved regulation effective at actual kickoff,
with an independent recorded decider. The applicable regulation is assigned
before child events are created. Historical fixture approval is not UC06
workflow acceptance. Constraint names and unspecified official-snapshot shapes
are not invented as test requirements.

Final execution after these corrections: **32 tests: 22 expected RED, 10 PASS;
Jest exit 1; zero runtime-error suites**, 24.697 seconds. The additional RED is
the independent scoped-FK catalog assertion, which finds no report FKs before
the Results migrations exist. The other 21 failures have the same missing
schema/future-introduction causes as the initial run. Setup, historical fixture
creation and teardown succeeded on PostgreSQL 17.11. Safe final raw results:
`.verification/t004/schema-final.log` and `schema-final.json` (ignored).
The tested final source SHA-256 is
`4ea6613e46ae048ad472617cdd0c5d3f0c0333dcbc167e8a00ad341c21605440`.
Post-run PostgreSQL inspection found **zero** remaining suite-created schema
databases; the disposable T004 container was then removed successfully.

| Check | Actual result |
|---|---|
| Targeted ESLint | PASS, exit 0. |
| Backend TypeScript typecheck | PASS, exit 0. |
| Targeted Prettier check | PASS, exit 0. |
| Existing PHASE 5 profile/reset guard unit tests | PASS 4/4, exit 0. |
| Independent Standards review/recheck | 0 open findings; no actionable baseline smells. |
| Independent Spec review/recheck | 0 open findings; all three initial findings resolved. |

At the original authoring/review milestone, HEAD equalled the fixed review base
and `git log <base>..HEAD` was empty. That task did not authorize a commit, so
the review covered the working tree
against that base, including the added files via `git diff --no-index -- NUL
backend/tests/integration/phase-5-schema.spec.ts`, rather than claiming an empty
three-dot commit diff was reviewed.

Scoped convergence checks the 10 T004 FR/SC references, 15 relevant constraint
clauses (C03/04/05/08/10/11/12/13/14/15/18/20/40/41/42), five applicable plan
obligations (pinned stack, additive SQL, typed retained history, honest sources,
isolated PostgreSQL evidence) and all five Constitution principles as they
apply to test authoring. **No remaining T004 authoring gaps; no Convergence
tasks appended.** The full feature remains incomplete: T005–T069 already own
the missing implementation and later verification, so this scoped check does
not duplicate or mark those tasks complete. `tasks.md` is unchanged by the
convergence check itself. `.specify/extensions.yml` is absent; implementation
and convergence pre/post hooks are therefore skipped.

T004 is complete and verified published as an observed RED-authoring milestone
(4/69 Tasks complete and published). #214 is verified CLOSED/COMPLETED, 1/1 criterion checked, `completed` present and `ready-for-agent` absent, with [one evidence comment](https://github.com/quocthai912/Whistle-EPL/issues/214#issuecomment-7592990378).
New publication/closure synchronization edits are local until separately
committed/pushed; earlier authoring results above are unchanged. PHASE 5 business software remains NOT_STARTED and its
acceptance checklist is preserved. No full-feature convergence, green
integration, browser/load/recovery campaign or PHASE acceptance is claimed.

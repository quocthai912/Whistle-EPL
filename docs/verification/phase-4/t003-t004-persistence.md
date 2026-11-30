# PHASE 4 T003–T004 persistence verification

**Current publication follow-up, 2026-11-30:** The repair and T005–T007 are published at [dca3752](https://github.com/quocthai912/Whistle-EPL/commit/dca37522cd4e1d59a347df615b6869225cdbde0a) on "feat/phase-4-scheduling-foundation". All original T003–T004 tested identities remain unchanged; existing closure remains valid. See [current publication evidence](t003-t007-publication.md). This report retains its original assessment/history; current tracker synchronization is verified: #153–#155 CLOSED/COMPLETED with all eight criteria checked; #151–#152 retain verified closure and supplemental evidence.

**Later T003–T007 verification:** [Foundation evidence](t003-t007-foundation.md) records the final 44-suite / 286-test local pass. The scoped publication and reset-only history below remain unchanged as historical evidence.

Assessment: 2026-11-30 (Asia/Bangkok). Scope: [T003 and T004](../../../specs/004-phase-4-scheduling/tasks.md), Issues [#151](https://github.com/quocthai912/Whistle-EPL/issues/151) and [#152](https://github.com/quocthai912/Whistle-EPL/issues/152). Governing sources: approved [Specification](../../../specs/004-phase-4-scheduling/spec.md), [Plan](../../../specs/004-phase-4-scheduling/plan.md), [data model](../../../specs/004-phase-4-scheduling/data-model.md), [verification matrix](../../../specs/004-phase-4-scheduling/verification.md), Constitution and D082/D092/D095.

**Subsequent full-CI correction, 2026-11-30:** The scoped 23-case database results below did not exercise the shared fixture reset against public with all 18 migrations. Hosted run `46438194601` exposed that omission. The reset repair, before/after memory measurements and complete 259-case integration result are recorded in [CI diagnosis](ci-postgres-diagnosis.md). Persistence/schema tests remain green, but the full suite is not green: source/provider integration remains with T006–T007. Historical test results and publication identities below are preserved; they must not be read as full CI acceptance.

## Execution identity and outcome

Implementation was originally reviewed in the clean worktree on `feat/phase-4-scheduling-persistence` against `87af518cb6eb186181a302da68d003484e759e30`, using the user-confirmed Prisma/PostgreSQL seam and review of then-uncommitted changes. It is now published at [76c35e6](https://github.com/quocthai912/Whistle-EPL/commit/76c35e6eae89bc3f069ae2e07990083f43f7839b); this original execution report was published at [c7f3f53](https://github.com/quocthai912/Whistle-EPL/commit/c7f3f535f39b012f5a1435ec8cef3b0f19d92990). The live remote ref and all seven published blobs match the tested implementation/document snapshots; see [publication and per-criterion evidence](t003-t004-publication.md) and [manifest](t003-t004-publication.json). Issues #151/#152 were read back CLOSED/COMPLETED with 3/3 and 4/4 criteria checked, `completed` labels, no `ready-for-agent`, and one verified completion comment each; see the publication report for the criterion mapping and observed tracker state. New synchronization edits are local until separately committed/pushed.

Added 13 typed scheduling models and two additive migrations, `202611300001_phase4_initial_schedule` and `202611300002_phase4_match_changes`. All 16 accepted migrations are unchanged. Prisma relations use scoped compound keys for season, case, application, participation, item, Match, origin and current pointers. Supporting unique keys on existing ClubApplication/ClubApplicationVersion bind the exact Club/application/version/home-ground context. Match.initialVersionId is a relational supporting key: it binds the approved item to its originating version and initial revision, rather than relying on an untyped snapshot reference.

T003–T004 are implemented, verified and published. PHASE 4 remains `IN_PROGRESS`; its acceptance checklist and all later-task gates remain unchanged. There are no Scheduling writers/controllers, result/report stubs, score columns, new dependencies or UI changes in this increment. At this original increment, T005–T007 gated actual source registration and writer exposure. Their foundation adapters are now published; workflow writers/controllers remain with later Tasks. Temporary-schema replay does not claim successful migration/startup of an operational application with those future providers.

## Isolated environment and seam

Windows; Node `24.14.0`, pnpm `10.33.2`, Prisma/client `7.10.1`; the existing PostgreSQL `17.11` test container `whistle-phase4-tests`, label `whistle.environment=isolated-phase4-test`, bound to `127.0.0.1:55444`. Target: `whistle_test_phase4_integration`, admitted by `assertIsolatedTarget` with `NODE_ENV=test`. Credentials remain in ignored protected local configuration and are not reproduced here.

Each schema suite replays migrations in its own randomly named temporary schema on that target and drops only that schema afterward. New scheduling tables were not deployed into the persistent public schema. The dedicated browser/restore databases were not mutated. No operational database was used. Database tests use parameterized SQL, rollback per case and the generated Prisma client through the same isolated schema; there are no mocked database collaborators. Controlled relational fixtures exercise persistence integrity and do not claim execution of UC08/UC13/UC14 workflows.

## Requirement evidence and remaining owners

| Task / source | Verified persistence behavior | Nonlocal obligations retained |
| --- | --- | --- |
| T003; FR-003–006/029 | UUID v4 identities; default positive bigint revisions starting at 1; positive per-case unique version numbers; one initial case per Season; exact same-season BM1/version/Club/home-ground FKs; directed-pair uniqueness and no self-pairing; selected-basis Club references. | Approved/current BM1 eligibility, configured even N, generation counts and algorithm: T008–T012. |
| T003; FR-006–008 | Generated item structure/basis retained; only time/Stadium allocations mutable in Draft; null allocations save/reload; local round bounds 1–38 and unique Season/round. | The exact `round within 1..2(N-1)` and whole-set structure depend on configured N and remain caller-transaction checks under the model, implemented by T011/T012/T017. No cross-table CHECK or new rule is introduced. |
| T003; FR-008–012/029 | Same-case predecessors/work/approved pointers; one active DRAFT or PENDING per case; explicit state/submission/decision envelopes; seeded preparer editor and immutable membership; submitted content/children and terminal decision history retained. | Authority, contributors inherited on successors, complete submission, independent approval/publication/freeze and final source checks: T012/T017/T018. |
| T004; FR-019–022/029 | Stable Match identity and pairing; unique approvedDraftItemId; exact originating item/version; same-season Round; same-Match current/expected revision FKs; unique Match/revision number and proposal-version/Match; complete ALLOCATED time/Stadium and exactly one typed origin. Change origins reference the exact same-version Match item. | Whole-set eligibility, concurrency, sequential revision assignment and mandatory final current pointer after insertion: T017/T023 under the shared execution contract. |
| T004; FR-020–027 | Single immutable action ALLOCATE/POSTPONE per version; POSTPONE forbids proposed replacement fields; competing cases per Match remain allowed; DRAFT and PENDING siblings are excluded by one partial unique index per case. | Nonempty/complete submitted sets, state transitions, current no-play checks, release/return rules and reviewer authority: T023/T028. |
| T003/T004; FR-024/028/029 | NFC and Unicode code-point limits: reasons/bases/evidence summaries at most 2000 characters; references at most 500. Evidence binds an existing same-version item and successful decision/approver, is separate from proposal content, and is append-only. Both historical snapshot families have validated selective schema-v1 structures and reject unknown/private fields. | Current source/descriptive values and initial full-set snapshot completeness are checked by the future owning writer; public/private access and projection: T018/T024/T031/T034. No public evidence endpoint exists here. |
| T004; FR-030/034 | Injected failure rolls back proposal decision, new revision, Match state/current pointer/revision and evidence together; generated Prisma transaction rollback leaves no created case. No PHASE 5 table/FK is fabricated. | Real workflow/audit/receipt publication rollback and source-availability regression: T005–T007/T016/T021/T022. |

The quoted task constraints are implemented at the appropriate seam: “UUID v4 identity”, “positive bigint, start 1”, “Version numbers are positive integers unique within their case”, “Unique seasonId”, “Unique(version,club)”, “Unique(version,home,away), home != away”, “Unique(seasonId,home,away)”, “unique approvedDraftItemId”, “Unique(matchId,number)”, “exactly one typed origin”, “ALLOCATED requires complete time/Stadium”, “Unique(version,match)” and “At most one active version per case, whether DRAFT or PENDING”. Database FK/UNIQUE/CHECK/retention guards protect local structure; final authority and nonlocal sporting rules remain with the explicitly assigned later writers.

## Snapshot schema v1

`ScheduleVersion.officialSnapshot` contains exactly `schemaVersion`, `source`, `participationBasis` and `stadiums`. The source identifies this ScheduleVersion and its exact regulation version. Each participation entry contains a selective Club descriptor, clubApplicationId, approvedApplicationVersionId and homeStadiumId; each Stadium descriptor contains only id/code/name. Arrays must be nonempty. Exact relational set completeness and current reviewed descriptors remain writer obligations.

`MatchScheduleRevision.officialSnapshot` contains exactly `schemaVersion`, `source`, `homeClub`, `awayClub` and `stadium`. Club descriptors contain id/name/abbreviation; Stadium contains id/code/name. Source contains initialVersionId, approvedDraftItemId and, for changes, changeVersionId. Validation binds these IDs and Club/Stadium identities to the typed Match/revision references. A released revision can retain the former descriptors as historical context. Names/abbreviations follow NFC/name whitespace/length rules; source IDs are UUID v4; unknown fields, including private evidence/contact payloads, are rejected. Descriptors never follow later master renaming. The caller must configure the PostgreSQL schema search path consistently with its Prisma adapter schema when using isolated non-public schemas, as the test client does.

## Executed verification

From the repository root, with the pinned workspace activation and protected isolated environment:

```powershell
pnpm db:validate
pnpm db:generate
pnpm --filter @whistle-epl/backend exec jest --config jest.integration.config.cjs --runInBand --runTestsByPath tests/integration/schema.spec.ts tests/integration/phase-4-schema.spec.ts
pnpm --filter @whistle-epl/backend exec jest --runInBand
pnpm --filter @whistle-epl/backend exec tsc --noEmit
pnpm --filter @whistle-epl/backend run build
pnpm exec eslint backend/tests/integration/phase-4-schema.spec.ts
pnpm exec prettier --check backend/tests/integration/phase-4-schema.spec.ts
pnpm lint
pnpm typecheck
pnpm build
pnpm format:check
```

Results after the review fixes: PostgreSQL suites **23/23 PASS** (15.735 s): 14 scoped persistence tests plus 9 baseline schema tests, including fresh replay, exact Prisma schema parity, intentional-drift detection and populated upstream migration preservation. Full backend unit regression **88/88 PASS**, 13 suites (96.244 s). Prisma validation/generation, backend TypeScript/build and scoped lint/format checks passed. Repository-wide `pnpm lint`, `pnpm typecheck` (including backend, frontend and E2E TypeScript), `pnpm build` and `pnpm format:check` passed, exit 0. Final `pnpm db:validate`, `git diff --check` and `git diff --exit-code 87af518 -- backend/prisma/migrations` passed; all accepted migrations remain unchanged. The build's CommonJS PrismaClient/PrismaPg/pg construction verifier passed. Vite reported its existing >500 kB chunk-size and plugin-timing warnings; no frontend source/bundle configuration was changed for this persistence increment.

TDD evidence: the initial persistence test failed with `relation "schedule_case" does not exist`; the Match slice failed with `relation "match" does not exist`. Successive local-constraint tests failed because invalid writes were accepted, then passed after the corresponding constraints/history guards. Independent review identified permissive snapshot shapes and a parent-action postponement bypass; three affected regressions failed before correction and all 14 scoped tests passed afterward. Test setup corrections: the existing test container was stopped despite Docker Desktop running, and was started; unsupported Array.with usage was replaced with the existing TypeScript target's supported array operation; the Prisma Season fixture adopted the accepted owner's explicit UUID convention. No application behavior was changed to accommodate fixture errors.

## Independent review and scoped convergence

Two read-only agents independently reviewed Standards and Spec against base `87af518` plus the uncommitted files. Standards found one D082 snapshot-structure issue; Spec found one action/nullability issue. Both were reproduced, fixed and independently re-reviewed: **Standards 0 remaining; Spec 0 remaining**. The committed three-dot diff is empty because no commit was requested; review explicitly included the nonempty worktree diff and new files, as authorized by the user.

Scoped reconciliation checked both task definitions and all seven obligation groups above against the current implementation, with the Constitution as governance. No remaining T003/T004 work was found. Whole-feature convergence is not claimed: T005–T040 are existing approved pending work outside this request. No duplicate convergence tasks or empty Convergence section were appended. The prerequisite command resolved this feature; `.specify/extensions.yml` is absent, so no before/after implement or convergence hooks are registered. Historical approvals, PHASE acceptance checkboxes, operational inputs and later-Phase gates remain unchanged.

## Standards

Independent review initially reported one P2 documented-standard finding: D082 requires defined validated historical JSONB structures, while the initial checks accepted a schemaVersion-only object. Initial and Match snapshot shapes/source bindings were strengthened and covered by red-to-green regressions. Re-review: **0 remaining findings**, with no additional hard violations or actionable baseline smells.

## Spec

Independent review initially reported one P2 finding against the model's “POSTPONE has no proposed replacement allocation”: parent Draft action edits could bypass the child-write guard. The chosen action is now immutable within its version, covered by a regression. Re-review: **0 remaining findings**, with no additional T003/T004 gaps or scope expansion.

Totals: Standards 1 resolved / 0 remaining; Spec 1 resolved / 0 remaining. Neither axis has an unresolved worst issue.

## Tested source identities

SHA-256 of the implementation files used by the final database verification:

| File | SHA-256 |
| --- | --- |
| `backend/prisma/schema.prisma` | `cd0e65dd842a032918be739d36a10b9ff84c98b0eaa538201ac2146562d501b4` |
| `backend/prisma/migrations/202611300001_phase4_initial_schedule/migration.sql` | `c11927843ae41dfdffe689915dc9b0f4f77b4d0cb0c263d638b1b6f7a4ca5f1f` |
| `backend/prisma/migrations/202611300002_phase4_match_changes/migration.sql` | `b29d32f4a5a596e028dc643b22f491206720413587cd284136dfdd95f36d79f8` |
| `backend/tests/integration/phase-4-schema.spec.ts` | `fb8ae33ab40699de15b3e8fcdf10170051d83582230c6e606a95f186a9b92574` |

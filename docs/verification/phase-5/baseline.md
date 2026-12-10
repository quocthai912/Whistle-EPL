# PHASE 5 setup, UI design approval and independent oracle — T001–T003

Date: 2026-12-10 (Asia/Bangkok). Original implementation verification read Issues #211–#213 OPEN. The delivery
is now verified published at `01123f808db055dc09df7f5c73382eb337a9ef53` on live
`refs/heads/chore/phase-5-implementation-setup`; all8 blobs and25 source/migration
identities match. [Publication/Issue reconciliation](t001-t003-publication.md)
records #211–#213 verified CLOSED/COMPLETED, all3 criteria checked, correct labels and one evidence comment each. New synchronization edits are local;
no merge, deployment or PHASE acceptance is claimed.

## Identity, inputs and retained gates

- Source/review base: `fd7c77314771f925289b8b17c0308f98ab59e9ef` on
  `chore/phase-5-implementation-setup`; initially clean. User explicitly approved
  this base including uncommitted changes for the Standards/Spec review.
  Base Git tree: `21973a22726ea050e21d64cfe60f49da9f7a61b8`.
- Approved [specification](../../../specs/005-phase-5-results-statistics/spec.md),
  [plan](../../../specs/005-phase-5-results-statistics/plan.md),
  [Tasks](../../../specs/005-phase-5-results-statistics/tasks.md) and
  [approval/Issue register](../../../specs/005-phase-5-results-statistics/approval.md).
  Read-only requirements checklist: 16 checked / 0 unchecked. No
  `.specify/extensions.yml` exists, so before/after implement hooks do not apply.
- PHASE 1–4 acceptance remains its recorded historical evidence, not a new
  regression run. T001 adds no result capability/schema/writer to production.
  Later SC-014 integration/browser/regression gates remain open.
- Windows local verification uses `. ./.verification/tools/activate.ps1`:
  Node 24.14.0 and pnpm 10.33.2. Ambient Node 24.22.3 / pnpm 11.25.0 were detected
  and not used for validation. Manifests/lockfiles are unchanged.
- No DB was connected/reset/migrated, no media deleted, and no protected profile
  or credentials printed. Migration identities below describe committed local
  files, not a database's applied migration ledger. PHASE 5 migrations T005–T008
  do not exist yet; do not mistake the current schema for Results readiness.

## Protected test profiles and reset interface

`backend/tests/fixtures/phase-5-results.ts` exports
`selectPhase5TestProfile(kind, environment?)` and
`resetPhase5Fixtures(kind, acknowledgement, environment?)`. The latter uses the
existing upstream reset only after admission and explicit acknowledgement.
Actual process isolation is rechecked by the upstream reset before connecting.
No runner/application startup imports or automatically executes these functions.

| Profile | Protected environment variable | Required database pathname (optional underscore suffix) | Isolated media root to provision |
|---|---|---|---|
| integration | `TEST_DATABASE_URL` | `/whistle_test_phase5_integration` | `.verification/phase5-integration/media` |
| browser | `E2E_TEST_DATABASE_URL` | `/whistle_test_browser_phase5` | `.verification/phase5-browser/media` |
| performance | `PERFORMANCE_TEST_DATABASE_URL` | `/whistle_test_phase5_performance` | `.verification/phase5-performance/media` |
| restore | `RESTORE_TEST_DATABASE_URL` | `/whistle_test_phase5_restore` | `.verification/phase5-restore/media` |

All targets require `NODE_ENV=test`, PostgreSQL, an explicit port, loopback host,
and `whistle_test_*` names without URL query/fragment. The operational
`DATABASE_URL`, if present, must not alias the test target; use separate protected
process profiles for migrations/backend startup, which consume `DATABASE_URL`.
Supplied test profiles must be distinct even through localhost/IPv4/IPv6 aliases
or different usernames. Invalid companion targets fail closed. Values above are
names to provision, not proof that targets or media directories exist.

The reset acknowledgement is exactly `RESET_ISOLATED_TEST_DATABASE`. Supply it
deliberately per reset; importing/selecting a profile never resets anything.
Browser global setup retains its existing `E2E_RESET_ACK` gate and independent
DB/media admission; set `E2E_MEDIA_ROOT` to the absolute provisioned browser media
root matching its backend. Performance/restore entry points arrive in later Tasks
and must call their profile guard before any mutation. This helper does not claim
to install or execute those tools.

Playwright adds only `**/phase-5-*.spec.ts` to `testMatch`. Existing matchers,
actual `chrome`/`msedge` channels, one worker, trusted local HTTPS, strict TLS and
disabled credential-bearing DOM/trace/screenshot/video diagnostics are preserved.
No PHASE 5 app E2E suite is fabricated by this setup task.

## Synthetic actor manifest

`PHASE5_SYNTHETIC_ACTORS` is a declarative, credential-free manifest. Distinct
slots: initial Results preparer and coeditor; Manager correction preparer;
independent Manager; delegated Results correction preparer; Results Officer in
season B; administrator-only; unassigned account. Each entry declares role/scope
and denial purpose. These are not created accounts or grants. Later guarded
workflow builders must provision real separate synthetic identities and current
authority, retain every contributor and exclude them from independent approval.

## Independent expected-result data

`backend/tests/fixtures/phase-5-expected-results.ts` has no production imports.
Expected sporting values are literals or a single literal per-club/per-GK template,
not calls to the calculator under test. Loops expand synthetic inputs/identities
only. Trace: FR-036–043, SC-002/009, D090; approved
[verification oracle](../../../specs/005-phase-5-results-statistics/verification.md#independent-calculation-fixtures)
and [manual source scenarios](../../../context/phase-5-readiness.md#manual-expected-result-scenarios).

| Scenario | Independent input / expected meaning |
|---|---|
| Ordinary + own goal | 2–0; A3/B0 points; scorer1/own-goal scorer0; only A report GK clean sheet. Pending 1–1 keeps 2–0; approved correction replaces it once with one draw/point each, no clean sheets and shared positive scorer leaders. |
| 0–0 | Both report GKs gain one clean sheet, both clubs one point/shared rank1, no positive scorer recipient. |
| Transfer at T | Old interval ends exactly at T; new starts T. Boundary probes at T−1ms/T retain old shirt9/clubA versus new shirt18/clubB. Two goals before transfer plus one after yield seasonal3 with A2/B1 attribution. Distinct equal-looking events count twice; replay adds none; unrelated season stays empty. |
| Complete N4 | All12 directed fixtures, 3/1/0, Q0/R1. A/B15pts/GD4/GF6; original-group away goals A1/B0 resolve championship; C4pts/D1pt. |
| Complete N6 | All30 directed fixtures exactly as approved. A/B/C18pts/GD4/GF12; original-group H2H A12/B2/C2 and away A2/B2/C0. Final order A,B,C,F,E,D. No recursive B/C calculation. |
| N20 | 20 clubs/38 rounds/380 fixtures/600 profiles. Q4/R3; all matches0–0. Each club38 draws/38pts, all share rank1. Each of20 appearing report GKs38 clean sheets; all share Golden Glove, no scorer recipient. Full20-club H2H still ties; championship/Q/R conclusions unresolved. |

All scenarios explicitly declare 3/1/0/Q/R and official-completion assumptions.
The 20-club profile declares season/calendar/U21/squad assumptions: 25 senior
plus5 U21 profiles per club; only the designated GK appears in each scoreless
report, without inventing an eleven-player requirement. Symbolic IDs must be
mapped to UUID-v4 by later valid report builders. No fixture claims complete
eligibility/catalog/snapshot/media manifests or real approval workflows. N4/N6
are calculation fixtures, not replacements for D097 full-season acceptance.

## Actual validation and limits

The user confirmed the TDD seam before tests were authored: profile/reset admission,
catching incorrect targets, profile aliasing and missing acknowledgement; no DB
or Results business-behavior claim. The observed incremental red runs failed on
the absent module, unsupported profile names, then absent reset export. The first
two slices were individually rerun green. The third bundled alias-rejection and
missing-acknowledgement checks; its red run stopped at the missing reset export,
so a separate historical behavioral red for alias rejection is not claimed. This
is one low-severity deviation from the skill's one-test-per-cycle rule, identified
by independent Standards review. The final focused result is 4/4 PASS. No mocks/private
implementation tests or calculator-mirroring assertions were introduced.

Backend `pnpm --filter @whistle-epl/backend run typecheck`: PASS.
Independent local arithmetic inspection: N4 all12 and N6 all30 results agree with
every literal club total and original-group H2H value. N20 inspection confirms
380 unique directed pairs, ten fixtures/all20 clubs in each of38 rounds, 600
profiles and20 designated GKs. These checks validate authored data, not a future
production calculator.

Static [T002 proposal](ui-design.md) rendered in installed Chrome
158.0.8127.108: seven views at1366×768,768×1024,360×800; no page-wide overflow or
JavaScript errors after fixing the initial mobile editor grid overflow. This is
mockup inspection, not actual application Chrome/Edge acceptance. Local captures
under `.verification/phase5-validation/` contain synthetic display data only;
application credential diagnostics remain disabled.

Additional final checks:

| Executed command / assessment | Actual result |
|---|---|
| `pnpm --filter @whistle-epl/backend run test:unit` | PASS17/17 suites,139/139 tests, including4 new profile/reset checks. |
| `pnpm exec eslint backend/tests/fixtures/phase-5-results.ts backend/tests/fixtures/phase-5-expected-results.ts backend/tests/unit/phase-5-fixture-guards.spec.ts playwright.config.ts` | PASS. |
| `pnpm exec prettier --check` on the same4 files | PASS. |
| `pnpm exec tsc -p tests/e2e/tsconfig.json` | PASS. |
| `pnpm exec playwright test --list` with synthetic loopback profile | PASS94 tests in18 existing files across Chrome/Edge; discovery only, no global setup/reset or app navigation. PHASE5 suites arrive in later Tasks. |
| `git diff --check` | PASS. |

No build, full PostgreSQL integration, live application browser workflow, load,
restore drill or PHASE5 acceptance is claimed by these setup-only checks.

## Standards

Independent read-only agent review against the user-approved base/worktree:
0 blocking code/security findings, 0 actionable code-smell findings. One low
process finding is retained above: the bundled third TDD slice. It is not a
production code defect and cannot be retrospectively described as separate red
cycles. Repository/constitution standards override the heuristic smell baseline.

## Spec

Independent read-only agent review: 0 remaining implementation defects/scope creep
within T001–T003. An initially missing own-goal player's row was corrected in the
BM3 mockup and rechecked. The initial review recorded one pending human
layout-approval gate for T002. The Team Leader subsequently replied
“Duyệt bố cục T002 như đề xuất” on 2026-12-10 (Asia/Bangkok), satisfying that
gate; [ui-design.md](ui-design.md#approval-record) retains the exact approval.
No later frontend layout is implemented here.

## Scoped convergence — T001–T003 only

Assessed the3 selected Task obligations,11 referenced FRs (036–043,060,065,066),
4 referenced SCs (002,008,009,014),4 applicable plan decisions (profile isolation,
pinned-tool reuse, independent calculation oracle, UI audit/approval) and all5
constitution principles, limited to setup/proposal/oracle work. Later behavioral
acceptance under these references is not claimed satisfied.

| Finding | Type / severity | Source | Evidence / disposition |
|---|---|---|---|
| F1 (resolved) | historical partial / LOW | T002; FR-060; plan UI gate | Concrete audited7-view proposal explicitly approved by the Team Leader. No remaining work in T002. |

Final counts: missing0 / partial0 / contradicts0 / unrequested0; no open severity.
Scoped result: converged for T001–T003 only. No buildable gap remains in these3
Tasks. Full-feature `$speckit-converge` is not
claimed: existing T004–T069 are intentionally outside the user's selected scope,
and their unfinished work has not been duplicated as new Convergence tasks.
`tasks.md` receives no Convergence section. The prerequisite resolver was run
with `-RequireSpec -RequireTasks -IncludeTasks`; no before/after converge hooks
exist. This scoped reconciliation does not declare the whole feature converged.

T001–T003 are marked `[X]` (3/69), with publication verified after actual T002
approval. Tracker synchronization is verified in the linked publication report: #211–#213 CLOSED/COMPLETED with all3 criteria checked. All PHASE progress
checklist markers/statuses and retained operational gates remain unchanged.

## Migration file identities (SHA-256)

The following local identities were measured for this setup delivery; no migration
was created, rewritten or applied by T001–T003.

| Committed migration | SHA-256 |
|---|---|
| `202610280001_identity_security` | `378beb4460e493d87b06f97e0285186010dc9bf3e5c1f01555f06032fce3c152` |
| `202610280002_authority` | `e962c6228838b6a1e3ca1276e0172f9c28c9c1eacee0b9185dade5e90fb95778` |
| `202610280003_delegation` | `cb2f3b1874a189c0ab576245d25dce12dc74f626f997f4d5161ccd696283164e` |
| `202610280004_audit_operations` | `dacf1b10571dd114821f131c2a3fea1466ce74e481d4e171ad92e5ca5425eb28` |
| `202610290001_delegation_history` | `c999561d47d43988b3521bb15b4695edcff4dd22118027d528f8f7f7f088d65c` |
| `202610290002_login_failure_sequence` | `303b589c692f8dd8d10f041ca4c24e64bb757a06795fe8c747aeb08c07ef4ab1` |
| `202611050001_delegation_version_recipient` | `773324686cd9d3bb0173a08f591194122105bedb0ea57b94eca5aab3db764e8e` |
| `202611150001_season_foundation_expansion` | `7a42f5d79c9371b167b7dd5d90d3af815092bcd781fecd174e25c342e17b6ae8` |
| `202611150002_phase2_relational_schema` | `742a96e89c560be23768c2b96dd764652c77f8d7bcd049bb9abe830069b68cf1` |
| `202611150003_club_stadium_media_asset` | `1c8f2eea9ae3debce0900be506d368c566fc91690eb16534c12d37120feea70a` |
| `202611170001_regulation_ranking_and_logo_lifecycle` | `372e13e70850bd4d6071b7ba65444df76b0c52f4c0e8c399eaa00c85f54225f7` |
| `202611170002_lifecycle_readiness_basis` | `5e6c304294611469d8d4d8df2e3639748e24bde2a2cc2f02f429265b36deb31b` |
| `202611200001_phase3_registry_registration` | `494d63b46c10aa5cafdf100e029ee3e855bea094508f4e7e65f32f6c50fa44cd` |
| `202611220001_phase3_registration_decision_findings` | `314e6e038be3c58420208861f9feb11270a0e74b2a997761990159878b07bc36` |
| `202611220002_phase3_registration_affiliation_basis` | `5f4624f8ddc0416343e8d4d3cef3a78f0d4841086c51bf66b18266da31ec46bb` |
| `202611240001_phase3_correction_segment_nullable_regulation` | `d6aeaa12b0e42b2a5ff0abaa5438362d8bfaa0e018919aa71cb0431acb61f4f9` |
| `202611300001_phase4_initial_schedule` | `c11927843ae41dfdffe689915dc9b0f4f77b4d0cb0c263d638b1b6f7a4ca5f1f` |
| `202611300002_phase4_match_changes` | `b29d32f4a5a596e028dc643b22f491206720413587cd284136dfdd95f36d79f8` |
| `202612010001_phase4_foundation_integrity` | `4f26fd2963b08b396957bf4bf34000c0b6d365c62b6f4265a469edb0d4adce39` |
| `202612070001_phase4_restore_search_path` | `27e853fa68c1f93a4d814b95753251ff96c81e382ffbe237a6783ad4e590c8f0` |

## Verified implementation file identities (SHA-256)

| Local file | SHA-256 |
|---|---|
| `playwright.config.ts` | `255d2bcd4011e9e1bf81066271a6071080505a2b51e05dd67fe977b45f6764da` |
| `backend/tests/fixtures/phase-5-results.ts` | `ccd246a2eb8e28beff81a5ff8147af64161fc60f5e62dae72f4a2dbb9fc9a53e` |
| `backend/tests/fixtures/phase-5-expected-results.ts` | `2aa58f396677a37caec53f911d21226a51a0af38f26b4d8ee08a97fe53d760ed` |
| `backend/tests/unit/phase-5-fixture-guards.spec.ts` | `059dc058796803109087efa0776f882d9080c5eb42bca1a8f362cad6334052a8` |
| `docs/verification/phase-5/ui-design.html` | `557ed423aa53ed5454db92f91be05c18b1b36d32d859d2bcb2141365830eaa98` |

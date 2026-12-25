# PHASE 6 verification design

For lecturer-demo scope only, use the [approved exception](../../context/quality.md#phase-6-lecturer-demo-exception-for-hq-01-and-hq-03) and [local retest record](../../docs/verification/phase-6/local-demo.md). Keep the ordinary workload below for original reference verification.

**Status:** [T055–T058 direct checks and fixture preparation](../../docs/verification/phase-6/t055-t058.md) are published. See [setup evidence](../../docs/verification/phase-6/t001-t003-publication.md) for actual results. [T063–T066 results](../../docs/verification/phase-6/t063-t066-publication.md) cover browser and media verification plus two failed local campaigns. Both D097 reference runs remain open. Documentation checks do not establish software PASS. [Specification](spec.md) and unchanged [quality owner](../../context/quality.md) govern thresholds. This file defines future evidence, not current approval.

## Test layers and independent oracles

- Unit: strict query normalization/validation, safe projection allowlists, membership inclusion/half-open representative/name predicates/count sets, stable sorting, canonical readBasis, official contextual description mapping and dashboard partition/ties. Targeted tests precede corresponding security/selection/basis implementation; no general TDD/coverage target.
- HTTP/PostgreSQL integration: anonymous and signed-in equality, maintenance/read admission, strict nested fields, scope/absence, no business/session/audit/receipt writes, rollback/failure behavior, current-pointer writer/read races, common-statistical integrity and protected regression. Use real PostgreSQL and deterministic barriers, not timing-only races or in-memory substitutes.
- Frontend: URL scope, request cancellation/stale-response suppression, session remount behavior, BASIS_CHANGED explanation/restart with retained filters, not-found clearing, Empty/Error/Unavailable distinction, truthful previous data, strict media URLs and protected shared-component callers.
- Real browser: all six journeys/states in Vietnamese, actual Chrome/Edge and all three TT-02 viewports; exercise real public paths and selected upstream approval/correction UCs. Seeded terminal states alone prove only query behavior.
- Load: dedicated HQ-01 and HQ-03 profiles on D097 reference host. Correctness-aware per-group measurements and all retained failures. Dashboard/media cost and browser timing are separate observations, not blended into faster lookup groups.

Expected sets, names/contexts, ranks/goals/clean sheets and counter partitions live in `backend/tests/fixtures/phase-6-expected-results.ts`, independently declared/calculated from controlled fixture facts. Do not import production projection/selection/statistics helpers into the oracle. Fixtures may reuse low-level existing guard/preparation primitives but cannot claim skipped approval workflows passed.

## Required scenario families

| Family | Required cases / exact expectation |
|---|---|
| Seasons | none; >20/>100 discovery and explicit selection beyond page 1; empty/future/Closed; latest begun/earliest future; equal-date code/ID ties; Vietnam midnight; valid explicit overrides; invalid explicit not fallback; child source failure never removes season |
| Published schedule/result | full season with no filters; conjunction; either home/away club; literal unmatched round/club Empty; Vietnam day boundaries/invalid range; current slot vs previous slot; no-slot discoverable without time filter; pending proposal invisible; current official score only, no fake 0-0; stable Match across approved changes |
| Club and roster | approved participation with zero members; frozen snapshot vs master rename/discontinue; >20 entries; count == un-narrowed club-filter total; ended/future/U21/repeated stints; reject unvalidated/cancelled/erroneous |
| D121 / C10 | Seed VALID U21 memberships with null, false and true findings and a non-U21 control with a confirmed finding. Preserve null separately from false internally. Verify successful roster, distinct club count and player list/detail including repeated stints. Assert exact category keys and boolean values for each context, anonymous and signed in. Reject missing/null u21. No homegrown field, evidence, assessment label or placeholder in responses or UI. |
| Representative/search | before/at/after transfer T; active corrected half-open interval, latest begun, earliest future; stable ties; corrected/superseded aliases excluded; A-club+B-name match once; accent-sensitive/case-insensitive/literal `%_`; no master fallback; calendar birth date/category/position/nationality |
| Statistics | no results with complete approved basis vs positively established insufficient prerequisites vs missing/corrupt/unavailable basis; valid Closed/frozen rules are not re-gated on current season state; shared ranks incl zero-rank-1 clubs; own goals; transferred club contributions; clean-sheet eligibility; positive tied leaders and omitted-tie disclosure; current correction/replacement once; pending review retains current facts; official names not lookup representative; stats-only no profile/image |
| Traversal | 0/20/>20 populations; each expected item exactly once; changed visible row outside current page; equal-value official pointer replacement; private draft-only change does not reset; transfer-time boundary and semantic discovery-default midnight changes reset their collection; unchanged clock tick/default does not; unrelated explicit-season lists remain valid; page shrink 409 before bounds; malformed/missing token 400; qualification/integrity before basis comparison |
| Dashboard | disjoint status partition and unplayed subset; five upcoming/current times, five recent/actual times; first-five shared ranks/positive ties; no capability News vs Empty/error; one failing transaction leaves other bundles; one statistical verification per bundle; maximum two admitted bundles in flight; old-season response suppressed |
| Media | actual managed bytes for 20 logos/300 chosen portraits; missing fallback; approved empty club allowed; wrong season, old pointer, deleted/cleanup, erroneous/statistics-only player denied; replace/remove race; checksum/size failure; no storage URL/key/credential disclosure; legacy protected access unchanged |
| Failure/history | invalid/non-v4/nil UUID before locks; absent requested lock resource 404 versus inconsistent required reference 503; maintenance admission, source unavailable, corrupt projection, failed storage, retry/traceability; no read-triggered activation/rebuild/repair; Closed season/discontinued master readable from approved context; every denial/failure leaves no business/session/audit/receipt mutation |

### Unauthorized/direct-access matrix (minimum 10, all required)

Cases U01-U12: anonymous protected management route; wrong internal role; cross-season player; erroneous-only profile; stats-only profile; stats-only portrait; replaced media; deleted media; club not approved for season; unpublished Match; nested private snapshot/evidence/contact field probe; malformed/unsupported query or method with safe error. Include UI and direct HTTP attempts, absent/non-discoverable equivalence, signed-in public field equality and safe requestId. Internal denials retain existing 401/403; public unqualified targets are safe 404. No private existence oracle in counts, search, errors or media.

## Fixtures and isolation

Implement one guarded `backend/scripts/prepare-phase6-lookup.cjs` and reusable `backend/tests/fixtures/phase-6-lookup.ts`. Profiles: `functional`, `full`, `historical`. Full has 20 clubs/38 rounds/380 fixtures, >=600 profiles and meaningful approved memberships, schedules/current official results; historical has >=10 seasons/3,800 fixtures with related data and independent season expectations. Chosen media test parameter is 20 logos/300 portraits; it is not a new source minimum. Include controlled edge cases, declared regulation version/totals and licensed/synthetic authorized assets with manifest provenance. Never label simulated data real EPL results.

The fixture CLI accepts `--profile functional|full|historical`, optional `--reset`, and `--manifest <isolated output>`. It requires `PHASE6_TEST_DATABASE_URL`, `PHASE6_MEDIA_ROOT` and, for reset, exact `PHASE6_RESET_ACK=RESET_PHASE6_ISOLATED_FIXTURES`. Reuse isolated-target validation and additionally require dedicated `whistle_test_phase6*` or browser `whistle_test_browser*` database. Reject production/nonisolated targets and unsafe media/output paths before mutation; NODE_ENV=test is mandatory in the driver/fixture process; no embedded credentials or printing connection strings. Refuse nonempty target unless explicit guarded reset; reset only identified fixture-owned test data/files. Manifest records trustedNow/clock mode, seed/profile/codes/record counts, regulation, expected-case identities, media provenance/checksums, source revision and runtime versions. Two prepare/reset cycles must reproduce normalized expected facts (generated IDs/timestamps may differ).

Do not run destructive top-level Phase 3/4/5 fixture builders sequentially. Compose low-level exported prerequisites. Browser global setup resets foundation, so Phase 6 preparation must run afterwards from its test fixture flow. Integration, browser, performance and restore targets/media roots remain separate.

## Load acceptance protocol

New `tests/performance/phase-6-lookups.js` accepts `PHASE6_BASE_URL`, `PHASE6_MANIFEST`, `PHASE6_CAMPAIGN=hq01|hq03`. PHASE6_MANIFEST is a repository-relative path under .verification/phase-6/; resolve it from the script's repository root (two directories above tests/performance), not k6's script directory or an arbitrary process working directory. Reject traversal/nonisolated paths. It validates explicit isolated HTTPS target and manifest/profile compatibility. Twenty total concurrent VUs cycle declared club/player/schedule/result/standings request groups and fixture season/object IDs. Warm-up is one minute, followed by ten measured minutes. Retain warm-up metadata but exclude it from measured denominators. HQ-01 uses one complete season; HQ-03 exercises historical selected-season groups across >=10 seasons/3,800 matches. No hidden cross-season result mixing.

For **each group**, measured correct-and-<=2-second requests / all measured ordinary requests must be >=95%. Incorrect bodies, non-successes, unavailable/transport errors and timeouts count as failures, not excluded samples. Verify expected IDs/selected-season/representative fields/totals against manifest; deep independent functional oracles establish full numeric correctness. Export counts, timing distributions, errors, interruptions, actual environment/browser/tool versions, manifest identity and command. The HQ-01/HQ-03 acceptance timer is each HTTP request end-to-end at the driver (including service wait/transfer), not a shorter server interval selected after the run. Record source timing separately for diagnosis and keep browser timings separate. Observe dashboard bundle/query cost and media delivery separately. No finite 300-sample waveform, write-performance protocol or prior local-demo waiver substitutes for this workload.

Record actual 4 vCPU/8 GiB/SSD Ubuntu 24.04 Docker Engine/Compose v2/Caddy 2 reference or clearly report a nonqualifying run; do not call a smaller local run accepted HQ evidence. No operational host configuration/secret handoff is changed during document authoring.

## Reproducible runtime bindings and workload manifest

| Driver / campaign | Required isolated binding and reset order |
|---|---|
| Fixture/manual smoke | NODE_ENV=test; PHASE6_TEST_DATABASE_URL is dedicated whistle_test_phase6_functional*; PHASE6_MEDIA_ROOT and manifest output under the isolated test area; exact reset acknowledgement required |
| PostgreSQL integration | NODE_ENV=test; TEST_DATABASE_URL is a distinct whistle_test_phase6_integration* target. Each suite uses T003 functional preparation after its own guarded reset; it does not depend on a previous CLI command's IDs/files |
| Browser | NODE_ENV=test; E2E_TEST_DATABASE_URL is dedicated whistle_test_browser*. After global foundation reset, T019 binds PHASE6_TEST_DATABASE_URL to that exact normalized target and prepares the functional dataset. Use the new in-run manifest, not stale CLI IDs; E2E_MEDIA_ROOT and the fixture media root resolve to the same isolated path |
| HQ-01 / HQ-03 | NODE_ENV=test; PHASE6_TEST_DATABASE_URL is a dedicated whistle_test_phase6_load* target, separate from integration/browser/restore. Bind the test application process to exactly this fixture target and media root; rebind campaign/manifest explicitly after a deliberate serial reset or use separate targets |

The application process's DATABASE_URL must point to the matching isolated dataset. Fixture/test-driver processes must leave DATABASE_URL unset or point it at the distinct real operational reference; the existing isolation guard intentionally rejects a fixture target equal to the driver's operational URL. Never weaken that guard or print either connection string. Verify manifest season/object IDs and expected public facts through the actual test application before each campaign. A wrong target/manifest must fail preflight rather than measure a different database. Reference-host local PostgreSQL access satisfies the loopback/explicit-port guard; HTTPS driver origin and actual app versions remain recorded.

Manifest trustedNow/clock mode comes from the existing isolated test-clock mechanism or real trusted server clock, chosen before preparation and aligned with the declared seasonal cases. Browser/client input cannot override trusted time. Temporal boundary scenarios use the isolated clock factory; production startup has no fixture/clock override. Load runs predeclare an interval with no intended membership/default boundary or unrelated writer campaign; time/basis races remain separate correctness tests. Functional preparation is available before T013 integration test-first work; browser discovery/reset wiring is T019 after that preparation.

### Ordinary request cycle

If an earlier read failed and the next page requires a missing readBasis, attempt one counted page-one recovery with the same season, group, sort and page size. Continue only with a valid token. A failed recovery stays in that group's denominator. The [fault probe](../../tests/performance/phase-6-recovery.js) is separate from the qualifying run.

The load manifest declares the following **20 entries**, four per named group. Each VU repeats them in order, offset only by a whole four-entry group using its VU identity, so page 2 always follows a matching page 1. Normalize filters/sort/pageSize once per group; retain its returned readBasis. All chosen cases have meaningful fixture results. Historical mode rotates all >=10 fixture seasons at group boundaries; the page-1/page-2 pair keeps the same season. Record concrete IDs/filters/bounds and expected ID/field/count samples in the manifest before the run.

| Group | Four ordinary requests per cycle |
|---|---|
| Club | nameAsc list page 1/pageSize 5; matching page 2/readBasis; literal approved-name q list; qualified club detail |
| Player | nameAsc list page 1/pageSize 20; matching page 2/readBasis; selected club + approved-name q list; qualified player detail |
| Schedule | roundAsc list page 1/pageSize 20; matching page 2/readBasis; populated round + home-or-away club conjunction; populated current-slot Vietnam-day range |
| Result | matches list page 1/pageSize 20; matching page 2/readBasis; populated round filter; current Official Result detail with expected season |
| Standings | rankAsc page 1/pageSize 5; matching page 2/readBasis; matching page 3/readBasis; full page 1/pageSize 20 |

No expected fixture rows are hardcoded in the UI; test-driver oracles compare manifest facts with the actual API. All measured requests, including any prerequisite/changed-basis recovery requests, enter the appropriate named group's denominator. Retain each failed response even when a subsequent retry succeeds. A wrong body/oracle value, cross-season row or private-field disclosure independently fails correctness under SC-001/SC-003 even if the timely percentage reaches 95%; the load ratio cannot waive accurate facts. Do not hide failed token acquisition, stop a campaign early and claim ten minutes, or substitute only cheap empty queries. Dashboard and media observations are separate from this named-group cycle and never improve its acceptance rate. The 20-entry mix is a test design parameter; approved 20 users/1+10 minutes/>=95%/2 seconds remain unchanged.

### Four Phase-specific navigation observations

Start at the public overview with declared fixture scope; measure until the requested function is visible/ready for its ordinary input. Count route/menu/season navigation actions consistently; data entry and result correctness are recorded separately. N1: open a specified historical season's general information. N2: reach full schedule lookup. N3: reach a club-filtered player list through club navigation. N4: reach a specified current Official Result detail. Record each action/time/outcome against <=30 seconds/<=3 navigation actions, alongside all six primary browser journeys. These four reproducible observations do not replace the final PHASE 10 five-representative-user x four-task/>=80% human study.

## Success-criterion evidence map

| Criteria | Planned evidence |
|---|---|
| SC-001 | All story contracts/BM4 field oracles and no-write snapshots |
| SC-002 | U01-U12 UI/direct matrix and nested allowlist assertions |
| SC-003 | Membership/count/representative/search and attribution independent fixtures |
| SC-004 | HQ-01 full-profile per-group correct/timely campaign |
| SC-005 | HQ-03 historical-profile isolation and per-group campaign |
| SC-006 | PostgreSQL barrier races plus real correction/publication UC browser scenarios |
| SC-007 | Full traversal, changed-basis and temporal boundary tests |
| SC-008 | Actual Chrome/Edge × three viewports, primary journey/state matrix |
| SC-009 | Managed media provenance, real delivery/current-reference denials and shared regressions |
| SC-010 | Counter/preview/tie oracles, block failure/capability tests and query counts |
| SC-011 | Verified zero versus typed insufficient basis versus unavailable sources and no read-repair checks |
| SC-012 | Fixture isolation guard/refusal tests, two reproducible reset cycles/manifests |
| SC-013 | Four scripted navigation tasks against <=30 seconds/<=3 actions, plus explicit PHASE 10 real-human gate handoff |
| SC-014 | Required CI/regressions, evidence manifest, retained failures and distinct dashboard/browser/source observations |

## Evidence and acceptance boundary

The [verification index](../../docs/verification/phase-6/README.md) indexes exact source revision and dirty state, actual versions/environment, safe commands/variables, data/asset manifest, oracle cases, test outputs, observed defects, reruns and reviewer decision. Do not commit credentials or secret-bearing browser DOM/traces. Keep existing Playwright one-worker/zero-retry/trusted-HTTPS and trace/screenshot/video-off defaults; any safe approved capture scope is handled later.

Required root checks follow D097/D098 and actual CI, including lint, typecheck, formatting, unit, build and applicable PostgreSQL/e2e/ops regressions; selecting commands is not PASS evidence. PHASE 1-5 protected admission/session/registration/scheduling/result/statistical/media callers must regress. Do not turn the pre-existing operational HQ-02 FAIL into lookup PASS. Final operational inputs, assets/human observations and PHASE 10 integration remain at their owners. PHASE 6 is IN_PROGRESS. Checklist completion requires actual evidence and acceptance.

**Subsequent package approval / Issue publication, 2026-12-17:** [Actual approval and verified Task Issue register](approval.md) record the Team Leader's later approval and 69 OPEN Issues with 249 native dependencies. Earlier draft/review-stage pending-approval statements retain their historical scope. No implementation, concrete UI-layout approval, executed software verification or acceptance is implied.

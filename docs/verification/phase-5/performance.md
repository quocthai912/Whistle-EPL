# T068 — D105 execution and retained tooling evidence

Published implementation: [`de319582`](https://github.com/quocthai912/Whistle-EPL/commit/de319582f1a23e0735c3667a8d7db8b25363fa3a)
on `refs/heads/feat/phase-5-t068-t069`. Publication was verified on 2026-12-15 against the live tree.
The Team Leader separately accepted PHASE 5 for the lecturer demo on that date;
[exact approval and limits](acceptance.md#team-leader-acceptance---2026-12-15) and
[criterion/Issue reconciliation](t068-t069-publication.md) retain the scope.
The original execution results and review base below are unchanged. This new
publication/acceptance/tracker synchronization metadata is local until committed/pushed.

Current execution, 2026-12-14 (Asia/Bangkok): **both selected campaigns COMPLETE
and correct for the approved lecturer-demo scope**. The Team Leader approved this concrete Docker/WSL profile
and then explicitly waived the two-second threshold for the lecturer demo under
the [D105 exception](../../../context/quality.md#phase-5-lecturer-demo-execution-exception--2026-12-14).
No measured request is reset, replaced or replayed. Both groups use the unchanged
application sources at `faf56a6e0a500b62df25ea18483354cfbe5b8d48`.

Confirmation raw outcome: **300 planned / 300 launched / 300 correctly completed**,
60 timely-correct at ≤2 seconds, median 4,243.5 ms, p95 9,343.65 ms,
maximum 12,812 ms. Helper failures 0, oracle failures 0, all 20 final actor/source
proofs present; the entire 600-second decision window completed. Independent
post-campaign trusted-HTTPS reads also match the exact complete-season oracle.
The [safe raw ledger/counts/environment/oracle result](t068-confirmation.json)
retains all fifteen waves and the original k6 `INCOMPLETE_OR_FAILED` / exit 99
timing outcome. The demo exception does not relabel that original-threshold FAIL.

The [first correction attempt](t068-correction.json) also completed all 300 measured
writes correctly (73/300 ≤2 seconds; p95 9,143.65 ms; 20 final source proofs; no
measured valid/oracle failures), but its warm-up launched only 58/60 and verified
57/60, with one interrupted actor and 60 helper/pacing failures. That attempt is
**INCOMPLETE independently of the timing waiver** and is not selected for demo
completion. Its raw ledger, complete measured window, failure counts and exact
post-campaign oracle remain available; no sample is erased or replaced inside it.

The new runner prepares all three warm-up waves on 60 distinct already-official
Matches before the warm-up clock, using the same 20 decision users and independent
partners. This removes correction preparation from the 20-second warm-up gaps.
Measured corrections still use the same 20 target Matches with fresh baselines in
all 15 waves. Setup has a disclosed 240-second allowance outside all timing samples;
the actual warm-up and measured windows remain 60/600 seconds. A new counter
requires all 20 warm-up actors to finish, alongside all 60 correct decisions.
Both defects were reproduced RED through the public k6 callbacks before the fix;
all **10/10** callback/accounting tests now PASS, including all earlier accounting,
deadline, classification and source-proof cases. Native k6 inspection also PASS.
The corrected run uses a new database/volume. Its final result is **300 planned /
300 launched / 300 correctly completed**, with 66/300 within two seconds;
median 4,005 ms, p95 9,260.25 ms, maximum 12,059 ms. Warm-up completed **60/60**
correct decisions and **20/20** actors; measured window and final source proofs
each cover **20/20** actors. Helper, valid-update and oracle failures are all zero.
Independent post-campaign trusted-HTTPS reads match the exact 380-source/20-club/
20-goalkeeper oracle. The [safe corrected-run evidence](t068-correction-warmup-fixed.json)
includes all fifteen waves, actual settings/density, actor assignments, outcomes,
source identities, environment and latency distributions. Its original k6 timing
status remains `INCOMPLETE_OR_FAILED` / exit 99; a separate `demoAssessment`
records complete/correct workload under the direct time-threshold exception.

| Selected group | Planned/launched/completed correct | ≤2 seconds | Warm-up correct/actors | Helper/valid/oracle failures | Final source actors |
|---|---|---|---|---|---|
| Confirmation | 300/300/300 | 60/300 | 60/20 | 0/0/0 | 20 |
| Corrected correction | 300/300/300 | 66/300 | 60/20 | 0/0/0 | 20 |

Both full 600-second measured windows complete; all 20 actor IDs are unique in
every wave and in the final proof. Initial confirmation uses 300 distinct Matches;
correction uses 20 target Matches and 300 distinct reviewed successor versions.
All partner assignments remain within the same 20 users and exclude the deciding
actor. No failed valid update, receipt replay, alternate target or incomplete wave
is substituted into the selected groups. Raw first-attempt failure remains separate.
The [source manifest](t068-t069-source-identities.json) distinguishes the baseline
runner used by confirmation/failed correction from the corrected warm-up runner.
The application's backend/frontend/schema/migrations remain unchanged.

Actual environment: Windows, Docker Desktop 29.9.3 engine, WSL2
`6.18.58.1-microsoft-standard-WSL2`, Debian containers; 8 VM CPUs,
8,329,527,296 usable memory bytes after the nominal `memory=8GB` setting.
Physical disk: SATA3 240GB SSD, 240,057,409,536 bytes. Server cgroup limits total
exactly 4 vCPU / 8 GiB: PostgreSQL 2 vCPU/4 GiB, backend 1.5 vCPU/3 GiB,
HTTPS proxy 0.5 vCPU/1 GiB. k6 is outside those server cgroups. The cgroup sum is
a nominal allocation; kernel overhead and the load generator share VM resources.
This is not a claim that the machine is Ubuntu Server 24.04 LTS as named by D097;
the Team Leader explicitly approved this disclosed host difference for T068.

The measured and warm-up seasons each have 20 clubs, 600 valid registrations,
38 rounds, 380 Matches and 20 synthetic logos, with two appearances (the two
goalkeepers), zero goals/cards per report. The density deliberately exercises the
approved minimal report, not a typical eleven-player Match. Expected final outputs
are 380 unique current reports, every club at MP38/W0/D38/L0/GF0/GA0/GD0/P38,
and twenty report-defined goalkeepers at goals0/cleanSheets38.

Two possible source optimizations were explored, then entirely reverted after the
demo exception: batch Registry assessments and narrower Statistics reads. Neither
is delivered, and no measured campaign used them. The final application diff is
empty against the review base. Final authority, both complete assessments,
due-rule resolution, ordered locks, receipt semantics and full-season synchronous
rebuild remain unchanged. The refreshed baseline build precedes correction.

See [the acceptance reconciliation](acceptance.md) for all 66 FRs, 14 SCs and
43 story scenarios. Task completion, publication, Issues and human Phase acceptance
remain separate; the PHASE 4 waiver does not apply.

## T063–T064 — Historical fixture and executable campaign evidence

Published implementation: [`026be5d3`](https://github.com/quocthai912/Whistle-EPL/commit/026be5d329a940b5e018fdc0dc012c385b37c210) on `refs/heads/feat/phase-5-t062-t067`. [Publication/Issue reconciliation](t062-t067-publication.md) owns the verified publication and tracker outcome; original local test results and review base remain below. The synchronization edits in this checkout are local until separately committed/pushed.

Date: 2026-12-14 (Asia/Bangkok). Review base: `08afc7c`.
Implementation/validation scope only. **T068 reference-host campaigns have not run.**
No HQ-02 latency or performance acceptance is claimed.

`backend/scripts/prepare-phase5-results.cjs` reuses the existing full-season
Registry/Scheduling fixture implementation. Its original PHASE 4 adapter retains
its target, names, calendar and command. Results uses explicit test admission,
reset acknowledgement, a dedicated loopback `whistle_test_phase5_results`,
canonical isolated media/output paths and exclusive protected manifests.
Preparation refuses occupied targets; it never resets during a measured campaign.
Failed/uncertain preparation retains its qualified artifacts for operator inspection.

Each measured/warm-up season has 20 clubs, 38 rounds, 380 Matches, 600 valid
registrations/Player Profiles and 20 managed logos. The synthetic calendar uses
two-day rounds from August 2026 so every actual Match instant is historical at
the execution date; it is not an operational season default. Q=4/R=3 and 3/1/0
points are explicit test inputs. Declared density is two goalkeepers, zero goal
events and zero card events per report. The independent all-0–0 oracle is 38
draws/38 points/GF=GA=GD=0 for every club, zero personal goals and 38 clean sheets
per participating goalkeeper after all results are official. Consequential ties
remain unresolved; the fixture invents no playoff decision.

Each manifest also serializes the actual regulation's U21 cutoff, training-age
range, homegrown evidence thresholds, squad limits, receipt windows, planned
duration and venue buffers, regulation identity and managed-media counts. These
remain synthetic test settings rather than operational approvals.

Confirmation begins with 80 official and 300 pending reports; correction begins
with 380 official reports. Current-source metadata excludes Pending versions.
The recovery adapter instead consumes a protected real-browser source file and
an explicit `whistle_test_phase5_restore*` clone, validates actual pointer/actor
and required freeze/reconciliation/review/hold families, then emits the separate
T066 manifest with a managed media object. It does not label load data as a
complete recovery workflow.

Prepare only a new migrated test target with `NODE_ENV=test`,
`TEST_DATABASE_URL`, `MEDIA_STORAGE_PROFILE=local`, absolute canonical `MEDIA_ROOT`,
absolute protected `PHASE5_FIXTURE`, `PHASE5_RESET_ACK=RESET_ISOLATED_PHASE5_RESULTS`
and `PHASE5_CAMPAIGN=confirmation` or `correction`:

```powershell
pnpm --filter @whistle-epl/backend build
node backend/scripts/prepare-phase5-results.cjs
```

The CLI loads `backend/dist`; build after installing the pinned dependencies and
before preparing fixtures on a fresh checkout. Warm-up admission verifies all 20
measured-season current logo keys, sizes and checksums, not just a file count.

For a repeat, stop clients and preserve the previous test database under an
explicit archival name or provision a new isolated PostgreSQL instance. Create a
fresh dedicated Results database, deploy the committed migrations, and select empty
isolated media plus a new protected output filename. This reset/preparation stays
outside every measured window; the CLI never deletes an occupied database.

For recovery use `PHASE5_CAMPAIGN=recovery`, the admitted restore target and
`PHASE5_RECOVERY_SOURCE` from the browser handoff beneath the same isolated parent.
Use a new destination and preserve all source artifacts on errors.
The browser export and preparation may stage protected files/media beneath
`.verification` on Windows. That is a transfer location, not a Linux execution
root. Before invoking T066, copy the complete media directory and matching manifest
into a private directory under the Linux system temporary root, preserve bytes/keys,
set directory mode 0700 and file mode 0600, and point both `MEDIA_ROOT` and
`OPS_MEDIA_ROOT` at that copied directory in the protected Linux config. Keep the
manifest outside media and app/backup/state roots separate. Linux preflight still
rejects `.verification` media roots; no admission rule is relaxed.

The k6 runner uses twenty decision users, a distinct 60-second warm-up with
three disclosed waves at 0/20/40 seconds, a ten-second transition gap and a complete
600-second measured window. Fifteen measured waves launch at 0/40/…/560 seconds.
Partner users within the same twenty prepare fresh-baseline corrections and update
the original report reference. Preparation, validation reads, authentication and
post-commit correctness reads are counted helpers; they never replace timed writes.
First-wave helpers finish in setup; later helpers run in disclosed wave gaps.
Pre-decision ledgers retain Match/report/baseline/actors/key/reviewed revisions and
digests; timing records retain scheduled/start/finish offsets, errors and outcomes.
Neither ledger contains passwords, CSRF tokens or session cookies.
The pre-decision record is written before the request clock starts; its delay
remains visible in launch lag. Outcomes and latency samples share bounded
application-error categories, HTTP status and transport error codes; raw response
bodies/messages are never emitted.

Each original request is timed through its committed response including lock waits.
Timeouts/errors remain failed valid intents. No receipt replay, reset, replacement
sample or hidden successful-response denominator is used. Missing work, failed
helpers/warm-up, stale/wrong pointers, incorrect complete-season totals or incomplete
windows cannot pass. At least 285/300 measured intents must be timely correct;
all intended work and source/oracle checks must complete. Safe aggregate/raw outputs
remain distinct from browser evidence and human usability.
At the 600-second boundary each VU checks its last acknowledged report IDs against
the complete 380-source projection, retaining the unchanged starting sources.
All 20 actor proofs are required, including the last of 15 corrections per target;
k6 VU globals are not assumed to be shared. Teardown independently checks unchanged
sources, uniqueness, arithmetic and (for confirmation) the exact known 380 IDs.
Read-only final verification has a separate 30-second allowance (631-second
scenario limit); decisions initiated at/after 600 seconds or completed after that
boundary fail the campaign. This allowance adds no measured intents or latency samples.

Supply strict loopback HTTPS `PHASE5_ORIGIN`,
`PHASE5_ISOLATED=ISOLATED_PHASE5_RESULTS`, matching protected fixture/campaign and
`SSL_CERT_FILE` for the trusted CA, then run separately for each fresh manifest:

```powershell
k6 run --log-output file=.verification/phase5-intents.log tests/performance/phase-5-results.js
node --test tests/performance/phase-5-results.test.mjs
```

The accounting test was RED before the runner existed, then GREEN: 299 launched
intents cannot pass despite a perfect successful-response rate. Actual k6 1.6.1
`inspect` validates the two scenarios without networking. The pinned
[per-VU executor](https://grafana.com/docs/k6/latest/using-k6/scenarios/executors/per-vu-iterations/)
and [execution timestamps](https://grafana.com/docs/k6/latest/javascript-api/k6-execution/)
support the finite workload. These are configuration/accounting checks, not T068.
T068 must record actual D097 4-vCPU/8-GiB/SSD resources, densities, software,
planned/launched/completed/timely-correct counts and each independent group outcome.
The PHASE 4 waiver does not apply.

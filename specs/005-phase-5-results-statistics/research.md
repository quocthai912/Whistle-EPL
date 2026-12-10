# PHASE 5 Research and Design Decisions

**Date**: 2026-12-10. **Status**: Accepted technical elaboration under the Team Leader's Plan approval; see [approval evidence](approval.md). No superseding business decision or new primary dependency. **Inputs**: [spec](spec.md), [Q121 baseline](../../context/phase-5-readiness.md), Constitution III–V and actual code at 221cb20c627fe10a99f814cb36586d31826aa4f0.

## Constitution gate before research

| Principle | Pre-research result |
|---|---|
| I Authoritative Sources | PASS: approved English owners/Q112–Q121 and unchanged source-quality criteria supply requirements; PDF absence is disclosed. |
| II Controlled SDD | PASS for explicitly requested draft artifact generation. Human Specification/Task approval and linked Issues remain implementation gates; generation does not mark them complete. |
| III Owned Architecture | PASS: existing layered monolith, owning modules, pinned stack and synchronous services remain selected. |
| IV Server Security/Atomicity | PASS: reuse final authority, ordered caller transaction, exact versions, receipts and rollback; no bypass. |
| V Verification | PASS: spec explicitly requires security/transaction/domain/concurrency/browser/performance/recovery evidence; no generic optional-test reduction. |

Three actual research agents examined data/domain, backend contracts and frontend/verification. Their repository findings are consolidated below. This is reading/design work, not executed application acceptance or external library/provider selection. No unresolved technical research question remains.

## R01 — Current actual facts versus report candidates

**Decision**: Add typed Results-owned actualKickoff/actualEnd to the existing Match; existing Match.revision binds changes. Draft report times are candidates; submitted content is immutable. Explicit actual commands, approved factual reversal and valid UC19 alone change current facts. Submission/initial confirmation require candidate/recorded-fact agreement.

**Rationale/evidence**: Match is already PHASE 4's state gate (`backend/prisma/schema.prisma:223–252`). D104/D106/D108 require ordinary Save/return to remain independent. Typed before/after history and audit preserve changes; current facts never depend on mutable Draft. UC19 updates actual facts and official source in one transaction.

**Alternatives**: Mutable latest-report authority; generic JSON current state; a second current progression-revision pointer/table. The first two are unsafe; an extra fact-version source adds unnecessary current-pointer synchronization under the selected aggregate.

## R02 — Typed report/proposal lifecycles

**Decision**: Report versions use DRAFT/PENDING/CONFIRMED/RETURNED/WITHDRAWN/REJECTED. Historical CONFIRMED remains recognized history, not current input. Reversal/review versions use their separate typed approval lifecycle. Pending constraints are separate per Match; review APPROVED with UC19_REQUIRED/UNRESOLVED does not resolve its persistent cause.

**Rationale/evidence**: D063/D095/D108/D111; `context/design/architecture.md` Results/projection dictionary. Same-case/Match/season composite FKs and typed editor tables protect identity and independent decisions. Milestone completeness belongs to submit/decision, while existing nested rows must already be well typed.

**Alternatives**: Generic workflow payload engine, shared pending constraint, generic RESOLVED flag or counting all confirmed history. All contradict approved semantics.

## R03 — Immutable freeze and reconciliation provenance

**Decision**: Persist SeasonResultFreeze with first confirmed report/time/ranking-regulation basis. Freeze facts expose historical confirmed references, while statistical input reads only current official pointers. Reconciliation retains its exact authorizing report after later corrections; successors bind the currently reviewed schedule revision, preserving historical/erroneous bases through lineage.

**Rationale/evidence**: D045/D047/D072/D109; `season-dependencies.service.ts:339–365` requires the historical first report in confirmedReportVersionIds. A provider returning current pointers alone would break after first-result correction. Schedule two-origin guards (`202611300002_phase4_match_changes/migration.sql:304–350`) require additive third-origin/identity-allowlist extension.

**Alternatives**: Recompute freeze from current pointer/kickoff, restore R1 silently, repoint old reconciliation origin or double-count history. Rejected.

## R04 — Capability-granular source introduction

**Decision**: Preserve D079 module ownership and refine static source registration by installed capability: official results/catalog usage, result-impact review, seasonal projections, and separately deferred ranking/summary finalization. UC20 does not advertise UC22 generation/confirmation. Installed sources require complete real schema/provider; deferred capability is unavailable for dependent work, never fabricated ready.

**Rationale/evidence**: `season-dependencies.port.ts:18–23,323–367`, `season-dependencies.service.ts:763–790`, `app.module.ts:71–83`. A coarse statistics-reporting writer currently activates a closure composite needing later sources. Existing summary-read tables may be read truthfully; absence of complete later finalization is retained.

**Alternatives**: Mark every Statistics capability installed at once, fake empty later tables, disable all source checks or implement PHASE 7 early. Rejected.

## R05 — Existing execution and receipt seam

**Decision**: Reuse HttpBusinessExecutionAdapter/BusinessExecutionService/DatabaseService/TransactionContext and season-write-context due-rule handling. Acquire ordered complete resources before mutation, recheck current access/time, resolve same-intent receipts before first-execution-only Open/PENDING/current-baseline gates. Digest uses normalized frozen intent, not mutable latest state or now. Known rollback transient retries remain at most three total executions.

**Rationale/evidence**: existing platform services and [PHASE 4 execution contract](../004-phase-4-scheduling/contracts/execution.md); D030/D084/D096. A successful approval replay after closure/version change is not a new decision, but current access still controls disclosure.

**Alternatives**: Child-service commits, unbounded retries, regeneration of keys after uncertain success, digesting mutable pointers or applying fresh state gates before receipt reconciliation. Rejected.

## R06 — Genuine impact causes and independent readiness freshness

**Decision**: Store typed registration-correction or PlayerMasterCorrectionBasis provenance and a persistent impact cause separate from review proposals. Add Season.resultReviewRevision independently of statisticsRevision. Actual source/hold facts drive readiness even before a summary exists; summary-specific hold history supports D112 without hiding other causes.

**Rationale/evidence**: D036/D057/D110–D112; `players.service.ts:479–500,575–594` currently only performs source/audit work, and registration corrections retain declared impact references. Discover all affected seasons before Player locks; source correction, typed basis, causes, holds and audit must commit together through owning services.

**Alternatives**: Generic audit object locator as core FK, current Player alone as history, caller-declared references alone, asynchronous missing holds, statistics counter increments for metadata, or deletion of a cause when its proposal is rejected. Rejected.

## R07 — Target-Match schedule eligibility

**Decision**: Replace the latent season-wide UC14 result gate with complete target-Match result facts, retaining unavailable-source rejection and started/ended/official target checks.

**Rationale/evidence**: `schedule-changes.service.ts:990–1002` currently blocks when any season report is confirmed, contradicting PHASE 4 FR-023. Required regression: A official/B unstarted allowed; A blocked; unavailable source blocks; UC14/result progression races.

**Alternatives**: Ignore provider errors or freeze all season scheduling after the first result. Rejected; this is a compatibility fix, not a new business rule.

## R08 — Existing frontend family and pinned toolchain

**Decision**: Build an owned results workflow family using shared list/select/dialog/date/feedback/media components and existing request/session-epoch recovery. Reuse current package versions; no dependency upgrade. Results navigation/capability projection must be extended coherently. New layouts still need build-ui-ux approval before UI implementation.

**Rationale/evidence**: `frontend/src/app/router.tsx`, auth-routes, AdministrationLayout, shared/http/client, shared/hcm-time, InitialScheduleReview and ScheduleChangeEditor. `frontend/src/shared/http/session-view.ts:26` currently only projects regulation-change delegation; `playwright.config.ts:15–22` only matches PHASE 1–4. Both need explicit implementation tasks, not assumed support.

**Alternatives**: Copy scheduling business forms, display based on Administrator status, auto-replay writes, device-local time parsing or count bundled Chromium as both required browsers. Rejected.

## R09 — Executable finite confirmation benchmark

**Decision**: Predeclare a paced same-season contention workload, not an impossible unlimited confirmation loop: 20 authorized decision users, fifteen measured waves of 20 unique approvals at offsets 0,40,…,560 seconds across a full 600-second window. A 380-Match season starts with 80 fixture-official results and 300 valid pending reports; all timed approvals are unique. Separate 60-second warm-up uses an isolated warm-up season. Correction uses a separate complete 380-official season and 20 users preparing partner proposals/independently approving their own assigned Match over fifteen waves, binding fresh baselines each wave.

**Rationale**: D105 specifies users/window/latency, not an unlimited arrival rate. This manifest explicitly exposes 20 same-season contenders while avoiding receipt replay as a sample. Preparation/cadence/gaps/achieved counts and all helper requests are reported; no reset occurs inside a measured window. Failure to complete the planned valid workload is reported, not silently replaced by rejected/duplicate samples. Each group independently retains >=95% valid updates <=2 seconds, including waiting/full commit. Near-complete rebuild is exercised late in confirmation and throughout correction.

**Alternatives**: Reapprove 380 official Matches indefinitely, count receipt replays/rejections as fast valid updates, reset while requests run, or measure only calculator time. Rejected. Continuous saturation may be a separately labelled diagnostic, not a replacement for the declared acceptance campaign.

## R10 — Artifact resolution and approval boundaries

**Decision**: Use the resolved Spec Kit templates and `.specify/feature.json` for specs/005-phase-5-results-statistics; keep actual git branch phase-5-architecture-and-spectification. Helpers return the logical feature alias as BRANCH, which is not evidence of a git switch. No extensions.yml exists, so all before/after hooks are absent.

**Rationale**: Repo scripts support branch-independent feature directories. Existing .specify/init-options.json selects sequential numbering and the previous maximum is 004. Current user explicitly requests the five-step document chain. Drafts remain pending human approval; no phase checklist, Issue, implementation or Git publication is performed by this generation.

**Subsequent milestone**: The Team Leader separately approved Specification/Plan/Tasks and requested 69 GitHub Issues on 2026-12-10. [Approval and publication evidence](approval.md) records that later scope; the generation-time boundary above remains historical. Git commit/push and software implementation/acceptance are not performed by the approval-recording/Issue-publication task.

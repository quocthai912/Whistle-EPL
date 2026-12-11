# T004–T012 publication and Issue-criterion audit

Date: 2026-12-11 (Asia/Bangkok). Repository: `quocthai912/Whistle-EPL`. Live ref: `refs/heads/feat/phase-5-results-foundation`. Resolved published SHA: [`d61cd4d6d85c1f1c8ff44815c0c137481e4168dc`](https://github.com/quocthai912/Whistle-EPL/commit/d61cd4d6d85c1f1c8ff44815c0c137481e4168dc). GitHub tree: `8f421edde66a9d9a8f40d627a0eceff4bc331df1`. Review base: `3901ae912bc730ec106e0a517c0cf2aca0c167c8`.

## Publication and retained evidence

Both live Git ref and GitHub ref API resolve to the published SHA. All five grouped commits are ancestors of it. All 43 changed/added blobs match the live tree, all 37 implementation/test manifest Git blobs and committed SHA-256 hashes match, and all 20 previously published migration identities remain unchanged. The original tested worktree hashes and the two SQL CRLF-to-LF mappings are preserved separately. Publication on this feature branch does not establish merge/deployment. `gh run list` returned no run for this branch during verification; no hosted CI PASS is claimed.

The [foundation record](t004-t012-foundation.md) and [machine-readable local checks](t004-t012-check-results.json) retain schema 38/38, generic-CI-control 38/38, empty Prisma diff, root quality/build/unit PASS (148 backend+246 frontend), broad PostgreSQL 437/443 and the passing 14-suite 163/163 remediation run (final 58-suite 443-case coverage), and scoped PostgreSQL dump/restore/rebuild identity. Original failures remain recorded. No full application test rerun is needed for this documentation/tracker reconciliation because the live code matches the tested source.

## Correction to earlier completion claims

The previous 12/69 and scoped-converged claims treated model/kernel evidence as proof of every copied Issue criterion. The full acceptance sections include later workflow effects that do not exist in this revision. Passing scoped tests and historical zero-finding reviews do not establish those absent behaviors. Current supported completion is **8/69**: T001–T004 and T008–T011. T005/T006/T007/T012 are unchecked again; their implementation is retained. PHASE 5 remains IN_PROGRESS, with all five software/acceptance checks unchanged. No business requirement, approved criterion wording or native dependency is weakened to close an Issue.

| Task / Issue | Criteria | Current verified outcome |
|---|---:|---|
| T004 / [#214](https://github.com/quocthai912/Whistle-EPL/issues/214) |1|Already CLOSED/COMPLETED,1/1 checked, completed label, one valid historical evidence comment; left unchanged; no duplicate comment.|
| T005 / [#215](https://github.com/quocthai912/Whistle-EPL/issues/215) |24|OPEN; full criteria not satisfied; no completion mutations.|
| T006 / [#216](https://github.com/quocthai912/Whistle-EPL/issues/216) |9|OPEN; full criteria not satisfied; no completion mutations.|
| T007 / [#217](https://github.com/quocthai912/Whistle-EPL/issues/217) |9|OPEN; full criteria not satisfied; no completion mutations.|
| T008 / [#218](https://github.com/quocthai912/Whistle-EPL/issues/218) | 4 | CLOSED/COMPLETED; 4/4 checked; `completed` present, `ready-for-agent` absent; [one evidence comment](https://github.com/quocthai912/Whistle-EPL/issues/218#issuecomment-7611160729); native dependencies unchanged. |
| T009 / [#219](https://github.com/quocthai912/Whistle-EPL/issues/219) | 1 | CLOSED/COMPLETED; 1/1 checked; `completed` present, `ready-for-agent` absent; [one evidence comment](https://github.com/quocthai912/Whistle-EPL/issues/219#issuecomment-7611165982); native dependencies unchanged. |
| T010 / [#220](https://github.com/quocthai912/Whistle-EPL/issues/220) | 2 | CLOSED/COMPLETED; 2/2 checked; `completed` present, `ready-for-agent` absent; [one evidence comment](https://github.com/quocthai912/Whistle-EPL/issues/220#issuecomment-7611177907); native dependencies unchanged. |
| T011 / [#221](https://github.com/quocthai912/Whistle-EPL/issues/221) | 1 | CLOSED/COMPLETED; 1/1 checked; `completed` present, `ready-for-agent` absent; [one evidence comment](https://github.com/quocthai912/Whistle-EPL/issues/221#issuecomment-7611183424); native dependencies unchanged. |
| T012 / [#222](https://github.com/quocthai912/Whistle-EPL/issues/222) |5|OPEN; full criteria not satisfied; no completion mutations.|

Newly completed and freshly read back: **four Issues / eight checked criteria**. Four Issues with 47 total criteria remain open; their bodies/labels/comments are not changed by completion. [Exact acceptance snapshots and criterion evidence](t004-t012-issue-evidence.json) preserve all 56 selected criteria, including the already-checked T004 criterion.

## Exact remaining gaps

- **T005 / #215** — C07, C10, C11, C12, C13, C16, C17, C21: The scalar/scope schema exists, but report submission has no production validation/coordinator for Match-fact agreement, effective kickoff catalog and interval/shirt/GK/goal-derived-score validation, exact current approval baselines or atomic actual-fact history. guard_report_milestone checks required scalars only; report-validation.ts, match-reports.service.ts and match-progression.service.ts are absent. Existing owning Tasks: T015, T016, T030.
- **T006 / #216** — C25, C26, C31: Progression states, independent-editor guards and return links exist, but no production progression approval coordinates actual facts, the pending initial report return/link, full official effects, history and receipt atomically. progression-corrections.service.ts and result-decisions.service.ts are absent. Existing owning Tasks: T023, T030, T042.
- **T007 / #217** — C32, C33, C34, C35, C37, C38, C39: Typed tables, provenance retention, review freshness and hold guards exist. Scheduling reconciliation, genuine correction-to-cause/hold coordination, resultReviewRevision advancement and exact summary eligibility restoration are not implemented. Owning reconciliation/eligibility services are absent; Results source facts read resultReviewRevision but do not advance it. Existing owning Tasks: T048, T049, T054, T055, T056, T057, T058.
- **T012 / #222** — C31: The pure calculators and caller-transaction rebuild pass. rebuildSeason writes projections and statisticsRevision only; the production official-change coordinator for facts/pointer, freeze/reconciliation/review/history/audit/receipt as one change is absent. The rollback fixture proves the rebuild seam, not the complete C31 workflow. Existing owning Tasks: T023, T030, T031, T049.

These repeated cross-cutting criteria overlap later dependent Tasks. That is a sequencing/acceptance-artifact issue requiring approved alignment or the missing implementation; this closure workflow does not resolve it by redefining criteria or implementing additional code. No new convergence Task or business decision is invented.

## Tracker synchronization

Status: **VERIFIED PARTIAL COMPLETION**. The Team Leader confirmed a coordinated edit window for #218–#221 until completion. The bodies were rebuilt from immediate fresh reads and only acceptance checkbox states changed; full criterion wording, outside text, titles, assignees, other labels and native dependency relationships are preserved. Before every body/comment/label/closure mutation, the live ref and full criteria were checked. No revision-precondition claim is substituted for the confirmed edit window.

Final independent fresh reads verify #218/#219/#220/#221 CLOSED with reason COMPLETED, respectively 4/4,1/1,2/2,1/1 criteria checked, `completed` present, `ready-for-agent` absent and one pinned evidence comment each. #214 remains CLOSED/COMPLETED with its original 1/1 criterion and comment unchanged. #215/#216/#217/#222 remain OPEN with 24/9/9/5 unchecked criteria and their original bodies, labels and comments unchanged. All 69 canonical Task Issues were listed: 8 CLOSED, 61 OPEN. The live ref before and after final read-back remains `d61cd4d6d85c1f1c8ff44815c0c137481e4168dc`.

The new evidence comments explicitly correct the published report's earlier 12/69 inference. [Exact snapshots and read-back evidence](t004-t012-issue-evidence.json) retain each observed state and completion-comment URL. The closure audit corrects local Task/Context completion to 8/69 without changing approved definitions, dependency edges, Phase acceptance or source/test evidence. The four incomplete Issues are not closed on the strength of model/kernel evidence alone.

These synchronization edits are local and uncommitted. This skill invocation performs no commit, push, PR merge, additional implementation or PHASE 5 acceptance.

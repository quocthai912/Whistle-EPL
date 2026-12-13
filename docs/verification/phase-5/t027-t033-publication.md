# T027–T033 publication and Issue reconciliation

Verified 2026-12-13 (Asia/Bangkok). Repository: `quocthai912/Whistle-EPL`.
PR [#294](https://github.com/quocthai912/Whistle-EPL/pull/294) is merged into live
`refs/heads/development` at
[`7c3110a50255d79040dcc0cfa8b50e506541ff33`](https://github.com/quocthai912/Whistle-EPL/commit/7c3110a50255d79040dcc0cfa8b50e506541ff33)
(implementation commits `e347047`, `1a6ac39`, `ef45622`; original review base
`24da52c0d8f49d4515205eb2810f38ed519af910`). The live `development` tree matches
all 25 changed/added blobs from the tested local implementation and preserves all
published migrations unchanged.

## Per-Task criterion and Issue verification

| Task / Issue | ACs | Remote read-back | Pinned evidence comment |
|---|---:|---|---|
| T027 / [#237](https://github.com/quocthai912/Whistle-EPL/issues/237) | 1/1 | `CLOSED/COMPLETED`, `completed`, no `ready-for-agent` | [#237 comment](https://github.com/quocthai912/Whistle-EPL/issues/237#issuecomment-7672170376) |
| T028 / [#238](https://github.com/quocthai912/Whistle-EPL/issues/238) | 1/1 | `CLOSED/COMPLETED`, `completed`, no `ready-for-agent` | [#238 comment](https://github.com/quocthai912/Whistle-EPL/issues/238#issuecomment-7672172652) |
| T029 / [#239](https://github.com/quocthai912/Whistle-EPL/issues/239) | 1/1 | `CLOSED/COMPLETED`, `completed`, no `ready-for-agent` | [#239 comment](https://github.com/quocthai912/Whistle-EPL/issues/239#issuecomment-7672174593) |
| T030 / [#240](https://github.com/quocthai912/Whistle-EPL/issues/240) | 5/5 | `CLOSED/COMPLETED`, `completed`, no `ready-for-agent` | [#240 comment](https://github.com/quocthai912/Whistle-EPL/issues/240#issuecomment-7672177065) |
| T031 / [#241](https://github.com/quocthai912/Whistle-EPL/issues/241) | 1/1 | `CLOSED/COMPLETED`, `completed`, no `ready-for-agent` | [#241 comment](https://github.com/quocthai912/Whistle-EPL/issues/241#issuecomment-7672179551) |
| T032 / [#242](https://github.com/quocthai912/Whistle-EPL/issues/242) | 1/1 | `CLOSED/COMPLETED`, `completed`, no `ready-for-agent` | [#242 comment](https://github.com/quocthai912/Whistle-EPL/issues/242#issuecomment-7672181485) |
| T033 / [#243](https://github.com/quocthai912/Whistle-EPL/issues/243) | 1/1 | `CLOSED/COMPLETED`, `completed`, no `ready-for-agent` | [#243 comment](https://github.com/quocthai912/Whistle-EPL/issues/243#issuecomment-7672183517) |

All **11/11 Acceptance Criteria** across Issues `#237`–`#243` were checked with
checkbox-only body edits preserving all titles, criterion wording, source links,
non-acceptance sections, assignees, and native blocking dependencies. Final
read-back confirmed live `refs/heads/development` remains
`7c3110a50255d79040dcc0cfa8b50e506541ff33`.

## Verified local evidence on the published tree

- **Quality & build gates**: `pnpm format:check`, `pnpm lint`, `pnpm typecheck`
  (including `tests/e2e`), `pnpm build`, and `pnpm verify:client` PASS.
- **Backend unit suites**: `24/24` suites (`182/182` tests) PASS.
- **PostgreSQL 17.11 integration suites**:
  - `phase-5-confirmation.spec.ts`: **14/14 PASS** (replay-after-revocation denial
    plus all 7 trigger fault probes including `BEFORE UPDATE COMPLETED` receipt
    completion and `season_summary_case` source-change).
  - `phase-5-races.spec.ts`: **7/7 PASS** (recursive `pg_blocking_pids` lock-wait
    barriers across competing Managers, same-account replay, multi-Match
    serialization, waiting-regulation activation, Season closure, security-lock
    revocation, and FR-059 UC14 target-Match fresh-revision check).
  - `phase-5-corrections.spec.ts`: **9/9 PASS** (TDD RED verified before T030/T031;
    2–0 → 1–1 lifecycle, first-freeze retention, delegation expiry at `endsAt` +
    revocation + admin `404` concealment, successor coeditor exclusion, kickoff
    catalog revalidation, equal-total summary source-change + exact `recordedName`
    and snapshot preservation, competing baseline create race `[201, 409]`, stale
    save/submit `409 BASIS_CHANGED` + public `review-baseline` recovery,
    `IDEMPOTENCY_KEY_REUSED` + real initial-save cross-route `400`, save/approve
    fault rollbacks, and mid-wait transfer-ineligibility `BASIS_CHANGED` race).
  - Dependent regression: `phase-5-dependencies.spec.ts` and `phase-5-reports.spec.ts` PASS.
- **Frontend Vitest**: `phase-5-correction-ui.test.tsx` (**6/6 PASS**, including
  `REVIEW_BASELINE` recovery dialog and mismatched `summary.officialVersionId`
  guard), `phase-5-workspace.test.tsx` (**6/6 PASS**), and full 8-file Phase 5
  suite (**51/51 PASS** before the 6th correction-UI addition).
- **Real browser E2E (`tests/e2e/phase-5-results.spec.ts`)**: **4/4 PASS** on
  Google Chrome `158.0.8127.108` and Microsoft Edge `159.0.4402.55` (2.2 m;
  `1366×768`, `768×1024`, `360×800` with trial clicks, `firstOfficial: null`
  pre-confirm check, lost-response recovery, and exact `submittedV2Id` official
  pointer & freeze verification). See [confirmation.md](confirmation.md).
- **Review & convergence**: Parallel Standards & Spec `/code-review` and
  CodeRabbit PR `#293`/`#294` remediation resolved all blocking/Major issues;
  scoped `/speckit-converge` reported **0 gaps** for T027–T033.

## Task totals and retained limits

- **PHASE 5 Task progress**: **T001–T033 complete and published (33/69)**;
  GitHub Task Issues: **33 CLOSED / 36 OPEN**.
- Hosted CI results remain distinct from local verification evidence; UC22
  (`seasonClosingReadiness`) remains deferred to PHASE 7, and D109 schedule
  reconciliation remains in US6 (T047–T052).
- PHASE 5 remains `IN_PROGRESS`; T034–T069, PHASE 1–4 acceptance, and all five
  PHASE 5 acceptance checkboxes remain unchanged.
- These post-closure documentation synchronization edits are local on
  `feat/close-issues-t027-t033` until separately committed and pushed.

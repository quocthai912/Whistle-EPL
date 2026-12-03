# PHASE 4 initial-approval review remediation

Assessment: 2026-12-03 (Asia/Bangkok), against `af3e97f764079095b4cee9e2b32da24dcfb73f6a` on `feat/phase-4-initial-approval`. These follow-up changes are local and uncommitted. They do not alter Task completion counts, Issue closure or PHASE 4 `IN_PROGRESS`/acceptance status. The [original publication record](t016-t018-t021-publication.md) and its tested-source identities describe the earlier published implementation; they are not hashes or regression results for these changes.

## Findings and corrections

1. **Inherited preparer exclusion:** the application copied predecessor editor rows without explicitly including `preparedBy`. The existing `schedule_version_seed_editor` database trigger normally already places the preparer in that set, so the reported exploit requires history without that row. Copy/regeneration now independently carries the predecessor preparer into the successor contributor set. A real HTTP regression constructs that isolated missing-history case, rejects the inherited preparer with HTTP 403 and permits an independent manager. The fixture disables only the seed trigger during predecessor creation and re-enables it in `finally`; published migrations are unchanged.
2. **Final kickoff instant:** `commitmentInstant()` now obtains trusted time after the final resolved-basis check. Both submit and approve reject kickoff equal to that instant and allow a strictly later kickoff. Controlled-clock HTTP regressions sweep the clock transition across the real workflow, using the same transaction only to locate the uncommitted decision; no business collaborator is mocked.
3. **Closed-season guard:** the previous assertion reused an Approved version's stale Pending revision, proving only an earlier conflict. A separate valid Pending version is now validated while Open, then tested Closed with its exact revision/digests. It must return the specific Closed-state error, remain Pending and publish neither Matches nor an initial freeze. The real published-schedule reopening scenario remains.
4. **Concurrent reader visibility:** the previous wait predicate could match the blocked approval itself. A separate real NestJS application/pool tags reader backends with a unique `application_name`. Before unlock, the test requires that tagged backend to wait on a lock and `pg_blocking_pids` to contain the actual approval PID. A negative control confirms that the approval alone cannot satisfy the reader predicate. All 380-Match completeness assertions remain.
5. **Publication wording:** current T016–T018/T021 entries and structured records now identify documentation synchronization commit `af3e97f`. Historical publication observations and source hashes retain their original scope. The historical T013–T015 entry is unchanged.

## Verification

- Before production fixes, the missing-preparer regression failed and both final-instant regressions failed with HTTP 200 after the deadline had been reached before the decision. Each passed after its correction.
- The targeted Closed-state case passed. The strengthened 380-Match reader case passed with the explicit reader-to-approval blocking relationship.
- Backend unit regression: 15/15 suites, 127/127 tests PASS. Backend lint, typecheck and build PASS.
- Final focused PostgreSQL regression: 4/4 suites, 43/43 tests PASS (486.391 seconds), covering Draft, execution, initial approval and Season integration, including real row-lock/rollback/receipt and 380-Match visibility cases. Root `format:check` PASS.
- Documentation checks: all 254 relative links resolved; historical source identities/published blob records, the T013–T015 entry and Task checkboxes are preserved; `git diff --check` PASS.

Local diagnostic output is in `.verification/phase4-initial-approval-review/`; it contains no database credentials. The previous 48-suite/323-test and 262-unit results remain historical; this follow-up does not claim a repeat of the entire repository's acceptance or browser/load checks.

## Changed source identities

SHA-256 of the exact local source bytes used by the final checks (separate from the earlier publication manifest):

| Path | SHA-256 |
| --- | --- |
| `backend/src/scheduling/schedules.service.ts` | `4b0d4873257de51c5b3f5e17478936e66d53201408aa535dfe91f35ae1b5bbb2` |
| `backend/tests/integration/phase-4-initial-approval.spec.ts` | `89aa9e2130ff9cfa48a4e9dd7f2b8af0153e0d6a745b321272661cda462d720e` |
| `backend/tests/integration/phase-4-season-integration.spec.ts` | `9363c5a61944db01a8b7a4c91449341ef06d4660fafb325aa3ce2ee57c3e3d10` |

The focused regression command, after activating the pinned toolchain and isolated `TEST_DATABASE_URL`, is:

```powershell
pnpm --filter @whistle-epl/backend test:integration --runTestsByPath tests/integration/phase-4-drafts.spec.ts tests/integration/phase-4-execution.spec.ts tests/integration/phase-4-initial-approval.spec.ts tests/integration/phase-4-season-integration.spec.ts --logHeapUsage
```

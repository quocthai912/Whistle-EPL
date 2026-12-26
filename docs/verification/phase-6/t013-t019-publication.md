# PHASE 6 · T013–T019 publication · 2026-12-20 (+07)

## Publication

[Review base](https://github.com/quocthai912/Whistle-EPL/commit/76590376ef159f57b22d5f2bf66503748df41814) to [publication](https://github.com/quocthai912/Whistle-EPL/commit/67a68a6826fcbca596376a287e53e3dd0b8f1fef) on **refs/heads/feat/phase-6-public-media-and-lookup-shell**. The tested workspace was committed in four groups followed by the Task marks. The live GitHub commit tree `f12634a8f40872627cf6785c2ae80f2d022b7ab5` matched the local publication across 26 changed files. All 25 implementation/test files match the [last code commit](https://github.com/quocthai912/Whistle-EPL/commit/62327068fcba59c5a3be7532537a2105807f6739). The migration tree stayed at `e262b11a6caa1affd6c97a4cb59172bd68e58bdd` (33 files). Reproduce with `git diff --raw --no-abbrev 7659037 67a68a6` and `git diff 6232706 67a68a6`. Documentation synchronization follows this publication separately.

## Criterion evidence

Each [Task](../../../specs/006-phase-6-competition-lookup/tasks.md) has one criterion. Source links pin the published revision. [T002](ui-review.md) covers design approval.

| Task | Issue | Evidence | Observed scope |
| --- | --- | --- | --- |
| T013 | [#318](https://github.com/quocthai912/Whistle-EPL/issues/318#issuecomment-7889059434) | [phase-6-media.integration.spec.ts](https://github.com/quocthai912/Whistle-EPL/blob/67a68a6826fcbca596376a287e53e3dd0b8f1fef/backend/tests/integration/phase-6-media.integration.spec.ts) | The initial valid logo GET returned 404. The passing PostgreSQL suite checks exact bytes, empty approved club, excluded players, wrong season, replaced/deleted assets, corrupt size/checksum, safe denial, legacy protection and a reader blocked by portrait removal. |
| T014 | [#319](https://github.com/quocthai912/Whistle-EPL/issues/319#issuecomment-7889062776) | [public-media-read.service.ts](https://github.com/quocthai912/Whistle-EPL/blob/67a68a6826fcbca596376a287e53e3dd0b8f1fef/backend/src/media/public-media-read.service.ts) | Shared Season, owner and MediaAsset locks protect post-wait qualification, positive dimensions, current pointers and bounded local bytes. HTTP assertions cover WebP, no-store and denial after removal. |
| T015 | [#320](https://github.com/quocthai912/Whistle-EPL/issues/320#issuecomment-7889066646) | [phase-6-media.test.tsx](https://github.com/quocthai912/Whistle-EPL/blob/67a68a6826fcbca596376a287e53e3dd0b8f1fef/frontend/tests/phase-6-media.test.tsx) | Strict legacy and season-scoped paths reject wrong IDs, origins, queries and fragments. Logo loading, portrait fallback and blob cleanup passed alongside protected HTTP regressions. |
| T016 | [#321](https://github.com/quocthai912/Whistle-EPL/issues/321#issuecomment-7889070992) | [phase-6-public-read.test.tsx](https://github.com/quocthai912/Whistle-EPL/blob/67a68a6826fcbca596376a287e53e3dd0b8f1fef/frontend/tests/phase-6-public-read.test.tsx) | The initial module was missing. Stateful URL and session remount tests later reproduced duplicate reads. Final checks cover anonymous reads, orphan pages, token continuity, abort, stale responses, 404 and 409 recovery. |
| T017 | [#322](https://github.com/quocthai912/Whistle-EPL/issues/322#issuecomment-7889074776) | [use-public-read.ts](https://github.com/quocthai912/Whistle-EPL/blob/67a68a6826fcbca596376a287e53e3dd0b8f1fef/frontend/src/features/public-lookup/use-public-read.ts) | Typed reads reuse HttpClient and pagination metadata. Tests verify one fresh filtered page after a basis change, invalid target feedback, remount isolation and safe notices. Protected HTTP tests passed. |
| T018 | [#323](https://github.com/quocthai912/Whistle-EPL/issues/323#issuecomment-7889078472) | [PublicLookupLayout.tsx](https://github.com/quocthai912/Whistle-EPL/blob/67a68a6826fcbca596376a287e53e3dd0b8f1fef/frontend/src/features/public-lookup/PublicLookupLayout.tsx) | The initial club route lacked public navigation. AppModule now registers the read-only query shell, statistics adapter and media. Chrome and Edge rendered the approved navigation outside AuthRoute at three widths. No management data or News endpoint was added. |
| T019 | [#324](https://github.com/quocthai912/Whistle-EPL/issues/324#issuecomment-7889082158) | [phase-6-fixture.ts](https://github.com/quocthai912/Whistle-EPL/blob/67a68a6826fcbca596376a287e53e3dd0b8f1fef/tests/e2e/phase-6-fixture.ts) | 19 guard checks passed. Two consecutive global resets yielded new season IDs and identical facts digests. Playwright discovers Phase 6 with installed Chrome/Edge, trusted HTTPS, one worker, zero retries and sensitive captures disabled. |

## Local checks

Windows, Node 24.14.0, pnpm 10.33.2 and isolated PostgreSQL 17.11 with 32 applied migrations. The [quickstart](../../../specs/006-phase-6-competition-lookup/quickstart.md) describes target separation. Tests used synthetic records and WebP bytes.

- Backend unit tests passed 74/74 across the six Phase 6 suites, including 19 fixture checks. Integration passed 5/5 across the seed and media suites. The HTTP test uses PostgreSQL lock waits and a competing portrait removal.
- Frontend passed 21/21 across public read, media and protected HTTP suites. Initial failures included missing modules and absent route navigation. Review fixes covered duplicate page resets, malformed targets, session remounts, typed scope construction and reusable fixture setup.
- The first PostgreSQL run exposed a seven-hour timestamp mismatch on the Bangkok database. The dedicated database was set to UTC. The race probe switched from cached activity to live lock waits. Browser seed initially encountered existing seasons. Seeding only the required accounts fixed repeatability. Two reset cycles with fresh bindings passed. A missing media byte accessor after fixture extraction was corrected before the final integration run.
- Changed TypeScript files passed ESLint. Frontend, backend and E2E TypeScript checks passed. Local installed Chrome and Edge rendered the navigation shell at 360×800, 768×1024 and 1366×768 without page overflow. This was a local Vite layout check with API calls blocked. Trusted HTTPS journeys, full regression, performance, hosted CI, merge, deployment and human acceptance remain separate gates.

```powershell
pnpm --filter @whistle-epl/backend test:unit --runTestsByPath tests/unit/phase-6-fixture-guards.spec.ts tests/unit/phase-6-public-execution.spec.ts tests/unit/phase-6-query-basis.spec.ts tests/unit/phase-6-registry-facts.spec.ts tests/unit/phase-6-response-meta.spec.ts tests/unit/phase-6-statistics-projection.spec.ts
pnpm --filter @whistle-epl/backend test:integration --runTestsByPath tests/integration/phase-6-media.integration.spec.ts tests/integration/phase-6-fixture-seed.spec.ts
pnpm --filter @whistle-epl/frontend test:unit --run tests/phase-6-public-read.test.tsx tests/phase-6-media.test.tsx tests/phase-2-http.spec.tsx
```

## Tracker

GitHub verified 19 CLOSED / 50 OPEN, including #318–#324 with 7/7 criteria checked. Read-back confirmed CLOSED/COMPLETED, one pinned comment per Issue, the completed label, removal of ready-for-agent, and unchanged wording, titles, assignees and native blockers. PHASE 6 remains IN_PROGRESS with five software/acceptance checks open.

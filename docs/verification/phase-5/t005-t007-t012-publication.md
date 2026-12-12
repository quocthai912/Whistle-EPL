# T005, T006, T007 and T012 publication and Issue reconciliation

Date: 2026-12-11 (Asia/Bangkok). Repository: https://github.com/quocthai912/Whistle-EPL. Remote ref: `refs/heads/feat/phase-5-results-foundation`. Published implementation/evidence and resolved live ref: [`b2610527cf64ea6169c573926faca0ccdc1cd357`](https://github.com/quocthai912/Whistle-EPL/commit/b2610527cf64ea6169c573926faca0ccdc1cd357). Review base remains `7140c9be79a3c8943c38427d24839db624895a50`; it is separate from the publication pin. The seven implementation/test/evidence commits are preserved in the [machine-readable publication checks](t005-t007-t012-publication-checks.json). Publication is on a feature branch; merge, deployment, hosted CI and PHASE acceptance are not implied.

## Live tree and evidence verification

The GitHub live-ref and recursive-tree APIs verified all 45 changed blobs against the resolved live SHA. All 45 tested implementation/test files match the original SHA256 worktree snapshot and the Git-normalized blob in the live tree. The delivered restore helper also matches. Original tested SHA256 values remain unchanged; Git blob/SHA256 publication values are separate fields, preserving any recorded CRLF/LF mappings. All 22 previously published migration contents retain their original committed SHA256 values, including the two pre-existing foundation line-ending mappings. Three new additive migrations yield 25 total.

Existing [completion verification](t005-t007-t012-completion.md), [checks](t005-t007-t012-completion-checks.json) and [source identities](t005-t007-t012-completion-identities.json) support reuse of the final local PASS results: 181 real-PostgreSQL, 148 backend unit and 246 frontend unit tests (575 total); root lint/typecheck/format/build; Prisma validate/empty schema diff; actual 90-table/351-row dump/restore/rebuild; Standards and Spec reviews with zero open findings. No material source mismatch requires rerunning application tests. No hosted CI run was returned for this branch.

## Full Acceptance Criteria mapping

The live Issue bodies reference the canonical Task and approved Specification. All full acceptance sections, including continuation text, were retained in the ignored preparation snapshot and bound by SHA256 with only checkbox-state normalization. Every C-clause matches its canonical approved Task wording; the [complete 47-item criterion/evidence mapping](t005-t007-t012-publication-checks.json) records the exact text and implementation/test evidence for each criterion. [Completion mapping](t005-t007-t012-completion.md#per-criterion-mapping) describes each source behavior. C28–C31 intentionally repeat for T006 and T012.

| Task / Issue | Criteria | Evidence boundary | Tracker |
|---|---:|---|---|
| [T005 / #215](https://github.com/quocthai912/Whistle-EPL/issues/215) | 24/24 | Model plus C01–C23: SQL, saved report validation/actual progression, exact submit/independent decision, UC19 and typed history | CLOSED / COMPLETED |
| [T006 / #216](https://github.com/quocthai912/Whistle-EPL/issues/216) | 9/9 | Model plus C24–C31: reversal/pending isolation, first freeze, current official projections and all-effect atomicity | CLOSED / COMPLETED |
| [T007 / #217](https://github.com/quocthai912/Whistle-EPL/issues/217) | 9/9 | Model plus C32–C39: D109 provenance, genuine Registry causes, fresh independent reviews and exact summary holds | CLOSED / COMPLETED |
| [T012 / #222](https://github.com/quocthai912/Whistle-EPL/issues/222) | 5/5 | Pure calculators/full rebuild plus C28–C31, independent fixtures and failure/retry/replay | CLOSED / COMPLETED |

Total: **47/47 supported criteria**, 39 distinct C-clauses plus four model clauses and repeated C28–C31.

## Tracker synchronization

GitHub #215/#216/#217/#222 are verified CLOSED/COMPLETED, all 47/47 criteria checked, with one pinned evidence comment each, `completed` present and `ready-for-agent` absent. Titles, criterion wording, other body sections, assignees and native dependencies are preserved. Overall PHASE 5 Task Issues: **12 CLOSED / 57 OPEN**.

Issue body edits changed only acceptance checkbox states. Approved Task/source text, title, other body sections, assignees, unrelated labels and native blocked-by/blocking relationships are preserved. The existing `completed` label is available. The user explicitly confirmed a coordinated edit window for all four Issue bodies before replacement; no unsupported API revision precondition was assumed. Fresh live-ref/full-criteria comparisons preceded body/comment, label and closure mutations. Every body and evidence comment was read back, then all four Issues and the live ref were fetched again for final verification. No equivalent completion comment existed; exactly one was added per Task, with none duplicated.

Final read-back: `2026-12-11T13:11:17.313Z`; live ref still resolves to `b2610527cf64ea6169c573926faca0ccdc1cd357`. Evidence comments: [T005 / #215](https://github.com/quocthai912/Whistle-EPL/issues/215#issuecomment-7621521271), [T006 / #216](https://github.com/quocthai912/Whistle-EPL/issues/216#issuecomment-7621535055), [T007 / #217](https://github.com/quocthai912/Whistle-EPL/issues/217#issuecomment-7621561383), [T012 / #222](https://github.com/quocthai912/Whistle-EPL/issues/222#issuecomment-7621584845). The [publication checks](t005-t007-t012-publication-checks.json) retain per-Issue state/reason, criteria counts, preserved-field checks and observed totals.

## Progress and retained gates

T001–T012 are complete and published (**12/69**); T013–T069 remain open. PHASE 5 remains `IN_PROGRESS`; all eight checklist markers, including five unchecked software/acceptance markers, are preserved. These Tasks do not introduce new Results HTTP/UI or establish full workflow/browser/load, production recovery, UC22 availability, operator deployment or human PHASE acceptance. Current documentation/manifest synchronization edits remain local and uncommitted until separately published.

## Documentation validation

All 12 synchronization files are confined to Context, selected feature artifacts and verification evidence. Local Markdown targets, original tested source/migration hashes, 12 checked/57 open Task markers and all eight unchanged PHASE 5 checklist markers were validated. Repository-installed Prettier checks the three JSON manifests successfully; `git diff --check` passes. The initial pnpm wrapper could not start under the desktop runtime Node/pnpm versions; invoking the already-installed Prettier CLI directly passed without dependency changes. Application test results are reused from the unchanged published snapshot; no new full regression run is claimed.

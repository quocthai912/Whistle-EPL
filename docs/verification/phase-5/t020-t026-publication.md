# T020–T026 publication and Issue reconciliation

Verified 2026-12-13 (Asia/Bangkok). Repository: `quocthai912/Whistle-EPL`.
The live `refs/heads/feat/phase-5-t020-t026` resolves to
[`a04f52cb8c4b5b794d6b55bb30275e4de1b04614`](https://github.com/quocthai912/Whistle-EPL/commit/a04f52cb8c4b5b794d6b55bb30275e4de1b04614).
Its tree preserves all 33 tested source identities, all 32 migration identities
and all 33 changed blobs from the [original evidence](t020-t026-evidence.json).
The 71 distinct relevant live GitHub blobs also match the local committed tree.
Original review base remains `2f965ddfff3bbb8a0a9e0d33b83c0b791983cec5`.

[PR #292](https://github.com/quocthai912/Whistle-EPL/pull/292) targets `development`.
At inspection it is `MERGEABLE/CLEAN`; Ubuntu and Windows source/unit checks,
PostgreSQL integration and Required CI gate are `SUCCESS`. This is an observed
GitHub state, not a merge or deployment. CodeRabbit's successful check status
does not mean its ten actionable findings or two test suggestions are resolved.

| Task / Issue | ACs | Publication assessment before remediation |
|---|---:|---|
| T020 / #230 | 1 | Hold: actual-time, submission/recovery and chooser defects. |
| T021 / #231 | 1 | Supported by published real Chrome/Edge scenarios and evidence. |
| T022 / #232 | 1 | Supported by protected HTTP/PostgreSQL tests and recorded RED/GREEN. |
| T023 / #233 | 5 | Exact current Pending target, caller transaction, freeze, history and atomic statistics/audit/receipt effects are supported. |
| T024 / #234 | 3 | First freeze/catalog history independent of current pointer is supported by owning consumer tests. |
| T025 / #235 | 1 | Hold: normalization, stale read lifetime and changed-blocker feedback remediation. |
| T026 / #236 | 1 | Hold: fresh server blockers must remain visible in independent review. |

All **13 criteria** were read in full. The [criterion snapshot](t020-t026-publication.json)
preserves the wording and separates the ten currently supported criteria from the
three pending remediation publication. Exact checkbox-only Issue payloads are prepared
in ignored `.verification/pr292/`. The Team Leader explicitly confirmed the dedicated
Issue-body editing window. Fresh criteria/live-ref comparisons were repeated before
each body, label and closure stage; body read-back preserved all non-acceptance text.
Read-back verifies **#231–#234 CLOSED/COMPLETED, all 10/10 criteria checked**,
`completed` present, `ready-for-agent` absent and one pinned completion comment each.
Titles, assignees and native dependency relationships were not modified.
Initial checkpoint: #230/#235/#236 were held until their fixes were published.

The original local test failures, unchanged-assertion retries and baseline timeout
remain in [the implementation report](t020-t026.md). Newly observed hosted CI results
do not rewrite those local outcomes. New remediation and synchronization edits are
local until separately committed/pushed. PHASE 5 remains `IN_PROGRESS`; T027–T069,
all five PHASE 5 acceptance checkboxes and PHASE 1–4 acceptance are unchanged.


## Final publication and closure

Corrective implementation is published at [cb73400608aff5c912a91ac8b95b59fd651c0b78](https://github.com/quocthai912/Whistle-EPL/commit/cb73400608aff5c912a91ac8b95b59fd651c0b78). GitHub live-tree verification confirmed all 36 tested source identities, 32 unchanged migrations and 31 changed blobs. Fresh final read-back verifies all seven Issues #230–#236 CLOSED/COMPLETED with **13/13 criteria** checked, correct labels and exactly one pinned completion comment each. Full criterion wording, titles and all non-acceptance body text match the original snapshots. Task totals are **26 CLOSED / 43 OPEN (69)**.

[Remediation evidence](pr292-remediation.md) records 39 frontend, 16 PostgreSQL, 182 backend unit cases, Chrome/Edge 2/2 and quality gates PASS; Standards/Spec zero residual findings. At post-push inspection the PR was MERGEABLE/BLOCKED while new CI ran, with CodeRabbit SKIPPED. No merge or Phase acceptance is inferred. The original 10-supported/3-held assessment above is historical and is superseded by this verified closure.

# T034 — Browser verification of official correction

Date: 2026-12-13 (Asia/Bangkok). Review baseline:
`b345ca3676d985a76ae623fd7498d3d73b528a4f`. Tested implementation/evidence is
published at `3f06db37c76535a6d532ec2cfd27fd23b91a4fd5` on live
`refs/heads/feat/phase5-t034-t040`; see [publication reconciliation](t034-t040-publication.md).
These new synchronization edits remain local until separately committed/pushed.

Source: approved T034 / Issue #244, spec FR-028–035, SC-001/007/008,
and the approved T002 layout. The existing US2 browser scenario now continues
through real delegated UC19 preparation and independent approval. Upstream
delegation preparation is an explicit D090 fixture, not evidence of UC05 acceptance.

The scenario establishes 2–0 through real report/confirmation commands, grants
correction preparation to the Results Officer, creates and saves a 1–1 proposal,
validates and submits it, verifies that approval is absent and a direct approval
attempt returns 403, and checks that the old official pointer/statistics remain
effective. An independent Manager approves; the current source becomes the new
version while the first-official freeze remains the original source. The scenario
then reads shared ranks/positive leaders and before/after history.

Execution status: **Chrome and Edge PASS, 2/2**, one worker, final visual run
2.0 minutes (Chrome 55.0 seconds; Edge 50.0 seconds). The initial Chrome attempt
failed during the existing initial-confirmation lost-response assertion while
other test/build work loaded the host. This is a failed execution, not a PASS;
assertions and per-action deadlines are unchanged for the isolated retry.
The next two-browser attempt correctly blocked an invalid score because the new
test selected a clone-dependent event ordinal. The test now identifies the Own goal
row by its displayed meaning; both the functional run and the final visual run pass.
No sporting validation or business assertion was weakened.

See [statistics verification](statistics.md) for shared source, history and
projection checks. The linked reconciliation verifies publication and all seven
Issue closures (9/9 criteria). No hosted CI or Phase acceptance is inferred.

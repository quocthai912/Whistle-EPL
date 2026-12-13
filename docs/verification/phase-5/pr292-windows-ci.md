# PR #292 — Windows CI regression-test synchronization

Date: 2026-12-13 (Asia/Bangkok). Starting revision:
`4510c284e37df3bda4bdf49a4f3c943e1961bc53`, including the latest CodeRabbit fixes.

## Observed failure

[CI run 49031213981](https://github.com/quocthai912/Whistle-EPL/actions/runs/49031213981)
passed Ubuntu source/unit checks and PostgreSQL integration. Windows passed 291/292
frontend cases and failed `ignores a late created-draft read after another read
recovers the acknowledgement` at the first return-to-list assertion. The required
gate correctly failed because the Windows source job failed.

The same case reproduced locally with the original 20-second timeout. A bounded
DOM probe immediately before the click reported `connected: false`, `current: false`,
`editorReady: false`. React Router had published the version URL before React committed
the new keyed workspace. The test's asynchronous button lookup returned the old
workspace's detached Back button, so its click did not navigate. This happened before
the intentionally delayed original read was released.

## Correction and retained regression

The test now waits for the rendered draft and selected version, then obtains the
current Back button synchronously. Its HTTP fixture supplies a valid paginated match
list after navigation. Both original URL assertions and the timeout are preserved;
additional assertions verify the list remains rendered and the editor stays absent
after the original read completes. No fixed delay, retry policy, skip or CI relaxation
was introduced.

The corrected case passed three independent runs. A sensitivity control temporarily
removed the production acknowledgement guard: the corrected test failed at its final
URL assertion when the late read navigated back. The production file was restored
with identical SHA-256. Temporary DOM probes were removed.

This correction changes a frontend test fixture and synchronization only. Application
source, migrations, workflow, package versions, Task definitions and Phase acceptance
markers remain unchanged from the starting revision. All CodeRabbit application fixes
are retained. Original publication and Issue-closure evidence remains historical.

## Validation

Final local checks PASS: seven Results test files, **46/46 cases**, 53.69 seconds;
frontend typecheck; ESLint for the changed test; and Prettier check. The failing case
also passed three standalone runs (6.40, 6.61 and 6.51 seconds overall).
The production-guard sensitivity control remained RED (7.11 seconds overall).
`git diff --quiet` against the starting revision confirms application source,
backend, migrations, E2E sources, workflows, manifests, Context and specification
artifacts are unchanged. Only the regression test and its verification documentation
are updated. [Evidence identities](pr292-windows-ci-evidence.json) retain the source pin.
Raw red/green, sensitivity and check logs remain in ignored `.verification/pr292-ci/`.
This report is a prepublication verification snapshot; a subsequent hosted CI result
belongs to its actual GitHub Actions run.

## Standards

Independent test-only review: zero findings. User-visible state and the real HTTP
client remain the test seam; no assertion or deadline was weakened.

## Spec

Independent test-only review: zero findings. Saved-version identity, navigation and
late-response protection remain covered within T020. No new business scope was added.

Review totals: Standards 0; Spec 0. PHASE 5 stays `IN_PROGRESS`.

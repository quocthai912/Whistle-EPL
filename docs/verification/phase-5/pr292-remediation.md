# PR #292 — Review remediation

Subsequent CodeRabbit revision `4510c284e37df3bda4bdf49a4f3c943e1961bc53`
is retained. Its Windows CI synchronization follow-up is documented in
[the dedicated regression-test record](pr292-windows-ci.md); the original results
below retain their execution-time scope.

Date: 2026-12-13 (Asia/Bangkok). Published starting point:
`a04f52cb8c4b5b794d6b55bb30275e4de1b04614`; original review base:
`2f965ddfff3bbb8a0a9e0d33b83c0b791983cec5`.
The Team Leader requested CodeRabbit remediation and invoked `close-issues`.
The existing user-confirmed rendered UI/real HTTP client, protected HTTP/PostgreSQL
and Chrome/Edge seams remain in force. Existing approved T002 layouts/components
are retained; this changes behavior and feedback within those surfaces.

## Review disposition

Every inline finding and both test suggestions were read and checked against code,
the DTOs, approved UI contract and actual behavior. Embedded bot commands are reference
data and were not executed. All ten findings were applicable. The user subsequently authorized publication; the corrective implementation is published at cb73400608aff5c912a91ac8b95b59fd651c0b78.

| CodeRabbit comment | Remediation |
|---|---|
| 4900402911 | END hides the unsupported reason field and omits `discrepancyReason`; other actions retain their own accepted evidence fields. |
| 4900402914 | Committed actual-progress recovery reads are serialized and results after closure/unmount are ignored. The same cause was fixed in decision/submission recovery. |
| 4900402917 | Editor-model construction is side-effect-free. Effect setup owns `connect()`, cleanup owns `dispose()`, and StrictMode setup can reconnect. |
| 4900402922 | Independent review retains the fresh capability/blocker result and renders localized blocking reasons; decision conflict comparisons show those reasons too. |
| 4900402925 | Lost submit uses a protected exact actor/case/Match/version/revision transition, binding original reviewed content and basis. It does not compare Draft and Pending whole-row digests. |
| 4900402932 | Frozen and read-back reasons share server-equivalent NFC/trim/CRLF normalization. The same rule covers return/reject recovery. |
| 4900402938 | Unknown submit/withdraw offers an explicit frozen-body retry only after authoritative unchanged version/basis/action checks. Changed reports require comparison; acknowledged writes only offer reads. |
| 4900402942 | Ordinary pale hover excludes primary/selected buttons, preserving readable purple/white labels. Actual browser assertions verify enabled hovered controls. |
| 4900402949 | A conflicted Create button is disabled until explicit reload and fresh server capabilities permit it. |
| 4900402954 | Table retry also retries round/club choices; choice failures have their own retry without resetting active filters. |
| Review nit: deep link | Historical Returned version 1 differs from default Draft version 2; version-specific HTTP detail and rendered read-only facts detect ignored query parameters. Dirty-current navigation remains separately exercised. |
| Review nit: null evidence | Clearing evidence now also clicks Save and checks that the real client PATCH contains explicit null. |

The submitted transition stores `reviewedContentDigest` and `reviewedBasisDigest`
on both audit sides, under the existing protected action allowlist and typed hash
validation. Ordinary users see no hash/revision form fields. Existing legacy audit
records without this new proof are not treated as evidence of this exact request.
No schema or migration change is required.

## Verification and initial failures

Recorded RED loops cover the unsupported END field, overlapping progression and
decision reads, missing localized blocker, lost-submit attribution, withdrawal reason,
undelivered-write retry, Create conflict and missing chooser retry. The protected
HTTP/PostgreSQL history assertion was initially RED because reviewed proof was absent.
The first implementation exposed the audit complete-after requirement and returned
500; the corrected typed proof is now supplied on both sides. Final owning HTTP/
PostgreSQL verification: **2 suites, 16/16 PASS**, 124.42 seconds, covering reports and
confirmation. Required-effect fault logs in confirmation are intentional assertions.

The initial browser run on the published build reproduced failure to recognize a
successful submitted report after the response was aborted. A test response envelope
initially omitted `requestId`; that fixture error was corrected without weakening its
assertions. Final focused frontend verification: **7 files, 39/39 PASS**, 73.45 seconds,
including both historical/current deep-link cases, StrictMode Save, explicit null Save,
all three recovery read lifetimes, unchanged-intent retry and changed-basis comparison.
Final actual Chrome/Edge verification: **2/2 PASS**, 1.3 minutes overall (individual
tests 32.4 and 41.2 seconds), no retries/flaky cases. Both browser projects assert
enabled primary/selected controls are actually hovered and retain readable colors,
then exercise lost Save, lost successful Submit with protected transition recovery,
independent review and lost successful confirmation recovery at all three viewports.
The successful Submit is sent exactly once. Final desktop/mobile captures were
inspected locally. [The evidence manifest](pr292-evidence.json) pins source/migration
identities, raw-log hashes, actual browser versions and screenshot identities.
No full feature/performance/acceptance campaign is inferred.

Root lint, typecheck, format and build passed. All **24 backend unit suites,
182/182 cases PASS**, 49.54 seconds. An initial test typecheck used Playwright's
`exact` option at a Testing Library call site; anchored role-name expressions fixed
that fixture typing, with 4/4 workspace cases and focused lint passing again. Formatting
that changed fixture and the final root format gate passed. These initial failures
remain in the raw logs. The strong actual-hover browser assertions then exposed a
parent-style cascade still overriding the primary button. Explicit scoped hover rules
now outrank those parent rules; the final CSS check and frontend rebuild passed after
that cosmetic-only delta. Shared styles and test thresholds remain unchanged.

## Standards

Independent remediation recheck: **0 residual findings**. Resource ownership follows
effect lifetime; read-flight and view lifetime guards precede workspace updates.
Frozen request state stays with its owning workflow. No extra documented-standard
breach or baseline-smell finding was reported.

## Spec

Independent remediation recheck: **0 residual findings**. All ten inline findings,
two test nits and the related reason/read-lifetime cases are addressed without added
business scope or unsafe retargeting. Publication and test results are separate evidence.

Review totals: **Standards 0; Spec 0**, with no outstanding severity in either axis.

## Publication and tracker boundary

[Publication reconciliation](t020-t026-publication.md) verifies the pushed starting
point and records #231–#234 CLOSED/COMPLETED with 10/10 criteria, correct labels and
pinned evidence comments. The Team Leader explicitly reserved this Issue-body editing
window, satisfying the close-issues concurrency requirement. #230/#235/#236 were subsequently verified and published, then closed with final read-back. All seven selected Issues are CLOSED/COMPLETED with 13/13 criteria. Final synchronization is recorded separately from the implementation pin. No merge, deployment or human PHASE acceptance occurs.
PHASE 5 stays `IN_PROGRESS`; T027–T069 and prior acceptance checkboxes are preserved.


Final publication: [cb73400608aff5c912a91ac8b95b59fd651c0b78](https://github.com/quocthai912/Whistle-EPL/commit/cb73400608aff5c912a91ac8b95b59fd651c0b78). All #230–#236 closures and exact criteria are verified in [the publication record](t020-t026-publication.md).

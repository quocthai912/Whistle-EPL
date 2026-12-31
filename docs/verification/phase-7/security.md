# PHASE 7 · T052 Security, release barriers, audit and resource faults

This record covers [T052](../../../specs/007-phase-7-season-reports/tasks.md) (Issue [#447](https://github.com/quocthai912/Whistle-EPL/issues/447))
executed in [`backend/tests/integration/phase-7-security.spec.ts`](../../../backend/tests/integration/phase-7-security.spec.ts).
Phase acceptance remains open.

## Environment & Execution

- **Branch / Base**: `test/phase-7-security-regression-recovery` from `b76ff8f`.
- **Runtime**: Windows, Node `24.14.0`, pnpm `10.33.2`, PostgreSQL `17.11` (isolated disposable container on loopback port `55754`, database `whistle_test_phase7_integration`, all 34 migrations deployed; credentials redacted).
- **Command**:
  ```powershell
  $env:NODE_ENV = 'test'
  $env:REQUIRE_PHASE7_INTEGRATION = 'true'
  # TEST_DATABASE_URL points to isolated /whistle_test_phase7_integration; DATABASE_URL and E2E_TEST_DATABASE_URL unset
  pnpm.cmd --filter @whistle-epl/backend run test:integration --runTestsByPath tests/integration/phase-7-security.spec.ts --testTimeout=240000
  ```
- **Final Result**: **PASS — 10/10 tests (165.307 s)**. Zero production source or migration changes were needed.

## Test Coverage Matrix

| # | Area | Verification Summary | Status |
| --- | --- | --- | --- |
| 1 | Release barrier — open hold | BM5.3 export denied when an eligibility hold opens during workbook generation | PASS |
| 2 | Release barrier — superseding version | BM5.3 V1 export denied when superseded by V2 during generation; never substitutes V2 | PASS |
| 3 | Release barrier — ranking resolution | BM5.1 export denied when a ranking resolution is applied during generation | PASS |
| 4 | Release barrier — Vietnam midnight | BM5.1 blocked across Vietnam midnight while BM5.3 `reportDate` remains preserved | PASS |
| 5 | Release barrier — revocation & isolation | Session/role revocation returns 0 workbook bytes (JSON error envelope with `no-store`, no `Content-Disposition`, and no `PK\u0003\u0004` signature); unrelated season mutations do not block export | PASS |
| 6 | Malformed request hardening | Rejects malformed paths, queries, headers, prohibited body fields (`reason` on confirm, etc.), invalid reasons (whitespace, >2000 chars, non-string, NUL, lone surrogate), and bad idempotency keys with redacted responses | PASS |
| 7 | Unauthorized matrix `U01–U12` | Denies all 12 unauthorized scenarios with zero state mutation, zero added `SUCCESS` audit rows, and zero diagnostic/secret leaks | PASS |
| 8 | Cross-scope history & D094 isolation | Cross-season probes return `404` for authorized target-season manager and `403` for unauthorized caller; D094 UC04 metadata-only audit isolation preserved | PASS |
| 9 | Audit rollback, replay & CLOSED season | Forced `audit_record` constraint faults (`RANKING_APPROVED`, `SUMMARY_CONFIRMED`) roll back state + command receipt cleanly (`500`, redacted); subsequent same-key execution succeeds once; exact replay returns identical `200` without duplicate audit; altered intent conflicts with `409 IDEMPOTENCY_KEY_REUSED`; revoked role replay denied `403`; `CLOSED` season blocks writes (`409`) while keeping eligible BM5.3 reads/exports (`200`) | PASS |
| 10 | Resource faults & staging recovery | Pool saturation (2 held workers reject 3rd with `503 TEMPORARILY_UNAVAILABLE`, max 2 staging dirs), `ENOSPC` write fault (`503`, path & error code redacted, staging cleaned), truncated workbook (`503`, cleaned), offline/invalid staging root (`503`, `ENOENT`/path redacted), abandoned staging recovery removes only dead-PID report dirs (leaves unexpected files & sentinel intact), and stalled receiver destroys response, clears staging, and frees worker slot for subsequent `200` export | PASS |

## Unauthorized Matrix (`U01–U12`)

| ID | Scenario | Expected | Outcome |
| --- | --- | --- | --- |
| U01 | Anonymous request (BM5.1, BM5.1 export, summary versions, ranking resolutions) | `401` | PASS |
| U02 | Expired session (`SESSION_EXPIRED`) | `401` | PASS |
| U03 | Revoked session export | `401` | PASS |
| U04 | Stale session auth generation (`authRevision` incremented) | `401` | PASS |
| U05 | Password-only session (`mustChangePassword = true`) | `403` | PASS |
| U06 | `SYSTEM_ADMINISTRATOR` without seasonal `SEASON_MANAGER` role | `403` | PASS |
| U07 | Same-season `RESULTS_OFFICER` (wrong seasonal role) | `403` | PASS |
| U08 | Other-season `SEASON_MANAGER` (not assigned to target empty season) | `403` | PASS |
| U09 | Delegated officer (`PREPARE_OFFICIAL_RESULT_CORRECTION`) attempting nondelegable ranking approval or summary confirmation | `403` | PASS |
| U10 | Preparer self-approval / self-confirmation | `403` | PASS |
| U11 | Recorded `DRAFT` editor (`other`) attempting approval / confirmation | `403` | PASS |
| U12 | Foreign `Origin` / forged `X-CSRF-Token`, plus direct BM5.3 draft export | `403` / `409` | PASS |

## Diagnostic Note (Test Harness Root Cause Resolved)

- Initial runs failed `U01–U12` with `successAudits: 4 -> 5`. Investigation confirmed the production code behaved correctly: the synthetic `DelegationGrant` seeded for `U09` lacked its initial `START` `delegation_boundary` row, so `delegation-boundary.service.ts` lazily recorded `DELEGATION_STARTED` (`outcome: 'SUCCESS'`) during `U07`.
- Inserting the processed `START` boundary during fixture setup resolved the false positive without changing production code; re-running the full suite passed `10/10` with zero `SUCCESS` audit rows added across `U01–U12`.
- All response assertions verified zero leaked cookies, tokens, preview keys (passed explicitly to `expectDeniedExport` on denied export calls), filesystem paths, raw `ENOSPC`/`ENOENT` codes, or SQL diagnostics.

## PR #459 CodeRabbit Remediation

- **U03 / U04 session isolation**: restored valid session timestamps before U03 (`revokedAt`) and cleared `revokedAt` before U04 (`authRevision` increment), asserting `401 PERMISSION_CHANGED` on each independently.
- **`CLOSED`-state gate**: read real `expectedRevision` and `sourceKey` while `OPEN`, verified `409` while `CLOSED` (with eligible `BM5.3` preview/export still returning `200`), then re-opened and confirmed the exact same payload succeeds with `201`.
- **Stalled stream & slot recovery**: initialized `headersSent: false`, flipped it inside `write()`, failed cleanly if transfer ended before the first write, verified `stalled.destroyed` and empty staging directory, and held two concurrent follow-up downloads in generation simultaneously (`[200, 200]`) to prove both admission slots recovered.
- **Preview-key redaction**: added active `previewKey` values to denied export redaction checks.
- Re-verification passed **9/10** on full run plus targeted **1/1 (`14.3 s`)** after fixing the flat `openState.revision`/`openState.sourceKey` JSON field path in the `CLOSED` check (**10/10 total**).

# PHASE 7 · T004–T010 publication

2026-12-28 (+07) · [Implementation 4264f6b84a9b2c46c590d7c7eb74989a93accc01](https://github.com/quocthai912/Whistle-EPL/commit/4264f6b84a9b2c46c590d7c7eb74989a93accc01)

Review started from `e4ab4bb8bdc04350c670c01337ecfd88ff12c6fd`.
The tested working changes, including new files, were published in the
22-path implementation commit. The live ref
`refs/heads/feat/phase-7-reporting-foundation` resolved to that commit
with tree `64d0b08383d7bfba738c95a2bb948f1f2e3a80a2`.
The documentation synchronization follows separately. The
[approval register](../../../specs/007-phase-7-season-reports/approval.md)
preserves the historical delivery and reviewed source hashes.

## Acceptance evidence

| Task and Issue | Pinned source | Criterion and evidence |
| --- | --- | --- |
| T004 · [#399](https://github.com/quocthai912/Whistle-EPL/issues/399) | [phase-7-season.ts](https://github.com/quocthai912/Whistle-EPL/blob/4264f6b84a9b2c46c590d7c7eb74989a93accc01/backend/tests/fixtures/phase-7-season.ts) | The target guard rejected unsafe connections. PostgreSQL tests covered four synthetic seasons with 0, 1, 1 and 12 official results, including a postponement. A separate 20-club run verified all 380 directed fixtures and official pointers. |
| T005 · [#400](https://github.com/quocthai912/Whistle-EPL/issues/400) | [phase-7-authority.spec.ts](https://github.com/quocthai912/Whistle-EPL/blob/4264f6b84a9b2c46c590d7c7eb74989a93accc01/backend/tests/integration/phase-7-authority.spec.ts) | The protected HTTP probe initially failed without the guard. All 19 cases passed after review, including role, stale session, editor, CSRF, scope, expiry during a lock wait, replay after revocation and audit rollback. |
| T006 · [#401](https://github.com/quocthai912/Whistle-EPL/issues/401) | [phase-7-expected.ts](https://github.com/quocthai912/Whistle-EPL/blob/4264f6b84a9b2c46c590d7c7eb74989a93accc01/backend/tests/fixtures/phase-7-expected.ts) | Manual review verified independent first-result rows, transfer totals, original two- and three-club groups, positive joint awards and explicit absence cases. No production calculator is imported. Report comparisons follow in US1. |
| T007 · [#402](https://github.com/quocthai912/Whistle-EPL/issues/402) | [authority.policy.ts](https://github.com/quocthai912/Whistle-EPL/blob/4264f6b84a9b2c46c590d7c7eb74989a93accc01/backend/src/identity-access/authority.policy.ts) | Direct season assignments drive report capabilities. UC22 accepts no delegated approval. The 19-case suite verified manager projection, administrator and other-season denial, editor separation, stale and password-only sessions. |
| T008 · [#403](https://github.com/quocthai912/Whistle-EPL/issues/403) | [command-receipt.service.ts](https://github.com/quocthai912/Whistle-EPL/blob/4264f6b84a9b2c46c590d7c7eb74989a93accc01/backend/src/platform/command-receipt.service.ts) | The PostgreSQL suite verified restart after discovering an earlier account lock, one effect for the same key, changed-intent conflict, and one winner plus one revision conflict for concurrent distinct keys. Ranking storage follows in US2. |
| T009 · [#404](https://github.com/quocthai912/Whistle-EPL/issues/404) | [report-command.service.ts](https://github.com/quocthai912/Whistle-EPL/blob/4264f6b84a9b2c46c590d7c7eb74989a93accc01/backend/src/statistics-reporting/report-command.service.ts) | The HTTP probe verified live access before missing-resource errors, origin, CSRF, revision and exact basis checks. A forced audit failure rolled back the change and receipt. Authorized filtered history retained actor, version, state and source without the review key. |
| T010 · [#405](https://github.com/quocthai912/Whistle-EPL/issues/405) | [phase-7-bootstrap.spec.ts](https://github.com/quocthai912/Whistle-EPL/blob/4264f6b84a9b2c46c590d7c7eb74989a93accc01/tests/e2e/phase-7-bootstrap.spec.ts) | Trusted HTTPS smoke tests passed in Chrome and Edge after guarded reset and seed. Mixed modes were rejected. Discovery listed two PHASE 7 tests and still found 22 PHASE 6 tests separately. A shell simulation rejected empty output and propagated exit 17. |

## Local verification

Windows, Node 24.14.0, pnpm 10.33.2 and PostgreSQL 17.11 with 32 migrations.
The integration and browser targets were separate disposable loopback databases.
The [validation guide](../../../specs/007-phase-7-season-reports/quickstart.md)
describes admission, reset acknowledgement and HTTPS prerequisites.

- Backend Jest with `--config jest.integration.config.cjs --runInBand phase-7-season`
  passed both fixture tests. A first four-season full-size run exceeded 240 seconds.
  The final checks used four small seasons and one separate 380-match season.
  These are functional checks. HQ-04 and the ten-season workload remain open.
- Backend Jest with `--config jest.integration.config.cjs --runInBand phase-7-authority --randomize --seed=734 --showSeed`
  passed 19/19. The first missing-case checks reproduced HTTP 500 and the
  absent-season check reproduced 403. Review corrected access precedence,
  test ordering and concurrent retry coverage. The HTTP probe exercises shared
  command infrastructure. Story endpoints and ranking migrations are later tasks.
- Six focused unit suites passed 41 tests with one opt-in PHASE 6 cycle skipped.
  Backend and browser TypeScript checks, changed-file ESLint, Prettier and
  `git diff --check` passed. Standards and Specification rechecks found no
  outstanding foundation findings.
- `playwright test phase-7` passed the two protected-shell checks against
  trusted local HTTPS. Subsequent `--list --reporter=list` discovery and
  shell failure checks covered the revised CI step. No hosted run was listed
  for the implementation commit at reconciliation.

## GitHub reconciliation

GitHub verified 10 CLOSED / 47 OPEN.
All seven Issues were CLOSED with reason COMPLETED and 7/7 acceptance
criteria checked. Only acceptance markers changed during the coordinated
description-edit window. Each Issue gained `completed` and lost
`ready-for-agent`. Read-back verified titles, assignees, direct blockers,
one evidence comment per Task and the unchanged implementation ref.

[#399](https://github.com/quocthai912/Whistle-EPL/issues/399#issuecomment-8143625120) · [#400](https://github.com/quocthai912/Whistle-EPL/issues/400#issuecomment-8143633839) · [#401](https://github.com/quocthai912/Whistle-EPL/issues/401#issuecomment-8143639138) · [#402](https://github.com/quocthai912/Whistle-EPL/issues/402#issuecomment-8143644034) · [#403](https://github.com/quocthai912/Whistle-EPL/issues/403#issuecomment-8143649273) · [#404](https://github.com/quocthai912/Whistle-EPL/issues/404#issuecomment-8143653513) · [#405](https://github.com/quocthai912/Whistle-EPL/issues/405#issuecomment-8143657998)

PHASE 7 remains IN_PROGRESS. T001–T010 are complete (10/57).
T011–T057 and software acceptance remain open. This publication does not
establish merge, deployment or acceptance of the report workflows.

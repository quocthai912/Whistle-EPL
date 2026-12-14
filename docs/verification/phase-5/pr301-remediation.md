# PR #301 — T055–T061 review remediation

Date: 2026-12-14 (Asia/Bangkok). Reviewed PR head:
`80bb39056c97f30c22f1afc79322b752c5b83de0`. Original implementation review base
`e31b0d9ba35b679f26faf99cb51f0462af881c90` is retained. This is local follow-up
evidence; the earlier implementation/publication manifests remain historical.

## Scope and corrections

The approved REST/execution contracts and D110–D112 remain the source of truth.
These corrections implement existing T055–T061 requirements without changing the
Specification, Task completion, independent approval, PHASE acceptance, or UC22.
No schema, migration, dependency, shared styling or earlier-PHASE business rule changes.

| Review finding | Correction |
|---|---|
| Public hold vocabulary | List filter and list/detail projections use contract `OPEN\|RESOLVED`; internal exact hold-release rules are unchanged. |
| Incomplete registration source comparison | Before/after facts include `playingDisposition`; UI displays its Vietnamese business meaning. |
| Pagination envelope | List and validation use shared top-level `meta`; UI consumes the same contract. |
| Body UUID case | Normalize assessed/predecessor/submitted version references before service comparison and receipt hashing. |
| Weak rollback injection proof | A test-only sequence proves the failing hold insert was reached despite transaction rollback; the identical correction then succeeds and opens its exact hold. |
| Blocker connection cleanup | All six T060 races protect BEGIN/PID/lock setup and release the client even if rollback fails. |
| UC19 preparation barrier | Observe helper rejection immediately; propagate pre-preparation failures and cancel/drain a helper waiting on failed blocker setup. Cancellation never starts approval. |
| Multiple-hold identity | Assert the first review's hold is released and the other review's hold remains active, in addition to counts. |
| Long workflow timeout | Give the V1→V2/two-review scenario a 60-second test budget; also bound the five-proposal-lifecycle scenario at 60 seconds after observing its default-timeout failure. Per-lock wait bounds and production settings are unchanged. |
| Editing during reload | Separate detail loading from list loading; lock candidate fields, commands and navigation until the current detail request settles. |
| Malformed command acknowledgement | Validate acknowledgement object, UUID and revision before access; malformed success remains an unknown outcome with the exact frozen key/payload. |
| Indistinguishable cause rows | Return affected player name/code; display player/source and give each action a readable match/player/ordinal label. |
| Stale discard guard | Confirmed discard clears both editor and review guards; cancelling retains review input. |
| PATCH proof fixture nitpick | Add a matching successful control, then independently mismatch report identity, prior content digest and reviewed basis digest. All other saved content matches the sent command. |

## Verification

Existing user-approved seams remain HTTP commands, dependency/readiness reads and
UI user interactions. Tests observed failures before fixes for null acknowledgement,
editing during detail reload, missing pagination metadata and uppercase submitted IDs.
The rollback sequence is diagnostic injection evidence, not an alternative business
interface or a production integration.

- PostgreSQL 17 integration: **28/28 PASS**, three complete suites:
  `phase-5-eligibility-reviews`, `phase-5-summary-readiness`, `phase-5-races`.
  Includes earlier report races, genuine source corrections, all review transitions,
  independent approval, exact holds, UC19 replacement, closure, transfer and activation.
- TypeScript: repository `pnpm typecheck` PASS.
- ESLint: repository `pnpm lint` PASS.
- Backend unit: **182/182 PASS**, 24 suites.
- PHASE 5 frontend: final one-worker run **77/78 PASS**, including all **13/13**
  eligibility-review tests. One existing workspace recovery test exceeded its DOM
  readiness wait; an unchanged isolated rerun of the complete workspace suite
  passed **8/8**. An earlier broad default-worker run under concurrent build load
  had two 5-second test timeouts (76/78). These qualified results are not presented
  as an all-green single full-suite run; no production fix or global timeout change
  was made to hide those timing failures.
- Production build and `verify:client`: PASS; Vite retains its existing large-chunk warning.
- Prettier on changed source and final frontend ESLint: PASS.
- Chrome fixture render inspected at 1440×900 and 390×844: distinct player/source
  rows and Vietnamese disposition comparison visible, no horizontal overflow.
  This is an isolated screen render using the existing style owners, not live HTTP E2E.

Integration injection intentionally produces a handled HTTP 500. Existing pg query
deprecation and jsdom pseudo-element warnings are diagnostic output, not failed assertions.
This evidence does not establish hosted CI, live PostgreSQL browser E2E, performance
acceptance, UC22 implementation or PHASE 5 acceptance. T062–T069 and PHASE 1–4
acceptance remain unchanged.

## Review and evidence identity

Independent Spec review: zero findings. Standards review identified a UUID in the
accessible action label; it was replaced with readable business identity and ordinal.
The final Standards recheck reported zero residual findings. Changed source identities are recorded
in `pr301-remediation-sources.json`; ignored execution logs are under
`.verification/pr301-review/`.

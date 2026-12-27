# Implementation Plan: PHASE 7 — Competition reports and season summary

**Branch**: `phase-7/specs` | **Date**: 2026-12-28 | **Spec**: [UC22 Specification](spec.md)

**Input**: specs/007-phase-7-season-reports/spec.md. Reviewed and approved 2026-12-28. No implementation authorization.

## Summary

Deliver US1 reviewed reports first, US2 resolution and correction second, US3 confirmation and real closure integration third. Use one season interpretation shared by all consumers. Resolve approval gates before any implementation.

## Technical Context

- Language/Version and primary dependencies under D097 — Node 24.14.0, pnpm 10.33.2, TypeScript 5.9 strict, NestJS 11 CommonJS, Prisma 7 PrismaPg, React 19, Router 8, Vite 8 ESM, Ant Design 6, CSS Modules, Day.js. Add approved ExcelJS to backend only and lock its compatible version.
- Storage — PostgreSQL 17 with additive migrations and private transient files. No new service. Deployment retains Ubuntu 24.04, Compose and Caddy. Preserve Windows development and Ubuntu CI.
- Testing — Jest, Supertest, real PostgreSQL, Vitest/RTL, Playwright Chrome and Edge, k6. Use HTTPS and native session controls. Run a protected-shell smoke test at T010 after the PHASE 7 fixture is seeded following global reset. Apply separate D105 performance gates at T056.
- Scale — one 20-club, 380-match complete season plus 10 isolated seasons. HQ-04 ≤5 seconds per form including consistency and delivery. HQ-01/02/03 regression gates in [quickstart](quickstart.md). No demo exemption.

## Constitution Check

| Principle | Before internal Phase 0 | After internal Phase 1 |
|---|---|---|
| I · Sources | Q148-A approves readiness. UC22, QĐ5, D122–137, source pages and O16 recorded. | FR and SC map to [verification](quickstart.md), historical snapshots and D070–074. Escalate a PDF contradiction. |
| II · Scope | G0 document foundation and [ledger](../../context/progress-checker.md) PHASE 1/2/5 dependencies reviewed. PHASE 6 demo limits retained. Drafting requested together. | The Team Leader approved the Specification, reviewed Plan and 57 Tasks. See the [Issue register](approval.md) for publication evidence. |
| III · Ownership | D079, D083, D095–098 and existing module seams constrain design. | Shared calculation, additive storage, owner calls and approved ExcelJS. Escalate changes to architecture or primary libraries before adoption. |
| IV · Security | Session, season, version, separation, atomic effects and file release are mandatory. | Contract and lock protocol cover direct requests, final rechecks, protected audit, receipts and rollback. Fixtures are isolated. |
| V · Verification | [Quality](../../context/quality.md) and readiness §11 preserve thresholds and evidence limits. | Risk-based test-first tasks and independent oracles include real PostgreSQL, browsers, workbook reopening, HQ-04 and D098 checks. No evidence claimed. |

No design exception identified. Implementation and acceptance gates remain separate.

## Project Structure

### Documentation (this feature)

Internal Phase 0 [research](research.md), internal Phase 1 [data model](data-model.md), [contract](contracts/uc22.md) and [validation guide](quickstart.md) feed [tasks](tasks.md). The [requirements checklist](checklists/requirements.md) concerns document quality only.

### Source Code (repository root)

| Path | Change and ownership |
|---|---|
| backend/src/statistics-reporting/ | Own UC22 orchestration, projections, orders, summary snapshots, dependency facts and workbook release. |
| backend/src/match-results/ | Keep sole official pointers. Invoke synchronous statistics effects inside result-decisions.service.ts. |
| backend/src/season-regulations/, registry-registration/ and scheduling/ under backend/src/ | Retain owner reads for closure, registrations and publication membership. No independent reporting writes to their tables. |
| backend/src/identity-access/, backend/src/platform/, backend/src/audit/ | Extend seasonal action checks, lock coverage, receipts and protected history using shared infrastructure. |
| backend/prisma/ | Extend existing summary and result references, add ranking history and integrity guards. |
| frontend/src/features/reports/, frontend/src/app/, frontend/src/shared/http/ | Internal route, screens and binary handling. Reuse public table patterns and independent review components after screen audit and substantial layout approval. |
| backend/tests/, frontend/tests/, tests/e2e/, tests/performance/ | Isolated fixtures, contract tests, race barriers, workbook oracles and regression. |

### Transaction and consistency design

1. For reads open a consistent view. Reconcile D083 participants, published directed fixtures and pointer membership, registration references and projected totals. Distinguish legitimately incomplete seasons from corrupt projections. Group positive personal goals and clean sheets by stable identity. Emit one typed projection for preview and workbook. Never construct files from paged results.
2. D096 acquisition order is maintenance admission, applicable guards, accounts/sessions, sorted seasons, players, clubs, stadiums, sorted case/version resources then receipts. Discover candidates, acquire covered locks and reread. Restart if an earlier resource is needed. Serialize first case creation on season and allocate numbers transactionally. Use existing transaction time, revision guards, final session.require, authority.policy and editor history. Reject stale writes. Keep required audit, receipt and mutations in the same transaction. For uncertain outcomes resolve the scoped receipt before retry. Use D084 Read Committed with targeted locks. Apply the [version review protocol](contracts/uc22.md#version-review-and-sourcekey) for advancement. Require revision and state but no source equality for withdrawal or return.
3. At approved UC19 rebuild, derive pre-order facts and compare FR-018 per applied case. Persist old/new references and edges. Reevaluate obligations including unproposed groups and reviews. Recompute effective ranks and invalidate changed summary basis before success audit. Throw on any failed comparison. Ranking decisions advance separate ranking state. Regular statistics revision stays unchanged for order-only changes. Shared reads derive ordered rows, groups, unresolved flags and public ranks from one snapshot.
4. Extend season-dependencies.port.ts request kinds and matching service validators, register providers in app.module.ts. Compose seasonClosingReadiness synchronously via actual registration intervals/plans/effects, schedule and result proposals, regulations, lifecycle, ranking, impact reviews and submitted summaries. Include real source IDs and contributor revisions. Reject absent contributors. Exclude the deciding request consistently from references and revision inputs, preserve all others. Recheck on submission and independent approval. Compare snapshot basis to exact effective IDs for closure and hold release. Scope removal to one hold. Preserve prior needsReconfirmation.
5. Stage export outside business locks using a finite worker pool, bounded streaming writer, exclusive private temporary path and cleanup on abort, completion or error. Reject saturation or insufficient space safely. No truncation. Before build and immediately before release, synchronize account/session and target season against writers, verify exact projection digest, date, integrity and current eligibility from fresh reads. Verify finished workbook length and integrity before final admission. Commit the read decision before sending headers. Release locks before transfer. Treat disconnect or short length as failed delivery. Never cache the workbook. Include all work in HQ-04.

## Complexity Tracking

No constitution exceptions requested. Multiple consumers justify shared ranking interpretation. A staged file trades temporary I/O for the ability to deny release without leaking bytes. Verify this trade under load before acceptance.

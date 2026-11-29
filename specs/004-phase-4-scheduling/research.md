# PHASE 4 Research and Design Decisions

**Date**: 2026-11-29. **Status**: Resolved proposed design under the approved Specification; Plan review pending. Repository-only research, not new implementation evidence.

## R01 - Reuse the accepted runtime and owned Scheduling area

**Decision**: Preserve current manifest/lockfile pins, NestJS/Prisma/PostgreSQL monolith and React SPA. Extend `backend/src/scheduling`, which currently contains Stadium masters only; do not interpret NestJS's ScheduleModule job timer as fixture scheduling.

**Rationale**: `backend/package.json`, `frontend/package.json`, root `package.json` and current source supply the approved D097/D098 foundation. The feature requires no new generator/calendar/storage library.

**Alternatives considered**: Separate scheduling service, workflow engine, external fixtures/optimization library. They add ownership/infrastructure or policy beyond approved scope.

## R02 - Typed versions and stable official allocation history

**Decision**: Follow D095 ScheduleCase/Version/DraftItem, Round/Match/MatchScheduleRevision and typed ChangeCase/Version/Item with editor/basis joins. Keep technical revision separate from content version. Implement future report FK only alongside PHASE 5 target tables.

**Rationale**: Existing `backend/prisma/schema.prisma` ClubApplication case/version composite pointers and editor joins demonstrate established same-case/season identity and contributor preservation. [Scheduling dictionary](../../context/design/architecture.md#scheduling-dictionary) fixes logical ownership; initial approval alone creates official Match identity.

**Alternatives considered**: Reuse draft row identity as Match; overwrite initial schedule; generic JSON workflow payload; stub report schema. All lose traceability, scoped integrity or Phase boundaries.

## R03 - Owner introduction signals versus shared prerequisites

**Decision**: Extend static source descriptors with owned introduction relations and required shared prerequisites. Official-result introduction signals are report-owned relations or result writer/provider; Match alone is a scheduling prerequisite. Introduced partial/missing-provider/catalog-error sources remain UNAVAILABLE.

**Rationale**: `season-dependencies.port.ts` currently combines Match and report relations; `season-dependencies.service.ts:discoverSource` treats partial combined relations as UNAVAILABLE. `regulation-activation.service.ts` consumes these facts, so adding Match without this distinction would regress successful regulation work. [Current owner contract](../../context/design/architecture.md#incremental-domain-source-availability) already defines the required semantics.

**Alternatives considered**: Pretend partial schemas are empty; install fake result provider; implement PHASE 5 early. Each masks unavailable evidence or expands scope. Composite closure/public capability must remain honestly incomplete until all required owners exist; scheduling contributes real owned facts without claiming full readiness.

## R04 - Explicit shared-resource locks, exact intents and whole-set validation

**Decision**: Reuse HttpBusinessExecutionAdapter/BusinessExecutionService and Read Committed ordered locks. Extend actual scheduling lock/action maps. Lock shared clubs/venues across seasons and affected Matches/current versions, including old and proposed venues; validate final whole set replacing old affected allocations. Critical receipts bind exact immutable submitted version, technical revision and approval evidence/review basis.

**Rationale**: `platform/transaction-context.ts` and `command-receipt.service.ts` have no scheduling-specific kinds/actions. Existing security/final checks and stable receipts already provide the correct seam. Complete resource discovery must restart on newly discovered earlier resources; no inverse-order locking after discovery.

**Alternatives considered**: Season-only lock, per-item commit, blanket Serializable/global lock, automatic conflict retry. They permit cross-season races/partial changes, over-serialize or violate approved retry semantics.

## R05 - Evidence and schedule time interpretation

**Decision**: Retain proposal supportingBasis as submitted content and approver's current no-play evidence as protected immutable decision metadata, keyed to affected Matches. D101 future-time checks use fresh server time; timezone conversion is explicit at UI/DTO boundary.

**Rationale**: D062/D063 allow late actual-time recording, so missing report is not positive no-play evidence. `frontend/src/shared/DatePickers.tsx` emits wall-time strings without an offset; passing them as UTC would shift appointments. Existing ClockService and D024 provide the correct basis.

**Alternatives considered**: Infer actual state from planned time, let approver edit submitted content, or add live-score/attachment workflow. Each violates approved ownership/immutability or expands scope.

## R06 - Existing UI family and bounded complete validation

**Decision**: Reuse existing dense editor/version review/diff/dialog/list components. Define a Scheduling workspace and item-filtered validation collection with stable pagination/revision, separate from the bounded generic error envelope. Obtain layout approval before implementing the new family.

**Rationale**: [Component map](../../.agents/skills/build-ui-ux/references/component-map.md), existing Regulation/Registration TSX/CSS and `frontend/src/shared/http/client.ts` supply controls, uncertain outcomes and bounded safe error details. A 380-fixture validator cannot rely on one capped generic list.

**Alternatives considered**: New calendar library/theme, all findings stuffed into global field errors, direct browser-local dates. These are unnecessary dependencies or conceal findings/change date semantics.

## R07 - Required verification and accurate runner discovery

**Decision**: Test-first generator/interval logic and source-presence/atomic-decision boundaries; actual PostgreSQL integration and real Chrome/Edge workflows/load afterward. Add PHASE 4 suites to explicit runner discovery. Preserve credential-safe capture settings and isolated target guards.

**Rationale**: `playwright.config.ts` currently allowlists auth/administration/audit/PHASE 2/3 only; merely adding a phase-4 file would not run it. Existing package commands and guarded setup are reusable; no new feature test result is claimed by this document.

**Alternatives considered**: Mock-only acceptance, bundled Chromium replacing actual browsers, a new CI gate/coverage percentage. They either fail approved evidence scope or impose unapproved policy.

## Research completion

All identified implementation-method questions have concrete selected contracts in the linked design. Operational data is not researched into invented defaults. Independent focused agents inspected technical seams and actual UI analogues; their consolidated findings inform the execution/UI contracts. No new business ambiguity or technology change requiring a new ADR was identified.

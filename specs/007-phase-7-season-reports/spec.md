# Feature Specification: PHASE 7 — Competition reports and season summary

**Feature Branch**: `phase-7/specs`  
**Created**: 2026-12-28  
**Status**: APPROVED by the Team Leader on 2026-12-28. [Implementation](../../docs/verification/phase-7/t001-t003-publication.md) IN_PROGRESS.
**Input**: UC22 under [Q148-A](../../context/README.md#q148---phase-7-final-shared-understanding), [QĐ5.1–5.7](../../context/business.md#qđ5), BM5 pp.9–11 and §2.4.1.22 pp.127–130, figures 2.48–2.49. [Source limits](../../context/sources.md) apply. O16 remains open because the original PDF was unavailable for direct comparison.

An assigned Season Manager needs to explain where every reported value came from, resolve decisive ties and issue a workbook that matches the report reviewed. A second independent Season Manager decides proposals. A report never confers authority to edit its sources. [UC22](../../context/use-cases/publication.md#uc22) owns the business rules. [Readiness §§3–11](../../context/phase-7-readiness.md) supply field provenance and additional mandatory acceptance examples.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Issue standings and scorer lists (Priority: P1)

As a manager I want to select a season and share accurate standings and scorer totals while play continues.

**Why this priority**: These two reports are useful from the first Official Result and establish the common export safeguards.

**Independent Test**: Use 20 accepted clubs and change the first official score from a draw to a win. Open both files and reconcile with the official history.

**Acceptance Scenarios**:

1. Given only submitted reports, when I preview standings, then every club shares first place on zero and neither file is available.
2. Given one official 0–0 at 3/1/0, when I download both reports, then two clubs rank first, eighteen rank third and the scorer sheet has headings and no players.
3. Given one 2–0 under standard priorities, when I refresh, then the winner has three points and eighteen idle clubs share second ahead of the loser.
4. Given two goals for A and three for B by the same player, when I compare the list with a four-goal rival, then a single row on five leads and preserves both historical names and categories. A later transfer to C contributes nothing.
5. Given a correction during generation or permission lost after preview, when I request the file, then no bytes are released. A different season's change alone permits delivery.

### User Story 2 - Resolve decisive ties and review corrections (Priority: P2)

As independent managers we need to record a real playoff and know which decisions survive a correction.

**Why this priority**: Decisive positions can block finalization while everyday reports remain available.

**Independent Test**: Use a complete season with equal main criteria at 4–5 and 17–18, both mutual games drawn 0–0 in each pair, Q=4 and R=3. Compare ranks before and after each decision.

**Acceptance Scenarios**:

1. Given both ties, when one order is approved, then only its warning disappears. Regular scores and personal totals are identical.
2. Given the remaining A/B pair, when a manager submits B,B or approves their own proposal, then the action fails. Independent approval of B,A relegates A.
3. Given two approved orders, when a correction removes only one tie, then suspend only that order. Independent disposition clears only its review.
4. Given a split or merger, when the new order is approved first, then the previous unresolved review still blocks finalization. Reversing the sequence leaves the new obligation visible even without a proposal.

### User Story 3 - Confirm and issue the season summary (Priority: P3)

As a preparer I want to see every missing condition and submit one complete version. As an independent manager I want to confirm exactly what I reviewed.

**Why this priority**: Official season conclusions depend on verified complete standings and decisions.

**Independent Test**: Start with a controlled complete season with no consequential ties and two managers. Confirm, export, correct a source, reconfirm and exercise closure separately.

**Acceptance Scenarios**:

1. Given 379 of 380 official matches, when I inspect readiness twice, then both views explain the shortfall and no Draft exists.
2. Given complete results and two competing creators, when both request a Draft, then exactly one succeeds. The other may view and later confirm but cannot submit it.
3. Given ranks 1,2,2,4 and no boundary tie, when I confirm, then both runners-up and the absent third are explicit. The season remains Open.
4. Given confirmed V1 and a pending successor, when I download, then only valid V1 is available. After a scorer-only official correction V1 becomes historical even at equal totals.
5. Given a successor Draft and eligible closure, when closure wins the race, then the Draft remains read-only. If submission wins, closure fails.

### Edge Cases

Use the full [fixture and race matrix](../../context/phase-7-readiness.md#10-edge-cases-and-expected-outcomes) as acceptance examples. Include valid absence versus broken references, source failure versus zero rows, multiple simultaneous holds, repeated names, correction during approval, lost response and retry, calendar rollover, unrelated updates and failure after partial internal processing. Every workflow requires functional, statistics integration, authorization, transaction, concurrency and regression tests.

## Requirements *(mandatory)*

### Functional Requirements

Each numbered rule is mandatory. Each listed result is an acceptance condition.

#### US1 · Reports, verification and release

- **FR-001** Require an active session and assigned Season Manager authority for the target season and action on every read, decision and direct download. Deny administrative or public access alone and cross-season references. Closed permits authorized reads and eligible exports only.
- **FR-002** Select an existing season and BM5.1, BM5.2 or BM5.3. Reaggregate or retrieve the eligible version on every change. Clear obsolete actions immediately and ignore late responses. Show loading, distinct empty, incomplete, inconsistent, access, conflict and generation outcomes with safe recovery in Vietnamese. Support keyboard operation, visible labels, cancel and pagination above 20 without limiting output.
- **FR-003** Use one consistent season view of accepted participants, approved snapshots, published match identities and current Official Results only (D035/059/064/083). Missing, duplicated, inconsistent or unavailable required facts block affected official output. Never promote a draft, pending proposal or cached public page. Under D099, discontinuing or resuming a club or stadium preserves approved references, historical snapshots and sporting outcomes.
- **FR-004** Apply approved seasonal win/draw/loss points, main criterion priority and counts Q (qualification), R (relegation), frozen at first Official Result. Require explicit nonnegative Q and R, R < N clubs and Q + R ≤ N. Do not assume test values for real seasons (D045/072).
- **FR-005** BM5.1 shows Rank, Team, Matches, Wins, Draws, Losses, BT, BB, HS and Points. Count each official match once per side, Matches = W+D+L, BT/BB are goals for/against including own goals for the beneficiary, HS = BT−BB. Weight W/D/L by seasonal points. Rank by approved priority among points, HS and BT. Share equal ranks and skip occupied positions. Code orders display ties only.
- **FR-006** Include every approved seasonal club even before playing. Before the first Official Result show one row of zero totals for each club at shared first and explain the absence on both forms. Block both exports. After the first result allow both subject to verification, including an empty BM5.2 with title, season, date and headings (D124/125).
- **FR-007** BM5.2 lists No., Player name, Team name, Registration category and Total goals. Sequence positive personal totals descending with stable presentation for equals. Count each legitimate goal once by player-season across scoring clubs, excluding type C own goals. Keep one row per identity regardless of names or transfers (D122).
- **FR-008** Pair each scoring club with its contributing official appearance names and historical registration finding, including repeated categories. Show exactly “U21” or “Không thuộc U21”. Missing U21 blocks export. Never infer from age or expose homegrown information. Preserve all distinct contributing official names together for one person in BM5.2 and award fields. Distinguish namesakes (D123).
- **FR-009** Show selected Season and Vietnam calendar Date of aggregation on BM5.1/2. BM5.3 uses Season and Report date of successful Draft creation through all later actions. A successor has its own date (D024/136).
- **FR-010** Require explicit export confirmation of the reviewed content. Verify current access, scope, eligibility and exact basis before generation and synchronously before releasing any bytes. Bind BM5.1/2 to date, official versions and statistics revision, plus rules, orders, groups and notices for standings or scoring and registration contexts for scorers. Bind BM5.3 to the exact confirmed version, snapshot, sources and holds (D137).
- **FR-011** On relevant change require fresh review and confirmation, including Vietnam midnight for BM5.1/2 only. Never substitute another version. Withhold the entire file on failure and clear temporary output. Unrelated changes do not invalidate review. No recall after valid release.
- **FR-012** Deliver complete XLSX with matching field values, row order, associations and notices, Vietnamese text, calendar values, literal safe strings and exact numbers. Exclude executable formulas, links to external data, macros, images and hidden private data. Never truncate or apply import caps or import preview lifetime (D078/091/092).

#### US2 · Playoffs and corrections

- **FR-013** Only after every scheduled regular fixture has an Official Result, resolve main ties involving first place or crossing Q or R boundaries. Compare mutual points then away goals within the same original tied group. Never restart on a subgroup. An Ended or Postponed match alone is insufficient (D066/070).
- **FR-014** For every remaining consequential tie retain shared ranks and prominently list clubs, positions and all unresolved stakes in preview and standalone BM5.1 without adding columns. Permit export under the normal gates. Ordinary ties need no warning. Remove only resolved warnings and never imply an undecided outcome (D126).
- **FR-015** Permit one active ranking case per season and unordered sets of remaining clubs, positions and stakes. Reject concurrent duplicates independent of display order. Derive obligations before any proposal. Trace splits, merges and changed scope to separate cases without erasing old reviews (D130).
- **FR-016** Accept an order only for a required real playoff or its correction. Require exact permutation, played date, evidence summary and original reference. No scan required. Reject outside positions, duplicates, missing clubs or invented matches. Retain regular aggregates unchanged (D071).
- **FR-017** Prepare a Draft, submit immutable content, then independently approve or return. Permit withdrawal before replacement. Preserve each version and action. Corrections require a successor. Only the applicable approved order affects standings, including public consumers. Never expose proposals or private evidence publicly. For orders and dispositions, the authorized preparer may withdraw their Draft or submission. An independent manager may return a submission. A stale basis blocks advancement but cannot by itself prevent these recovery actions.
- **FR-018** On approved UC19 recompute the entire season. Compare each applied order separately before applying orders, using frozen rules and boundaries, completeness, original and remaining groups, positions, stakes, member points/HS/BT, mutual match identities, sides, scores, head-to-head points and away goals (D127).
- **FR-019** Record each comparison with old and new references. Retain effective orders on unchanged sporting facts despite changed references. Otherwise suspend as Needs review and recalculate notices. A failed comparison rolls back the whole correction including pointers, statistics, markers and success audit.
- **FR-020** Only when its consequential tie disappears, accept a reasoned No longer required proposal in the original case with triggering correction, prior decision, both bases and recalculation. Reject ranking inputs. Freeze Pending review disposition on submission. Return or withdrawal restores Needs review. Independent approval checks continuing absence and releases only this review. Recurrence never revives the order (D128).
- **FR-021** For unchanged scope allow a separately approved same-case successor to reuse still valid, applicable, unwithdrawn, uncancelled and unsuperseded evidence consistent with the order. Retain prior link, basis differences, applicability finding and reason. Changed scope requires separate evidence and independent old-case disposition. No partial reuse (D129/130). Identify the original approved evidence separately from the immediate predecessor, even after a return.

#### Shared decision controls

- **FR-022** For every write recheck Open state, session, authority, scope, expected version and applicable sources at decision time. For every approval require a different authorized manager outside the version’s preparers and editors. Reject delegation, stale basis even at equal totals and conflicting transitions. Keep submissions immutable.
- **FR-023** Preserve searchable protected history of actor, action, time, subject, version, reason where applicable, before/after and source references. Commit required audit, changes and retry outcome together. Same authorized retry yields one effect. Changed intent conflicts. Errors expose no credentials or restricted history.

#### US3 · Summary and closure

- **FR-024** Show read-only summary readiness and specific missing conditions without creating a case. Create only for complete official coverage, available consistent sources, derivable fields, resolved current obligations, no open historical reviews, no pending UC19 or ranking correction and no D110 hold. Ignore closure-only interval and plan checks (D131). Include official versus scheduled counts, unresolved obligations and historical reviews, corrections, holds and missing sources before any result and while Closed. Distinguish unavailable facts from verified zero.
- **FR-025** Keep one case per season and at most one Draft or Pending confirmation combined. Concurrent creation permits one winner without extra version numbers. Preserve any current confirmation. Capture preparer, time, snapshot, regulation, official versions, statistics revision and exact applicable resolution versions at creation. Reject manual aggregate input (D132).
- **FR-026** BM5.3 gives Champion, Runner-up and Third place by actual ranks, including shared recipients and explicit skipped ranks. List bottom R with No., Standings position and Club name, including explicit none for R=0. Qualification adds no field.
- **FR-027** Include every joint positive Top scorer and Golden Glove leader. Count one clean sheet per recorded goalkeeper conceding zero per match, without substitution logic. Show absence when no positive achievement. Total competition goals sums both official scores exactly once, including own goals and excluding playoffs (D065/066).
- **FR-028** Only the original authorized preparer may prepare and submit. Never transfer a Draft automatically. Viewing alone permits later independent confirmation. Any currently authorized assigned manager may withdraw an unsubmitted Draft with explicit confirmation identifying version and preparer and a required reason, even while blocked. Preserve snapshot, editor history and distinct withdrawal stage. Cancel changes nothing (D133).
- **FR-029** On changed exact Draft basis preserve and label stale. Require withdrawal and separate creation. On temporary pending work, hold or unavailable verification block submission without inferring staleness. Resume only on verified unchanged basis and cleared gates (D134).
- **FR-030** Recheck readiness and exact version on submission, confirmation and reconfirmation excluding the request itself. Freeze Pending confirmation. Return or withdraw before replacement. Preserve reasons for successors and all history. Confirmation replaces the current pointer atomically and leaves the season Open (D073).
- **FR-031** Show labeled history and warnings. Export only the current valid Confirmed snapshot in Open or Closed. Pending successor or UC19 alone does not invalidate it. Changed official basis requires independent reconfirmation even if totals match. Reject all other version downloads (D135).
- **FR-032** Block finalization, closure and summary export on unresolved eligibility impact even without UC19. Verified no impact clears only its own hold. Restore unchanged eligibility only after all holds clear, exact sources match and other gates pass. Preserve independent reconfirmation obligations (D110–112).
- **FR-033** Supply verified facts to separate UC05/06 closure approval. Require current valid confirmation, no other pending seasonal requests or waiting effects, ended intervals and no future plans or holds. Exclude the deciding request. A successor Draft alone is not pending. Serialize submission with closure. Reopening alone changes no frozen rule or snapshot (D074).

### Key Entities

- Season and Official Result connect frozen rules and fixture identity to a current version and historical appearances.
- Report preview identifies the reviewed season, form, basis and output. It grants no rights.
- Ranking case contains versioned orders, reviews and dispositions for one scope.
- Season summary case owns versioned snapshots, source evidence, active preparation and current confirmation.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001** Reconcile every BM5.1 and BM5.2 field and notice against independent manual calculations and previews across initial, partial, complete and corrected seasons. Zero mismatches or omitted rows.
- **SC-002** All three complete 380-match reports individually meet HQ-04 ≤5 seconds including aggregation, generation, checks and export. Record preview and end-to-end delivery separately, excluding human decision time. No percentile substitution.
- **SC-003** All decisive tie, split, merger and correction examples in §10 of readiness yield exactly the specified ranks, warnings, review states and unchanged regular totals.
- **SC-004** Every BM5.3 field and recipient matches the confirmed sources. All readiness, version, restoration and closure cases pass including concurrent decisions.
- **SC-005** No unauthorized data or partial file escapes across direct access, session loss and fault cases. Preserve at least ten unauthorized system cases. Every tested retry, race and rollback leaves one consistent history or no change.
- **SC-006** Complete the user journeys in Chrome and Edge with zero lost Vietnamese values. Regress public views at 360×800, 768×1024 and 1366×768 and historical isolation over 10 seasons and 3,800 matches. Preserve existing workloads and thresholds.

## Assumptions

[PHASE ledger](../../context/progress-checker.md) dependencies PHASE 1/2/5 and O05/06/07/11/13 apply. Use PHASE 3 registrations, PHASE 4 schedule and PHASE 6 public interpretation. The 20-club Q=4, R=3 fixture is test-only. Real parameters, evidence and operator inputs remain with their owners. No new playoff scheduling, result entry, public reports, news, imports or closure workflow. Prior demo exceptions do not transfer.

Apply [quality requirements](../../context/quality.md) HQ-01–04, TH-03/05/06, TT-01/02/04, TD-01–04, BM-01/02/04–06, AT-01–04 and CN-02 per readiness §11. PHASE 10 retains five representative users × four authorized tasks, ≥80% within 30 seconds and at most three navigation actions. No specification blocker remains from preparation. Specification approval, Plan review, Task approval, linked Issues and software evidence are separate gates.

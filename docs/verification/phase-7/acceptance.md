# PHASE 7 · UC22 · T057 acceptance

**COMPLETED for the local lecturer demo only, 1–3 users, 2027-01-01 (+07).**
Codex reviewed the evidence at `1f33d608434f4fee6654bcae0d5a0ae2438ec680`
on Windows for [#452](https://github.com/quocthai912/Whistle-EPL/issues/452).
In the separate T057 acceptance exchange the Team Leader agreed to this
scope with the timing, scale, CI, regression and manual coverage limits below.
The [T056 exception](../../../context/quality.md#phase-7-lecturer-demo-exception-for-t056)
alone covered performance evidence for that task. Full qualification remains open.

## Publication and tracker

On 2027-01-01 (+07), the live `refs/heads/phase-7/final` matched
[243525e784f1067bffbf4601534011535022d9cf](https://github.com/quocthai912/Whistle-EPL/commit/243525e784f1067bffbf4601534011535022d9cf).
All 12 changed paths since the review base were preserved, including
[backup support](https://github.com/quocthai912/Whistle-EPL/commit/94608bd7f246bd6610006d1fdc84e1083b0cb9ec)
and [schema cleanup](https://github.com/quocthai912/Whistle-EPL/commit/53a7a8322e5012970bff56e7fb387d35f72bb166).
At publication, GitHub listed no CI run for `243525e`. Publication establishes
neither merge nor deployment.

The single T057 criterion is covered by the 33 FR, six SC and 66 fixture
entries below, the linked functional and integration runs, manual comparisons,
CI check, regression follow-up and separate demo decision above.
GitHub verified **57 CLOSED / 0 OPEN** for #396–#452. T057 was
`CLOSED` with reason `COMPLETED`, 1/1 criterion checked, label `completed`,
no `ready-for-agent` and [one evidence comment](https://github.com/quocthai912/Whistle-EPL/issues/452#issuecomment-8278043496).
Only the acceptance checkbox changed in the description. The dependency
on #451 was preserved. This synchronization record follows the published SHA.

## Evidence and reproduction

Use the [spec](../../../specs/007-phase-7-season-reports/spec.md),
[quickstart](../../../specs/007-phase-7-season-reports/quickstart.md) and
[task register](../../../specs/007-phase-7-season-reports/tasks.md).
The letters below identify prior runs with their own fixtures, revisions,
commands and retries. Counts overlap. No browser or database rerun is implied.

| Key | Evidence | Observed result |
| --- | --- | --- |
| A | [Reports](reports.md) | 71 backend, 26 frontend, 6 browser checks passed. Chrome and Edge compared DOM and independent OOXML reads. |
| B | [Ranking](ranking.md) | 75 integration, 28 UI and 8 browser checks passed on follow-up. Includes public and UC20 comparisons. |
| C | [Summary](summary.md) | 114 PHASE 7 and 135 affected earlier integration tests, 48 frontend and 2 browser checks passed at the recorded checkpoint. |
| D | [Security](security.md) and [upgrade](upgrade.md) | U01–U12 denial probes, migration preflight and 3/3 upgrade tests including dump and restore. |
| E | [Regression](regression.md) | 130/130 PHASE 7 and 46/46 PHASE 6 integration tests passed. Chrome and Edge passed the strengthened journey on retry. Earlier suites have exceptions below. |
| F | [Performance](performance.md) | 18 initial successful files, 12 concurrent retest files and 15 sequential diagnostic files reconciled. Delivery time failed separately. |

At T057, `python docs/verification/phase-7/verify-approval.py` verified all
10 historical delivery and review pairs. On Node 24.14.0 and pnpm 10.33.2,
`pnpm --filter @whistle-epl/backend test:unit --runTestsByPath` with all six
`tests/unit/phase-7-*.spec.ts` paths passed 37/37 in 124.433 s. `gh run list --commit` returned no runs
for the original review base `1f33d60` at that checkpoint.

### Hosted CI for PR #461

On 2027-01-01, [GitHub Actions run 53120582074](https://github.com/quocthai912/Whistle-EPL/actions/runs/53120582074)
passed all four jobs for [PR #461](https://github.com/quocthai912/Whistle-EPL/pull/461)
at head `121a4f566d51bb8e51fc7c349803af5e1dafe568`. Source and unit checks
passed on Ubuntu 24.04 and Windows 2025. PostgreSQL 17 integration and the
required CI gate also passed. The PHASE 7 HTTPS browser step only listed
tests. The browser results above come from the local runs.

## Independent field calculations

For A, 20 clubs each host 19 matches won 1–0. Each row reads rank 1,
fixture club, 38 played, 19 wins, 0 draws, 19 losses, BT 19, BB 19,
HS 0 and 57 points. Both goal columns sum to 380. Equal mutual points
and zero away goals leave positions 1–20 pending for all three stakes.
The first home date contributes one goal to shirt 3 and the other 18 to
shirt 2. Hence serials 1–20 have 18 each and 21–40 have 1 each,
380 in total. A records matching ordered names, clubs, historical categories,
season, Vietnam date, headers, notices and all 20 and 40 rows across pages.

For F, club index i wins 19 times and loses 19 times. BT = 2(19−i)+i,
BB = 2i+(19−i), HS = 19−2i. All have 57 points. Thus rank and scorer
serial both equal i+1, with shirt 2 on 38 down to 19 goals. The sum is
20×(38+19)/2 = 570, also total BB. Podium indices are 0, 1, 2.
Relegation serials 1, 2, 3 correspond to ranks 18, 19, 20 and indices
17, 18, 19. Shirt 2 of club 0 wins with 38. All 20 home keepers share
19 clean sheets. BM5.3 uses the Draft date. F checks tied keeper pairs
after normalization, so it cannot independently certify their original order.
In E the 3–0 to 2–0 correction removes one from 14, matching reopened V2
at 13 before and after closure. D099 discontinue and resume preserved all forms.

## Requirement and fixture reconciliation

Numbers refer to the 66 data rows of [readiness §10](../../../context/phase-7-readiness.md#10-edge-cases-and-expected-outcomes)
in source order. Each row below connects the expected calculation or decision
to the closest evidence. Ranges include both endpoints. These are coverage
links. Only explicit observed comparisons above and in the linked runs count
as executed checks. Exact fixture permutations without a recorded comparison
remain partial, including independent manual review of all partial and corrected files.

| Requirements | §10 rows | Check and evidence |
| --- | --- | --- |
| FR-001, FR-002 | 59, 63, 66 | A, D, E cover assigned access, late replies, keyboard cancel, paging, session loss and eligible closed reads. Closure prevents stale writes. |
| FR-003, FR-004 | 1, 18, 40 | A, B, C, E cover frozen rules, Q/R, availability and preserved references. At 379 official results defer final H2H and confirmation. A broken pointer is an error. |
| FR-005, FR-006 | 13–16 | A, F. Initially 20 shared firsts and no exports. A draw gives two on 1 point and 18 at rank 3. At 2–0 the winner has 3, idle clubs rank 2 and the loser ranks 20 on −2. Empty eligible scorers retain headers. |
| FR-007, FR-008 | 6–12, 17 | A, C. One identity retains both names and scoring clubs. 2+3 beats 4. In the separate 2+1 case the own-goal correction leaves 2 behind 4. Remove the lost context. Preserve U21 or Không thuộc U21 from the replacement appearance, exclude homegrown, block missing findings. |
| FR-009 | 60–61, 64 | A, C. Vietnam midnight moves 20 May to 21 May on fresh review. Summary keeps 25 May through August, successor uses 2 June. |
| FR-010, FR-011, FR-012 | 16–18, 62–65 | A, C, D, F cover confirmation, release recheck, safe literal cells, staging cleanup and failure denial. Unrelated writes preserve review. No version substitution or post-release recall. |
| FR-013, FR-014 | 1–5, 20–22 | A, B. At 3 points each A wins 1–0 on away goals. In the three-way case 12/2/2 leaves B ahead of C by one away goal in the original group. Warn for title or crossed cutoffs only. Clearing 4–5 leaves 17–18 pending. |
| FR-015, FR-016, FR-017 | 5, 21–22, 30–35 | B, D. One active unordered scope. B,A relegates A without new goals or points. Reject B,B. Only independently approved applicable orders affect public ranks. |
| FR-018, FR-019 | 23–25, 38 | B, C. Retain unchanged orders on scorer or unrelated score edits. At 88 vs 90 suspend the title order alone. A failed recheck rolls back all groups and UC19. |
| FR-020, FR-021 | 26–37 | B. Return or withdrawal restores review. Reject self or stale approval. No automatic revival. In row 30 the original group shrinks but A/B, places 1–2 and title stay fixed. A same-case successor may reuse applicable original approved evidence after independent review. Keep the notice until approval. Rows 31 and 36 reject changed scope, withdrawn, cancelled, superseded or contradictory evidence. Either decision sequence leaves the other gate active. |
| FR-022, FR-023 | 35–38, 45–51, 66 | B, C, D. Recheck rights and exact versions, preserve immutable decisions and searchable history, deduplicate retries and roll back audit failures. |
| FR-024, FR-025 | 39–45, 48 | C, E. Repeated reads create nothing. Block on shortfall, pending work, holds or unavailable facts. A future interval affects closure separately. One consistent snapshot wins creation. |
| FR-026, FR-027 | 2, 6, 9, 17, 19, 42 | C, E, F. Ranks 1/2/2/4 omit third. R=0 lists none. Own goal then draw gives one competition goal, no scorer and 2 vs 1 clean sheets. Joint leaders on 7 or 4 all win. Zero earns no award. |
| FR-028, FR-029 | 46–55 | C, D. Viewing preserves independence. Only the preparer submits. Reasoned withdrawal can win once. Changed sources require replacement. Temporary holds or outages require recheck. |
| FR-030, FR-031 | 23–24, 48, 56–59, 61–62 | C, E. Pending work alone preserves valid V1. Changed references require reconfirmation even at equal totals. Export current valid confirmation only, including Closed. |
| FR-032, FR-033 | 39, 43, 53–54, 57, 66 | C, E. Clearing one hold leaves the other. Recheck exact sources and separate UC05/06 gates. Submission and closure serialize. Reopening preserves snapshots. |

The [ranking integration suite](../../../backend/tests/integration/phase-7-ranking.spec.ts)
checks reuse after return and cancellation between submission and approval.
For the 14 acceptance scenarios, US1 maps in order to rows 13, 14/16, 15,
7 and 62–63. US2 maps to 20, 5, 25 and 33–34. US3 maps to 40, 45–46,
2, 56/58 and 66.

## Decision by success criterion

| Criterion | Finding for full qualification |
| --- | --- |
| SC-001 | Partial. A and F agree on complete files. The initial, partial and UC19 calculations above have targeted tests, without a complete independent cell log for every variant. |
| SC-002 | Failed. Six initial deliveries exceeded 5 s, including BM5.1 at 33,441 ms. Only 4/12 met the limit on concurrent retest. Sequential Edge BM5.3 still took 7,776 ms. |
| SC-003 | B verifies original groups, disjoint comparisons and scope changes. Exact replay of every split, merger and decision sequence together remains unverified. |
| SC-004 | C, E and F support the snapshot, race and closure journeys. Exhaustive recipient and date comparisons across every variant remain partial. |
| SC-005 | D records 12 denial cases. A–D support no partial release and atomic retry or rollback in the exercised cases. Fault injection is simulated. |
| SC-006 | Partial. E covers seven public routes at 360×800, 768×1024 and 1366×768 and unrelated-season stability. No full 10-season, 3,800-match or reference-host qualification. |

F records only 10/24 initial confirmations and 12/24 corrections within
2 seconds in the initial local HQ-02 campaign. The rerun achieved 1/24 and 2/24 respectively. Both CSV checks passed at T057 with `node --test tests/performance/phase-7-evidence.test.mjs`. Preserve HQ-01–04, D097 and D105
for PHASE 10. E records frontend retries, a repeated PHASE 5 database
cleanup timeout and backup profile failures (one failure and three errors
over eight missing ranking tables). D's successful restore covers a different
path. After the cleanup change, the [targeted PHASE 5 schema suite](regression.md#follow-up-after-t057)
passed 60/60. Both CREATE probes had already passed in isolation before
the change. The root cause of the earlier timeouts remains unconfirmed.
The local follow-up did not repeat the full regression suite.
The [ledger](../../../context/progress-checker.md#phase-7---reports-and-season-summary)
retains the unrestricted checks separately.

# PHASE 6 approval and Task Issue register

**Approval date:** 2026-12-17 (Asia/Bangkok). **Approver:** Team Leader.
**Actual reply:** "Đã phê duyệt, hãy tạo bộ Issues cho PHASE 6 theo quy định của repo."

On 2026-12-25 (+07) the Team Leader explicitly approved using this exception to complete T064 (#369) and T065 (#370) for the local lecturer demo. The reply “Đồng ý” approved revising the two Issue criteria and closing both Tasks while retaining the failed campaigns. See the [decision and limits](../../context/quality.md#phase-6-lecturer-demo-exception-for-hq-01-and-hq-03). The original Task snapshots below remain historical records.

**PHASE 6 · 2026-12-26 (+07) · `COMPLETED` for the local lecturer demo only.** The Team Leader accepted the local demo with one to three viewers (`"Nghiệm thu riêng demo local 1–3 người, giữ các giới hạn đã nêu"`). [T067–T069 publication and closure](../../docs/verification/phase-6/t067-t069-publication.md) verifies `fb5d1ba` on `refs/heads/chore/phase-6-final-acceptance` and brings the approved baseline to **69/69 approved Tasks complete and published**; GitHub verified **69 CLOSED / 0 OPEN** (`#372`–`#374` `CLOSED`/`COMPLETED`). Original HQ-01/HQ-03/HQ-02 failures, D097 reference verification, T070/T071/T072 Issue-mapping status and PHASE 10 obligations remain open. Earlier entries below are historical.

**PHASE 6 · 2026-12-25 (+07)** — `IN_PROGRESS`. [T001–T003 merged via PR #376](../../docs/verification/phase-6/t001-t003-publication.md). [T004–T008 merged via PR #378](../../docs/verification/phase-6/t004-t008-publication.md). [T009–T012 published at `df65d9d`](../../docs/verification/phase-6/t009-t012-publication.md) on `refs/heads/feat/phase-6-public-data-projections`. [T013–T019 published at `67a68a6`](../../docs/verification/phase-6/t013-t019-publication.md) on `refs/heads/feat/phase-6-public-media-and-lookup-shell`. [T020–T024 published at `5884a5c`](../../docs/verification/phase-6/us1.md) on `refs/heads/feat/phase-6-season-lookup`. [T025–T030 published at `dcb29c8`](../../docs/verification/phase-6/us2.md) on `refs/heads/feat/phase-6-match-lookup`. [T031–T036 published at `8d17235`](../../docs/verification/phase-6/us3.md) on `refs/heads/feat/phase-6-club-lookup`. [T037–T042 published at `d07f29b`](../../docs/verification/phase-6/us4.md) on `refs/heads/feat/phase-6-player-lookup`. [T043–T048 published at `0e5911d`](../../docs/verification/phase-6/us5.md) on `refs/heads/feat/phase-6-statistics-lookup`. [T049–T054 published at `3f491fd`](../../docs/verification/phase-6/us6.md) on `refs/heads/feat/phase-6-season-dashboard`. [T055–T058 published at `6b2e9cd`](../../docs/verification/phase-6/t055-t058.md) on `refs/heads/test/phase-6-cross-cutting-verification`. [T059–T062 published at `4bbb64a`](../../docs/verification/phase-6/automated.md) on `refs/heads/test/phase-6-integration-verification`. [T063–T066 evidence published at `363022f`](../../docs/verification/phase-6/t063-t066-publication.md) on `refs/heads/test/phase-6-acceptance-verification`. **66/69 Tasks complete.** T064 and T065 count for the approved local demo only. GitHub verified 66 CLOSED / 3 OPEN. T067–T069 and all five software/acceptance checks remain open.

## PR #375 and Q131-A amendment - 2026-12-18

The original package and Issue backlinks were pushed through [03635e9](https://github.com/quocthai912/Whistle-EPL/commit/03635e92db280de92058a80b91884bdc99fb91e6) on [PR #375](https://github.com/quocthai912/Whistle-EPL/pull/375). The five initial snapshots on #306 preserve the 2026-12-17 baseline. Use the revised repository files for execution.

[Q131-A](../../context/README.md#q131---public-u21-category) supersedes the original public category and C10 wording. T003 (#308), T007 (#312), T009 (#314), T010 (#315), T031 (#336) and T037 (#342) reflect D121. No dependency, approval gate or completion status changes.

## Approval scope on 2026-12-17

This approves the repaired [Specification](spec.md), reviewed [Plan](plan.md), all 69 [Tasks](tasks.md) and their supporting design/verification artifacts following the [comprehensive review](review.md) (nine findings repaired) and repeated read-only analyze. The approval explicitly authorizes one GitHub Issue per canonical Task under [repository conventions](../../docs/agents/issue-tracker.md). It is later than Q130 and does not retroactively change Q130's preparation-only scope or introduce a new D-series decision.

At initial Issue publication all 69 task definition lines and dependencies were preserved verbatim. Tasks were unchecked and Issues initially OPEN with the existing ready-for-agent label, no assignee and no completed label. That label identifies approved scoped work, not satisfied dependencies, authorization to execute this publication operation as implementation, or Phase acceptance. At initial publication, layout approval, implementation, verification and acceptance were pending.

## Source publication and approved snapshots

At Issue creation on 2026-12-17 the approved package was local and uncommitted at inspected HEAD `7c83b27c14995c40539039931a10b3d9b03b00b0` on actual branch `chore/phase-6-architecture-setup`. Creating Issues does not authorize Git commit/push/PR/merge/deployment. Approved source snapshots with SHA-256 are published as bounded comments on the first Task Issue so the Specification and Task/Plan source links are accessible without inventing unpublished Git blob URLs. Canonical repository paths and exact Task text remain in every Issue. Snapshot links and the final verified Issue register are listed below.

## Publication state

**VERIFIED, 2026-12-17 (Asia/Bangkok):** 69 canonical Task Issues are OPEN; 0 CLOSED. Every Issue has its exact approved Task, one unchecked acceptance criterion covering the complete Task, actual Specification/Plan/Tasks snapshot links, ready-for-agent and no completed label or assignee. All 249 native blocked-by edges exactly match the expanded canonical dependency lists. Source comments were fetched and their content hashes verified. No extra Task/Epic Issue was created; the first Task Issue hosts the five source snapshot comments.

The existing Issue population was scanned by title and canonical feature path before creation: no PHASE 6 duplicate existed. Publication/checkpoint data is retained in the ignored .verification/phase-6-issue-publication directory. The register and backlinks were uncommitted at Issue creation. No Task was implemented, checked or closed, and no Phase software acceptance is claimed.

## Accessible approved source snapshots

| Snapshot | Embedded canonical files | SHA-256 of comment body (UTF-8, LF) |
|---|---|---|
| [Snapshot 1](https://github.com/quocthai912/Whistle-EPL/issues/306#issuecomment-7808009505) | `spec.md`, `plan.md` | `11f66dcd66fb11e63ec366de304b5bdadfb5e93129723b256848380b11335b92` |
| [Snapshot 2](https://github.com/quocthai912/Whistle-EPL/issues/306#issuecomment-7808010530) | `tasks.md` | `f8e0ea480c51d07351cca203bd0c4bc32b04890a5785b6eb26dd5dba7840139c` |
| [Snapshot 3](https://github.com/quocthai912/Whistle-EPL/issues/306#issuecomment-7808011509) | `data-model.md`, `contracts/rest.md`, `contracts/execution.md`, `contracts/ui.md` | `1e9d0d53965c24f746e77cdd6f161fb1b8cd10de2f42e99bfe3b1bdf0184398c` |
| [Snapshot 4](https://github.com/quocthai912/Whistle-EPL/issues/306#issuecomment-7808012435) | `verification.md`, `quickstart.md`, `research.md`, `clarification.md`, `checklists/requirements.md` | `22fd5a95deae243e543426f299d4dfe157229a5bf57296ed8f3448324fa760c0` |
| [Snapshot 5](https://github.com/quocthai912/Whistle-EPL/issues/306#issuecomment-7808013403) | `review.md`, `README.md` | `0980cb9e93992398acc0f89bfc6e7862177572d1b88dd8a55dfbfbfef5ccfbc7` |

## Canonical Task / Issue / dependency register

| Task | Issue | Blocked by approved Task IDs |
|---|---|---|
| T001 | [#306](https://github.com/quocthai912/Whistle-EPL/issues/306) | None |
| T002 | [#307](https://github.com/quocthai912/Whistle-EPL/issues/307) | T001 |
| T003 | [#308](https://github.com/quocthai912/Whistle-EPL/issues/308) | T001 |
| T004 | [#309](https://github.com/quocthai912/Whistle-EPL/issues/309) | T002, T003 |
| T005 | [#310](https://github.com/quocthai912/Whistle-EPL/issues/310) | T004 |
| T006 | [#311](https://github.com/quocthai912/Whistle-EPL/issues/311) | T002, T003 |
| T007 | [#312](https://github.com/quocthai912/Whistle-EPL/issues/312) | T006 |
| T008 | [#313](https://github.com/quocthai912/Whistle-EPL/issues/313) | T005, T007 |
| T009 | [#314](https://github.com/quocthai912/Whistle-EPL/issues/314) | T002, T003 |
| T010 | [#315](https://github.com/quocthai912/Whistle-EPL/issues/315) | T005, T007, T009 |
| T011 | [#316](https://github.com/quocthai912/Whistle-EPL/issues/316) | T002, T003 |
| T012 | [#317](https://github.com/quocthai912/Whistle-EPL/issues/317) | T005, T007, T010, T011 |
| T013 | [#318](https://github.com/quocthai912/Whistle-EPL/issues/318) | T002, T003 |
| T014 | [#319](https://github.com/quocthai912/Whistle-EPL/issues/319) | T005, T010, T013 |
| T015 | [#320](https://github.com/quocthai912/Whistle-EPL/issues/320) | T007, T014 |
| T016 | [#321](https://github.com/quocthai912/Whistle-EPL/issues/321) | T002, T003 |
| T017 | [#322](https://github.com/quocthai912/Whistle-EPL/issues/322) | T007, T008, T016 |
| T018 | [#323](https://github.com/quocthai912/Whistle-EPL/issues/323) | T002, T005, T008, T010, T012, T014, T015, T017 |
| T019 | [#324](https://github.com/quocthai912/Whistle-EPL/issues/324) | T003, T018 |
| T020 | [#325](https://github.com/quocthai912/Whistle-EPL/issues/325) | T001, T002, T003, T004, T005, T006, T007, T008, T009, T010, T011, T012, T013, T014, T015, T016, T017, T018, T019 |
| T021 | [#326](https://github.com/quocthai912/Whistle-EPL/issues/326) | T020 |
| T022 | [#327](https://github.com/quocthai912/Whistle-EPL/issues/327) | T021 |
| T023 | [#328](https://github.com/quocthai912/Whistle-EPL/issues/328) | T022 |
| T024 | [#329](https://github.com/quocthai912/Whistle-EPL/issues/329) | T023 |
| T025 | [#330](https://github.com/quocthai912/Whistle-EPL/issues/330) | T001, T002, T003, T004, T005, T006, T007, T008, T009, T010, T011, T012, T013, T014, T015, T016, T017, T018, T019 |
| T026 | [#331](https://github.com/quocthai912/Whistle-EPL/issues/331) | T025 |
| T027 | [#332](https://github.com/quocthai912/Whistle-EPL/issues/332) | T022, T026 |
| T028 | [#333](https://github.com/quocthai912/Whistle-EPL/issues/333) | T023, T027 |
| T029 | [#334](https://github.com/quocthai912/Whistle-EPL/issues/334) | T028 |
| T030 | [#335](https://github.com/quocthai912/Whistle-EPL/issues/335) | T027 |
| T031 | [#336](https://github.com/quocthai912/Whistle-EPL/issues/336) | T001, T002, T003, T004, T005, T006, T007, T008, T009, T010, T011, T012, T013, T014, T015, T016, T017, T018, T019 |
| T032 | [#337](https://github.com/quocthai912/Whistle-EPL/issues/337) | T031 |
| T033 | [#338](https://github.com/quocthai912/Whistle-EPL/issues/338) | T027, T032 |
| T034 | [#339](https://github.com/quocthai912/Whistle-EPL/issues/339) | T028, T033 |
| T035 | [#340](https://github.com/quocthai912/Whistle-EPL/issues/340) | T034 |
| T036 | [#341](https://github.com/quocthai912/Whistle-EPL/issues/341) | T033 |
| T037 | [#342](https://github.com/quocthai912/Whistle-EPL/issues/342) | T001, T002, T003, T004, T005, T006, T007, T008, T009, T010, T011, T012, T013, T014, T015, T016, T017, T018, T019 |
| T038 | [#343](https://github.com/quocthai912/Whistle-EPL/issues/343) | T032, T037 |
| T039 | [#344](https://github.com/quocthai912/Whistle-EPL/issues/344) | T033, T038 |
| T040 | [#345](https://github.com/quocthai912/Whistle-EPL/issues/345) | T034, T039 |
| T041 | [#346](https://github.com/quocthai912/Whistle-EPL/issues/346) | T040 |
| T042 | [#347](https://github.com/quocthai912/Whistle-EPL/issues/347) | T039 |
| T043 | [#348](https://github.com/quocthai912/Whistle-EPL/issues/348) | T001, T002, T003, T004, T005, T006, T007, T008, T009, T010, T011, T012, T013, T014, T015, T016, T017, T018, T019 |
| T044 | [#349](https://github.com/quocthai912/Whistle-EPL/issues/349) | T039, T043 |
| T045 | [#350](https://github.com/quocthai912/Whistle-EPL/issues/350) | T044 |
| T046 | [#351](https://github.com/quocthai912/Whistle-EPL/issues/351) | T040, T045 |
| T047 | [#352](https://github.com/quocthai912/Whistle-EPL/issues/352) | T046 |
| T048 | [#353](https://github.com/quocthai912/Whistle-EPL/issues/353) | T045 |
| T049 | [#354](https://github.com/quocthai912/Whistle-EPL/issues/354) | T001, T002, T003, T004, T005, T006, T007, T008, T009, T010, T011, T012, T013, T014, T015, T016, T017, T018, T019 |
| T050 | [#355](https://github.com/quocthai912/Whistle-EPL/issues/355) | T021, T026, T038, T044, T049 |
| T051 | [#356](https://github.com/quocthai912/Whistle-EPL/issues/356) | T045, T050 |
| T052 | [#357](https://github.com/quocthai912/Whistle-EPL/issues/357) | T046, T051 |
| T053 | [#358](https://github.com/quocthai912/Whistle-EPL/issues/358) | T052 |
| T054 | [#359](https://github.com/quocthai912/Whistle-EPL/issues/359) | T051 |
| T055 | [#360](https://github.com/quocthai912/Whistle-EPL/issues/360) | T051 |
| T056 | [#361](https://github.com/quocthai912/Whistle-EPL/issues/361) | T051 |
| T057 | [#362](https://github.com/quocthai912/Whistle-EPL/issues/362) | T015, T051 |
| T058 | [#363](https://github.com/quocthai912/Whistle-EPL/issues/363) | T019, T051 |
| T059 | [#364](https://github.com/quocthai912/Whistle-EPL/issues/364) | T024, T029, T035, T041, T047, T053, T058 |
| T060 | [#365](https://github.com/quocthai912/Whistle-EPL/issues/365) | T055, T057, T058 |
| T061 | [#366](https://github.com/quocthai912/Whistle-EPL/issues/366) | T058 |
| T062 | [#367](https://github.com/quocthai912/Whistle-EPL/issues/367) | T024, T029, T030, T035, T036, T041, T042, T047, T048, T053, T054, T055, T056, T057, T058 |
| T063 | [#368](https://github.com/quocthai912/Whistle-EPL/issues/368) | T059, T060, T062 |
| T064 | [#369](https://github.com/quocthai912/Whistle-EPL/issues/369) | T061, T062 |
| T065 | [#370](https://github.com/quocthai912/Whistle-EPL/issues/370) | T064 |
| T066 | [#371](https://github.com/quocthai912/Whistle-EPL/issues/371) | T057, T058, T062 |
| T067 | [#372](https://github.com/quocthai912/Whistle-EPL/issues/372) | T062, T063, T064, T065, T066 |
| T068 | [#373](https://github.com/quocthai912/Whistle-EPL/issues/373) | T067 |
| T069 | [#374](https://github.com/quocthai912/Whistle-EPL/issues/374) | T068 |

Only the three evidenced PHASE 6 document/Issue gates advance: Specification approved, Plan reviewed/completed, and Tasks approved/linked to verified Issues. The five software/acceptance checklist items remain unchecked; all other Phase checkboxes/statuses remain preserved.

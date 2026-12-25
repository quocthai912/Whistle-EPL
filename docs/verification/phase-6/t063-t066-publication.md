# PHASE 6 · T063–T066 publication · 2026-12-25 (+07)

The live GitHub ref `refs/heads/test/phase-6-acceptance-verification` resolved to [363022f9c93a232533f07f9b61d1117b24e987d3](https://github.com/quocthai912/Whistle-EPL/commit/363022f9c93a232533f07f9b61d1117b24e987d3). The initial runs used review base `e512be2f0390db9cde5ffa17355d50da6817a212`. Commit `38ebc7b` recorded those results. The subsequent admission, pagination and browser changes (`63fec3f`, `a6575d5`, `efcf69b`) account for all eight changed code and test files. All eight [tested SHA-256 values](local-demo.md) matched the working files and their Git blobs matched the live tree. The migrations, fixture and restore scripts were unchanged. These are local results. No hosted CI, merge or deployment is claimed.

| [Task](../../../specs/006-phase-6-competition-lookup/tasks.md) | Criterion | Evidence and remaining scope |
|---|---|---|
| T063 · [#368](https://github.com/quocthai912/Whistle-EPL/issues/368) | Met | [Chrome and Edge](browser.md) at all three sizes covered journeys, states, keyboard, labels, alternative text, overflow and four navigation tasks. 17/20 passed initially and the other three passed on rerun. The [demo retest](local-demo.md) passed 8/8. Five-person validation remains in PHASE 10. |
| T064 · [#369](https://github.com/quocthai912/Whistle-EPL/issues/369) | Met for demo only | [Demo](local-demo.md) · Full-season checks recorded 621/621 HTTP 200 responses across 20 clubs, 600 players and 380 matches in the fixture. [Full season](hq01.md) failed all five groups locally. The D097 reference run is outstanding. |
| T065 · [#370](https://github.com/quocthai912/Whistle-EPL/issues/370) | Met for demo only | [Demo](local-demo.md) · Chrome and Edge exercised season switching and lookup journeys. The demo did not repeat the ten-season load test. [Ten seasons and 3,800 matches](hq03.md) failed all five groups locally. The separate D097 historical run is outstanding. |
| T066 · [#371](https://github.com/quocthai912/Whistle-EPL/issues/371) | Met | [Media and recovery](media.md) verified 20 logos, 300 portraits, fallback, current references, privacy, rollback and cleanup races. The isolated same-set restore recovered 320 synthetic WebPs. Operational cleanup and restore drills remain in PHASE 10. |

The [lecturer demo exception](../../../context/quality.md#phase-6-lecturer-demo-exception-for-hq-01-and-hq-03) covers local functional use by one to three viewers. Both original performance criteria remain in force for reference acceptance.

## GitHub verification

At the first read-back GitHub showed 64 CLOSED / 5 OPEN. [#368 evidence](https://github.com/quocthai912/Whistle-EPL/issues/368#issuecomment-8066583044) and [#371 evidence](https://github.com/quocthai912/Whistle-EPL/issues/371#issuecomment-8066592630) each accompany one checked criterion and closure as `COMPLETED`. Both gained `completed` and lost `ready-for-agent`. Body text outside the checkbox, titles, assignees and native dependencies were preserved. At that point #369 and #370 each had one unchecked criterion. #372–#374 remain open. The final ref check matched the SHA above.

On 2026-12-25 (+07) the Team Leader explicitly approved using this exception to complete T064 (#369) and T065 (#370) for the local lecturer demo. GitHub verified 66 CLOSED / 3 OPEN. [#369 evidence](https://github.com/quocthai912/Whistle-EPL/issues/369#issuecomment-8066717664) and [#370 evidence](https://github.com/quocthai912/Whistle-EPL/issues/370#issuecomment-8066726947) each document one checked demo criterion. Both Issues closed as `COMPLETED` with the `completed` label replacing `ready-for-agent`. The original requirements, titles, assignees and native dependencies were preserved. Only #372–#374 remain open.

PHASE 6 remains `IN_PROGRESS` with 66/69 Tasks complete and all five software/acceptance checks open.

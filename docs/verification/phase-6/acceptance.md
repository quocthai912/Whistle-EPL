# PHASE 6 · Team Leader decision record

[T069 / #374](https://github.com/quocthai912/Whistle-EPL/issues/374) · 26 December 2026 (+07) · **COMPLETED for the local lecturer demo only**

The Team Leader accepted the local demonstration with one to three viewers in the project conversation. The exact reply was

> Nghiệm thu riêng demo local 1–3 người, giữ các giới hạn đã nêu

This decision retains the intermittent waits, interrupted local suites, missing US4 example and original performance failures below. It is separate from [Q130](../../../context/phase-6-readiness.md), the [17 December package approval](../../../specs/006-phase-6-competition-lookup/approval.md) and the 25 December permission to count T064/T065 for the demo. The [ledger](../../../context/progress-checker.md#phase-6---competition-information-lookup) retains the original performance and full verification checks. PHASE 1–5 and 7–10 are unchanged.

## Evidence for each decision

| Check | What was observed | Limit to retain |
|---|---|---|
| BM4.1–4.4 and UC15/21/23 | [Six journeys and source oracles](README.md) cover selected seasons, published matches, approved clubs and players, statistics and the dashboard. Tests exercise multi-page traversal and restarts after a change of basis. | Synthetic fixtures only. The dashboard introduces no new actor or UC. |
| Public fields and current facts | [U01–U12](t055-t058.md), [correction and race tests](automated.md) and [media](media.md) exercise restricted access, official replacement, counts, projection, old references and recovery. | An official statistical appearance grants no new profile access. Within registration category, only the seasonal U21 flag is public. |
| Browser and usability | [T063](browser.md) covered Chrome and Edge at all three TT-02 sizes, including Vietnamese feedback. Three initial failures passed on repeat. The [demo retest](local-demo.md) observed 400 successful public responses in eight cases. [After PR #391](regression.md), 20/22 passed initially and both UC19 cases passed after repairing the test locator. | No single clean 22-case run. Scripted N1–N4 observations cannot qualify the real-user gate. |
| Timing | [HQ-01](hq01.md) recorded 81,020 measured requests in one season. [HQ-03](hq03.md) recorded 83,468 over ten seasons and 3,800 matches. **Every named group failed both local campaigns.** The subsequent three-viewer burst returned 42/42 HTTP 200. | Only the [specific local exception](../../../context/quality.md#phase-6-lecturer-demo-exception-for-hq-01-and-hq-03) applies. No qualifying retest or production capacity claim. |
| Upstream integration | [T067](regression.md) distinguishes the reviewed Git tree, hosted checks, local attempts and retained failures. [T068](README.md) links individual criteria and Issue evidence. | The original HQ-02 write timing failure persists. CI, publication and tracker states confer no acceptance. |

### Source and timing interpretation

[US6](us6.md) recorded 493.13 ms HTTP total, 44.19 ms precheck, 422.39 ms source wall time and 0.18 ms aggregation in its timing test. Concurrent source stages overlap. [Browser navigation](browser.md) starts after dashboard readiness. Neither timing enters the five k6 group denominators. Those groups remain club, player, schedule, result and standings.

### Unresolved work and private handoff

- At acceptance, US4/AC6 had only the 2-goal example split 1/1. The subsequent [T072 local verification](us4.md#t072-local-verification) covers the return to A with 2 + 3 + 1 goals and a combined 3/3 split. The original acceptance scope stands.
- Local full unit and PostgreSQL runs were interrupted. The affected suites passed across diagnostic attempts. All ten distinct prior browser cases eventually passed, with intermittent five-second waits still unresolved. See [the retained failures](regression.md).

- Keep proposed T070/T071 pending approval and Issue mapping. For original qualification, run both profiles on the D097 reference host (Ubuntu Server 24.04 LTS, 4 vCPU, 8 GiB, SSD, Docker Engine, Compose v2, Caddy 2). Use 20 concurrent users, one warm-up minute and ten measured minutes. Each group must reach ≥95% correct within two seconds, counting failures and recovery calls. Retain independent correctness and privacy checks.
- Under [open decisions](../../../context/open-decisions.md), the responsible operator and recipient must arrange confidential access privately. Keep host credentials, certificates, data bindings, authorized asset provenance and backup locations outside Git. Preserve O09 source constraints. O13 still needs operational measurements, including HQ-02.
- PHASE 10 retains five people × four navigation tasks, ≥80% within 30 seconds and three actions, plus operational integration, cleanup, retention and off-host restore drills. The isolated 320-file recovery does not establish those outcomes. Live news, season-end awards and unrelated later workflows remain with their owners.

T067–T069 evidence is published at `fb5d1ba` on `refs/heads/chore/phase-6-final-acceptance` and `#372`–`#374` are verified `CLOSED`/`COMPLETED` ([T067–T069 publication](t067-t069-publication.md)). No hosted CI PASS on `fb5d1ba`, merge, deployment, operational release or full reference qualification is implied.

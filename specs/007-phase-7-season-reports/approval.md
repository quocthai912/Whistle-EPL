# PHASE 7 · Final Approval Gate

**APPROVED · 2026-12-28 (+07) · Team Leader · Option A**

> Tôi chọn phương án A. Tôi chính thức phê duyệt toàn bộ PHASE 7 Specification, Implementation Plan và 57 Tasks. Hãy cập nhật hồ sơ phê duyệt, Context Package và tạo đầy đủ GitHub Issues cùng dependencies theo quy định của repo.

Branch `phase-7/specs`. Base HEAD `c6bce91600ff51a78579829e5e2820f3a76d2abc`. The working tree contains the reviewed drafts and approved Context changes. HEAD alone does not identify them. [Q148-A](../../context/README.md#q148---phase-7-final-shared-understanding) established readiness for drafting only.

## Approved scope

1. Approved [UC22 Specification](spec.md) including three stories, 33 FRs, six SCs, [quality checklist](checklists/requirements.md) and the inherited [acceptance examples](../../context/phase-7-readiness.md#10-edge-cases-and-expected-outcomes).
2. Accepted the reviewed [Plan](plan.md) for that Specification with [research](research.md), [model](data-model.md), [interface contract](contracts/uc22.md) and [verification guide](quickstart.md). This includes the rule that the assigned preparer can withdraw their own stale ranking Draft or submission and an independent reviewer can return a stale submission. Recovery preserves history and checks authority, Open state, scope and revision. D133 separately governs summary Draft withdrawal.
3. Approved [T001–T057](tasks.md) with 68 direct dependencies and [coverage](coverage.md). If an earlier item changes, reassess its downstream artifacts before approving them.

The Team Leader authorized Issue publication and native dependency links. Implementation, layout approval, commit, push and software acceptance remain separate under the [constitution](../../.specify/memory/constitution.md). PHASE 7 was NOT_STARTED at approval. See the [setup publication record](../../docs/verification/phase-7/t001-t003-publication.md) and [foundation publication record](../../docs/verification/phase-7/t004-t010-publication.md) for subsequent execution.

## Corrections and independent re-review

A1 (Medium) preceded the three reviews. The [version review contract](contracts/uc22.md#version-review-and-sourcekey) defines actor, action, version, revision and exact source binding, refresh, replay ordering and error handling. T024/T037 test the path, T034/T049 implement it and T035/T050 handle client recovery. Architecture independently confirmed closure.

Three read-only reviewers examined the package after A1. Eight observations correspond to seven distinct findings. A2 and V1 describe the same sequencing problem and retain the higher severity below.

| ID | Independent review | Initial severity | Resolution verified by reviewer |
|---|---|---|---|
| B1 | Business | Major | D129 original approved evidence is separate from predecessor. FR-021, model, contract and T024/T027/T031 cover reuse after return and invalid evidence. |
| B2 | Business | Medium | D131 readiness includes counts, obligations, corrections, holds and unknown facts before results and while Closed. FR-024 and T037/T043 distinguish unavailable from verified zero. |
| B3 | Business | Medium | FR-003 and T053 preserve reports and historical club and stadium references through D099 discontinuation and resumption. |
| A2 / V1 | Architecture and traceability | High | T010 runs a protected-shell browser smoke case before T023 with guarded PHASE 7 selection and seeding after global reset. Both reviewers verified the correction. |
| A3 | Architecture | High | FR-017, model, contract and T024/T030 define stale ranking withdrawal and return without allowing stale advancement. |
| A4 | Architecture | Medium | D095 version-specific club, position and order uniqueness and invalid insert checks are explicit in the model and T027–T028. |
| V2 | Traceability and verification | Medium | T056 and quickstart enforce separate D105 initial and correction gates, same-season contention, warm-up, valid waves and outcome accounting. |

Each reviewer rechecked their findings on 2026-12-28 and reported no remaining issue. No unresolved document finding blocks this decision. Static checks matched 39/39 requirement and outcome rows with assigned work, all 57 unchecked Tasks and their acyclic dependencies. The checklist covers specification quality only.

## Evidence limits

The PDF was unavailable for direct comparison (O16). Keep [source provenance](../../context/sources.md), operator inputs and later evidence obligations. No implementation, migration, browser, actual workbook, load test or CI run is claimed. HQ-04 remains ≤5 seconds per complete 380-match report. Prior local demo exceptions do not transfer.

## Reviewed files

These SHA-256 values identify the ten files immediately before approval metadata and Issue backlinks. All matched at approval. Keep this historical baseline unchanged.

| File | SHA-256 |
|---|---|
| checklists/requirements.md | 5E90F38C5CC9113F94DBE8E740433323BCD17E2AA487AE7B7B71D20D696A399F |
| contracts/uc22.md | 8FA080163FB77E6E091D76905AB03982003A75EDE25C4C402FE3959E4D930022 |
| coverage.md | C1F6FFC27616650FA6C59EB3CB6623D1E8C03C19BADF51DE91B366D8F57EFADA |
| data-model.md | A0A57F7A43A903EE8C4D2B572B86050ABD10CEA9F2C6F7BA971DCEEAAA1F025F |
| plan.md | 4476E9C0A09960425902CC5891232660F85373923D542FAF74FBD0DAEF12D07E |
| quickstart.md | 5D0E915F31876CF2517AD8CD691972324F8FD38EB3152C71625828EA85919918 |
| README.md | FC3F5F4A41A457B4E771CC547FCD8E4D896DA8227922BE6E333199B8321D7EA9 |
| research.md | FBA2D422ED241122A6590C104BD8F71D9AEA13B054B9184953E4920CF314EEB8 |
| spec.md | E7E67D5DE804CC7A38022A693B0835B4C00C816470BAA4BD343FEF642017CBC8 |
| tasks.md | 63003B723FC991DBEA98A9A3D130169DBBF521A3B61CA6E2F2DAEC1341F380A2 |

## Delivered files

The [delivery commit](https://github.com/quocthai912/Whistle-EPL/commit/539f8106679097b0ac6a5f40387d8465d6634564) contains the complete package after approval and Issue linking.
The table below hashes the raw Git blob contents (UTF-8, LF) with SHA-256.
The [reviewed files](#reviewed-files) table above hashes earlier local bytes.
All ten reviewed files used LF internally and CRLF for the final newline only.
The additional differences are listed below. Source numbers refer to the
[verified Issue comments](#published-source-snapshots) recorded before backlinks.

For audit purposes, `contracts/uc22.md` was first committed in
[4d83586](https://github.com/quocthai912/Whistle-EPL/blob/4d835867ebaf2af7b0b2be8512b181668374f818/specs/007-phase-7-season-reports/contracts/uc22.md).
Its reviewed heading ended in `draft`. The delivered heading ends in
`approved 2026-12-28`. Restoring that suffix and the final CRLF reproduces
the historical digest. Every other contract byte matches. The delivered
digest also matches the file entry in [Source 3](https://github.com/quocthai912/Whistle-EPL/issues/396#issuecomment-8127335106).

| File | Delivered SHA-256 | Source | Changes beyond the final newline |
|---|---|---|---|
| checklists/requirements.md | `5fbd05bf44601524fcde25e6b26657630adf58d774c55b77f1499b61f04546d3` | 4 | None |
| contracts/uc22.md | `c848fdf45ea487471fe49a213f39de3a679a3e978edc98222dfc094613bca689` | 3 | Approval heading |
| coverage.md | `b2da482a9457065ef51e5f1c7224ba6463fc941b69065d742a480ef05d013178` | 2 | None |
| data-model.md | `1a6947ebf5bdaffc89d231e43e87f745662d01259f9f8f9edf055140c0640ca9` | 3 | None |
| plan.md | `d47f613a5391b1993751c01f6ddb4e2d87803ed15b30b31136b8f51018dfb1e9` | 3 | Approval and governance status |
| quickstart.md | `1b9f94c903d35c9b37a2f37377afb2240bbdd7bab461bbb69a7034805bf42d31` | 4 | None |
| README.md | `83c7b65802ba611343813027cb5c43dbe3f8ffc5ffa6a36d585d29f6f2eb5187` | 4 | Approval and review instructions |
| research.md | `6977bab399b1952937cceead8cb54b173e7b91fc4ef2835dd94fcefa45b4f71e` | 3 | None |
| spec.md | `f28b121fb66cbef34a1ea29eab2c48c53eb1e7c9f646b89dae49ee054b2c4cc3` | 1 | Status line and its trailing spaces |
| tasks.md | `543c5e90f02a0af3ff92182a3b56f3a84f2dea43f9ff7e4ef2809d0dfd93b836` | 2 | Approval metadata and 57 Issue backlinks |

The comment hashes below cover entire messages. Their embedded file hashes
match the delivered files directly except for `tasks.md`, where removing
the 57 Issue backlink lines restores the published snapshot. Task definitions
and direct dependencies are unchanged.

### Reproduce both tables

From the repository root with Python 3 and the delivery commit available,
run `python docs/verification/phase-7/verify-approval.py`. The
[verifier](../../docs/verification/phase-7/verify-approval.py) reads Git blobs
directly, checks the delivered digests, removes only the Task backlinks,
restores the [original metadata lines](../../docs/verification/phase-7/reviewed-lines.json)
and final CRLF, then checks all ten historical digests. The 13 original
lines come from the retained pre-approval copies. The command requires
no private working files and makes no changes.

## GitHub Issue register

**VERIFIED · 2026-12-28 (+07)** · GitHub CLI readback on quocthai912/Whistle-EPL confirmed 57 distinct OPEN Issues, one per Task, with 68 exact native blocked-by relationships. Titles, source markers, acceptance text, dependency references, ready-for-agent labels, no assignees and all 57 unchecked criteria matched. T001 has no earlier PHASE 7 Task. All others have at least one direct blocker. The label records scope and does not waive blockers.

### Published source snapshots

The branch and package were local at publication. These comments on T001 provide working source links without a push. Each comment preserves UTF-8 LF source after approval metadata and before backlinks. The following SHA-256 values cover the complete comment bodies normalized to LF and were verified against GitHub. Task definitions and dependencies remain unchanged.

| Comment | Documents | Comment SHA-256 |
|---|---|---|
| [Source 1](https://github.com/quocthai912/Whistle-EPL/issues/396#issuecomment-8127333789) | spec.md | `836c357fe8f4d3a8e67f64b905faca38140f41b581b9dbe7da384e4251f12df6` |
| [Source 2](https://github.com/quocthai912/Whistle-EPL/issues/396#issuecomment-8127334449) | tasks.md, coverage.md | `bc17d982989bbfa08b089d8c165d8b47ff910dc385c2d1b9e83e6b0f78587c1e` |
| [Source 3](https://github.com/quocthai912/Whistle-EPL/issues/396#issuecomment-8127335106) | plan.md, research.md, data-model.md, contracts/uc22.md | `d15e817338d674f8adba71de2c2f7ba382f62e4a6fcc08505f5db4415dc1d930` |
| [Source 4](https://github.com/quocthai912/Whistle-EPL/issues/396#issuecomment-8127335887) | quickstart.md, checklists/requirements.md, README.md | `e82401057aeb1fecf6f6233a4290bceeb3835b511b8648364edc59664f50d213` |

### Task mapping at publication

| Task | Issue | Direct blockers |
|---|---|---|
| T001 | [#396](https://github.com/quocthai912/Whistle-EPL/issues/396) | None |
| T002 | [#397](https://github.com/quocthai912/Whistle-EPL/issues/397) | [#396](https://github.com/quocthai912/Whistle-EPL/issues/396) |
| T003 | [#398](https://github.com/quocthai912/Whistle-EPL/issues/398) | [#396](https://github.com/quocthai912/Whistle-EPL/issues/396) |
| T004 | [#399](https://github.com/quocthai912/Whistle-EPL/issues/399) | [#397](https://github.com/quocthai912/Whistle-EPL/issues/397), [#398](https://github.com/quocthai912/Whistle-EPL/issues/398) |
| T005 | [#400](https://github.com/quocthai912/Whistle-EPL/issues/400) | [#399](https://github.com/quocthai912/Whistle-EPL/issues/399) |
| T006 | [#401](https://github.com/quocthai912/Whistle-EPL/issues/401) | [#399](https://github.com/quocthai912/Whistle-EPL/issues/399) |
| T007 | [#402](https://github.com/quocthai912/Whistle-EPL/issues/402) | [#400](https://github.com/quocthai912/Whistle-EPL/issues/400), [#401](https://github.com/quocthai912/Whistle-EPL/issues/401) |
| T008 | [#403](https://github.com/quocthai912/Whistle-EPL/issues/403) | [#402](https://github.com/quocthai912/Whistle-EPL/issues/402) |
| T009 | [#404](https://github.com/quocthai912/Whistle-EPL/issues/404) | [#403](https://github.com/quocthai912/Whistle-EPL/issues/403) |
| T010 | [#405](https://github.com/quocthai912/Whistle-EPL/issues/405) | [#404](https://github.com/quocthai912/Whistle-EPL/issues/404) |
| T011 | [#406](https://github.com/quocthai912/Whistle-EPL/issues/406) | [#405](https://github.com/quocthai912/Whistle-EPL/issues/405) |
| T012 | [#407](https://github.com/quocthai912/Whistle-EPL/issues/407) | [#405](https://github.com/quocthai912/Whistle-EPL/issues/405) |
| T013 | [#408](https://github.com/quocthai912/Whistle-EPL/issues/408) | [#405](https://github.com/quocthai912/Whistle-EPL/issues/405) |
| T014 | [#409](https://github.com/quocthai912/Whistle-EPL/issues/409) | [#406](https://github.com/quocthai912/Whistle-EPL/issues/406), [#407](https://github.com/quocthai912/Whistle-EPL/issues/407), [#408](https://github.com/quocthai912/Whistle-EPL/issues/408) |
| T015 | [#410](https://github.com/quocthai912/Whistle-EPL/issues/410) | [#409](https://github.com/quocthai912/Whistle-EPL/issues/409) |
| T016 | [#411](https://github.com/quocthai912/Whistle-EPL/issues/411) | [#410](https://github.com/quocthai912/Whistle-EPL/issues/410) |
| T017 | [#412](https://github.com/quocthai912/Whistle-EPL/issues/412) | [#411](https://github.com/quocthai912/Whistle-EPL/issues/411) |
| T018 | [#413](https://github.com/quocthai912/Whistle-EPL/issues/413) | [#411](https://github.com/quocthai912/Whistle-EPL/issues/411) |
| T019 | [#414](https://github.com/quocthai912/Whistle-EPL/issues/414) | [#412](https://github.com/quocthai912/Whistle-EPL/issues/412), [#413](https://github.com/quocthai912/Whistle-EPL/issues/413) |
| T020 | [#415](https://github.com/quocthai912/Whistle-EPL/issues/415) | [#414](https://github.com/quocthai912/Whistle-EPL/issues/414) |
| T021 | [#416](https://github.com/quocthai912/Whistle-EPL/issues/416) | [#415](https://github.com/quocthai912/Whistle-EPL/issues/415) |
| T022 | [#417](https://github.com/quocthai912/Whistle-EPL/issues/417) | [#416](https://github.com/quocthai912/Whistle-EPL/issues/416) |
| T023 | [#418](https://github.com/quocthai912/Whistle-EPL/issues/418) | [#417](https://github.com/quocthai912/Whistle-EPL/issues/417) |
| T024 | [#419](https://github.com/quocthai912/Whistle-EPL/issues/419) | [#418](https://github.com/quocthai912/Whistle-EPL/issues/418) |
| T025 | [#420](https://github.com/quocthai912/Whistle-EPL/issues/420) | [#418](https://github.com/quocthai912/Whistle-EPL/issues/418) |
| T026 | [#421](https://github.com/quocthai912/Whistle-EPL/issues/421) | [#418](https://github.com/quocthai912/Whistle-EPL/issues/418) |
| T027 | [#422](https://github.com/quocthai912/Whistle-EPL/issues/422) | [#419](https://github.com/quocthai912/Whistle-EPL/issues/419), [#420](https://github.com/quocthai912/Whistle-EPL/issues/420), [#421](https://github.com/quocthai912/Whistle-EPL/issues/421) |
| T028 | [#423](https://github.com/quocthai912/Whistle-EPL/issues/423) | [#422](https://github.com/quocthai912/Whistle-EPL/issues/422) |
| T029 | [#424](https://github.com/quocthai912/Whistle-EPL/issues/424) | [#423](https://github.com/quocthai912/Whistle-EPL/issues/423) |
| T030 | [#425](https://github.com/quocthai912/Whistle-EPL/issues/425) | [#424](https://github.com/quocthai912/Whistle-EPL/issues/424) |
| T031 | [#426](https://github.com/quocthai912/Whistle-EPL/issues/426) | [#425](https://github.com/quocthai912/Whistle-EPL/issues/425) |
| T032 | [#427](https://github.com/quocthai912/Whistle-EPL/issues/427) | [#426](https://github.com/quocthai912/Whistle-EPL/issues/426) |
| T033 | [#428](https://github.com/quocthai912/Whistle-EPL/issues/428) | [#427](https://github.com/quocthai912/Whistle-EPL/issues/427) |
| T034 | [#429](https://github.com/quocthai912/Whistle-EPL/issues/429) | [#428](https://github.com/quocthai912/Whistle-EPL/issues/428) |
| T035 | [#430](https://github.com/quocthai912/Whistle-EPL/issues/430) | [#429](https://github.com/quocthai912/Whistle-EPL/issues/429) |
| T036 | [#431](https://github.com/quocthai912/Whistle-EPL/issues/431) | [#430](https://github.com/quocthai912/Whistle-EPL/issues/430) |
| T037 | [#432](https://github.com/quocthai912/Whistle-EPL/issues/432) | [#431](https://github.com/quocthai912/Whistle-EPL/issues/431) |
| T038 | [#433](https://github.com/quocthai912/Whistle-EPL/issues/433) | [#431](https://github.com/quocthai912/Whistle-EPL/issues/431) |
| T039 | [#434](https://github.com/quocthai912/Whistle-EPL/issues/434) | [#431](https://github.com/quocthai912/Whistle-EPL/issues/431) |
| T040 | [#435](https://github.com/quocthai912/Whistle-EPL/issues/435) | [#431](https://github.com/quocthai912/Whistle-EPL/issues/431) |
| T041 | [#436](https://github.com/quocthai912/Whistle-EPL/issues/436) | [#432](https://github.com/quocthai912/Whistle-EPL/issues/432), [#433](https://github.com/quocthai912/Whistle-EPL/issues/433), [#434](https://github.com/quocthai912/Whistle-EPL/issues/434), [#435](https://github.com/quocthai912/Whistle-EPL/issues/435) |
| T042 | [#437](https://github.com/quocthai912/Whistle-EPL/issues/437) | [#436](https://github.com/quocthai912/Whistle-EPL/issues/436) |
| T043 | [#438](https://github.com/quocthai912/Whistle-EPL/issues/438) | [#437](https://github.com/quocthai912/Whistle-EPL/issues/437) |
| T044 | [#439](https://github.com/quocthai912/Whistle-EPL/issues/439) | [#438](https://github.com/quocthai912/Whistle-EPL/issues/438) |
| T045 | [#440](https://github.com/quocthai912/Whistle-EPL/issues/440) | [#439](https://github.com/quocthai912/Whistle-EPL/issues/439) |
| T046 | [#441](https://github.com/quocthai912/Whistle-EPL/issues/441) | [#440](https://github.com/quocthai912/Whistle-EPL/issues/440) |
| T047 | [#442](https://github.com/quocthai912/Whistle-EPL/issues/442) | [#441](https://github.com/quocthai912/Whistle-EPL/issues/441) |
| T048 | [#443](https://github.com/quocthai912/Whistle-EPL/issues/443) | [#442](https://github.com/quocthai912/Whistle-EPL/issues/442) |
| T049 | [#444](https://github.com/quocthai912/Whistle-EPL/issues/444) | [#443](https://github.com/quocthai912/Whistle-EPL/issues/443) |
| T050 | [#445](https://github.com/quocthai912/Whistle-EPL/issues/445) | [#444](https://github.com/quocthai912/Whistle-EPL/issues/444) |
| T051 | [#446](https://github.com/quocthai912/Whistle-EPL/issues/446) | [#445](https://github.com/quocthai912/Whistle-EPL/issues/445) |
| T052 | [#447](https://github.com/quocthai912/Whistle-EPL/issues/447) | [#446](https://github.com/quocthai912/Whistle-EPL/issues/446) |
| T053 | [#448](https://github.com/quocthai912/Whistle-EPL/issues/448) | [#446](https://github.com/quocthai912/Whistle-EPL/issues/446) |
| T054 | [#449](https://github.com/quocthai912/Whistle-EPL/issues/449) | [#446](https://github.com/quocthai912/Whistle-EPL/issues/446) |
| T055 | [#450](https://github.com/quocthai912/Whistle-EPL/issues/450) | [#447](https://github.com/quocthai912/Whistle-EPL/issues/447), [#448](https://github.com/quocthai912/Whistle-EPL/issues/448), [#449](https://github.com/quocthai912/Whistle-EPL/issues/449) |
| T056 | [#451](https://github.com/quocthai912/Whistle-EPL/issues/451) | [#450](https://github.com/quocthai912/Whistle-EPL/issues/450) |
| T057 | [#452](https://github.com/quocthai912/Whistle-EPL/issues/452) | [#451](https://github.com/quocthai912/Whistle-EPL/issues/451) |

# Internal Phase 0 · Design decisions

Read-only research on c6bce916 plus the approved Context changes. Three investigations covered storage, statistics integration and release. Paths are relative to the repository. These are proposed implementation choices.

| Question | Decision and rationale | Alternative and cost |
|---|---|---|
| Where to rank? | Extend backend/src/statistics-reporting/standings-calculation.ts:113–176 to retain original-group facts. statistics-query.service.ts:55–74 applies orders to rows and groups together. statistics-public-read.service.ts:165–188 reads both. | Workbook-only ordering leaves UC20 and the dashboard inconsistent. |
| How to handle correction? | match-results/result-decisions.service.ts:211–221 already rebuilds in transaction. Compare every sporting basis there, with exact versions independently checked at approval. Maintain a separate ranking revision. | A global revision alone suspends unaffected orders and invalidates unrelated BM5.2 previews. |
| Which names? | Season and registration snapshots linked by Appearance.registrationVersionId preserve historical contributions. Group by identity and sort contexts by club code then registration identity. | Live names from season-statistics.service.ts:221–224 and representative lookup descriptors lose prior names. |
| Where to keep versions? | Extend Prisma summary structures at backend/prisma/schema.prisma:801–863. season-dependencies.service.ts:218–235 checks exact outer keys. Add a version tag inside content. Preserve editor history and the PHASE 5 composite hold links. | A second summary store diverges from lifecycle approval. A new outer key breaks validation. |
| How to restore? | Match exact effective resolution IDs in statistics-dependency-facts.ts and summary-eligibility.service.ts:105. Supply the missing real closing provider. | The zero-length shortcut rejects valid resolved seasons. Test doubles cannot establish readiness. |
| How to release? | Stage with D097 ExcelJS, absent from the baseline backend manifest. Use a reviewed digest header and two server checks with a short final lock. Separate XLSX decoding from the image path in frontend/src/shared/http/client.ts. | Direct streaming exposes stale partial bytes. Long locks obstruct corrections. A public link bypasses current access. |
| How to verify? | Extend existing Jest, Supertest, Vitest, Playwright and k6 conventions. Keep test-only fixtures segregated using D090. | Mock-only tests miss concurrency and actual workbook encoding. An earlier local demo cannot qualify the reference workload. |

No technical unknown blocks draft design. Dependency pinning, layout approval, actual operator values and environment evidence belong to later gates.

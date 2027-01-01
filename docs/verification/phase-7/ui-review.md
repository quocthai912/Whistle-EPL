# UC22 · Screen family review

T002 · #397 · FR-002 / SC-006 · 2026-12-28 · [Specification](../../../specs/007-phase-7-season-reports/spec.md)
and [workspace contract](../../../specs/007-phase-7-season-reports/contracts/uc22.md#workspace-and-integration)

## Approved layout

The user approved the following wireframe in the T001–T003 session
on 2026-12-28 (“Duyệt bố cục trên”). Approval covers this arrangement and
the responsive and review behavior below. The user subsequently approved
the 1440 × 1132 desktop mockup of the BM5.1 preview showing Chelsea and
Newcastle United tied for positions 4–5. It used the existing workspace
styles and synthetic data in Chrome. The mockup remains local. [Chrome and Edge](reports.md) verified the implemented US1 workflows and [ranking review](ranking.md) verified the implemented US2 workflows.
Full SC-006 verification remains open.

    Báo cáo mùa giải
    [Mùa giải ▾]  [Loại báo cáo ▾]  Trạng thái nguồn
    [Xem trước] [Phân hạng] [Xét duyệt] [Tổng kết] [Lịch sử]
    Cảnh báo và nhóm còn chờ phân hạng
    ┌──────────────────────────────────────────────────┐
    │ Bảng báo cáo hoặc nội dung của mục đang chọn     │
    └──────────────────────────────────────────────────┘
    [Trang trước]  1 / 3  [Trang sau]    [Xuất XLSX…]

At `/workspace/seasons/{seasonId}/reports`, put scope first. Use the entire
content width for the selected task. Keep export in eligible previews and
confirm the season and report before download. Stack selectors on narrow
screens, wrap actions and contain horizontal scrolling inside tables.

## Audit at 459a862

Paths below are relative to frontend/src/features. Reuse the patterns
locally. No shared style or caller changes are needed for this audit.

| Family and callers | Observations and application |
| --- | --- |
| auth/auth-routes.tsx → accounts/AdministrationLayout.tsx | The shell serves all workspace pages. Administration.module.css makes the sidebar sticky below 64px with a narrow override at 760px. Preserve existing navigation and use the assigned manager's season scope. Check direct entry independently (FR-001). |
| public-lookup/StandingsLookup.tsx, StatisticsPage.tsx and SeasonDashboard.tsx | Preserve the public summary limit and public fields. Standings uses a labelled table, scoped headers and focusable Results.module.css tableScroll. PublicLookup.module.css scopes column widths to statistics and adjusts scroll hints and cell spacing on small screens. Reuse the reading pattern without applying public widths to different BM5 columns or exposing review reasons. |
| seasons/SeasonsPage.tsx → SeasonLifecycleReview.tsx | Reuse AdminSelect, wrapping Administration.module.css filters, WorkspaceDialog and useDialogFeedback for bounded confirmations. Keep long evidence on the page. Preserve closure as a separate decision. |
| results/ResultsWorkspace.tsx → OfficialCorrectionReview.tsx | Follow Results.module.css facts grid, wrapping values, full-row wide facts and action groups. Use a full-width comparison for current versus proposed content, original preparer and changed basis. Preserve correction review and history. |

Long names, transferred players and multiple affected groups create width
pressure across reports and comparisons. Wrap evidence and align repeated
club/category lines. Keep the source, version and decision together so a
season change cannot leave actionable controls from the previous review.

## State matrix for implementation and verification

| Surface / condition | Visible result and recovery |
| --- | --- |
| Entry, change of season, form or page (FR-001–002) | Show loading, clear obsolete actions and ignore late replies. Deny anonymous, expired, revoked, admin-only and wrong-season access without retaining protected content. |
| Preview (FR-003–009) | Distinguish no official data, legitimate partial coverage and inconsistent sources. Show counts and blockers. Put pending positions and stakes before BM5.1 rank, team, matches, W/D/L, BT, BB, HS and points. BM5.2 shows number, player, club, registration category and total per identity. Paginate above 20 without truncating export. |
| Export (FR-010–012) | Show eligibility or reason, confirm or cancel, indicate generation, then download or announce failure. On stale data require fresh review. Release no partial file. |
| Decision conflict (FR-002, FR-022) | Distinguish REVISION_CONFLICT (“Phiên bản đã thay đổi”) from BASIS_CHANGED (“Căn cứ xét duyệt đã thay đổi”). Clear obsolete actions, reload detail and require explicit review before retrying. |
| Ranking and independent review (FR-013–023) | Separate preparation and decision. Show group, evidence, order, version and changes. A stale version cannot advance. Allow only authorized return or withdrawal with target and reason. Preserve input and retry identity on uncertain outcomes. |
| Summary and history (FR-024–033) | Separate unknown facts from zero and show readiness, holds and reconfirmation. Distinguish current confirmation, successor and historical versions. BM5.3 orders podium, relegation, awards and competition total. Closed permits eligible reads and exports only. |

Use Vietnamese labels and notices, DD/MM/YYYY, visible keyboard focus,
announced errors and focus restoration after cancel. Verify keyboard-only
operation, long Vietnamese text and all states in Chrome and Edge. Regress
public standings, statistics and dashboard at 360×800, 768×1024 and 1366×768,
including shared ranks and historical isolation across 10 seasons / 3,800
matches. Keep the SC-006 evidence pending until those runs.

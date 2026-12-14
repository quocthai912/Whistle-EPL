# T066 — Isolated Linux Results recovery

Published implementation: [`026be5d3`](https://github.com/quocthai912/Whistle-EPL/commit/026be5d329a940b5e018fdc0dc012c385b37c210) on `refs/heads/feat/phase-5-t062-t067`. [Publication/Issue reconciliation](t062-t067-publication.md) owns the verified publication and tracker outcome; original local test results and review base remain below. The synchronization edits in this checkout are local until separately committed/pushed.

Date: 2026-12-14 (Asia/Bangkok). Local review base: `08afc7c`.
The delivered entry point is `ops/backup/tests/phase-5-recovery.sh` with its
preflight and Node verifier. The original foundation-only drill is retained in
`phase-5-foundation-recovery.cjs`; callers without the new manifest keep their
historical behavior. Existing published migrations and set-format owners are unchanged.

Admission requires protected root-owned Linux `OPS_CONFIG_FILE`, test/isolated
profile, positively matched PostgreSQL/libpq loopback restore target,
canonical temporary media, separate app/state/backups and a protected
`PHASE5_RECOVERY_FIXTURE`. Fixture identity binds actual browser-created Match,
current official report, Manager and pre-backup session. The T063 recovery adapter
adds a managed media object without inventing result/review/reconciliation histories.

The profile captures exact source/pointer/projection/freeze/reconciliation/review/
summary-hold identities, backs up complete database/media sets twice, rejects
incomplete/corrupt/wrong-profile sets, deliberately interrupts restoration with an
unsafe media symlink, verifies maintenance stays closed, rejects an alternate-set
resume and completes only the originally selected set. It compares restored media
checksum and exact protected relational data, verifies all old sessions revoked,
then exercises fresh login, official statistics/pointer and open review visibility
through live owning HTTP reads. Unauthorized statistics access remains denied.
Ordinary reads never rebuild projections; the existing restore verifier checks
their current source identity before reopening maintenance.

```bash
bash ops/backup/tests/phase-5-recovery.sh
```

The actual execution uses Node 24.14.0, PostgreSQL server/client 17.11 and Python
3.11.2 in a disposable Linux verifier, sharing only the admitted test database
network. It runs as uid 1000 beneath a temporary root with separate protected
media/state/backup directories. The source is a clone of the isolated browser
database after live workflows, never the user's demo/operational database.
Actual results and any failed trials are reconciled in [regression.md](regression.md).

The complete Linux drill PASS. It compared eighteen relational families and exact
current/source identities, rejected all three damaged-set variants and alternate-set
resume, recovered matched media, verified the formerly live session was revoked,
and successfully logged in again to read current official statistics and open causes.

This scoped same-set drill does not establish PHASE 10 BM-07 elapsed/off-host,
production deployment or operational handoff acceptance.

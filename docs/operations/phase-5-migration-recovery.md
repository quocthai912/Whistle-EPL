# PHASE 5 immutable migration 005 recovery

`202612110005_results_integrity_remediation` is published. Do not edit it, mark a
failed attempt applied, or write Prisma history manually. It commits its guard/FK
changes before validating four foreign keys and reconciling legacy readiness.
A validation interruption can therefore leave committed DDL even though Prisma
records failure. Merely resolving that attempt as rolled back is unsafe: retry
then encounters the already removed `results_summary_season_key`.

## Preferred recovery

Close maintenance and drain every writer, including operator/background jobs.
Retain and verify a pre-005 matched database/media backup using the existing
[backup procedure](backup-format.md). Recovery requires that backup's **matching
pre005 recovery application/profile and compatible target schema**. The current005
application deliberately rejects a26-migration backup; do not edit its manifest,
copy migration metadata or bypass the profile check. A failed005 target may itself
need a separately provisioned compatible recovery target through the deployment's
approved operator restore procedure. No automatic production-target replacement is
provided here. Restore the same preimage with its matching tooling, keep maintenance
closed, then deploy the current release and run ordinary verification. A restored pre-005
database has no failed005 record to resolve. Never substitute a different backup's
media or migration metadata. Verify the complete release schema, validated FKs,
source/projection identities and migration status before reopening maintenance.

## Narrow schema-only recovery with a trusted checkpoint

The delivered [operator helper](../../backend/scripts/phase5-migration-recovery.cjs)
is restricted to the exact 26-migration prefix through004 and an unresolved failed005
attempt with its unchanged checksum. It requires PostgreSQL operator permissions
to read `pg_control_system()` and restore the affected DDL. Run from the repository
root, with the database URL supplied privately through `DATABASE_URL`, never an
argument or committed configuration. Do not use this route without a checkpoint
captured **before** deploying005.

1. Close maintenance, drain all writers and attest `PHASE5_MIGRATION_WRITES_DRAINED=YES`
   in the protected operator environment. This attestation does not drain processes.
2. Run `node backend/scripts/phase5-migration-recovery.cjs checkpoint <private-file>`.
   The file is created exclusively, mode0600 on platforms that support it. On Windows,
   protect its directory with the operator's existing private ACLs. It contains
   schema definitions and row fingerprints, not a restorable business backup.
3. Store the displayed SHA256 independently in the protected change record. Keep the
   original checkpoint private and unchanged. Apply005 through ordinary deploy.
4. On failure, keep maintenance closed. Stop the migrator and investigate the failure
   privately. Set `PHASE5_CHECKPOINT_SHA256` from the independent trusted record and
   run `node backend/scripts/phase5-migration-recovery.cjs rollback <private-file>`.
5. The helper checks cluster/database identity, original migration checksums and
   failed005 metadata. Under exclusive locks it requires every non-Prisma public
   table's content/count to equal the checkpoint. It restores exactly five functions,
   four original FKs and the redundant unique key, then compares the bounded pre005
   fingerprint (constraints/functions/triggers/indexes/columns) and all row hashes
   before committing. It never changes `_prisma_migrations`.
6. **Only after that succeeds**, run the standard policy commands:

   ```powershell
   pnpm --filter @whistle-epl/backend exec prisma migrate resolve --rolled-back 202612110005_results_integrity_remediation
   pnpm db:migrate
   pnpm db:status
   ```

Correct the original operational failure before retry. Repeated deploy after success
must be a no-op. Keep maintenance closed until full schema/source/projection and
backup checks pass. This helper does not release maintenance.

If any row changed, the checkpoint is missing/untrusted, the identity/checksum is
different, or the bounded schema cannot be restored exactly, the helper refuses.
Use the verified pre005 matched backup instead. In particular, interruption **after
the legacy repair committed but before Prisma recorded success** cannot be recovered
by schema-only rollback: do not decrement revisions, guess old timestamps or discard
retained decisions. The recovery regression injects that boundary and verifies refusal.

## Published no-op revision limitation

005 selects all current approved null-proof no-impact decisions, even those already
quarantined by003. It can increment case, summary and Season review revisions without
changing the hold set. This remains an unresolved CodeRabbit finding under published
migration immutability. A later migration cannot prevent005 from executing that step
on a fresh upgrade or safely undo historical monotonic revisions. No changed-only
guarantee is claimed for005; ordinary deploy after it is successfully recorded does
not execute it again. The regression characterizes this limitation separately from
the repaired-hold upgrade and recovery tests.

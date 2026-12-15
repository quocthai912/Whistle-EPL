# Database and media recovery

Before upgrading, verify retained sets with their matching application release and keep the release needed to restore them. Cleanup stops when any active retained set cannot verify against the installed release. Its error identifies the affected set. Preserve a verified recoverable copy in a separately managed archive before removing an incompatible set from active retention, and retain at least seven verified active sets. Retry cleanup after every active set verifies.

Provision an absolute media directory on the Linux deployment host with UID 1000 (the backend container's `node` user) and mode 0700. Keep it outside the application, backup and operator-state directories. Set `OPS_MEDIA_ROOT` to this host directory in both the Compose interpolation file and the protected backup configuration. Compose exposes it only to the backend at `/var/lib/whistle-epl/media`, with `MEDIA_STORAGE_PROFILE=local`. For an isolated backend outside Compose, provide its absolute directory as `MEDIA_ROOT` and provision ownership for the running backend user.

Run `ops/backup/backup.sh` through the existing operator profile. Once writes have drained, it captures the database and verifies and copies every asset whose content has not been deleted. Each set contains its own media inventory, normalized bytes and checksums. Run `ops/backup/verify-set.sh SET_ID` to check the complete set before selecting it for recovery.

The PHASE 5 release selects `available-phase-5`: the matched set includes all Results history, official pointers, reconciliation, review/summary holds and projections together with Club logos and Player portraits. Supply `OPS_APP_REVISION` in the protected configuration. Older foundation and PHASE 2–4 sets retain their original profiles and require their matching application release. Do not relabel an old set or edit its manifest to make it match a newer release.

PHASE 5 database verification additionally checks the owning Results schema/guards, Pending uniqueness, all 76 Results-related foreign keys and their actions, and current projection values/revisions against official inputs. Verification uses the owning calculation through an operator read transaction while maintenance remains closed. A stale projection fails verification; it is never silently marked current. Keep maintenance closed and select a healthy matched set or use an approved controlled recovery/rebuild procedure. Do not bypass the gate or patch revision counters.

After a daily backup, the same operator job checks retained sets before cleaning detached content. Both known assets and unregistered files have a 24-hour grace period. The orphan clock starts at first observation. Cleanup keeps rollback copies until database markers commit and reconciles those copies before the next backup. Check the operator log for `MEDIA_CLEANUP_RETRY` when a protected copy or filesystem operation cannot be verified.

Use `ops/backup/restore.sh SET_ID RESTORE:DATABASE:SET_ID` on the matching application release. During recovery the service stays in maintenance while the database and the selected set's media are installed and checked. If interrupted, rerun the same command with `--resume` after correcting the cause. The command checks the persisted operation and set, drains writers, and reinstalls that same snapshot. Release requires verification and invalidates earlier browser sessions. Sign in again after release.

If a failed backup retains a `backup` maintenance marker and live projections cannot
verify, select an earlier verified complete set on its matching release and use
`ops/backup/restore.sh SET_ID RESTORE:DATABASE:SET_ID --from-backup=RETAINED_OPERATION_UUID`.
Read that UUID from the retained marker/status first. Archive/media/structure checks
precede a guarded handoff of that exact closed backup operation. The marker is
replaced atomically with a restore marker, retaining the same operation ID; writers
are never reopened. An interrupted handoff/restore then uses `--resume` for the same
selected set. A mismatched operation or a manual/restore marker is rejected.

The v1 foundation format remains usable on a matching legacy release. Validate the new recovery path in an isolated application and database before enabling nonempty production media.

For the PHASE 5 remediation, preserve all published migration checksums. Existing published check/index migrations have upgrade-time locking that later migrations cannot undo, and the bigint points conversion may rewrite a populated projection table. Rehearse the full upgrade on representative data and schedule a read-maintenance window with a verified recoverable matched backup. A new-install baseline/squash is a separately approved migration strategy, not an automatic upgrade shortcut. See the [PR #283 remediation and verification](../verification/phase-5/pr283-remediation.md) for the exact constraints and isolated recovery results.

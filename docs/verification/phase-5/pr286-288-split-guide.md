# Review and merge the T004–T012 changes in two parts

Use the verified combined working tree described in
[the remediation report](pr286-288-remediation.md). Do not merge the existing
PR286/288 heads as a substitute for these corrected files. This guide performs no
publication itself.

These are **stacked review parts**. Each has its own bounded diff and review;
part2 depends on the exact part1 code/schema. They are not two independent releases.
All tests, recovery tools and evidence remain delivered. Task completion evidence
and progress synchronization travel with part2, preventing part1 from claiming
evidence files that are absent from its tree. Keep PHASE acceptance unchanged.

## 1. Capture the complete verified snapshot locally

From the repository root in one PowerShell session, inspect all staged and unstaged
changes. Before capture, the bot import and subsequent corrections can have
different staging states. Only create this snapshot after the report's final
verification is complete. If the verified snapshot is already committed and the
tree is clean, reuse HEAD without creating another commit.

```powershell
git status --short
git diff HEAD --stat
git add --all
git diff --cached --quiet
if ($LASTEXITCODE -eq 1) {
    git commit -m "fix(phase-5): reverify T004-T012 and PR286 review findings"
    if ($LASTEXITCODE -ne 0) { throw 'Snapshot commit failed.' }
} elseif ($LASTEXITCODE -ne 0) {
    throw 'Could not inspect staged changes.'
}
$snapshot = (git rev-parse HEAD).Trim()
git fetch origin development
$base = (git rev-parse origin/development).Trim()
```

The verified base was `d0463816e8721a5aa7bf6fa3a147c027023fd91f`. If development
has advanced, review the integration differences and rerun affected checks before
publication. Do not treat an old source hash or old CI run as evidence for a changed
snapshot. The snapshot branch retains the complete work while the review branches
are assembled; no reset, force-push or published-history rewrite is needed.

## 2. Partition every changed path

Part1 contains schema, owned business modules, calculation/source contracts,
business regressions, the established player-preview extension and the owning
data-dictionary corrections. Part2 contains matched recovery/maintenance changes,
their tests, operational instructions, evidence and progress synchronization.

```powershell
$paths = @(git diff --no-renames --name-only $base $snapshot)
$part1 = @($paths | Where-Object {
    ($_ -like 'backend/prisma/*' -or
     $_ -like 'backend/src/*' -or
     $_ -like 'backend/tests/*' -or
     $_ -eq 'backend/scripts/reconcile-phase4-progression.sql' -or
     $_ -like 'frontend/src/*' -or
     $_ -eq 'context/design/architecture.md' -or
     $_ -eq 'specs/005-phase-5-results-statistics/data-model.md') -and
    $_ -notmatch '^backend/src/(cli/maintenance.ts|operations/maintenance.service.ts)$|^backend/tests/(integration/(maintenance|phase-5-migration-recovery).spec.ts|unit/phase-5-restore-guards.spec.ts)$'
})
$part2 = @($paths | Where-Object { $_ -notin $part1 })
if (!$part1.Count -or !$part2.Count -or
    $part1.Count -gt 100 -or $part2.Count -gt 100 -or
    $part1.Count + $part2.Count -ne $paths.Count) {
    throw 'Reconcile the complete partition and CodeRabbit file limit before publishing.'
}
New-Item -ItemType Directory -Force .verification/phase5-pr286-288 | Out-Null
$part1 | Set-Content -Encoding ascii .verification/phase5-pr286-288/pr1-paths.txt
$part2 | Set-Content -Encoding ascii .verification/phase5-pr286-288/pr2-paths.txt
"Part1: $($part1.Count); Part2: $($part2.Count); Total: $($paths.Count)"
```

Every path must belong to exactly one part. Do not remove tests/evidence merely to
reduce the count. The current list uses repository paths containing ASCII characters.
The final local partition contains **92 core paths + 55 recovery/evidence paths =
147 paths** against the recorded development base. Recompute after any change.

## 3. Assemble both review branches

The following names are new branches, leaving PR286/288 and the snapshot intact.
If either already exists, inspect it and choose a fresh name; do not overwrite it.

```powershell
git switch -c codex/phase5-core-v2 $base
git restore --source=$snapshot --staged --worktree --pathspec-from-file=.verification/phase5-pr286-288/pr1-paths.txt
git diff --cached --stat
git commit -m "feat(phase-5): deliver reviewed Results foundation and cross-phase guards"

git switch -c codex/phase5-recovery-v2
git restore --source=$snapshot --staged --worktree --pathspec-from-file=.verification/phase5-pr286-288/pr2-paths.txt
git diff --cached --stat
git commit -m "fix(phase-5): deliver matching recovery tooling and verification evidence"

# This must be empty: the stacked tip reconstructs the verified complete snapshot.
git diff --exit-code $snapshot HEAD
git diff --name-only $base...codex/phase5-core-v2
git diff --name-only codex/phase5-core-v2...codex/phase5-recovery-v2
```

Validate each review tree, including its required source/unit/PostgreSQL checks.
Part2 additionally runs operations tests and the matched database/media restore.
Use the pinned Node24.14.0/pnpm10.33.2 toolchain and positively admitted test targets.
Do not use a demo/production database or weaken the isolation guard.

## 4. Publish for separate review

Push only after inspecting the two commits and their file counts. Prepare readable
PR bodies as UTF-8 text files under `.verification/phase5-pr286-288/` and pass them
with `--body-file`, preserving actual newlines.
The prepared local templates contain `SNAPSHOT_SHA`; replace that marker with the
complete verified snapshot before creating the PRs:

```powershell
foreach ($body in @('core-pr-body.md', 'recovery-pr-body.md')) {
    $bodyPath = Join-Path '.verification/phase5-pr286-288' $body
    $content = [IO.File]::ReadAllText((Resolve-Path $bodyPath))
    [IO.File]::WriteAllText((Resolve-Path $bodyPath), $content.Replace('SNAPSHOT_SHA', $snapshot))
}
```

```powershell
git push -u origin codex/phase5-core-v2
git push -u origin codex/phase5-recovery-v2
gh pr create --draft --base development --head codex/phase5-core-v2 --title "feat(phase-5): Results foundation and cross-phase guards" --body-file .verification/phase5-pr286-288/core-pr-body.md
gh pr create --draft --base codex/phase5-core-v2 --head codex/phase5-recovery-v2 --title "fix(phase-5): matched recovery tooling and verification evidence" --body-file .verification/phase5-pr286-288/recovery-pr-body.md
```

The core body should name T004–T012/Issues214–222, the exact tested snapshot,
additive migration policy, preserved PHASE1–4 contracts and the required part2
dependency. The recovery body should link the core PR, identify the exact core
commit and include actual restore/operations results and the historical005 limit.
Link replacements to PR286/288 after their numbers are known.

Inspect Files changed for each PR, then mark it ready for its requested CodeRabbit
review (`gh pr ready NUMBER`). The repository workflow currently filters pull
requests to `development`/`main`; a stacked part2 targeting the core branch must
not assume an automatic PR CI run. Explicitly run the existing workflow on the
complete part2 ref and verify its exact `headSha`:

```powershell
gh workflow run CI --ref codex/phase5-recovery-v2
gh run list --workflow CI --branch codex/phase5-recovery-v2 --json databaseId,headSha,event,status,conclusion
```

Require all source matrix jobs, PostgreSQL integration and the Required CI gate.
Resolve valid findings and rerun affected checks. A correction to part1 must also
be incorporated into part2 and the combined tree reverified. Do not reuse the
older green run from PR288 after changing the core.

## 5. Merge only after both reviews

Repository settings currently allow merge commits. Use a merge commit for part1
so its ancestry remains in development; this keeps part2's subsequent diff limited
to its own work. Avoid squash/rebase for this sequence unless the stack is
deliberately reconstructed and reverified.

After both reviews and the exact-head checks pass:

```powershell
gh pr merge CORE_PR_NUMBER --merge
git fetch origin development
gh pr edit RECOVERY_PR_NUMBER --base development
git switch codex/phase5-recovery-v2
git merge --no-edit origin/development
git push
gh pr checks RECOVERY_PR_NUMBER --watch
```

Inspect the retargeted diff and any conflict resolutions. The final merge requires
fresh required PR CI on that resulting head and completed review; the earlier
manual workflow run alone is not a substitute. Then merge part2:

```powershell
gh pr merge RECOVERY_PR_NUMBER --merge
```

Keep the old PRs unmerged; close them as superseded only after the replacements
are established. Do not deploy the intermediate core-only tree. Completion of
this review/merge sequence does not approve PHASE5 or mark T013–T069 complete.

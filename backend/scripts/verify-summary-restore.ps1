# Run from a prepared pnpm workspace. Only the disposable container is modified.
$ErrorActionPreference = 'Stop'
$name = 'whistle-summary-' + [guid]::NewGuid().ToString('N')
$password = [guid]::NewGuid().ToString('N')
$source = 'whistle_test_phase7_integration'
$target = 'whistle_test_summary_restore'
$previous = @{}
foreach ($key in 'NODE_ENV','DATABASE_URL','TEST_DATABASE_URL','REQUIRE_PHASE7_INTEGRATION') {
    $previous[$key] = [Environment]::GetEnvironmentVariable($key)
}
function Invoke-SummaryContainer {
    docker exec $name @args
    if ($LASTEXITCODE) { throw "Container command failed: $($args[0])" }
}
function Read-SummaryEvidence($database) {
    $query = @'
SET search_path = '';
SELECT jsonb_build_object(
 'cases',(SELECT jsonb_agg(c ORDER BY id) FROM public.season_summary_case c),
 'versions',(SELECT jsonb_agg(v ORDER BY id) FROM public.season_summary_version v),
 'editors',(SELECT jsonb_agg(e ORDER BY version_id,account_id) FROM public.season_summary_version_editor e),
 'holds',(SELECT jsonb_agg(h ORDER BY summary_case_id,review_case_id) FROM public.season_summary_eligibility_hold h)
)
WHERE EXISTS (
 SELECT 1 FROM public.season_summary_case c
 JOIN public.season_summary_version v ON v.id=c.current_confirmed_version_id AND v.case_id=c.id
 JOIN public.season_summary_version_editor e ON e.version_id=v.id AND e.account_id=v.prepared_by
 JOIN public.season_summary_eligibility_hold h ON h.summary_case_id=c.id
 WHERE v.state='CONFIRMED' AND public.is_valid_summary_snapshot(v.source_snapshot)
 AND jsonb_array_length(v.source_snapshot->'basis'->'rankingResolutionVersionIds')>0
 AND h.released_at IS NOT NULL AND h.released_by_review_version_id IS NOT NULL
);
'@
    $data = Invoke-SummaryContainer psql -U postgres -XqAt -v ON_ERROR_STOP=1 -d $database -c $query
    if (!$data) { throw "Missing confirmed summary, ranking, editor or released hold in $database" }
    return $data
}
Push-Location "$PSScriptRoot/.."
try {
    docker run --rm -d --name $name -p 127.0.0.1::5432 -e "POSTGRES_PASSWORD=$password" -e "POSTGRES_DB=$source" postgres:17.11-bookworm
    if ($LASTEXITCODE) { throw 'Cannot start disposable PostgreSQL' }
    $port = (docker port $name 5432/tcp).Split(':')[-1]
    for ($i=0; $i -lt 60; $i++) {
        docker exec $name pg_isready -h 127.0.0.1 -U postgres -d $source -q
        if (!$LASTEXITCODE) { break }
        Start-Sleep -Seconds 1
    }
    if ($LASTEXITCODE) { throw 'PostgreSQL unavailable' }
    $env:NODE_ENV='test'
    $env:TEST_DATABASE_URL="postgresql://postgres:$password@127.0.0.1:$port/$source"
    $env:DATABASE_URL=$env:TEST_DATABASE_URL
    pnpm db:migrate
    if ($LASTEXITCODE) { throw 'Migration failed' }
    $env:DATABASE_URL=$null
    $env:REQUIRE_PHASE7_INTEGRATION='true'
    pnpm test:integration --runTestsByPath tests/integration/phase-7-closure.spec.ts -t R2-06 --testTimeout=180000
    if ($LASTEXITCODE) { throw 'Summary fixture failed' }
    $before = Read-SummaryEvidence $source
    Invoke-SummaryContainer pg_dump -U postgres -Fc -d $source -f /tmp/summary.dump
    Invoke-SummaryContainer createdb -U postgres $target
    Invoke-SummaryContainer pg_restore -U postgres --exit-on-error -d $target /tmp/summary.dump
    $after = Read-SummaryEvidence $target
    if (![string]::Equals($before,$after,[StringComparison]::Ordinal)) { throw 'Summary rows differ after restore' }
} finally {
    Pop-Location
    foreach ($key in $previous.Keys) { [Environment]::SetEnvironmentVariable($key,$previous[$key]) }
    docker stop $name
    if ($LASTEXITCODE) { throw "Could not stop disposable container $name" }
}
Write-Output 'PASS: restored summary cases, versions, editors and eligibility holds match exactly.'

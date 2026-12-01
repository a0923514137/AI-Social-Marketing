# Customer candidate installer: no implicit activation or credential files.
$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot -Parent
$ref = Read-Host 'Customer Supabase project ref'
if ($ref -cnotmatch '^[a-z0-9]{20}$' -or $ref -eq 'vnvrkbeyrhatbnjhglmv') { throw 'Invalid or protected project ref' }
if ((Read-Host "Type $ref to confirm customer project") -cne $ref) { throw 'Cancelled' }
if (-not (Get-Command python -ErrorAction SilentlyContinue)) { throw 'Install Python 3 first' }
$engine = Join-Path $root 'engine/deploy_engine.py'
& python $engine --project-ref $ref
if ($LASTEXITCODE -ne 0) { throw 'Read-only preflight failed' }
if ((Read-Host 'Type CANDIDATE to initialize or resume deployment; sending stays disabled') -cne 'CANDIDATE') { return }
& python $engine --project-ref $ref --initialize --apply-missing
if ($LASTEXITCODE -ne 0) { throw 'Deployment incomplete; inspect before retry' }
Write-Host 'Candidate core deployed. Secrets, webhook registration and schedules require separate configuration and acceptance.'

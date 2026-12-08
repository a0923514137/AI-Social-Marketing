param([switch]$ValidateOnly)
$ErrorActionPreference = 'Stop'
Set-Location $PSScriptRoot
foreach ($f in @('worker/social-worker/index.ts','webhook/social-webhook/index.ts','admin/social-admin/index.ts','sql/001-schema-candidate.sql','sql/002-bootstrap.sql','.env.example')) {
 if (!(Test-Path $f)) { throw "Missing: $f" }
}
if (!(Get-Command deno -ErrorAction SilentlyContinue)) { throw 'Install Deno first' }
foreach ($f in @('worker/social-worker/index.ts','webhook/social-webhook/index.ts','admin/social-admin/index.ts')) {
 & deno check $f
 if ($LASTEXITCODE -ne 0) { throw "Type check failed: $f" }
}
Write-Host 'SOURCE_CHECK_PASS'
if (!$ValidateOnly) { throw 'NO_GO: database restore and integration validation required before deployment.' }

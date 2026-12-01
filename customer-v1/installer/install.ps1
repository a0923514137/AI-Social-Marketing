$ErrorActionPreference = 'Stop'
Set-Location $PSScriptRoot
$root = Split-Path $PSScriptRoot -Parent
$ref = Read-Host 'Customer Supabase project ref'
if ($ref -notmatch '^[a-z]{20}$' -or $ref -eq 'vnvrkbeyrhatbnjhglmv') { throw 'Invalid or protected project ref' }
if (-not (Get-Command supabase -ErrorAction SilentlyContinue)) { throw 'Install Supabase CLI first' }
if (-not (Get-Command psql -ErrorAction SilentlyContinue)) { throw 'Install PostgreSQL client first' }
& supabase --version
& supabase functions deploy --help
& supabase secrets set --help
if ((Read-Host "Type $ref to confirm customer project") -ne $ref) { throw 'Cancelled' }
# Candidate guard: schema and platform setup must be validated before installation.
throw 'NO_GO: candidate installer; clean database validation and credential setup pending'

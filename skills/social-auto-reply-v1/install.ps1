param([switch]$ValidateOnly,[switch]$LocalTest)
$ErrorActionPreference='Stop'
Set-Location $PSScriptRoot
function Run($exe,[string[]]$arguments) {
 & $exe @arguments
 if ($LASTEXITCODE -ne 0) { throw "Command failed: $exe ($LASTEXITCODE)" }
}
$parts=@('worker','webhook','admin')
foreach($p in $parts) { Run deno @('check',"$p/social-$p/index.ts") }
if($ValidateOnly){ Write-Host 'SOURCE_CHECK_PASS'; return }
if(!$LocalTest){throw 'NO_GO: only isolated local installation is enabled'}
$work=Join-Path ([IO.Path]::GetTempPath()) ('social-skill-'+[guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory $work | Out-Null
Push-Location $work
try {
 Run supabase @('init')
 $migration=Join-Path $work 'supabase/migrations'
 New-Item -ItemType Directory -Force $migration | Out-Null
 foreach($name in @('schema','bootstrap')) {
   Run supabase @('migration','new',$name)
   $target=Get-ChildItem $migration -Filter "*_$name.sql" | Select-Object -First 1
   $source=if($name -eq 'schema'){'001-schema-candidate.sql'}else{'002-bootstrap.sql'}
   Copy-Item (Join-Path $PSScriptRoot "sql/$source") $target.FullName -Force
   Start-Sleep -Seconds 1
 }
 $functions=Join-Path $work 'supabase/functions'
 New-Item -ItemType Directory -Force $functions | Out-Null
 foreach($p in $parts){
   Copy-Item (Join-Path $PSScriptRoot "$p/social-$p") $functions -Recurse
   Copy-Item (Join-Path $PSScriptRoot "$p/shared") (Join-Path $functions "social-$p/shared") -Recurse
   Get-ChildItem (Join-Path $functions "social-$p") -Filter '*.ts' -File | ForEach-Object {
     $s=[IO.File]::ReadAllText($_.FullName).Replace('../shared/','./shared/')
     [IO.File]::WriteAllText($_.FullName,$s)
   }
 }
 Add-Content (Join-Path $work 'supabase/config.toml') "`n[functions.social-worker]`nverify_jwt = false`n[functions.social-webhook]`nverify_jwt = false`n[functions.social-admin]`nverify_jwt = false"
 Run supabase @('start')
 Write-Host "LOCAL_STACK_STARTED: $work"
 Write-Host 'NO_GO: endpoint and integration acceptance still required'
} finally { Pop-Location }

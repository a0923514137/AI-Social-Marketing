$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot -Parent
function Run-Checked($exe, [string[]]$arguments) {
  & $exe @arguments
  if ($LASTEXITCODE -ne 0) { throw "$exe failed ($LASTEXITCODE)" }
}
$ref = Read-Host 'Customer Supabase project ref'
if ($ref -notmatch '^[a-z]{20}$' -or $ref -eq 'vnvrkbeyrhatbnjhglmv') { throw 'Invalid or protected project ref' }
if ((Read-Host "Type $ref to confirm NEW customer project") -ne $ref) { throw 'Cancelled' }
if ((Read-Host 'Type CANDIDATE to acknowledge unvalidated installation') -ne 'CANDIDATE') { throw 'Cancelled' }
foreach ($tool in @('supabase','psql')) { if (-not (Get-Command $tool -ErrorAction SilentlyContinue)) { throw "Install $tool first" } }
$work = Join-Path ([IO.Path]::GetTempPath()) ([guid]::NewGuid().ToString())
$utf8 = New-Object System.Text.UTF8Encoding($false)
function Write-Utf8($path,$value) { [IO.File]::WriteAllText($path,$value,$utf8) }
function Secret($name) {
  $s = Read-Host $name -AsSecureString
  $ptr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($s)
  try { [Runtime.InteropServices.Marshal]::PtrToStringBSTR($ptr) } finally { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($ptr) }
}
try {
  New-Item -ItemType Directory -Path $work | Out-Null
  Push-Location $work
  Run-Checked supabase @('init')
  $dbhost = Read-Host 'Database host (direct db.<project-ref>.supabase.co)'
  if ($dbhost -ne "db.$ref.supabase.co") { throw 'Database host does not match project' }
  $env:PGPASSWORD = Secret 'Database password'
  $env:PGSSLMODE = 'require'
  try {
    Run-Checked psql @('-X','-h',$dbhost,'-U','postgres','-d','postgres','-v','ON_ERROR_STOP=1','-f',(Join-Path $root 'schema/init-candidate.sql'))
  } finally { Remove-Item Env:PGPASSWORD -ErrorAction SilentlyContinue; Remove-Item Env:PGSSLMODE -ErrorAction SilentlyContinue }
  $names = @('social-admin','social-webhook','social-worker')
  foreach ($name in $names) {
    $bundle = Get-Content (Join-Path $root "candidate/$name.json") -Raw -Encoding UTF8 | ConvertFrom-Json
    $dest = Join-Path $work "supabase/functions/$name"
    foreach ($f in $bundle.files) {
      $relative = $f.name
      if ($relative.StartsWith("$name/")) { $relative = $relative.Substring($name.Length+1) }
      elseif ($relative.StartsWith('shared/')) { $destFile = Join-Path $work ("supabase/functions/"+$relative) }
      else { throw 'Unexpected source path' }
      if ($relative -match '\.\.') { throw 'Unsafe source path' }
      if (-not $f.name.StartsWith('shared/')) { $destFile = Join-Path $dest $relative }
      New-Item -ItemType Directory -Force -Path (Split-Path $destFile) | Out-Null
      Write-Utf8 $destFile $f.content
    }
    # Deploy immediately: shared modules differ between functions.
    $deployArgs = @('functions','deploy',$name,'--project-ref',$ref)
    if (-not $bundle.verify_jwt) { $deployArgs += '--no-verify-jwt' }
    Run-Checked supabase $deployArgs
  }
  $settings = @('SOCIAL_SEND_ENABLED=false','SOCIAL_TELEGRAM_ENABLED=true')
  foreach ($key in @('FB_WEBHOOK_VERIFY_TOKEN','FB_APP_SECRET','FB_PAGE_ID','FB_PAGE_ACCESS_TOKEN','IG_BUSINESS_ACCOUNT_ID','INSTAGRAM_ACCESS_TOKEN','IG_USERNAME','THREADS_ACCESS_TOKEN','TELEGRAM_BOT_TOKEN','R53_TELEGRAM_ADMIN_ID','R53_TELEGRAM_CHAT_ID','R53_TELEGRAM_WEBHOOK_SECRET','SOCIAL_SCHEDULER_KEY')) {
    $value = Secret $key
    if ([string]::IsNullOrWhiteSpace($value) -or $value -match '[\r\n]') { throw "Invalid $key" }
    $settings += "$key=$value"
  }
  $envfile = Join-Path $work 'customer.env'
  Write-Utf8 $envfile ($settings -join "`n")
  Run-Checked supabase @('secrets','set','--env-file',$envfile,'--project-ref',$ref)
  $cfg = @{}
  foreach ($line in $settings) { $pair = $line.Split('=',2); $cfg[$pair[0]] = $pair[1] }
  if ($cfg.SOCIAL_SCHEDULER_KEY.Length -lt 32) { throw 'Scheduler key must be at least 32 characters' }
  if ($cfg.R53_TELEGRAM_WEBHOOK_SECRET -notmatch '^[A-Za-z0-9_-]{1,256}
} finally {
  Pop-Location
  Remove-Item $work -Recurse -Force -ErrorAction SilentlyContinue
}
) { throw 'Invalid Telegram webhook secret' }
  $bot = $cfg.TELEGRAM_BOT_TOKEN
  $tg = Invoke-RestMethod -Method Post -Uri "https://api.telegram.org/bot$bot/getWebhookInfo"
  $callback = "https://$ref.supabase.co/functions/v1/social-admin"
  if ($tg.result.url -and $tg.result.url -ne $callback) { throw 'Bot already has a different webhook' }
  $tg = Invoke-RestMethod -Method Post -Uri "https://api.telegram.org/bot$bot/setWebhook" -ContentType 'application/json' -Body (@{url=$callback;secret_token=$cfg.R53_TELEGRAM_WEBHOOK_SECRET;allowed_updates=@('message','callback_query')} | ConvertTo-Json -Compress)
  if (-not $tg.ok) { throw 'Telegram registration failed' }
  $anon = Secret 'Customer legacy anon JWT (required by current worker)'
  if ($anon -notmatch '^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+
} finally {
  Pop-Location
  Remove-Item $work -Recurse -Force -ErrorAction SilentlyContinue
}
) { throw 'Legacy anon JWT required' }
  $scheduler = $cfg.SOCIAL_SCHEDULER_KEY
  if ($scheduler -notmatch '^[A-Za-z0-9_-]{32,256}
} finally {
  Pop-Location
  Remove-Item $work -Recurse -Force -ErrorAction SilentlyContinue
}
) { throw 'Scheduler key must use letters, numbers, underscore or hyphen' }
  $sql = Get-Content (Join-Path $root 'schema/schedule.sql') -Raw -Encoding UTF8
  $sql = $sql.Replace('__PROJECT_REF__',$ref).Replace('__ANON_JWT__',$anon).Replace('__SCHEDULER_KEY__',$scheduler)
  $env:PGPASSWORD = Secret 'Database password for scheduler setup'
  $env:PGSSLMODE = 'require'
  try { $sql | & psql -X -h $dbhost -U postgres -d postgres -v ON_ERROR_STOP=1 -q; if ($LASTEXITCODE -ne 0) { throw 'Scheduler setup failed' } }
  finally { Remove-Item Env:PGPASSWORD -ErrorAction SilentlyContinue; Remove-Item Env:PGSSLMODE -ErrorAction SilentlyContinue }
  Write-Host "Meta callback URL: https://$ref.supabase.co/functions/v1/social-webhook"
  Write-Host 'Candidate deployment finished. Sending remains disabled. Complete Meta subscriptions and acceptance before enabling.'
} finally {
  Pop-Location
  Remove-Item $work -Recurse -Force -ErrorAction SilentlyContinue
}

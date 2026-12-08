$ErrorActionPreference='Stop'
Set-Location $PSScriptRoot
$items=@('worker','webhook','admin','sql','.env.example','install.ps1','schedule.ps1','README.md','package.ps1')
foreach ($i in $items) { if (!(Test-Path $i)) { throw "Missing $i" } }
$dest=Join-Path (Split-Path $PSScriptRoot -Parent) 'Social-Auto-Reply-Skill-V1.0.zip'
Add-Type -AssemblyName System.IO.Compression.FileSystem
$tmp=Join-Path ([IO.Path]::GetTempPath()) ([guid]::NewGuid().ToString())
New-Item -ItemType Directory $tmp | Out-Null
try {
 foreach ($i in $items) { Copy-Item -LiteralPath $i -Destination $tmp -Recurse -Force }
 if (Test-Path $dest) { throw 'ZIP already exists; rename or remove it first' }
 [IO.Compression.ZipFile]::CreateFromDirectory($tmp,$dest)
 Get-FileHash $dest -Algorithm SHA256
} finally { Remove-Item $tmp -Recurse -Force }

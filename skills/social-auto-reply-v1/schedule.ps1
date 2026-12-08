param([Parameter(Mandatory)][string]$WorkerUrl,[switch]$Register,[switch]$Remove)
$ErrorActionPreference='Stop'
$uri=[uri]$WorkerUrl
if($uri.Scheme -ne 'http' -or $uri.Host -ne '127.0.0.1' -or $uri.AbsolutePath -ne '/functions/v1/social-worker' -or $uri.Query -or $uri.UserInfo){throw 'Only isolated loopback worker URL is allowed'}
$name='SocialAutoReplySkillV1-LocalPreview'
if($Remove){Unregister-ScheduledTask -TaskName $name -Confirm:$false;return}
if($Register){
 if(Get-ScheduledTask -TaskName $name -ErrorAction SilentlyContinue){throw 'Task already exists'}
 $exe=(Get-Process -Id $PID).Path
 $args='-NoProfile -File "'+$PSCommandPath+'" -WorkerUrl "'+$WorkerUrl+'"'
 $action=New-ScheduledTaskAction -Execute $exe -Argument $args
 $trigger=New-ScheduledTaskTrigger -Once -At (Get-Date).AddMinutes(5) -RepetitionInterval (New-TimeSpan -Minutes 5)
 $settings=New-ScheduledTaskSettingsSet -MultipleInstances IgnoreNew -ExecutionTimeLimit (New-TimeSpan -Minutes 2)
 Register-ScheduledTask -TaskName $name -Action $action -Trigger $trigger -Settings $settings | Out-Null
 return
}
$key=[Environment]::GetEnvironmentVariable('SOCIAL_SCHEDULER_KEY','User')
if(!$key -or $key.Length -lt 32){throw 'Scheduler key missing'}
Invoke-RestMethod -Uri $uri -Method Post -Headers @{'x-social-scheduler-key'=$key} -ContentType 'application/json' -Body '{"task":"threads_scan","mode":"scan_preview"}' -TimeoutSec 60

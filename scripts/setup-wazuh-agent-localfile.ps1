#Requires -RunAsAdministrator
$ErrorActionPreference = "Stop"

$logDir = "C:\wazuh-test"
$logFile = "$logDir\mini-cti-events.json"
$ossecConf = "C:\Program Files (x86)\ossec-agent\ossec.conf"

if (-not (Test-Path $logDir)) {
    New-Item -ItemType Directory -Path $logDir -Force | Out-Null
}
if (-not (Test-Path $logFile)) {
    New-Item -ItemType File -Path $logFile -Force | Out-Null
}

# Allow current user to append synthetic demo events without needing Admin every time
icacls $logDir /grant "Users:(OI)(CI)M" /T | Out-Null

$confText = Get-Content -Path $ossecConf -Raw
if ($confText -notmatch "mini-cti-events\.json") {
    $backup = "$ossecConf.bak.$(Get-Date -Format 'yyyyMMddHHmmss')"
    Copy-Item -Path $ossecConf -Destination $backup -Force
    Write-Host "Backup dibuat: $backup"

    $localfileBlock = @"
  <localfile>
    <location>$logFile</location>
    <log_format>json</log_format>
  </localfile>
</ossec_config>
"@
    $updated = $confText -replace "</ossec_config>\s*$", $localfileBlock
    Set-Content -Path $ossecConf -Value $updated -Encoding UTF8
    Write-Host "Ditambahkan <localfile> untuk $logFile"
} else {
    Write-Host "<localfile> untuk mini-cti-events.json sudah ada di ossec.conf"
}

Restart-Service -Name WazuhSvc
Start-Sleep -Seconds 2
$svc = Get-Service -Name WazuhSvc
Write-Host "WazuhSvc status: $($svc.Status)"
Write-Host "Selesai! Sekarang user biasa bisa kirim event sintetis ke $logFile"

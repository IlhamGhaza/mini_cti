param(
    [string]$SrcIp = "198.51.100.25",
    [string]$Destination = "demo-endpoint",
    [string]$Message = "Synthetic CTI correlation test event",
    [string]$Domain = "",
    [string]$LogFile = "C:\wazuh-test\mini-cti-events.json"
)

$dir = Split-Path -Path $LogFile -Parent
if (-not (Test-Path $dir)) {
    New-Item -ItemType Directory -Path $dir -Force | Out-Null
}

$payload = [ordered]@{
    event_type  = "mini_cti_demo"
    srcip       = $SrcIp
    destination = $Destination
    message     = $Message
    emitted_at  = (Get-Date).ToUniversalTime().ToString("o")
}
if ($Domain -ne "") {
    $payload["domain"] = $Domain
}

$jsonLine = ($payload | ConvertTo-Json -Compress) + "`n"
# Write UTF-8 WITHOUT BOM so Wazuh JSON decoder parses every line cleanly
$utf8NoBom = New-Object System.Text.UTF8Encoding($false)
[System.IO.File]::AppendAllText($LogFile, $jsonLine, $utf8NoBom)

Write-Host "Appended synthetic event to $LogFile :"
Write-Host $jsonLine.Trim()

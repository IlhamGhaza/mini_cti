param(
    [string]$SrcIp = "198.51.100.25",
    [string]$Destination = "demo-endpoint",
    [string]$Message = "Synthetic CTI correlation test event",
    [string]$Domain = "",
    [string]$LogFile = "C:\wazuh-test\mini-cti-events.json"
)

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

$jsonLine = $payload | ConvertTo-Json -Compress
Add-Content -Path $LogFile -Value $jsonLine -Encoding UTF8
Write-Host "Appended synthetic event to $LogFile :"
Write-Host $jsonLine

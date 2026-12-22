$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $MyInvocation.MyCommand.Path
$Port = 8080
$LocalUrl = "http://127.0.0.1:$Port"

function Test-ServerUp {
    try {
        $resp = Invoke-RestMethod -Uri "$LocalUrl/health" -TimeoutSec 2
        return ($resp.status -eq "healthy")
    } catch {
        return $false
    }
}

$WifiIp = (Get-NetIPAddress -AddressFamily IPv4 -InterfaceAlias "Wi-Fi*" -ErrorAction SilentlyContinue | Where-Object { $_.IPAddress -ne '127.0.0.1' } | Select-Object -First 1).IPAddress
if (-not $WifiIp) {
    $WifiIp = (Get-NetIPAddress -AddressFamily IPv4 -ErrorAction SilentlyContinue | Where-Object { $_.IPAddress -ne '127.0.0.1' -and $_.PrefixOrigin -ne 'WellKnown' -and $_.InterfaceAlias -notmatch 'VirtualBox|VMware|vEthernet' } | Select-Object -First 1).IPAddress
}

if (-not (Test-ServerUp)) {
    Write-Host "Starting GRUHASEVA server on 0.0.0.0:$Port ..." -ForegroundColor Cyan
    $BackendDir = Join-Path $Root "backend"
    $UvicornExe = Join-Path $Root ".venv\Scripts\uvicorn.exe"
    Start-Process -FilePath $UvicornExe -ArgumentList "app.main:app --host 0.0.0.0 --port $Port" -WorkingDirectory $BackendDir -WindowStyle Minimized

    for ($i = 0; $i -lt 30; $i++) {
        Start-Sleep -Milliseconds 500
        if (Test-ServerUp) { break }
    }
}

if (Test-ServerUp) {
    Write-Host ""
    Write-Host "GRUHASEVA is running!" -ForegroundColor Green
    Write-Host "  Laptop URL : $LocalUrl/"
    if ($WifiIp) {
        Write-Host "  Phone URL  : http://${WifiIp}:$Port/" -ForegroundColor Yellow
    }
    Write-Host "  API Docs   : $LocalUrl/docs"
    Write-Host ""
    Start-Process "$LocalUrl/"
} else {
    Write-Host "Failed to start GRUHASEVA server. Check backend logs." -ForegroundColor Red
    exit 1
}

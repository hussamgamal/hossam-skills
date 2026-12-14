[CmdletBinding()]
param(
    [string]$TokenPath = (Join-Path $HOME ".clickup-token")
)

# Token: CLICKUP_API_TOKEN env var first, then the token file. Never printed.
$token = $env:CLICKUP_API_TOKEN
if ([string]::IsNullOrWhiteSpace($token)) {
    if (-not (Test-Path $TokenPath)) {
        Write-Error "No ClickUp token: set CLICKUP_API_TOKEN or create $TokenPath"
        exit 1
    }
    $token = (Get-Content -Path $TokenPath -Raw).Trim()
}

if ([string]::IsNullOrWhiteSpace($token)) {
    Write-Error "The ClickUp token is empty."
    exit 1
}

$headers = @{
    "Authorization" = $token
    "Content-Type"  = "application/json"
}

try {
    $userRes = Invoke-RestMethod -Uri "https://api.clickup.com/api/v2/user" -Headers $headers -Method Get
    Write-Host "Authentication Successful!" -ForegroundColor Green
    Write-Host "User ID: $($userRes.user.id)"
    Write-Host "Username: $($userRes.user.username)"

    Write-Host "`nWorkspaces (Teams):" -ForegroundColor Cyan
    $teamsRes = Invoke-RestMethod -Uri "https://api.clickup.com/api/v2/team" -Headers $headers -Method Get
    foreach ($team in $teamsRes.teams) {
        Write-Host " - [$($team.id)] $($team.name)"
    }
} catch {
    Write-Error "Failed to authenticate with ClickUp API: $_"
    exit 1
}

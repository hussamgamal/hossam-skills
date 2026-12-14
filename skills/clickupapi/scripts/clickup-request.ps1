[CmdletBinding()]
param(
    [Parameter(Mandatory = $true, Position = 0)]
    [string]$Endpoint,

    [ValidateSet('GET', 'POST', 'PUT', 'DELETE')]
    [string]$Method = 'GET',

    [string]$Body = $null,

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
    "Content-Type"  = "application/json; charset=utf-8"
}

$cleanEndpoint = $Endpoint.TrimStart('/')
if (-not ($cleanEndpoint -match '^https?://')) {
    $uri = "https://api.clickup.com/api/v2/$cleanEndpoint"
} else {
    $uri = $cleanEndpoint
}

$params = @{
    Uri     = $uri
    Method  = $Method
    Headers = $headers
}

if ($Body) {
    $params['Body'] = [System.Text.Encoding]::UTF8.GetBytes($Body)
}

try {
    $res = Invoke-RestMethod @params
    $res | ConvertTo-Json -Depth 10
} catch {
    Write-Error "ClickUp API Error: $_"
    if ($_.Exception.Response) {
        $stream = $_.Exception.Response.GetResponseStream()
        $reader = New-Object System.IO.StreamReader($stream)
        Write-Error "Response body: $($reader.ReadToEnd())"
    }
    exit 1
}

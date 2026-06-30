[CmdletBinding()]
param()

Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"

$projectRoot = Split-Path -Parent $PSScriptRoot
$versionPath = Join-Path $projectRoot "VERSION"

if (-not (Test-Path $versionPath)) {
    throw "VERSION file not found: $versionPath"
}

$version = (Get-Content $versionPath -Raw -Encoding utf8).Trim()

if ($version -notmatch '^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$') {
    throw "Invalid VERSION value: $version"
}

function Set-FirstJsonVersion {
    param(
        [Parameter(Mandatory = $true)]
        [string]$Path,
        [Parameter(Mandatory = $true)]
        [string]$Version,
        [Parameter(Mandatory = $true)]
        [int]$Count
    )

    $content = [System.IO.File]::ReadAllText($Path)
    $pattern = [regex]'("version"\s*:\s*")[^"]+(")'
    if ($pattern.Matches($content).Count -eq 0) {
        throw "No version field updated in $Path"
    }

    $updated = $pattern.Replace(
        $content,
        {
            param($match)
            return $match.Groups[1].Value + $Version + $match.Groups[2].Value
        },
        $Count
    )

    $utf8NoBom = New-Object System.Text.UTF8Encoding($false)
    [System.IO.File]::WriteAllText($Path, $updated, $utf8NoBom)
}

Set-FirstJsonVersion -Path (Join-Path $projectRoot "package.json") -Version $version -Count 1
Set-FirstJsonVersion -Path (Join-Path $projectRoot "package-lock.json") -Version $version -Count 2

Write-Output "Version synced to $version"

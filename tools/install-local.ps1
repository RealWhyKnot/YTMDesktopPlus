#!/usr/bin/env pwsh
#Requires -Version 5.1
[CmdletBinding()]
param([switch]$ThemesOnly, [switch]$NoLaunch)

$ErrorActionPreference = 'Stop'
Set-StrictMode -Version Latest

function Copy-Tree {
    [CmdletBinding()]
    [OutputType([void])]
    param(
        [Parameter(Mandatory)][string] $Source,
        [Parameter(Mandatory)][string] $Destination
    )
    $null = robocopy $Source $Destination /E /R:3 /W:2 /NFL /NDL /NJH /NJS
    if ($LASTEXITCODE -ge 8) { throw "robocopy $Source to $Destination failed with exit code $LASTEXITCODE" }
}

function Test-AppFolder {
    [CmdletBinding()]
    [OutputType([bool])]
    param([Parameter(Mandatory)][string] $Path)
    return Test-Path -LiteralPath (Join-Path $Path 'ytmdesktop-plus.exe') -PathType Leaf
}

$repo = Split-Path -Parent $PSScriptRoot
$root = Join-Path $env:LOCALAPPDATA 'ytmdesktop_plus'
if (-not (Test-Path -LiteralPath $root)) { throw "no installed client at $root" }

$previousPrefix = '.install-previous-'
foreach ($leftover in Get-ChildItem -LiteralPath $root -Directory -Filter "$previousPrefix*") {
    $originalName = $leftover.Name.Substring($previousPrefix.Length)
    $original = Join-Path $root $originalName
    if (Test-AppFolder -Path $original) {
        Remove-Item -LiteralPath $leftover.FullName -Recurse -Force
        Write-Host "removed $($leftover.Name), $originalName is intact"
    } elseif (Test-Path -LiteralPath $original) {
        throw "$originalName is incomplete and $($leftover.Name) still exists; move one of them aside by hand"
    } else {
        [IO.Directory]::Move($leftover.FullName, $original)
        Write-Host "restored $originalName from an interrupted install"
    }
}

$best = $null
$bestVersion = $null
$bestStable = 0
foreach ($dir in Get-ChildItem -LiteralPath $root -Directory -Filter 'app-*') {
    $name = $dir.Name.Substring(4)
    $numbers = $name.Split('-')[0]
    $version = $null
    if (-not [version]::TryParse($numbers, [ref]$version)) { continue }
    $stable = 1
    if ($name.Contains('-')) { $stable = 0 }
    if ($null -eq $best -or $version -gt $bestVersion -or ($version -eq $bestVersion -and $stable -gt $bestStable)) {
        $best = $dir
        $bestVersion = $version
        $bestStable = $stable
    }
}
if ($null -eq $best) { throw "no app-* directory under $root" }
$target = $best.FullName
$staging = Join-Path $root '.install-staging'
$previous = Join-Path $root ($previousPrefix + $best.Name)
if (Test-Path -LiteralPath $staging) { Remove-Item -LiteralPath $staging -Recurse -Force }

$localVersion = $null
if (-not $ThemesOnly) {
    $today = [DateTime]::UtcNow
    $highestBase = [version]('{0}.{1}.0' -f $today.Year, ($today.Month * 100 + $today.Day))
    if ($bestVersion -gt $highestBase) { $highestBase = $bestVersion }
    $latestTag = & {
        $ErrorActionPreference = 'Continue'
        $tags = @(& git -C $repo tag --list 'v20*' --sort=-creatordate 2>$null)
        if ($LASTEXITCODE -eq 0 -and $tags.Count -gt 0) { $tags[0] } else { $null }
    }
    if (-not [string]::IsNullOrWhiteSpace($latestTag)) {
        $tagBaseText = $latestTag.Trim().TrimStart('v').Split('-')[0]
        $tagVersion = $null
        if ([version]::TryParse($tagBaseText, [ref]$tagVersion) -and $tagVersion -gt $highestBase) {
            $highestBase = $tagVersion
        }
    }
    $localVersion = '{0}.{1}.{2}-local' -f $highestBase.Major, $highestBase.Minor, $highestBase.Build

    $yarnMatch = @(Select-String -LiteralPath (Join-Path $repo '.yarnrc.yml') -Pattern '^yarnPath:\s*(\S+)')
    if ($yarnMatch.Count -eq 0) { throw 'yarnPath missing from .yarnrc.yml' }
    $yarnPath = $yarnMatch[0].Matches[0].Groups[1].Value
    $packageJsonPath = Join-Path $repo 'package.json'
    $originalPackageJson = [System.IO.File]::ReadAllText($packageJsonPath)
    $stampedPackageJson = [System.Text.RegularExpressions.Regex]::Replace(
        $originalPackageJson,
        '("version"\s*:\s*")[^"]+(")',
        ('${1}' + $localVersion + '${2}'),
        [System.Text.RegularExpressions.RegexOptions]::None,
        [System.TimeSpan]::FromSeconds(5)
    )
    if ($stampedPackageJson -eq $originalPackageJson) { throw 'could not stamp local version into package.json' }
    $utf8NoBom = New-Object System.Text.UTF8Encoding($false)
    Push-Location -LiteralPath $repo
    $env:YTMD_LOCAL_BUILD = '1'
    try {
        [System.IO.File]::WriteAllText($packageJsonPath, $stampedPackageJson, $utf8NoBom)
        node.exe (Join-Path $repo $yarnPath) package
        if ($LASTEXITCODE -ne 0) { throw 'electron-forge package failed' }
    } finally {
        [System.IO.File]::WriteAllText($packageJsonPath, $originalPackageJson, $utf8NoBom)
        Remove-Item -LiteralPath Env:\YTMD_LOCAL_BUILD -ErrorAction SilentlyContinue
        Pop-Location
    }
}
$out = Join-Path $repo 'out\YTMDesktopPlus-win32-x64'
if (-not $ThemesOnly -and -not (Test-Path -LiteralPath (Join-Path $out 'resources\app.asar'))) {
    throw "packaged app.asar not found under $out"
}

try {
    Copy-Tree -Source $target -Destination $staging
    if (-not $ThemesOnly) { Copy-Tree -Source $out -Destination $staging }
    $themesDest = Join-Path $staging 'resources\themes'
    if (Test-Path -LiteralPath $themesDest) { Remove-Item -LiteralPath $themesDest -Recurse -Force }
    Copy-Item -LiteralPath (Join-Path $repo 'src\themes') $themesDest -Recurse
} catch [System.Exception] {
    if (Test-Path -LiteralPath $staging) { Remove-Item -LiteralPath $staging -Recurse -Force }
    throw
}

$running = Get-Process -Name 'ytmdesktop-plus' -ErrorAction SilentlyContinue
try {
    if ($running) {
        $running | Stop-Process -Force
        $running | Wait-Process -Timeout 30 -ErrorAction SilentlyContinue
        Start-Sleep -Seconds 2
    }
    try {
        [IO.Directory]::Move($target, $previous)
        [IO.Directory]::Move($staging, $target)
    } catch [System.Exception] {
        $installError = $_
        Write-Warning "install failed, restoring $($best.Name): $installError"
        if (-not (Test-Path -LiteralPath $target) -and (Test-Path -LiteralPath $previous)) {
            try {
                [IO.Directory]::Move($previous, $target)
            } catch [System.Exception] {
                $restoreError = $_
                Write-Warning "could not restore $($best.Name) from $previous, rerun to restore it: $restoreError"
            }
        }
        Remove-Item -LiteralPath $staging -Recurse -Force -ErrorAction SilentlyContinue
        throw $installError
    }
} finally {
    if ($running -and -not $NoLaunch) {
        if (Test-AppFolder -Path $target) {
            Start-Process (Join-Path $root 'ytmdesktop-plus.exe')
            Write-Host 'client restarted'
        } else {
            Write-Warning "client not restarted because $($best.Name) is missing"
        }
    }
}

Write-Host "installed working tree into $($best.Name)"
if (Test-AppFolder -Path $target) { Remove-Item -LiteralPath $previous -Recurse -Force -ErrorAction SilentlyContinue }

exit 0

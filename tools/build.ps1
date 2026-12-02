# Transub Windows build script
param(
    [ValidateSet('all', 'dir', 'zip')]
    [string]$Target = 'all',
    [switch]$SkipTests,
    [switch]$SkipIcons,
    # Default dist ships only Transub-*-win.zip + update-manifest (fast).
    # Opt-in: also build block/delta zips + website-update upload bundle.
    [switch]$BlockZips,
    [switch]$WebsiteUpdate
)

# Keep npm/node stderr warnings from becoming terminating errors (PS 7+).
$ErrorActionPreference = 'Continue'
if (Test-Path variable:/PSNativeCommandUseErrorActionPreference) {
    $PSNativeCommandUseErrorActionPreference = $false
}

$root = Split-Path $PSScriptRoot -Parent
Set-Location $root

$distDirEarly = Join-Path $root 'dist'
if (-not (Test-Path -LiteralPath $distDirEarly)) {
    New-Item -ItemType Directory -Path $distDirEarly -Force | Out-Null
}
$buildLog = Join-Path $distDirEarly 'build-win.log'
function Write-BuildLog([string]$Message) {
    $stamp = Get-Date -Format 'yyyy-MM-dd HH:mm:ss'
    Add-Content -LiteralPath $buildLog -Value "[$stamp] $Message" -Encoding UTF8 -ErrorAction SilentlyContinue
}
try {
    Set-Content -LiteralPath $buildLog -Value "[$(Get-Date -Format 'yyyy-MM-dd HH:mm:ss')] build start Target=$Target" -Encoding UTF8
} catch { }

function Write-Step([string]$Message) {
    Write-Host ''
    Write-Host "==> $Message" -ForegroundColor Cyan
    Write-BuildLog $Message
}

function Invoke-Npm([string[]]$NpmArgs) {
    # Run via cmd so PowerShell does not wrap stderr as NativeCommandError.
    # Start-Process preserves a reliable ExitCode (pipeline | ForEach can clobber $LASTEXITCODE).
    $argLine = ($NpmArgs | ForEach-Object {
        if ($_ -match '[\s"]') { '"' + ($_ -replace '"', '\"') + '"' } else { $_ }
    }) -join ' '
    $p = Start-Process -FilePath 'cmd.exe' -ArgumentList @('/d', '/c', "npm $argLine") `
        -Wait -PassThru -NoNewWindow
    return [int]$p.ExitCode
}

function Invoke-Npx([string[]]$NpxArgs) {
    $argLine = ($NpxArgs | ForEach-Object {
        if ($_ -match '[\s"]') { '"' + ($_ -replace '"', '\"') + '"' } else { $_ }
    }) -join ' '
    $p = Start-Process -FilePath 'cmd.exe' -ArgumentList @('/d', '/c', "npx $argLine") `
        -Wait -PassThru -NoNewWindow
    return [int]$p.ExitCode
}

function Stop-PackagingLocks {
    $names = @('Transub', 'electron', 'app-builder', 'rcedit')
    foreach ($name in $names) {
        Get-Process -Name $name -ErrorAction SilentlyContinue |
            Stop-Process -Force -ErrorAction SilentlyContinue
    }
    Get-CimInstance Win32_Process -ErrorAction SilentlyContinue |
        Where-Object {
            $_.ExecutablePath -and (
                $_.ExecutablePath -like "$root\dist\*" -or
                $_.ExecutablePath -like "$root\.packaging\*" -or
                $_.ExecutablePath -like "$root\packaging\*" -or
                $_.ExecutablePath -like "$env:LOCALAPPDATA\Transub\packaging\*" -or
                $_.ExecutablePath -like "$root\node_modules\electron\dist\electron.exe"
            )
        } |
        ForEach-Object {
            Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue
        }
    Start-Sleep -Milliseconds 500
}

function Remove-DirWithRetry([string]$Path, [int]$Attempts = 8) {
    if (-not (Test-Path -LiteralPath $Path)) { return $true }
    for ($i = 1; $i -le $Attempts; $i++) {
        Stop-PackagingLocks
        try {
            # Clear read-only / archive bits that can block delete on Windows
            Get-ChildItem -LiteralPath $Path -Recurse -Force -ErrorAction SilentlyContinue |
                ForEach-Object {
                    try { $_.Attributes = 'Normal' } catch { }
                }
            Remove-Item -LiteralPath $Path -Recurse -Force -ErrorAction Stop
        } catch {
        }
        if (-not (Test-Path -LiteralPath $Path)) { return $true }
        cmd /c "rmdir /s /q `"$Path`"" 2>$null | Out-Null
        if (-not (Test-Path -LiteralPath $Path)) { return $true }
        # Rename aside then delete — works when delete is blocked but rename is allowed
        $aside = "$Path.__old_$i"
        try {
            Rename-Item -LiteralPath $Path -NewName (Split-Path $aside -Leaf) -ErrorAction Stop
            Start-Sleep -Milliseconds 200
            Remove-Item -LiteralPath $aside -Recurse -Force -ErrorAction SilentlyContinue
        } catch {
        }
        if (-not (Test-Path -LiteralPath $Path)) { return $true }
        Start-Sleep -Milliseconds (400 * $i)
    }
    return $false
}

function Get-PackagingBase {
    # Prefer outside the Cursor/VS Code workspace. In-tree packaging\win-unpacked.tmp
    # renames often hit EPERM when the IDE / SearchIndexer / AV scans newly extracted Electron.
    # Override: set TRANSUB_PACKAGING_BASE to an absolute directory.
    if ($env:TRANSUB_PACKAGING_BASE -and $env:TRANSUB_PACKAGING_BASE.Trim()) {
        return $env:TRANSUB_PACKAGING_BASE.Trim()
    }
    # Sibling of the repo on the same drive (avoids filling %SystemDrive% when repo is on F:).
    $parent = Split-Path $root -Parent
    if ($parent) {
        return (Join-Path $parent 'Transub-packaging')
    }
    return (Join-Path $env:LOCALAPPDATA 'Transub\packaging')
}

function Get-PackagingRoot {
    $base = Get-PackagingBase
    $stamp = Get-Date -Format 'yyyyMMdd-HHmmss'
    return (Join-Path $base $stamp)
}

function Remove-StalePackagingDirs {
    $bases = @(
        (Get-PackagingBase),
        (Join-Path $root 'packaging'),
        (Join-Path $root '.packaging'),
        (Join-Path $env:LOCALAPPDATA 'Transub\packaging')
    )
    foreach ($base in $bases) {
        if (-not (Test-Path -LiteralPath $base)) { continue }
        Get-ChildItem -LiteralPath $base -Force -ErrorAction SilentlyContinue | ForEach-Object {
            $ok = Remove-DirWithRetry $_.FullName
            if (-not $ok) {
                Write-Host "  could not remove old staging: $($_.FullName)" -ForegroundColor Yellow
                Write-BuildLog "could not remove old staging: $($_.FullName)"
            } else {
                Write-Host "  removed old staging: $($_.FullName)"
                Write-BuildLog "removed old staging: $($_.FullName)"
            }
        }
    }
}

try {

Write-Step 'Check Node.js'
$nodeCmd = Get-Command node -ErrorAction SilentlyContinue
if (-not $nodeCmd) {
    Write-Host 'Node.js not found in PATH. Install Node.js >= 22.12, then reopen the terminal.' -ForegroundColor Red
    Write-BuildLog 'Node.js missing from PATH'
    exit 1
}
$nodeVersion = (& node -v 2>$null | Out-String).Trim()
if (-not $nodeVersion) {
    Write-Host 'Failed to read Node.js version.' -ForegroundColor Red
    exit 1
}
Write-Host "Node $nodeVersion"
Write-BuildLog "Node $nodeVersion"

$nodeMajor = 0
try {
    $nodeMajor = [int](($nodeVersion -replace '^v', '').Split('.')[0])
} catch {
    Write-Host "Unrecognized Node.js version: $nodeVersion" -ForegroundColor Red
    exit 1
}
if ($nodeMajor -lt 22) {
    Write-Host "Electron 43 requires Node.js >= 22.12, current: $nodeVersion" -ForegroundColor Red
    exit 1
}

if (-not (Test-Path (Join-Path $root 'node_modules'))) {
    Write-Step 'npm install'
    $rc = Invoke-Npm @('install')
    if ($rc -ne 0) { exit $rc }
}

if (-not $SkipIcons) {
    Write-Step 'Generate icons'
    $rc = Invoke-Npm @('run', 'icons')
    if ($rc -ne 0) { exit $rc }
}

if (-not $SkipTests) {
    Write-Step 'Run tests'
    $rc = Invoke-Npm @('test')
    if ($rc -ne 0) { exit $rc }
}

Write-Step 'Build renderer'
$rc = Invoke-Npm @('run', 'build:renderer')
if ($rc -ne 0) { exit $rc }

Write-Step 'Build closed Pro module (_advanced)'
$rc = Invoke-Npm @('run', 'build:advanced')
if ($rc -ne 0) { exit $rc }

Write-Step 'Ensure bundled engine models'
$rc = Invoke-Npm @('run', 'ensure:bundled-models')
if ($rc -ne 0) { exit $rc }

Write-Step 'Ensure bundled small ASR/Hub wheels'
$rc = Invoke-Npm @('run', 'ensure:bundled-wheels')
if ($rc -ne 0) { exit $rc }

Write-Step 'Encode language pack (TDP bump + seed into installer / dist/tdp)'
$rc = Invoke-Npm @('run', 'ensure:bundled-tdp')
if ($rc -ne 0) { exit $rc }

Write-Step 'Verify packaging inputs'
$rc = Invoke-Npm @('run', 'verify:packaging')
if ($rc -ne 0) { exit $rc }

Write-Step 'Prepare packaging'
Stop-PackagingLocks
$distDir = Join-Path $root 'dist'
# Drop previous stamps here and leftover %LOCALAPPDATA%\Transub\packaging (legacy).
Remove-StalePackagingDirs
$packDir = Get-PackagingRoot
# Also try to clear leftover in-repo .packaging (legacy) without failing the build
Remove-DirWithRetry (Join-Path $root '.packaging') | Out-Null

New-Item -ItemType Directory -Path $packDir -Force | Out-Null
New-Item -ItemType Directory -Path $distDir -Force | Out-Null
Write-Host "Staging dir: $packDir"
Write-BuildLog "Staging dir: $packDir"

Write-Step "Electron build ($Target)"
$configArg = "--config.directories.output=$packDir"
# Avoid electron-builder publishing noise; we only need local artifacts
$env:CSC_IDENTITY_AUTO_DISCOVERY = 'false'
# Always pack dir only — full win.zip is created once by generate-update-manifest
# (avoids electron-builder zip + a second full recompress).
$builderArgs = @('--yes', 'electron-builder', '--win', 'dir', $configArg, '--publish', 'never')
# Transient EPERM on win-unpacked.tmp → win-unpacked is common on Windows; retry after unlock.
$rc = 1
$maxBuilderAttempts = 3
for ($attempt = 1; $attempt -le $maxBuilderAttempts; $attempt++) {
    if ($attempt -gt 1) {
        Write-Host "  retry electron-builder ($attempt/$maxBuilderAttempts) after EPERM/lock cleanup..." -ForegroundColor Yellow
        Write-BuildLog "electron-builder retry $attempt/$maxBuilderAttempts"
        Stop-PackagingLocks
        Remove-DirWithRetry (Join-Path $packDir 'win-unpacked.tmp') | Out-Null
        Remove-DirWithRetry (Join-Path $packDir 'win-unpacked') | Out-Null
        Start-Sleep -Seconds 2
    }
    $rc = Invoke-Npx $builderArgs
    if ($rc -eq 0) { break }
}
if ($rc -ne 0) {
    Write-Host "electron-builder failed with exit code $rc" -ForegroundColor Red
    Write-Host "If EPERM/EBUSY persists: close Transub/Cursor preview of packaging, pause AV on staging, retry." -ForegroundColor Yellow
    Write-Host "Staging is outside the workspace: $(Get-PackagingBase)" -ForegroundColor Yellow
    Write-Host "Override with env TRANSUB_PACKAGING_BASE if needed." -ForegroundColor Yellow
    Write-BuildLog "electron-builder failed exit=$rc"
    exit $rc
}

$asarPath = Join-Path $packDir 'win-unpacked\resources\app.asar'
if (Test-Path -LiteralPath $asarPath) {
    Write-Step 'Verify packed asar'
    cmd.exe /c "node tools/verify-packaging.js --asar-root=`"$asarPath`""
    if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
}

$unpackedTdp = Join-Path $packDir 'win-unpacked\shared\tdp\tdp-bundled.tpack'
if (-not (Test-Path -LiteralPath $unpackedTdp)) {
    Write-Host "Missing language pack in unpacked app: $unpackedTdp" -ForegroundColor Red
    Write-Host 'extraFiles must ship shared/tdp/tdp-bundled.tpack (run ensure:bundled-tdp before electron-builder).' -ForegroundColor Yellow
    exit 1
} else {
    $tdpLen = (Get-Item -LiteralPath $unpackedTdp).Length
    Write-Host ("  win-unpacked language pack OK ({0:N0} bytes)" -f $tdpLen) -ForegroundColor Green
}

Write-Step 'Prepare dist artifacts'
# Keep dist/tdp lexicon staging in sync with shared/tdp (no second version bump).
$sharedTdp = Join-Path $root 'shared\tdp'
$distTdp = Join-Path $distDir 'tdp'
if (Test-Path -LiteralPath (Join-Path $sharedTdp 'tdp-bundled.tpack')) {
    New-Item -ItemType Directory -Path $distTdp -Force | Out-Null
    New-Item -ItemType Directory -Path (Join-Path $distTdp 'packs') -Force | Out-Null
    Copy-Item -LiteralPath (Join-Path $sharedTdp 'tdp-bundled.tpack') -Destination (Join-Path $distTdp 'tdp-bundled.tpack') -Force
    if (Test-Path -LiteralPath (Join-Path $sharedTdp 'bundled-version.json')) {
        Copy-Item -LiteralPath (Join-Path $sharedTdp 'bundled-version.json') -Destination (Join-Path $distTdp 'bundled-version.json') -Force
    }
    if (Test-Path -LiteralPath (Join-Path $sharedTdp 'manifest.json')) {
        Copy-Item -LiteralPath (Join-Path $sharedTdp 'manifest.json') -Destination (Join-Path $distTdp 'manifest.json') -Force
    }
    Get-ChildItem -LiteralPath $sharedTdp -Filter 'tdp-*.tpack' -File -ErrorAction SilentlyContinue |
        Sort-Object LastWriteTime -Descending |
        Select-Object -First 1 |
        ForEach-Object {
            Copy-Item -LiteralPath $_.FullName -Destination (Join-Path $distTdp $_.Name) -Force
            # PS 5.1 Join-Path only accepts 2 args (PS 7+ allows multiple child segments).
            Copy-Item -LiteralPath $_.FullName -Destination (Join-Path (Join-Path $distTdp 'packs') $_.Name) -Force
        }
    Write-Host '  staged dist\tdp\ (bundled language pack)' -ForegroundColor Green
} else {
    Write-Host '  missing shared\tdp\tdp-bundled.tpack — language pack will be absent from dist' -ForegroundColor Yellow
}

# package.json is UTF-8; default Get-Content uses the system code page and breaks ConvertFrom-Json on Chinese Windows
$pkgVersion = [string]((Get-Content (Join-Path $root 'package.json') -Raw -Encoding UTF8 | ConvertFrom-Json).version)
$pkgVersion = $pkgVersion.Trim()
if ($pkgVersion -notmatch '^\d+\.\d+\.\d+') {
    Write-Host "Invalid package.json version: [$pkgVersion]" -ForegroundColor Red
    exit 1
}
# ASCII-only first-install / auto-update full zip (keep build.ps1 free of non-ASCII literals).
$wantedZip = "Transub-$pkgVersion-win.zip"
$wantedManifest = "Transub-$pkgVersion-update-manifest.json"

function Unblock-Tree([string]$Path) {
    if (-not (Test-Path -LiteralPath $Path)) { return }
    Get-ChildItem -LiteralPath $Path -Recurse -Force -ErrorAction SilentlyContinue |
        ForEach-Object {
            try { Unblock-File -LiteralPath $_.FullName -ErrorAction Stop } catch { }
        }
}

function Remove-StaleDistZips {
    # Keep only the canonical full zip (+ optional block zips when -BlockZips).
    Get-ChildItem -LiteralPath $distDir -File -ErrorAction SilentlyContinue |
        Where-Object { $_.Extension -eq '.zip' } |
        ForEach-Object {
            $n = $_.Name
            $keep = $false
            if ($n -eq $wantedZip) { $keep = $true }
            elseif ($BlockZips -and $n -match "^Transub-$([regex]::Escape($pkgVersion))-win-(shell|app|engine|other|delta)\.zip$") {
                $keep = $true
            }
            elseif ($WebsiteUpdate -and $n -match "^Transub-$([regex]::Escape($pkgVersion))-update\.zip$") {
                $keep = $true
            }
            if (-not $keep) {
                Remove-Item -LiteralPath $_.FullName -Force -ErrorAction SilentlyContinue
                Write-Host "  removed stale $($_.Name)" -ForegroundColor DarkGray
            }
        }
}

$packUnpacked = Join-Path $packDir 'win-unpacked'
$distUnpacked = Join-Path $distDir 'win-unpacked'
if (-not (Test-Path (Join-Path $packUnpacked 'transub.exe'))) {
    Write-Host "Missing staging win-unpacked: $packUnpacked" -ForegroundColor Red
    exit 1
}

# Zip builds zip from staging directly (skip slow robocopy of the whole tree into dist).
# Dir / all targets still mirror win-unpacked into dist for local smoke.
$copyUnpackedToDist = ($Target -eq 'dir' -or $Target -eq 'all')
if ($copyUnpackedToDist) {
    if (Remove-DirWithRetry $distUnpacked) {
        $rc = Start-Process -FilePath 'robocopy.exe' -ArgumentList @(
            "`"$packUnpacked`"", "`"$distUnpacked`"", '/E', '/NFL', '/NDL', '/NJH', '/NJS', '/nc', '/ns', '/np'
        ) -Wait -PassThru -NoNewWindow
        if ($rc.ExitCode -le 7 -and (Test-Path (Join-Path $distUnpacked 'transub.exe'))) {
            Unblock-Tree $distUnpacked
            Write-Host '  copied win-unpacked\ (unsigned, unblocked)' -ForegroundColor Green
        } else {
            Write-Host "  robocopy to dist\win-unpacked exit=$($rc.ExitCode); using staging copy" -ForegroundColor Yellow
        }
    } else {
        Write-Host '  skip dist\win-unpacked overwrite (locked)' -ForegroundColor Yellow
        Write-Host "  unpacked app: $packUnpacked" -ForegroundColor Yellow
    }
} else {
    Write-Host '  skip dist\win-unpacked copy (zip from staging)' -ForegroundColor DarkGray
}

$manifestUnpacked = $packUnpacked
if ($copyUnpackedToDist -and (Test-Path (Join-Path $distUnpacked 'transub.exe'))) {
    $manifestUnpacked = $distUnpacked
}

if ($Target -ne 'dir' -and (Test-Path (Join-Path $manifestUnpacked 'transub.exe'))) {
    Remove-StaleDistZips
    $manifestMode = if ($BlockZips) { 'blocks' } else { 'full' }
    Write-Step "Generate update manifest + win.zip (mode=$manifestMode)"
    $prevArg = ''
    if ($BlockZips -and $env:PREV_UNPACKED -and (Test-Path (Join-Path $env:PREV_UNPACKED 'transub.exe'))) {
        $prevArg = " --prev-unpacked=`"$($env:PREV_UNPACKED)`""
        Write-Host "  Using PREV_UNPACKED=$($env:PREV_UNPACKED)" -ForegroundColor DarkGray
    } elseif ($BlockZips -and $env:PREV_MANIFEST -and (Test-Path $env:PREV_MANIFEST)) {
        $prevArg = " --prev-manifest=`"$($env:PREV_MANIFEST)`""
        Write-Host "  PREV_MANIFEST set but delta requires PREV_UNPACKED — delta zip will be skipped" -ForegroundColor DarkYellow
    }
    cmd.exe /c "node tools/generate-update-manifest.js --mode=$manifestMode --unpacked=`"$manifestUnpacked`" --out=`"$distDir`"$prevArg"
    if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

    $fullZipPath = Join-Path $distDir $wantedZip
    if (-not (Test-Path -LiteralPath $fullZipPath)) {
        Write-Host "Missing $wantedZip after manifest step" -ForegroundColor Red
        exit 1
    }
    try { Unblock-File -LiteralPath $fullZipPath -ErrorAction Stop } catch { }

    if ($WebsiteUpdate) {
        Write-Step 'Pack website update upload bundle'
        cmd.exe /c "node tools/pack-website-update.js --dist=`"$distDir`" --out=`"$distDir\website-update`""
        if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
    }
}

Write-Step 'Done'
Get-ChildItem $distDir -File -ErrorAction SilentlyContinue |
    Where-Object {
        $_.Name -eq $wantedZip -or
        $_.Name -eq $wantedManifest -or
        $_.Name -eq 'update-manifest.json' -or
        ($BlockZips -and $_.Extension -eq '.zip' -and $_.Name -like "Transub-$pkgVersion-win-*.zip")
    } |
    ForEach-Object { Write-Host "  $($_.Name)" -ForegroundColor Green }

$websiteBundle = $null
if ($WebsiteUpdate) {
    $websiteBundle = Get-ChildItem (Join-Path $distDir 'website-update') -File -ErrorAction SilentlyContinue |
        Where-Object { $_.Name -match '-update\.zip$|官网更新包\.zip$|website-update\.zip$' } |
        Sort-Object LastWriteTime -Descending |
        Select-Object -First 1
    if ($websiteBundle) {
        Write-Host "  website-update\$($websiteBundle.Name)  ← upload to official site" -ForegroundColor Cyan
    }
}

if ($copyUnpackedToDist -and (Test-Path (Join-Path $distUnpacked 'transub.exe'))) {
    Write-Host '  win-unpacked\transub.exe' -ForegroundColor Green
} elseif (Test-Path (Join-Path $packUnpacked 'transub.exe')) {
    Write-Host "  staging win-unpacked\transub.exe" -ForegroundColor Green
}

Write-Host ''
Write-Host "Output: $distDir"
Write-Host "Staging: $packDir"
Write-Host "Ship: $wantedZip + $wantedManifest"
if ($websiteBundle) {
    Write-Host "Website update bundle: $($websiteBundle.FullName)" -ForegroundColor Cyan
}
Write-BuildLog "Done Output=$distDir Staging=$packDir Ship=$wantedZip"
# Explicit 0: PS may otherwise inherit LASTEXITCODE from robocopy/cmd (e.g. robocopy 1–7).
exit 0

} catch {
    Write-Host ''
    Write-Host "[build] unexpected error: $($_.Exception.Message)" -ForegroundColor Red
    if ($_.ScriptStackTrace) {
        Write-Host $_.ScriptStackTrace -ForegroundColor DarkRed
    }
    Write-BuildLog "FATAL: $($_.Exception.Message)"
    exit 1
}

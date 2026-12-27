# Builds a clean upload archive (sunbun-hosting-release.zip) excluding secrets, dependencies, and build caches.
$ErrorActionPreference = 'Stop'

Add-Type -AssemblyName System.IO.Compression
Add-Type -AssemblyName System.IO.Compression.FileSystem

$root = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$outZip = Join-Path $root 'sunbun-hosting-release.zip'
$tempZip = Join-Path $root 'sunbun-hosting-release.tmp.zip'

$excludedTopDirs = @(
  '.git',
  '.netlify',
  '.vercel',
  'node_modules',
  'playwright-report',
  'test-results',
  'coverage',
  '.vs'
)

$excludedRelPrefixes = @(
  'apps/api/data/',
  'apps/api/exports/',
  'apps/api/uploads/',
  'apps/api/dist/',
  'apps/api/node_modules/',
  'apps/web/.next/',
  'apps/web/out/',
  'apps/web/node_modules/',
  'packages/shared/dist/',
  'packages/shared/node_modules/'
)

$excludedExactFiles = @(
  '.env',
  '.env.local',
  '.env.development',
  '.env.staging',
  '.env.production',
  'sunbun-hosting-release.zip',
  'sunbun-hosting-release.tmp.zip',
  'start-sunbun.bat',
  'start-admin.bat'
)

$excludedExtensions = @('.db', '.sqlite', '.tsbuildinfo', '.log', '.zip')

if (Test-Path $tempZip) {
  Remove-Item $tempZip -Force
}

$zip = [System.IO.Compression.ZipFile]::Open($tempZip, [System.IO.Compression.ZipArchiveMode]::Create)
$count = 0

try {
  $files = Get-ChildItem -Path $root -Recurse -File -Force
  foreach ($file in $files) {
    $rel = $file.FullName.Substring($root.Length + 1).Replace('\', '/')
    $topDir = ($rel -split '/')[0]

    if ($excludedTopDirs -contains $topDir) { continue }
    if ($excludedExactFiles -contains $rel) { continue }
    if ($excludedExtensions -contains $file.Extension.ToLowerInvariant()) { continue }
    if ($rel -match '(^|/)\.env(\.[^/]+)?$' -and $rel -notmatch '\.example$') { continue }

    $skipPrefix = $false
    foreach ($prefix in $excludedRelPrefixes) {
      if ($rel.StartsWith($prefix, [System.StringComparison]::OrdinalIgnoreCase)) {
        $skipPrefix = $true
        break
      }
    }
    if ($skipPrefix) { continue }

    [System.IO.Compression.ZipFileExtensions]::CreateEntryFromFile(
      $zip,
      $file.FullName,
      $rel,
      [System.IO.Compression.CompressionLevel]::Optimal
    ) | Out-Null
    $count++
  }
}
finally {
  $zip.Dispose()
}

if (Test-Path $outZip) {
  Remove-Item $outZip -Force
}
Move-Item $tempZip $outZip

$sizeMb = [Math]::Round((Get-Item $outZip).Length / 1MB, 2)
Write-Output ("Created sunbun-hosting-release.zip: {0} files ({1} MB)" -f $count, $sizeMb)

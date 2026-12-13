# Bump app cache-bust version across sw.js, index.html, app.js, js/*.js
# Source of truth: const VERSION in sw.js
# Usage:
#   powershell -ExecutionPolicy Bypass -File tools\bump-version.ps1
#   powershell -ExecutionPolicy Bypass -File tools\bump-version.ps1 -Set 1.2
#   powershell -ExecutionPolicy Bypass -File tools\bump-version.ps1 -DryRun
param(
  [string]$Set = '',
  [string]$TechnicalReason = '',
  [switch]$DryRun
)

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
Set-Location $root

$swPath = Join-Path $root 'sw.js'
$sw = [IO.File]::ReadAllText($swPath)
if ($sw -notmatch "const VERSION = '([^']+)'") {
  throw "sw.js: const VERSION = '...' not found"
}
$old = $Matches[1]
if ($old -notmatch '^(\d+)\.(\d{1,2})([a-z]?)$') {
  throw "Unexpected version format: $old (want N.N or N.Na)"
}
$major = [int]$Matches[1]
$minor = [int]$Matches[2]
$letter = $Matches[3]

if ($Set) {
  if ($Set -notmatch '^\d+\.\d{1,2}[a-z]?$') {
    throw "Invalid -Set value: $Set (want N.N or N.Na)"
  }
  $new = $Set
} elseif ($letter -eq '') {
  $new = "$major.$minor" + 'a'
} elseif ($letter -eq 'z') {
  $new = "$major.$($minor + 1)"
} else {
  $next = [char]([int][char]$letter[0] + 1)
  $new = "$major.$minor$next"
}

if ($new -eq $old) {
  throw "New version equals current: $old"
}

# Check before writing any files. DryRun also serves as a next-version preview.
$guide = [IO.File]::ReadAllText((Join-Path $root 'js/guide.js'))
$log = [regex]::Match($guide, '(?ms)^export const CHANGELOG\s*=\s*\[(.*?)^\];')
if (-not $log.Success) { throw 'Cannot read CHANGELOG in js/guide.js' }
$entries = $log.Groups[1].Value
$versions = [regex]::Matches($entries, "(?m)^\s*\{\s*ver:\s*'([^']+)'")
$matching = @($versions | Where-Object { $_.Groups[1].Value -ceq $new })
if (!$matching.Count) {
  $message = "Add $new first in js/guide.js CHANGELOG before release."
  if ($TechnicalReason.Trim()) {
    Write-Host "Technical release $new - $TechnicalReason"
  } elseif ($DryRun) {
    Write-Warning $message
  } else {
    throw "$message For technical releases only, specify -TechnicalReason with a reason."
  }
} else {
  $first = "^\s*\{\s*ver:\s*'" + [regex]::Escape($new) + "'\s*,\s*title:\s*'\s*[^'\s][^']*'\s*,\s*items:\s*\[\s*'\s*[^'\s]"
  if ($matching.Count -ne 1 -or $entries -cnotmatch $first) {
    throw "Expected one $new entry at the top of CHANGELOG with a title and at least one note."
  }
}

$targets = @(
  $swPath,
  (Join-Path $root 'index.html'),
  (Join-Path $root 'app.js')
) + @(Get-ChildItem (Join-Path $root 'js') -Filter '*.js' | ForEach-Object { $_.FullName })

# Only touch version tokens (?v=… / VERSION = '…'), never raw substrings inside SVG paths (e.g. v1.1h5).
function Update-VersionTokens([string]$text, [string]$from, [string]$to) {
  $esc = [regex]::Escape($from)
  $out = [regex]::Replace($text, "(\?v=)$esc\b", "`${1}$to")
  $out = [regex]::Replace($out, "(const VERSION = ')$esc(')", "`${1}$to`${2}")
  return $out
}
function Test-VersionToken([string]$text, [string]$ver) {
  $esc = [regex]::Escape($ver)
  return [regex]::IsMatch($text, "(\?v=)$esc\b") -or [regex]::IsMatch($text, "(const VERSION = ')$esc'")
}

$changed = @()
foreach ($path in $targets) {
  $text = [IO.File]::ReadAllText($path)
  if (-not (Test-VersionToken $text $old)) { continue }
  $nextText = Update-VersionTokens $text $old $new
  if ($nextText -eq $text) { continue }
  if (-not $DryRun) {
    [IO.File]::WriteAllText($path, $nextText)
  }
  $changed += (Resolve-Path -Relative $path)
}

# Leftover check in app sources (not tests/docs/tools)
$scan = @(
  Get-ChildItem $root -File |
    Where-Object { $_.Extension -match '^\.(js|html)$' -and $_.FullName -notmatch '\\tools\\|\\tests\\|\\node_modules\\|\\supabase\\' }
) + @(Get-ChildItem (Join-Path $root 'js') -Filter '*.js' -File)
$scanPaths = @($scan | ForEach-Object { $_.FullName } | Select-Object -Unique)
$left = @()
foreach ($path in $scanPaths) {
  $t = [IO.File]::ReadAllText($path)
  if ($DryRun -and ($changed -contains (Resolve-Path -Relative $path))) {
    $t = Update-VersionTokens $t $old $new
  }
  if (Test-VersionToken $t $old) { $left += (Resolve-Path -Relative $path) }
}

Write-Host "VERSION $old -> $new$(if ($DryRun) { ' (dry-run)' })"
if ($changed.Count) {
  Write-Host "Updated $($changed.Count) file(s):"
  $changed | ForEach-Object { Write-Host "  $_" }
} else {
  Write-Host 'No files contained the old version string.'
}
if ($left.Count) {
  throw "Old version still present in: $($left -join ', ')"
}
Write-Host 'OK: no leftover old version in app sources.'

# Installs (or updates) FA IPTV on a Samsung TV from the newest GitHub release.
# Needs: TV in Developer mode with this PC's IP, and sdb.exe (comes with Tizen Studio).
# Usage:  powershell -ExecutionPolicy Bypass -File tizen\tools\install-tv.ps1 -TvIp 192.168.1.50
param(
  [Parameter(Mandatory = $true)][string]$TvIp,
  [string]$Repo = "Moh-F/FA-IPTV",
  [string]$Sdb = "C:\tizen-studio\tools\sdb.exe",
  [string]$Wgt = "",         # optional: a local signed .wgt instead of the newest release
  [string]$DeviceProfile = "$env:USERPROFILE\SamsungCertificate\FA\device-profile.xml"
)
$ErrorActionPreference = "Continue"   # sdb writes progress to stderr; failures are checked below
$AppId = "FAIPTVtv01.FAIPTV"
$TmpOnTv = "/home/owner/share/tmp/sdk_tools/tmp/"

if (-not (Test-Path $Sdb)) { throw "sdb.exe not found at $Sdb (install Tizen Studio or pass -Sdb <path>)" }

if (-not $Wgt) {
  Write-Host "Looking for the newest Samsung TV release of $Repo ..."
  $rels = Invoke-RestMethod "https://api.github.com/repos/$Repo/releases?per_page=30" -Headers @{ "User-Agent" = "fa-iptv-installer" }
  $rel = $rels | Where-Object { $_.tag_name -like "tizen-v*" -and -not $_.draft } | Select-Object -First 1
  if (-not $rel) { throw "No tizen-v* release found yet" }
  $asset = $rel.assets | Where-Object { $_.name -like "*.wgt" } | Select-Object -First 1
  $Wgt = Join-Path $env:TEMP $asset.name
  Write-Host "Downloading $($rel.tag_name): $($asset.name)"
  Invoke-WebRequest $asset.browser_download_url -OutFile $Wgt -UseBasicParsing
}

$dev = "$TvIp`:26101"
& $Sdb connect $TvIp | Write-Host
# "Permit to install": without the distributor's device profile in this exact place, a 2017 TV (Tizen 3.0)
# refuses every package with install failed[118] (tested on UE50MU6170).
if (Test-Path $DeviceProfile) { & $Sdb -s $dev push $DeviceProfile "/home/owner/share/tmp/sdk_tools/device-profile.xml" | Write-Host }
else { Write-Warning "device-profile.xml not found at $DeviceProfile (pass -DeviceProfile); install may fail with 118" }
& $Sdb -s $dev push $Wgt "$TmpOnTv" | Write-Host
$name = Split-Path $Wgt -Leaf
$out = & $Sdb -s $dev shell 0 vd_appinstall $AppId "$TmpOnTv$name" 2>&1
$out | Write-Host
if (($out -join "`n") -match "(?i)fail|error") { throw "Install failed (see the lines above). Is this TV's DUID in the distributor certificate?" }
& $Sdb -s $dev shell 0 rmfile | Out-Null
# Tizen 3.0 TVs launch with was_execute ("execute" only prints "closed" there); fall back to execute on others
$run = & $Sdb -s $dev shell 0 was_execute $AppId 2>&1
$run | Write-Host
if (($run -join "`n") -notmatch "launched") { & $Sdb -s $dev shell 0 execute $AppId | Write-Host }
Write-Host "FA IPTV installed and started on $TvIp"

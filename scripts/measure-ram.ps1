<#
.SYNOPSIS
  Memory use of learn-japanese.exe and all of its WebView2 child processes.
.DESCRIPTION
  Finds learn-japanese.exe, walks Win32_Process ParentProcessId recursively to collect every descendant
  (msedgewebview2.exe and friends), and prints Type (from --type=), PrivateMB and WorkingSetMB per process
  plus totals. Private = private bytes (commit); Working set includes shared pages, so it double counts.
.PARAMETER Watch
  Sample repeatedly instead of printing once.
.PARAMETER IntervalSec
  Seconds between samples in -Watch mode (default 5).
.PARAMETER Samples
  Number of samples in -Watch mode (default: until Ctrl+C).
.PARAMETER Name
  Root process name (default learn-japanese).
.PARAMETER RootPid
  Measure only the tree under this process id (use it when more than one copy is running, e.g. a dev build).
  Without it, every learn-japanese.exe found is measured.
.EXAMPLE
  .\scripts\measure-ram.ps1
  .\scripts\measure-ram.ps1 -Watch -IntervalSec 10 -Samples 30
#>
param(
  [switch]$Watch,
  [int]$IntervalSec = 5,
  [int]$Samples = 0,
  [string]$Name = 'learn-japanese',
  [int]$RootPid = 0
)

function Get-Tree {
  $all = Get-CimInstance Win32_Process
  $roots = @($all | Where-Object { $_.Name -ieq "$Name.exe" -and ($RootPid -eq 0 -or $_.ProcessId -eq $RootPid) })
  if (-not $roots) { return @() }
  $ids = [System.Collections.Generic.HashSet[uint32]]::new()
  $queue = [System.Collections.Generic.Queue[object]]::new()
  foreach ($r in $roots) { [void]$ids.Add($r.ProcessId); $queue.Enqueue($r) }
  $out = @()
  while ($queue.Count) {
    $p = $queue.Dequeue()
    $out += $p
    foreach ($c in ($all | Where-Object { $_.ParentProcessId -eq $p.ProcessId })) {
      if ($ids.Add($c.ProcessId)) { $queue.Enqueue($c) }
    }
  }
  $out
}

function Get-Type($p) {
  if ($p.Name -ieq "$Name.exe") { return 'app (rust)' }
  if ($p.CommandLine -match '--type=([\w-]+)') { return $Matches[1] }
  if ($p.Name -match 'webview2') { return 'browser (main)' }
  return 'other'
}

function Measure-Once {
  $rows = foreach ($p in Get-Tree) {
    $proc = Get-Process -Id $p.ProcessId -ErrorAction SilentlyContinue
    if (-not $proc) { continue }
    [pscustomobject]@{
      PID = $p.ProcessId
      Name = $p.Name
      Type = Get-Type $p
      PrivateMB = [math]::Round($proc.PrivateMemorySize64 / 1MB, 1)
      WorkingSetMB = [math]::Round($proc.WorkingSet64 / 1MB, 1)
    }
  }
  $rows = @($rows)
  if (-not $rows) { Write-Host "$Name.exe is not running."; return $null }
  $rows | Sort-Object PrivateMB -Descending | Format-Table -AutoSize | Out-Host
  $tp = ($rows | Measure-Object PrivateMB -Sum).Sum
  $tw = ($rows | Measure-Object WorkingSetMB -Sum).Sum
  $rend = ($rows | Where-Object Type -eq 'renderer' | Measure-Object PrivateMB -Sum).Sum
  Write-Host ("TOTAL  private {0:N1} MB   working set {1:N1} MB   renderer private {2:N1} MB   ({3} processes)" -f $tp, $tw, $rend, $rows.Count)
  [pscustomobject]@{ Time = Get-Date -Format 'HH:mm:ss'; PrivateMB = [math]::Round($tp,1); WorkingSetMB = [math]::Round($tw,1); RendererMB = [math]::Round($rend,1) }
}

if (-not $Watch) { [void](Measure-Once); return }
$n = 0
while ($true) {
  Write-Host "--- $(Get-Date -Format 'HH:mm:ss') ---"
  [void](Measure-Once)
  $n++
  if ($Samples -gt 0 -and $n -ge $Samples) { break }
  Start-Sleep -Seconds $IntervalSec
}

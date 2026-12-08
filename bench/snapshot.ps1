$ErrorActionPreference = 'Stop'
$rootPid = [int]$env:MOTION_LAB_HOST_PID
$profile = $env:MOTION_LAB_PROFILE
if ($rootPid -le 0 -or -not $profile) { throw 'Benchmark process and profile are required.' }
$all = @(Get-CimInstance Win32_Process)
$descendants = [System.Collections.Generic.HashSet[int]]::new()
[void]$descendants.Add($rootPid)
do {
    $changed = $false
    foreach ($row in $all) {
        if ($descendants.Contains([int]$row.ParentProcessId) -and $descendants.Add([int]$row.ProcessId)) {
            $changed = $true
        }
    }
} while ($changed)
# Some WebView2 helpers are not direct children of the Tauri host. The unique
# profile is a second way to identify this trial's group, never all Edge processes.
$matching = @($all | Where-Object {
    $_.Name -ieq 'msedgewebview2.exe' -and $_.CommandLine -notmatch 'crashpad-handler' -and (
        $descendants.Contains([int]$_.ProcessId) -or
        ($_.CommandLine -and $_.CommandLine.IndexOf($profile, [StringComparison]::OrdinalIgnoreCase) -ge 0)
    )
})
$processes = @()
$hostProcess = Get-Process -Id $rootPid
$processes += @{ kind = 'host'; pid = $hostProcess.Id; privateBytes = $hostProcess.PrivateMemorySize64 }
$runtimeVersion = $null
foreach ($row in $matching) {
    $process = Get-Process -Id $row.ProcessId -ErrorAction SilentlyContinue
    if (-not $process) { continue }
    try {
        $processes += @{ kind = 'webview2'; pid = $process.Id; privateBytes = $process.PrivateMemorySize64 }
        if (-not $runtimeVersion -and $row.ExecutablePath) {
            $runtimeVersion = [System.Diagnostics.FileVersionInfo]::GetVersionInfo($row.ExecutablePath).ProductVersion
        }
    } catch [System.InvalidOperationException] {
        # An ancillary process may exit after the CIM snapshot.
        continue
    }
}
@{ runtimeVersion = $runtimeVersion; processes = $processes } | ConvertTo-Json -Compress -Depth 4

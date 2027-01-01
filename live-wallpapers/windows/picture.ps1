# Sets a still picture as the desktop background or the lock screen of the current user.
param([string]$Path, [ValidateSet('desktop', 'lock')][string]$Target)
$ErrorActionPreference = 'Stop'
if ($Target -eq 'desktop') {
  Set-ItemProperty 'HKCU:\Control Panel\Desktop' WallpaperStyle '10'   # fill
  Set-ItemProperty 'HKCU:\Control Panel\Desktop' TileWallpaper '0'
  Add-Type -Namespace Win -Name Api -MemberDefinition '[DllImport("user32.dll", CharSet = CharSet.Unicode, SetLastError = true)] public static extern bool SystemParametersInfo(uint a, uint b, string v, uint f);'
  if (-not [Win.Api]::SystemParametersInfo(20, 0, $Path, 3)) { throw 'Windows refused the wallpaper' }
} else {
  Add-Type -AssemblyName System.Runtime.WindowsRuntime
  $ext = [System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object { $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 }
  $asOp = ($ext | Where-Object { $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1' })[0]
  $asAction = ($ext | Where-Object { $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncAction' })[0]
  [Windows.Storage.StorageFile, Windows.Storage, ContentType = WindowsRuntime] | Out-Null
  [Windows.System.UserProfile.LockScreen, Windows.System.UserProfile, ContentType = WindowsRuntime] | Out-Null
  $op = $asOp.MakeGenericMethod([Windows.Storage.StorageFile]).Invoke($null, @([Windows.Storage.StorageFile]::GetFileFromPathAsync($Path)))
  $op.Wait(); $file = $op.Result
  $asAction.Invoke($null, @([Windows.System.UserProfile.LockScreen]::SetImageFileAsync($file))).Wait()
}
'ok'

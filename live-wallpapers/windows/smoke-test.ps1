# CI check: start the packaged app with a saved live wallpaper, then confirm it is part of the desktop and moving.
$ErrorActionPreference = 'Stop'
New-Item -ItemType Directory -Force smoke | Out-Null
$out = (Resolve-Path smoke).Path
$data = Join-Path $out 'data'; New-Item -ItemType Directory -Force $data | Out-Null
[IO.File]::WriteAllText("$data\settings.json", '{"id":"fish","active":true,"clock":true,"battery":false}')
Add-Type -AssemblyName System.Windows.Forms, System.Drawing
function Shot($name) {
  $b = [Windows.Forms.Screen]::PrimaryScreen.Bounds; $bmp = New-Object Drawing.Bitmap $b.Width, $b.Height
  $g = [Drawing.Graphics]::FromImage($bmp); $g.CopyFromScreen($b.Location, [Drawing.Point]::Empty, $b.Size); $bmp.Save("$out\$name.png"); return $bmp
}
(New-Object -ComObject Shell.Application).MinimizeAll(); Start-Sleep 2
Shot 'before' | Out-Null
$app = Start-Process 'release\win-unpacked\Live Wallpapers.exe' -ArgumentList "--user-data-dir=`"$data`"", '--hidden', '--enable-unsafe-swiftshader' -PassThru
Start-Sleep 30
$a = Shot 'live-1'; Start-Sleep 3; $b = Shot 'live-2'
$moved = 0; for ($x = 0; $x -lt $a.Width; $x += 8) { for ($y = 0; $y -lt $a.Height; $y += 8) { if ($a.GetPixel($x, $y) -ne $b.GetPixel($x, $y)) { $moved++ } } }
$log = if (Test-Path "$data\log.txt") { Get-Content "$data\log.txt" -Raw } else { '' }
"log: $log"; "changed sample points: $moved"
$img = "$out\live-1.png"
foreach ($t in 'desktop', 'lock') { try { "picture $t : " + (& "$PSScriptRoot\picture.ps1" -Path $img -Target $t) } catch { "::warning::picture $t : $_" } }
Stop-Process -Id $app.Id -Force -ErrorAction SilentlyContinue
if ($log -notmatch 'attached:') { throw 'The wallpaper did not attach to the desktop' }
if ($moved -lt 200) { throw 'The desktop is not moving' }

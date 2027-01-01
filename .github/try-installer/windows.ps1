# Installs yuyomi without questions, starts it, and checks that its window opens. Saves a picture of the screen.
$ErrorActionPreference = 'Stop'
$setup = Get-Item installers/*-setup.exe
Start-Process $setup.FullName -ArgumentList '/S' -Wait
$app = Start-Process "$env:LOCALAPPDATA\yuyomi\yuyomi.exe" -PassThru
Start-Sleep 20

Add-Type -AssemblyName System.Windows.Forms, System.Drawing
$area = [System.Windows.Forms.SystemInformation]::VirtualScreen
$picture = New-Object System.Drawing.Bitmap $area.Width, $area.Height
[System.Drawing.Graphics]::FromImage($picture).CopyFromScreen($area.Location, [System.Drawing.Point]::Empty, $area.Size)
New-Item -ItemType Directory -Force pictures | Out-Null
$picture.Save("$PWD\pictures\windows.png")

$app.Refresh()
if ($app.HasExited) { throw "yuyomi closed with code $($app.ExitCode)" }
if ($app.MainWindowHandle -eq 0) { throw 'yuyomi opened no window' }
"yuyomi runs on $((Get-CimInstance Win32_OperatingSystem).Caption) $([Environment]::OSVersion.Version)"

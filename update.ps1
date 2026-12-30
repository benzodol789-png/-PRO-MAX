# ดึงเวอร์ชันล่าสุดจาก GitHub มาวางทับโฟลเดอร์นี้ (เรียกจาก update.bat)
param([string]$Url = "https://github.com/benzodol789-png/-PRO-MAX/archive/refs/heads/main.zip")
$ErrorActionPreference = "Stop"
$ProgressPreference = "SilentlyContinue"
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
$tmp = Join-Path ([IO.Path]::GetTempPath()) ("tang-radap-" + [guid]::NewGuid())

function Read-Version($dir) {
  [version]([IO.File]::ReadAllText((Join-Path $dir "manifest.json")) | ConvertFrom-Json).version
}

try {
  $old = Read-Version $PSScriptRoot
  Write-Host "เวอร์ชันในเครื่อง $old กำลังดาวน์โหลด..."
  New-Item -ItemType Directory $tmp | Out-Null
  Invoke-WebRequest $Url -OutFile "$tmp\new.zip" -UseBasicParsing
  Expand-Archive "$tmp\new.zip" "$tmp\new"
  $new = (Get-ChildItem "$tmp\new" -Directory | Select-Object -First 1).FullName
  $version = Read-Version $new
  if ($version -le $old) {
    Write-Host "ใช้เวอร์ชันล่าสุดอยู่แล้ว ($old)"
  } else {
    # manifest.json ไปท้ายสุด: ถ้าสะดุดกลางทาง เลขเวอร์ชันยังเป็นของเก่า รันซ้ำได้
    foreach ($item in "src", "update.ps1", "manifest.json") {
      Copy-Item -LiteralPath (Join-Path $new $item) -Destination $PSScriptRoot -Recurse -Force
    }
    Write-Host "เสร็จแล้ว: $old -> $version กลับไปที่หน้า BO แล้วกด 'อัปเดตแล้ว โหลดใหม่'"
  }
} catch {
  Write-Host "อัปเดตไม่สำเร็จ: $($_.Exception.Message)"
  exit 1
} finally {
  Remove-Item $tmp -Recurse -Force -ErrorAction SilentlyContinue
}

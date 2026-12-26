# FIT. ATELIER Android paketini mevcut anahtarla imzalar.
# Sifreyi yalnizca siz girersiniz; hicbir dosyaya yazilmaz. Yeni anahtar OLUSTURMAZ.
$ErrorActionPreference = 'Stop'
$kok = Split-Path $PSScriptRoot -Parent
$jbr = 'C:\Program Files\Android\Android Studio\jbr\bin'
$anahtar = Join-Path $kok 'android\fit-release.jks'
$girdi = Join-Path $kok '_teslim\fit-atelier-4-imzasiz.aab'
$cikti = Join-Path $kok '_teslim\fit-atelier-4.aab'

if (-not (Test-Path $anahtar)) { throw "Imza anahtari bulunamadi: $anahtar" }
if (-not (Test-Path $girdi)) { throw "Imzasiz paket bulunamadi: $girdi" }
if (Test-Path $cikti) { Remove-Item $cikti }

Write-Host 'Anahtar sifresini yazin (yazarken gorunmez) ve Enter a basin.' -ForegroundColor Yellow
& "$jbr\jarsigner.exe" -keystore $anahtar -sigalg SHA256withRSA -digestalg SHA-256 -signedjar $cikti $girdi fit
if ($LASTEXITCODE -ne 0) {
    if (Test-Path $cikti) { Remove-Item $cikti }
    throw 'Imzalama basarisiz. Sifre yanlis olabilir; betigi yeniden calistirin.'
}
Write-Host "TAMAM: $cikti" -ForegroundColor Green
Write-Host 'IMZA BITTI. Bu terminale artik sifre YAZMAYIN.' -ForegroundColor Red
Write-Host 'android\fit-release.jks dosyasini ve sifresini iki ayri guvenli yere yedekleyin.' -ForegroundColor Yellow

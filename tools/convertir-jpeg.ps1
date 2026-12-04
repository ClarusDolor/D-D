# Convertit les PNG produits par generer-textures.mjs vers le dossier images/ du site.
# Usage :  powershell -File tools/convertir-jpeg.ps1 <dossier des PNG>
param([Parameter(Mandatory)][string]$Source, [int]$Qualite = 80)

Add-Type -AssemblyName System.Drawing
$dest = Join-Path $PSScriptRoot '..\images'
$codec = [Drawing.Imaging.ImageCodecInfo]::GetImageEncoders() | Where-Object MimeType -eq 'image/jpeg'
$params = New-Object Drawing.Imaging.EncoderParameters 1
$params.Param[0] = New-Object Drawing.Imaging.EncoderParameter([Drawing.Imaging.Encoder]::Quality, [long]$Qualite)

Get-ChildItem (Join-Path $Source '*.png') | ForEach-Object {
  if ($_.BaseName -eq 'sprites') { Copy-Item $_.FullName $dest; return }   # garde la transparence
  $img = [Drawing.Image]::FromFile($_.FullName)
  $img.Save((Join-Path $dest "$($_.BaseName).jpg"), $codec, $params)
  $img.Dispose()
}

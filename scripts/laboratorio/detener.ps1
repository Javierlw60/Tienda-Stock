# Detiene los contenedores de este laboratorio y conserva los volúmenes.
# No usa --no-backup ni borra datos.
$ErrorActionPreference = 'Stop'
$app = Resolve-Path (Join-Path $PSScriptRoot '..\..\app')
Set-Location $app

Write-Host 'Deteniendo tienda-stock-lab-local. Los datos del volumen se conservan.'
npx supabase stop
exit $LASTEXITCODE

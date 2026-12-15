# Inicia el laboratorio local de Tienda-Stock.
# No borra volúmenes, no restaura datos y no se conecta a Supabase remoto.
$ErrorActionPreference = 'Stop'
$app = Resolve-Path (Join-Path $PSScriptRoot '..\..\app')
Set-Location $app

Write-Host 'Iniciando tienda-stock-lab-local. Los datos existentes se conservan.'
npx supabase start -x vector
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

node (Join-Path $PSScriptRoot 'escribir-entorno.mjs')
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

Write-Host 'Laboratorio iniciado.'
Write-Host 'Aplicación:    http://127.0.0.1:3000'
Write-Host 'API local:     http://127.0.0.1:54741'
Write-Host 'Studio:        http://127.0.0.1:54743'
Write-Host 'Correo local:  http://127.0.0.1:54744'
Write-Host 'Para cargar las tiendas ficticias: scripts\laboratorio\restaurar-datos.ps1'

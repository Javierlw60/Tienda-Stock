# Ejecuta las pruebas del laboratorio. No llama a Supabase remoto.
$ErrorActionPreference = 'Stop'
$app = Resolve-Path (Join-Path $PSScriptRoot '..\..\app')
node (Join-Path $PSScriptRoot 'comprobar-entorno.mjs')
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

Set-Location $app
npx playwright test
exit $LASTEXITCODE

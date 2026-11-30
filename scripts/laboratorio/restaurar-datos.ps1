# Restaura únicamente las dos tiendas ficticias del laboratorio.
# Es una operación explícita: no forma parte del inicio ni de la detención.
$ErrorActionPreference = 'Stop'
node (Join-Path $PSScriptRoot 'seed.mjs')
exit $LASTEXITCODE

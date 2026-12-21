# Muestra el estado del laboratorio sin imprimir claves.
$ErrorActionPreference = 'Stop'
Write-Host 'Contenedores de tienda-stock-lab-local:'
docker ps -a --filter 'name=tienda-stock-lab-local' --format 'table {{.Names}}\t{{.Status}}\t{{.Ports}}'

Write-Host ''
Write-Host 'Puertos de este laboratorio:'
$puertos = 54740, 54741, 54742, 54743, 54744, 54747
$escucha = Get-NetTCPConnection -State Listen -ErrorAction SilentlyContinue |
  Where-Object { $puertos -contains $_.LocalPort }
if ($escucha) {
  $escucha | Select-Object LocalAddress, LocalPort | Sort-Object LocalPort -Unique | Format-Table | Out-String | Write-Host
} else {
  Write-Host 'Ningún puerto del laboratorio está escuchando.'
}

Write-Host ''
. (Join-Path $PSScriptRoot 'asistente-identidad.ps1')
$identidadAsistente = Obtener-AsistenteDeEsteWorktree
if ($identidadAsistente.Confirmado -and $identidadAsistente.Escucha) {
  try {
    $asistente = Invoke-WebRequest -Uri 'http://127.0.0.1:18768/estado' -UseBasicParsing -TimeoutSec 3
    Write-Host "Asistente: $($asistente.Content)"
  } catch {
    Write-Host 'Asistente de este worktree sin respuesta en 127.0.0.1:18768.'
  }
} else {
  Write-Host 'Asistente de este worktree no confirmado en 127.0.0.1:18768.'
}

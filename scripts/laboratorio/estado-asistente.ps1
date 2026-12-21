# Informa el asistente de este worktree. No imprime secretos ni toca otros procesos.
$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'asistente-identidad.ps1')
$identidad = Obtener-AsistenteDeEsteWorktree
if (-not $identidad.Confirmado -or -not $identidad.Escucha) {
  Write-Output 'Asistente de este worktree no confirmado en 127.0.0.1:18768.'
  exit 1
}
try {
  $estado = Invoke-WebRequest -Uri "http://127.0.0.1:$PuertoAsistente/estado" -UseBasicParsing -TimeoutSec 3
  Write-Output "Asistente: $($estado.Content)"
} catch {
  Write-Output 'Asistente apagado en 127.0.0.1:18768.'
  exit 1
}

# Muestra si el asistente local responde. No imprime secretos.
$ErrorActionPreference = 'Stop'
$puerto = 18768
try {
  $estado = Invoke-WebRequest -Uri "http://127.0.0.1:$puerto/estado" -UseBasicParsing -TimeoutSec 3
  Write-Output "Asistente: $($estado.Content)"
} catch {
  Write-Output "Asistente apagado en 127.0.0.1:$puerto."
  exit 1
}

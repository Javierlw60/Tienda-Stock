# Detiene solo el asistente confirmado de este worktree.
$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'asistente-identidad.ps1')
$identidad = Obtener-AsistenteDeEsteWorktree
if (-not $identidad.Confirmado -or -not $identidad.Proceso) {
  if ($identidad.Motivo -eq 'identidad no confirmada') {
    $hayPuerto = Get-NetTCPConnection -LocalPort $PuertoAsistente -State Listen -ErrorAction SilentlyContinue
    if ($hayPuerto) {
      Write-Output 'Hay un proceso en el puerto del asistente, pero su identidad no quedó confirmada. No se detiene.'
      exit 1
    }
  } else {
    Write-Output 'La identidad del asistente no quedó confirmada. No se detiene ningún proceso.'
    exit 1
  }
  Write-Output 'El asistente de este worktree no estaba en marcha.'
  exit 0
}
$pidProceso = [int]$identidad.Proceso.ProcessId
Stop-Process -Id $pidProceso -Force -ErrorAction SilentlyContinue
Write-Output "Asistente detenido (pid $pidProceso)."
Start-Sleep -Milliseconds 400
$resto = Obtener-AsistenteDeEsteWorktree
if ($resto.Confirmado -and -not $resto.Escucha -and $resto.Proceso) {
  $pidResto = [int]$resto.Proceso.ProcessId
  Stop-Process -Id $pidResto -Force -ErrorAction SilentlyContinue
  Write-Output "Lanzador del asistente detenido (pid $pidResto)."
}

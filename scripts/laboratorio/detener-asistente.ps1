# Detiene solo el asistente de este repositorio.
$ErrorActionPreference = 'Stop'
$procesos = Get-CimInstance Win32_Process -Filter "Name = 'python.exe'" |
  Where-Object { $_.CommandLine -and $_.CommandLine -like '*asistente\trabajador\servidor.py*' -and $_.CommandLine -like '*Tienda-Stock*' }
if (-not $procesos) {
  Write-Output 'El asistente no estaba en marcha.'
  exit 0
}
foreach ($proceso in $procesos) {
  Stop-Process -Id $proceso.ProcessId -Force -ErrorAction SilentlyContinue
  Write-Output "Asistente detenido (pid $($proceso.ProcessId))."
}

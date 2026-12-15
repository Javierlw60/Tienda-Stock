# Detiene solo el procesador de Forma de este repositorio.
$ErrorActionPreference = 'Stop'
$repo = (Resolve-Path (Join-Path $PSScriptRoot '..\..')).Path
$procesos = Get-CimInstance Win32_Process -Filter "Name = 'python.exe'" |
  Where-Object { $_.CommandLine -and $_.CommandLine -like '*forma\trabajador\servidor.py*' -and $_.CommandLine -like '*Tienda-Stock*' }
if (-not $procesos) {
  Write-Output 'El procesador de Forma no estaba en marcha.'
  exit 0
}
foreach ($proceso in $procesos) {
  Stop-Process -Id $proceso.ProcessId -Force -ErrorAction SilentlyContinue
  Write-Output "Procesador de Forma detenido (pid $($proceso.ProcessId))."
}

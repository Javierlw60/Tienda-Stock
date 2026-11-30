# Muestra el estado del laboratorio sin imprimir claves.
$ErrorActionPreference = 'Stop'
Write-Host 'Contenedores de tienda-stock-lab-local:'
docker ps -a --filter 'name=tienda-stock-lab-local' --format 'table {{.Names}}\t{{.Status}}\t{{.Ports}}'

Write-Host ''
Write-Host 'Puertos de este laboratorio:'
$puertos = 55440, 55441, 55442, 55443, 55444, 55447
$escucha = Get-NetTCPConnection -State Listen -ErrorAction SilentlyContinue |
  Where-Object { $puertos -contains $_.LocalPort }
if ($escucha) {
  $escucha | Select-Object LocalAddress, LocalPort | Sort-Object LocalPort -Unique | Format-Table | Out-String | Write-Host
} else {
  Write-Host 'Ningún puerto del laboratorio está escuchando.'
}

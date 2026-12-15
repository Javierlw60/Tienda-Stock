# Arranca el procesador local de Forma. No muestra el secreto ni publica puertos.
$ErrorActionPreference = 'Stop'
$repo = Resolve-Path (Join-Path $PSScriptRoot '..\..')
$envFile = Join-Path $repo 'app\.env.lab'
$python = 'C:\Users\serme\Documents\Codex\2026-12-13\necesito-que-utilices-tu-navegador-en\work\env\Scripts\python.exe'
$raiz = 'D:\Proyectos_respaldos\Tienda-Stock\Forma_2A10-7_2026-12-14_19-19-13\work'
$extra = 'C:\Users\serme\Documents\Codex\2026-12-13\necesito-que-utilices-tu-navegador-en\work'
$puerto = 18766
$servidor = Join-Path $repo 'forma\trabajador\servidor.py'

if (-not (Test-Path $python)) { Write-Error 'No está el entorno Python ya preparado para Forma.' }
if (-not (Test-Path (Join-Path $raiz 'seg105\model.safetensors'))) { Write-Error 'No están los pesos de Forma en el respaldo.' }

$mapa = @{}
if (Test-Path $envFile) {
  foreach ($linea in Get-Content -LiteralPath $envFile) {
    if ($linea -match '^([^=]+)=(.*)$') { $mapa[$Matches[1]] = $Matches[2] }
  }
}
if (-not $mapa['FORMA_SECRETO']) {
  $bytes = New-Object byte[] 32
  [System.Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($bytes)
  $mapa['FORMA_SECRETO'] = -join ($bytes | ForEach-Object { $_.ToString('x2') })
  Add-Content -LiteralPath $envFile -Value ("FORMA_SECRETO=" + $mapa['FORMA_SECRETO'])
}
foreach ($par in @(
  @{ Nombre = 'FORMA_EXPERIMENTAL'; Valor = '1' },
  @{ Nombre = 'FORMA_COMERCIOS'; Valor = 'a69e055d-8d6d-4a2d-8b0e-bbff6ea98305' },
  @{ Nombre = 'FORMA_PUERTO'; Valor = "$puerto" }
)) {
  if (-not $mapa[$par.Nombre]) {
    Add-Content -LiteralPath $envFile -Value ($par.Nombre + '=' + $par.Valor)
    $mapa[$par.Nombre] = $par.Valor
  }
}

try {
  $estado = Invoke-WebRequest -Uri "http://127.0.0.1:$puerto/estado" -UseBasicParsing -TimeoutSec 2
  if ($estado.StatusCode -eq 200) {
    Write-Output "El procesador de Forma ya responde en 127.0.0.1:$puerto."
    exit 0
  }
} catch {
  # Sigue apagado.
}

$salida = Join-Path $repo 'forma\trabajador\salida.log'
$errorLog = Join-Path $repo 'forma\trabajador\error.log'
$env:FORMA_PUERTO = "$puerto"
$env:FORMA_SECRETO = $mapa['FORMA_SECRETO']
$env:FORMA_RAIZ = $raiz
$env:FORMA_EXTRA = $extra
$env:HF_HUB_OFFLINE = '1'
$env:TRANSFORMERS_OFFLINE = '1'
Start-Process -FilePath $python -ArgumentList "`"$servidor`"" -WorkingDirectory (Join-Path $repo 'forma\trabajador') -WindowStyle Hidden -RedirectStandardOutput $salida -RedirectStandardError $errorLog | Out-Null
Remove-Item Env:FORMA_SECRETO -ErrorAction SilentlyContinue

$limite = (Get-Date).AddMinutes(3)
do {
  Start-Sleep -Seconds 2
  if (Test-Path $salida) {
    $texto = Get-Content -LiteralPath $salida -Raw -ErrorAction SilentlyContinue
    if ($texto -match 'forma-listo') {
      Write-Output "Procesador de Forma listo en 127.0.0.1:$puerto."
      exit 0
    }
  }
} while ((Get-Date) -lt $limite)

Write-Error 'El procesador de Forma no quedó listo. Revisá forma\trabajador\error.log.'

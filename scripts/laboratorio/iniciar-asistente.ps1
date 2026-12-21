# Arranca el asistente experimental. No muestra el secreto ni publica puertos.
param([int]$DemoraMs = 0)
$ErrorActionPreference = 'Stop'
$repo = Resolve-Path (Join-Path $PSScriptRoot '..\..')
$envFile = Join-Path $repo 'app\.env.lab'
$python = 'C:\Users\serme\Documents\Codex\2026-12-13\necesito-que-utilices-tu-navegador-en\work\env\Scripts\python.exe'
$pesos = 'C:\Users\serme\Documents\Codex\2026-12-13\necesito-que-utilices-tu-navegador-en\work\marqo\open_clip_model.safetensors'
$libs = 'C:\Users\serme\Documents\Codex\2026-12-13\necesito-que-utilices-tu-navegador-en\work\marqo-libs'
$puerto = 18768
$servidor = Join-Path $repo 'asistente\trabajador\servidor.py'
$recursos = Join-Path $repo 'asistente\recursos'

if (-not (Test-Path $python)) { Write-Error 'No está el entorno Python ya preparado.' }
if (-not (Test-Path $pesos)) { Write-Error 'No están los pesos locales del asistente.' }
if (-not (Test-Path (Join-Path $recursos 'catalogo-1.0.0.json'))) { Write-Error 'Falta el catálogo 1.0.0 del asistente.' }

$mapa = @{}
if (Test-Path $envFile) {
  foreach ($linea in Get-Content -LiteralPath $envFile) {
    if ($linea -match '^([^=]+)=(.*)$') { $mapa[$Matches[1]] = $Matches[2] }
  }
}
if (-not $mapa['ASISTENTE_SECRETO']) {
  $bytes = New-Object byte[] 32
  [System.Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($bytes)
  $mapa['ASISTENTE_SECRETO'] = -join ($bytes | ForEach-Object { $_.ToString('x2') })
  Add-Content -LiteralPath $envFile -Value ('ASISTENTE_SECRETO=' + $mapa['ASISTENTE_SECRETO'])
}
foreach ($par in @(
  @{ Nombre = 'ASISTENTE_EXPERIMENTAL'; Valor = '1' },
  @{ Nombre = 'ASISTENTE_COMERCIOS'; Valor = 'a69e055d-8d6d-4a2d-8b0e-bbff6ea98305' },
  @{ Nombre = 'ASISTENTE_PUERTO'; Valor = "$puerto" },
  @{ Nombre = 'ASISTENTE_PESOS'; Valor = $pesos },
  @{ Nombre = 'ASISTENTE_LIBS'; Valor = $libs }
)) {
  if (-not $mapa[$par.Nombre]) {
    Add-Content -LiteralPath $envFile -Value ($par.Nombre + '=' + $par.Valor)
    $mapa[$par.Nombre] = $par.Valor
  }
}

. (Join-Path $PSScriptRoot 'asistente-identidad.ps1')
$identidad = Obtener-AsistenteDeEsteWorktree
if ($identidad.Confirmado -and $identidad.Escucha) {
  try {
    $estado = Invoke-WebRequest -Uri "http://127.0.0.1:$puerto/estado" -UseBasicParsing -TimeoutSec 2
    if ($estado.Content -match '"estado": "disponible"') {
      Write-Output "El asistente de este worktree ya está disponible en 127.0.0.1:$puerto."
      exit 0
    }
  } catch {
    # El proceso existe, pero todavía no responde.
  }
  Write-Error 'El asistente de este worktree ya está en marcha, pero no está disponible. No se inicia otro.'
}
$ocupado = Get-NetTCPConnection -LocalPort $puerto -State Listen -ErrorAction SilentlyContinue
if ($ocupado) {
  Write-Error "El puerto $puerto ya lo usa otro proceso. No se inicia ni se detiene."
}

$salida = Join-Path $repo 'asistente\trabajador\salida.log'
$errorLog = Join-Path $repo 'asistente\trabajador\error.log'
$env:ASISTENTE_PUERTO = "$puerto"
$env:ASISTENTE_SECRETO = $mapa['ASISTENTE_SECRETO']
$env:ASISTENTE_RAIZ = $recursos
$env:ASISTENTE_PESOS = $mapa['ASISTENTE_PESOS']
$env:ASISTENTE_LIBS = $mapa['ASISTENTE_LIBS']
$env:HF_HUB_OFFLINE = '1'
$env:TRANSFORMERS_OFFLINE = '1'
if ($DemoraMs -gt 0) { $env:ASISTENTE_DEMORA_MS = "$DemoraMs" } else { Remove-Item Env:ASISTENTE_DEMORA_MS -ErrorAction SilentlyContinue }
Start-Process -FilePath $python -ArgumentList "`"$servidor`"" -WorkingDirectory (Join-Path $repo 'asistente\trabajador') -WindowStyle Hidden -RedirectStandardOutput $salida -RedirectStandardError $errorLog | Out-Null
Remove-Item Env:ASISTENTE_SECRETO -ErrorAction SilentlyContinue

$limite = (Get-Date).AddMinutes(3)
do {
  Start-Sleep -Seconds 2
  if (Test-Path $salida) {
    $texto = Get-Content -LiteralPath $salida -Raw -ErrorAction SilentlyContinue
    if ($texto -match 'asistente-listo') {
      try {
        $estado = Invoke-WebRequest -Uri "http://127.0.0.1:$puerto/estado" -UseBasicParsing -TimeoutSec 2
        if ($estado.Content -match '"estado": "disponible"') {
          Write-Output "Asistente disponible en 127.0.0.1:$puerto."
          exit 0
        }
      } catch {
        # El puerto todavía no acepta consultas.
      }
    }
  }
} while ((Get-Date) -lt $limite)

Write-Error 'El asistente no quedó listo. Revisá asistente\trabajador\error.log.'

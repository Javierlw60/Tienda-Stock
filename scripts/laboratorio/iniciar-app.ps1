# Arranca Next.js solo con el entorno del laboratorio local.
# Reemplaza el servidor de Tienda-Stock que esté en el puerto 3000.
$ErrorActionPreference = 'Stop'
$repo = Resolve-Path (Join-Path $PSScriptRoot '..\..')
$app = Join-Path $repo 'app'
$envFile = Join-Path $app '.env.lab'

if (-not (Test-Path $envFile)) {
  Write-Error 'Falta app/.env.lab. Ejecutá iniciar.ps1 primero.'
}

$valores = @{}
foreach ($linea in Get-Content $envFile) {
  if (-not $linea -or $linea.StartsWith('#')) { continue }
  $corte = $linea.IndexOf('=')
  if ($corte -lt 1) { continue }
  $valores[$linea.Substring(0, $corte)] = $linea.Substring($corte + 1)
}

$url = $valores['NEXT_PUBLIC_SUPABASE_URL']
if ($url -ne 'http://127.0.0.1:54741') {
  Write-Error 'La URL configurada no es el laboratorio local. Next.js no se inicia.'
}
if (-not $valores['NEXT_PUBLIC_SUPABASE_ANON_KEY'] -or -not $valores['SUPABASE_SERVICE_ROLE_KEY']) {
  Write-Error 'Faltan claves locales. Next.js no se inicia.'
}

$procesos = Get-CimInstance Win32_Process -Filter "Name = 'node.exe'" |
  Where-Object {
    $_.CommandLine -and
    $_.CommandLine -like '*Tienda-Stock*\app*' -and
    $_.CommandLine -like '*next*'
  }
foreach ($proceso in $procesos) {
  Write-Host "Deteniendo el Next.js anterior de Tienda-Stock (pid $($proceso.ProcessId))."
  Stop-Process -Id $proceso.ProcessId -Force -ErrorAction SilentlyContinue
}

$env:NEXT_PUBLIC_SUPABASE_URL = $url
$env:NEXT_PUBLIC_SUPABASE_ANON_KEY = $valores['NEXT_PUBLIC_SUPABASE_ANON_KEY']
$env:SUPABASE_SERVICE_ROLE_KEY = $valores['SUPABASE_SERVICE_ROLE_KEY']
$env:LABORATORIO_VISUAL = 'local'
foreach ($nombre in 'FORMA_EXPERIMENTAL', 'FORMA_COMERCIOS', 'FORMA_SECRETO', 'FORMA_PUERTO', 'ASISTENTE_EXPERIMENTAL', 'ASISTENTE_COMERCIOS', 'ASISTENTE_SECRETO', 'ASISTENTE_PUERTO') {
  if ($valores[$nombre]) { Set-Item -Path "Env:$nombre" -Value $valores[$nombre] }
}

Write-Host 'Next.js usa http://127.0.0.1:54741. Las claves no se muestran.'
Set-Location $app
npx next dev --hostname 127.0.0.1 --port 3000

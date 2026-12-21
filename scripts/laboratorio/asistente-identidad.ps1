# Identifica el asistente de este worktree. No detiene procesos.
$PythonAsistente = 'C:\Users\serme\Documents\Codex\2026-12-13\necesito-que-utilices-tu-navegador-en\work\env\Scripts\python.exe'
$PuertoAsistente = 18768

function Resolver-AsistenteLocal {
  param(
    [Parameter(Mandatory = $true)][string]$Raiz,
    [string]$PythonEsperado = $PythonAsistente,
    [int]$Puerto = $PuertoAsistente,
    [object[]]$Procesos = @(),
    [object[]]$Escucha = @()
  )
  $servidor = [System.IO.Path]::GetFullPath((Join-Path $Raiz 'asistente\trabajador\servidor.py'))
  $aceptados = New-Object System.Collections.Generic.List[string]
  $aceptados.Add([System.IO.Path]::GetFullPath($PythonEsperado)) | Out-Null
  $cfg = Join-Path (Split-Path (Split-Path $PythonEsperado -Parent) -Parent) 'pyvenv.cfg'
  if (Test-Path $cfg) {
    foreach ($lineaCfg in Get-Content -LiteralPath $cfg) {
      if ($lineaCfg -match '^executable\s*=\s*(.+)$') { $aceptados.Add([System.IO.Path]::GetFullPath($Matches[1].Trim())) | Out-Null }
    }
  }
  $marca = [Regex]::Escape($servidor) + '("|'')?(\s|$)'
  $confirmados = @()
  foreach ($proceso in @($Procesos)) {
    if (-not $proceso -or -not $proceso.CommandLine -or -not $proceso.ExecutablePath -or -not $proceso.ProcessId) { continue }
    $ejecutable = [System.IO.Path]::GetFullPath([string]$proceso.ExecutablePath)
    $conocido = $false
    foreach ($aceptado in $aceptados) {
      if ($ejecutable.Equals($aceptado, [StringComparison]::OrdinalIgnoreCase)) { $conocido = $true }
    }
    if (-not $conocido) { continue }
    if ([string]$proceso.CommandLine -notmatch $marca) { continue }
    $confirmados += $proceso
  }
  $duenos = @($Escucha | Where-Object { $_ -and [int]$_.LocalPort -eq $Puerto -and [string]$_.State -eq 'Listen' })
  $duenosUnicos = @($duenos | Select-Object -ExpandProperty OwningProcess -Unique)
  if ($duenosUnicos.Count -gt 1) {
    return @{ Confirmado = $false; Motivo = 'el puerto pertenece a otro proceso'; Proceso = $null; Escucha = $false }
  }
  if ($duenosUnicos.Count -eq 1) {
    $propietarios = @($confirmados | Where-Object { [int]$_.ProcessId -eq [int]$duenosUnicos[0] })
    if ($propietarios.Count -ne 1) {
      return @{ Confirmado = $false; Motivo = 'el puerto pertenece a otro proceso'; Proceso = $null; Escucha = $false }
    }
    return @{ Confirmado = $true; Motivo = 'confirmado'; Proceso = $propietarios[0]; Escucha = $true }
  }
  if ($confirmados.Count -ne 1) {
    return @{ Confirmado = $false; Motivo = 'identidad no confirmada'; Proceso = $null; Escucha = $false }
  }
  return @{ Confirmado = $true; Motivo = 'proceso sin puerto'; Proceso = $confirmados[0]; Escucha = $false }
}

function Obtener-AsistenteDeEsteWorktree {
  $raiz = (Resolve-Path (Join-Path $PSScriptRoot '..\..')).Path
  $procesos = @(Get-CimInstance Win32_Process -Filter "Name = 'python.exe'" | Where-Object { $_.CommandLine })
  $escucha = @(Get-NetTCPConnection -LocalPort $PuertoAsistente -State Listen -ErrorAction SilentlyContinue)
  return Resolver-AsistenteLocal -Raiz $raiz -Procesos $procesos -Escucha $escucha
}

# Comprueba la identificación del asistente con procesos ficticios. No detiene nada.
$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'asistente-identidad.ps1')
$raiz = 'D:\Proyectos\Tienda-Stock-wt-02a6'
$otro = 'D:\Proyectos\Tienda-Stock'
$python = $PythonAsistente
$servidor = Join-Path $raiz 'asistente\trabajador\servidor.py'
$ajeno = Join-Path $otro 'asistente\trabajador\servidor.py'

function proceso([int]$id, [string]$exe, [string]$linea) {
  return [pscustomobject]@{ ProcessId = $id; ExecutablePath = $exe; CommandLine = $linea }
}
function puerto([int]$id) {
  return [pscustomobject]@{ LocalPort = 18768; State = 'Listen'; OwningProcess = $id }
}

$propio = proceso 10 $python ("`"$python`" `"$servidor`"")
$casos = @(
  @{ Nombre = 'propio y puerto'; Esperado = $true; Procesos = @($propio); Escucha = @(puerto 10) },
  @{ Nombre = 'otro worktree'; Esperado = $false; Procesos = @(proceso 11 $python ("`"$python`" `"$ajeno`"")); Escucha = @(puerto 11) },
  @{ Nombre = 'ejecutable distinto'; Esperado = $false; Procesos = @(proceso 12 'C:\otro\python.exe' ('"C:\otro\python.exe" "' + $servidor + '"')); Escucha = @(puerto 12) },
  @{ Nombre = 'interprete del entorno'; Esperado = $true; Procesos = @(proceso 14 'C:\Users\serme\AppData\Local\Programs\Python\Python312\python.exe' ('"C:\Users\serme\AppData\Local\Programs\Python\Python312\python.exe" "' + $servidor + '"')); Escucha = @(puerto 14) },
  @{ Nombre = 'puerto ajeno'; Esperado = $false; Procesos = @($propio); Escucha = @(puerto 99) },
  @{ Nombre = 'lanzador y proceso del puerto'; Esperado = $true; Procesos = @($propio, (proceso 13 $python ("`"$python`" `"$servidor`""))); Escucha = @(puerto 10) },
  @{ Nombre = 'dos sin puerto'; Esperado = $false; Procesos = @($propio, (proceso 13 $python ("`"$python`" `"$servidor`""))); Escucha = @() },
  @{ Nombre = 'sin puerto'; Esperado = $true; Procesos = @($propio); Escucha = @() }
)

$fallos = 0
foreach ($caso in $casos) {
  $resultado = Resolver-AsistenteLocal -Raiz $raiz -Procesos $caso.Procesos -Escucha $caso.Escucha
  if ([bool]$resultado.Confirmado -ne [bool]$caso.Esperado) {
    Write-Output ("FALLO {0}: confirmado={1}" -f $caso.Nombre, $resultado.Confirmado)
    $fallos += 1
  } else {
    Write-Output ("ok {0}" -f $caso.Nombre)
  }
}
if ($fallos -gt 0) { exit 1 }
Write-Output 'Identidad del asistente comprobada.'

# Levanta los procesos de PM2 (pg2-backend y pg2-frontend) al iniciar el servidor.
# Lo ejecuta la tarea programada "PG2 Backend PM2". Deja registro en logs\inicio-pm2.log.
# Si los procesos ya están en linea no hace nada; si no logra levantarlos sale con
# código 1 para que el Programador de tareas lo reintente.

$ErrorActionPreference = 'Continue'

$env:PM2_HOME = 'C:\Users\crosvy.zabala\.pm2'
$env:Path = 'C:\Program Files\nodejs\;C:\Users\crosvy.zabala\AppData\Roaming\npm;' + $env:Path
$pm2 = 'C:\Users\crosvy.zabala\AppData\Roaming\npm\pm2.cmd'
$procesos = @('pg2-backend', 'pg2-frontend')

$carpetaLog = Join-Path $PSScriptRoot '..\logs'
New-Item -ItemType Directory -Force -Path $carpetaLog | Out-Null
$log = Join-Path $carpetaLog 'inicio-pm2.log'

function Escribir-Log([string]$texto) {
    "$(Get-Date -Format 'yyyy-MM-dd HH:mm:ss')  $texto" | Out-File -FilePath $log -Append -Encoding utf8
}

function Obtener-EnLinea {
    # pm2 jlist trae claves duplicadas que ConvertFrom-Json (PowerShell 5.1) no acepta;
    # se interpreta con node.
    try {
        $codigo = "let d='';process.stdin.on('data',c=>d+=c).on('end',()=>{try{const i=d.indexOf('[');JSON.parse(d.slice(i)).filter(p=>p.pm2_env&&p.pm2_env.status==='online').forEach(p=>console.log(p.name))}catch(e){}})"
        $nombres = & $pm2 jlist 2>$null | & 'C:\Program Files\nodejs\node.exe' -e $codigo
        return @($nombres | Where-Object { $_ })
    } catch {
        return @()
    }
}

Escribir-Log "Inicio (usuario: $env:USERNAME)"

# Espera breve para que la red y MySQL terminen de arrancar después del reinicio.
Start-Sleep -Seconds 20

for ($intento = 1; $intento -le 5; $intento++) {
    $enLinea = Obtener-EnLinea
    $faltan = @($procesos | Where-Object { $enLinea -notcontains $_ })

    if ($faltan.Count -eq 0) {
        Escribir-Log "OK: $($procesos -join ', ') en linea"
        exit 0
    }

    Escribir-Log "Intento ${intento}: faltan $($faltan -join ', '); ejecutando pm2 resurrect"
    & $pm2 resurrect 2>&1 | Out-File -FilePath $log -Append -Encoding utf8
    Start-Sleep -Seconds 15
}

$enLinea = Obtener-EnLinea
$faltan = @($procesos | Where-Object { $enLinea -notcontains $_ })
if ($faltan.Count -eq 0) {
    Escribir-Log "OK: $($procesos -join ', ') en linea"
    exit 0
}

Escribir-Log "ERROR: no se pudieron levantar $($faltan -join ', ')"
exit 1

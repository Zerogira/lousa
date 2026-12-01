# Ajudante do run.bat. So texto ASCII, de proposito (o PowerShell 5 le arquivos
# sem BOM como ANSI).
#
#   run-helper.ps1 porta -Inicio 3737 -Tentativas 20
#       imprime a primeira porta livre a partir de -Inicio (sai com 1 se nao achar)
#   run-helper.ps1 hash
#       imprime um hash de yarn.lock e dos package.json do projeto; o run.bat
#       compara com o da ultima instalacao para saber se ha dependencia nova

param(
    [Parameter(Mandatory = $true, Position = 0)]
    [ValidateSet('porta', 'hash')]
    [string]$Comando,
    [int]$Inicio = 3737,
    [int]$Tentativas = 20
)

$ErrorActionPreference = 'Stop'

if ($Comando -eq 'porta') {
    # Portas que ja tem alguem escutando (IPv4 e IPv6, de qualquer programa)
    $emUso = New-Object 'System.Collections.Generic.HashSet[int]'
    $props = [System.Net.NetworkInformation.IPGlobalProperties]::GetIPGlobalProperties()
    foreach ($ponto in $props.GetActiveTcpListeners()) {
        [void]$emUso.Add($ponto.Port)
    }

    for ($porta = $Inicio; $porta -lt ($Inicio + $Tentativas); $porta++) {
        if ($porta -gt 65535) { break }
        if ($emUso.Contains($porta)) { continue }

        # Confirma abrindo a porta de verdade: pega tambem as portas que o
        # Windows reserva e nao aparecem como "em uso".
        try {
            $teste = New-Object System.Net.Sockets.TcpListener([System.Net.IPAddress]::Loopback, $porta)
            $teste.Start()
            $teste.Stop()
            Write-Output $porta
            exit 0
        }
        catch {
            continue
        }
    }
    exit 1
}

if ($Comando -eq 'hash') {
    $raiz = (Resolve-Path (Join-Path $PSScriptRoot '..\..')).Path
    $arquivos = New-Object System.Collections.Generic.List[string]
    $arquivos.Add('yarn.lock')
    $arquivos.Add('package.json')
    $arquivos.Add('excalidraw-app\package.json')
    foreach ($pasta in @('packages', 'examples')) {
        $caminho = Join-Path $raiz $pasta
        if (Test-Path $caminho) {
            foreach ($d in Get-ChildItem -Path $caminho -Directory) {
                $arquivos.Add((Join-Path $pasta (Join-Path $d.Name 'package.json')))
            }
        }
    }

    $partes = @()
    foreach ($relativo in ($arquivos | Sort-Object)) {
        $completo = Join-Path $raiz $relativo
        if (Test-Path $completo) {
            $partes += (Get-FileHash -Path $completo -Algorithm SHA256).Hash
        }
    }

    $sha = [System.Security.Cryptography.SHA256]::Create()
    $bytes = [System.Text.Encoding]::UTF8.GetBytes(($partes -join ''))
    Write-Output (([BitConverter]::ToString($sha.ComputeHash($bytes))) -replace '-', '')
    exit 0
}

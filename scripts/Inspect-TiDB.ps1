#Requires -Version 5.1
[CmdletBinding()]
param([Parameter(Mandatory)][ValidatePattern('^[A-Za-z0-9]+\.root$')][string]$UsuarioAdmin)
$ErrorActionPreference = 'Stop'
Push-Location (Split-Path -Parent $PSScriptRoot)
$encoding = $OutputEncoding
$settings = $null
$password = $null
try {
    $password = Read-Host 'Senha administrativa existente para leitura de metadados TiDB' -AsSecureString
    $settings = @{user=$UsuarioAdmin; password=[Net.NetworkCredential]::new('', $password).Password}
    $OutputEncoding = [Text.UTF8Encoding]::new($false)
    $settings | ConvertTo-Json -Compress | node --import tsx scripts/inspect-tidb.ts
    exit $LASTEXITCODE
} finally {
    if ($settings) { $settings.Clear() }
    if ($password) { $password.Dispose() }
    $OutputEncoding = $encoding
    Pop-Location
}

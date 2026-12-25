#Requires -Version 5.1
[CmdletBinding()]
param()
$ErrorActionPreference = 'Stop'
Push-Location (Split-Path -Parent $PSScriptRoot)
try {
    & "$PSScriptRoot/Initialize-Local.ps1"
    docker compose up --build --detach --wait --wait-timeout 150
    if ($LASTEXITCODE -ne 0) { throw 'A pilha TaskManager nao iniciou.' }
    npm run seed
    if ($LASTEXITCODE -ne 0) { throw 'Seed local nao confirmado.' }
    Write-Host 'TaskManager disponivel em http://localhost:5176'
} finally { Pop-Location }

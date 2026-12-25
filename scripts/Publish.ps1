#Requires -Version 5.1
[CmdletBinding()]
param(
    [ValidateSet('Plano','PublicarRender','VerificarRender','InspecionarFrontend')][string]$Etapa='Plano',
    [ValidatePattern('^[a-f0-9]{40}$')][string]$Commit,
    [string]$OrigemWeb,
    [string]$WorkspaceRender,
    [string]$UsuarioApi,
    [switch]$ConfirmarBancoHomologado,
    [switch]$ConfirmarOrigemWeb,
    [switch]$ConfirmarProducao
)
$ErrorActionPreference = 'Stop'
$project = Split-Path -Parent $PSScriptRoot
$starter = Join-Path (Split-Path -Parent $project) '00-fullstack-starter'
$settings = @{ ProjectRoot=$project; Etapa=$Etapa }
if ($Commit) { $settings.Commit = $Commit }
if ($OrigemWeb) { $settings.OrigemWeb = $OrigemWeb }
foreach ($option in @('WorkspaceRender','UsuarioApi','ConfirmarBancoHomologado','ConfirmarOrigemWeb','ConfirmarProducao')) {
    if ($PSBoundParameters.ContainsKey($option)) { $settings[$option] = $PSBoundParameters[$option] }
}
& (Join-Path $starter 'scripts/Invoke-PortfolioPublication.ps1') @settings

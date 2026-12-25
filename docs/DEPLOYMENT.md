# Publicação do TaskManager

O manifesto `publication.json` contém o repositório autorizado, o schema `taskmanager`, o destino TiDB e a matriz de referência para a conta restrita da API. Confirme a matriz em homologação antes de conceder permissões, especialmente os caminhos `FOR UPDATE` e a limpeza em cascata de sessões.

## Ordem

1. Execute `scripts/Publish.ps1 -Etapa Plano` para listar migrations, permissões, portas e dependências, sem chamadas remotas. Antes de publicar, confirme o repositório, a branch e o SHA aprovado.
2. Confirme o projeto na Vercel Hobby, Node.js 24 e a associação do domínio. A reserva do domínio deve preceder o CORS.
3. Inspecione `taskmanager` com `scripts/Inspect-TiDB.ps1 -UsuarioAdmin <conta-administrativa>`. O script usa a CA e a identidade TLS existentes e mostra o inventário administrativo. Código 2 indica divergência ou objetos presentes. Em estado parcial, compare as definições já aplicadas com as migrations antes de continuar. O TiDB pode confirmar DDL implicitamente.
4. Gere o cofre no PowerShell pessoal com `00-fullstack-starter/scripts/New-PortfolioVault.ps1 -ProjectRoot <caminho-do-taskmanager>`. Separe o migrador, a API e o futuro operador de demonstração. Crie usuários e aplique as migrations 001–004 somente após autorização específica. A conta executada pela aplicação nunca é administrativa.
5. Use os auxiliares `Get-RenderServices`, `Find-RenderRepositoryService` e `New-RenderFreeWebService` do Starter. Localize um vínculo único pelo repositório, valide branch e plano e reutilize o serviço existente. O auxiliar de criação usa o payload corrigido do HelpDesk Pro. A etapa de configuração final da API deve instalar a CA dedicada via arquivo secreto e aplicar a URL atribuída como `APP_ORIGIN`. Use `WEB_ORIGIN` confirmado, `DB_PROFILE=tidb`, cookies Secure, Node 24, deploy automático desligado e health check `/api/health`.
6. Solicite deploy do SHA aprovado. `scripts/Publish.ps1 -Etapa VerificarRender -Commit <sha> -OrigemWeb <origem>` lê o deploy Live existente por API, verifica o SHA, o health check e o CORS; essa etapa não dispara deploy.
7. Gere `vercel.json` a partir do exemplo, apontando `/api` para a URL atribuída pelo Render. Prepare o build com `VITE_SOCKET_ORIGIN` igual à URL pública da API. Execute `scripts/Publish.ps1 -Etapa InspecionarFrontend` antes de qualquer upload. Confirme a SPA, o proxy, os cookies e a conexão WSS após a publicação autorizada.

Os auxiliares cobrem planejamento, descoberta, criação isolada do serviço e verificação. A criação de usuários e o controle remoto de migrations ainda exigem execução controlada pelo operador. Os publicadores Render e Vercel exigem confirmações explícitas e destinos já identificados. O Render Free pode suspender a API em ociosidade. Confirme cotas no painel e mantenha a Vercel Hobby.

## Google

Crie credenciais Web OAuth no Google e autorize a URL exata do callback. Use `http://localhost:3003/api/auth/google/callback` em desenvolvimento e `https://<dominio-vercel>/api/auth/google/callback` em produção quando o rewrite estiver pronto. Defina `GOOGLE_CLIENT_ID` e `GOOGLE_CLIENT_SECRET` somente no backend. A opção aparece no login após configurar ambos. Autorize o vínculo do identificador Google `sub` com uma conta ativa em `TblIdentidadeGoogle` por processo administrativo separado. Não relacione contas por e-mail. Nenhuma credencial real foi configurada nesta missão.

## Demonstração futura

A carga local é exclusiva de desenvolvimento. Para produção, crie usuários e um workspace descartável por sessão de demonstração, com quotas e expiração controladas, depois de aprovação. Use um operador limitado às tabelas de demonstração, registre a origem das linhas e restaure apenas o workspace identificado. Não publique senha administrativa nem transforme a carga local em endpoint público.

## Comandos compartilhados após autorização

No manifesto do projeto, a etapa `PublicarRender` de `scripts/Publish.ps1` exige SHA registrado, workspace, usuário da API, origem Vercel confirmada e confirmações distintas de banco homologado e produção. A etapa relê o serviço existente, evita outro deploy se o SHA já estiver Live e reutiliza a CA dedicada e o cofre DPAPI. Ela não cria contas nem aplica migrations.

O publicador `00-fullstack-starter/scripts/Publish-PortfolioFrontend.ps1` exige projeto existente no escopo Hobby e domínio de produção verificado. Ele confirma a lista de inclusão, prepara o rewrite para a API indicada, usa Node.js 24, solicita autorização no terminal e verifica SPA, CORS e cache após o deploy. Para o TaskManager, passe também `-WebSocket`; o build recebe a origem do Render.

# TaskManager

## Demonstração pública

Abra a [demonstração pública](https://taskmanager-romulobass08.vercel.app/demo). Explore 3 workspaces e 6 projetos, mova e reordene 80 tarefas fictícias e restaure o cenário. A vitrine funciona inteiramente no navegador, sem consumir a API operacional. A [área particular](https://taskmanager-romulobass08.vercel.app/login) exige sessão e não oferece cadastro.


Quadro colaborativo para organizar projetos e acompanhar tarefas por workspace. O servidor verifica o papel e a sessão antes de aceitar operações. A API e a interface têm builds independentes.

![Quadro Kanban no desktop](docs/capturas/quadro-1280.png)

[Captura mobile](docs/capturas/quadro-390.png) · [Visão geral](docs/capturas/dashboard-1280.png)

Na demonstração, use **Conheça o sistema** para abrir o tour e **Experimentar Kanban** para mover tarefas fictícias. A vitrine carrega o quadro e guarda as mudanças da simulação na memória da página. **Restaurar cenário** limpa as movimentações locais.

No quadro operacional, use a alça para arrastar ou pressione Espaço, mova com as setas e pressione Espaço para soltar. Escape cancela. O menu **Mover tarefa** permite mudar o status e reordenar sem arrastar. Movimentações autorizadas são gravadas com a versão da tarefa e sincronizadas via Socket.IO.

O quadro usa dnd-kit (MIT), a Visão geral usa Chart.js e @kurkle/color (MIT), e os ícones usam Lucide (ISC). O build gera os avisos de dependências em `dist/.vite/license.md` do frontend.

## Executar no Windows

Com Node.js 24, Docker Desktop, Docker Compose e OpenSSL disponíveis, instale dependências com `npm ci` e execute:

```powershell
& 'C:\Projetos\Portfolio2027\03-taskmanager\scripts\Start-Local.ps1'
```

Abra [localhost:5176](http://localhost:5176). A API usa a porta 3003 e o MySQL usa 3311 apenas no loopback. Os quatro acessos fictícios ficam em `ACESSOS-TESTE.txt`, ignorado pelo Git. O seed cria dois workspaces, três projetos e 40 tarefas e preserva os registros em reexecuções. Use `docker compose down` dentro deste projeto para encerrar a pilha, preservando o volume.

## Funcionalidades

- Login convencional, renovação, logout, sessões revogáveis e cadastro público bloqueado em produção.
- Workspaces isolados com proprietário, administrador, membro e visualizador. O servidor protege o último proprietário ativo.
- Projetos com responsáveis, descrição, arquivamento, progresso e métricas do workspace.
- Kanban de cinco colunas com drag and drop, seletor de status e movimento de ordem por botão. Tarefas têm prazo, prioridade, responsável, etiquetas, comentários e histórico.
- Busca, filtros e paginação de tarefas. Atualizações confirmadas chegam por Socket.IO e a reconexão recarrega o servidor.
- Google OpenID Connect opcional. Login convencional funciona sem configuração do Google.

## Arquitetura e segurança

React, TypeScript, Vite, Styled Components, Axios e Socket.IO Client. A API usa Express, Zod, JWT, bcrypt e MySQL2 com SQL explícito. O MySQL local usa InnoDB, TLS com identidade verificada e banco `taskmanager`. Os vínculos entre usuário, workspace, projeto e tarefa são definidos nas migrações 001–004.

A sessão de renovação fica em cookie HttpOnly e a API valida sua origem. O JWT expira em dez minutos e cada requisição protegida consulta a sessão vigente. A autorização de colaboração está em `api/database/workspaces.ts`; as rotas e transações em `api/routes/board.ts`; e o Socket.IO em `api/sockets/board.ts`. A ordem é persistida e uma versão otimista devolve HTTP 409 quando outra pessoa alterou a mesma tarefa.

## Verificações

```powershell
npm test
npm run test:integration
npm run build
$env:VITE_SOCKET_ORIGIN = 'https://api.example.invalid'; npm run build:web
$env:PLAYWRIGHT_CHANNEL = 'chrome'; npx playwright test
```

As integrações e o Playwright usam exclusivamente a pilha local. O valor reservado só serve para a checagem de build, nunca para publicação. O workflow de CI prepara MySQL isolado e usa dados fictícios.

## Publicação e limites

O [roteiro](docs/DEPLOYMENT.md) descreve a publicação e a separação entre migrador e API. O OAuth fica desabilitado na operação publicada. A colaboração autenticada usa uma instância Socket.IO sem Redis obrigatório.

## Vitrine local ampliada

O seed local cria três workspaces exclusivos da vitrine, seis projetos, 80 tarefas e 12 colaboradores fictícios com vínculos por workspace. O visitante pertence a esses workspaces como visualizador. A carga é transacional e não é repetida se os três vínculos já estiverem presentes. O Kanban mostra prioridade, identidade do responsável, etiquetas, prazos e progresso por projeto.

O inicializador consolidado está em [Start-PortfolioLocal.ps1](../documentacao/Start-PortfolioLocal.ps1).

# Guia de manutenção do TaskManager

## HTTP, WebSockets e sessões

O cliente inicia a colaboração com um JWT e assina um workspace específico. A integração em `api/sockets/board.ts` verifica a origem, a sessão e o vínculo antes de aceitar a assinatura. Uma alteração confirmada é comunicada como invalidação, sem transportar conteúdo de tarefa. Antes de notificar cada cliente, o servidor verifica novamente sessão e vínculo. A reconexão reinscreve o cliente e recarrega pelo HTTP; se perder eventos, o banco continua sendo a referência.

A API conserva o cookie HttpOnly para renovação e valida a origem nas operações que usam esse cookie. A sessão e os tokens anteriores permitem rotacionar e revogar. O login usa resposta equivalente para credencial inválida ou usuário inativo.

## Concorrência e ordenação

`withWorkspace` bloqueia a linha do workspace antes de autorizar e executar as escritas. Isso impede que a alteração de um membro passe simultaneamente com a sua remoção e preserva um ponto único de serialização para o quadro. O custo é menor paralelismo quando há muita atividade no mesmo workspace. Esse é um trade-off aceitável para a escala do projeto.

Cada alteração na tarefa incrementa `versao`. Uma edição baseada em versão antiga responde HTTP 409. Mover antes de outro cartão abre uma posição na coluna de destino e atualiza a tarefa na mesma transação. O cliente pode arrastar, selecionar status ou usar o botão de subir. As posições não precisam ser consecutivas.

## SQL e índices

`idx_tarefa_coluna` atende leitura ordenada pelo projeto, status e posição. Workspace e projeto estão presentes nas consultas de autorização. As etiquetas da página são consultadas em lote. A lista usa 60 tarefas por página e busca uma adicional para indicar continuação. O deslocamento é um inteiro limitado calculado no servidor; valores de busca e IDs seguem parametrizados, preservando a compatibilidade com TiDB. Os testes de integração verificam isolamento, rollback, concorrência e notificações.

## OAuth 2.0 e OpenID Connect

OAuth organiza a autorização do fluxo e o ID Token de OpenID Connect identifica o usuário. A integração usa `openid-client`, PKCE S256, cookie de curta duração, state, nonce e validação de assinatura, emissor, audiência e validade. O identificador persistente é o `sub`. A API só inicia sessão se esse identificador estiver associado a uma conta ativa, sem usar igualdade de e-mail como vínculo.

## Docker e CI/CD

O Compose usa volume próprio, CA local, health checks e portas distintas. A CI instala pelo lockfile, valida código e builds, sobe o ambiente isolado e executa a integração. A preparação remota exige destino e autorização separados. Uma futura escala horizontal precisaria compartilhar a malha de eventos do Socket.IO e reavaliar o escopo dos bloqueios e dos limites de frequência. Redis não é exigido hoje.

## Exercícios e entrevista

1. Simule duas edições com a mesma versão. Explique por que apenas uma retorna sucesso e como o frontend pode preservar o rascunho.
2. Remova um membro enquanto ele está conectado. Compare a verificação no handshake com a verificação de cada entrega.
3. Explique a diferença entre status e ordem persistida. Proponha um rebalanceamento quando as posições crescerem.
4. Use EXPLAIN na consulta do quadro. Compare o índice por coluna com a busca textual via LOCATE.
5. Troque o state do callback em teste. Explique as diferenças entre state, nonce, PKCE, assinatura e audiência.
6. Introduza uma falha deliberada dentro de withWorkspace em um teste local. Confirme que histórico e estado permanecem consistentes após rollback.

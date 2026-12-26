import { seedFailure } from './seed-access.js'
import { randomBytes } from 'node:crypto'
import bcrypt from 'bcrypt'
import type { Connection, ResultSetHeader, RowDataPacket } from 'mysql2/promise'

const rooms = [
  { name: 'Estúdio Aurora · Demo local', projects: ['Portal de reservas', 'Kit de onboarding'], labels: ['Experiência', 'Pesquisa'] },
  { name: 'Operação Nascente · Demo local', projects: ['Catálogo de fornecedores', 'Expedição regional'], labels: ['Logística', 'Entrega'] },
  { name: 'Equipe Vereda · Demo local', projects: ['Painel de qualidade', 'Central de documentos'], labels: ['Qualidade', 'Documentação'] },
]
const people = ['Lia Amaral', 'Caio Lopes', 'Bela Barros', 'Rui Fontes', 'Ana Vale', 'Davi Prado', 'Iara Reis',
  'Nilo Costa', 'Clara Serra', 'Léo Ramos', 'Eva Luz', 'Breno Lima']
const stages = ['backlog', 'fazer', 'andamento', 'revisao', 'concluido']
const priorities = ['baixa', 'media', 'alta', 'urgente']
const subjects = ['Mapear o fluxo inicial', 'Organizar componentes', 'Validar experiência mobile', 'Ajustar permissões',
  'Revisar acessibilidade', 'Documentar integrações', 'Testar a recuperação de erros',
  'Preparar o roteiro de homologação', 'Revisar as notificações', 'Padronizar a importação',
  'Construir o resumo de eventos', 'Revisar indicadores de qualidade', 'Separar os casos de teste', 'Ajustar filtros']

const projectSubjects: Record<string, string[]> = {
  'Portal de reservas': [
    'Mapear a jornada de reserva', 'Exibir horários disponíveis', 'Validar reserva no celular',
    'Impedir reservas duplicadas', 'Revisar acessibilidade do calendário', 'Configurar lembrete de reserva',
    'Testar cancelamento fora do prazo', 'Homologar confirmação de horário', 'Escrever mensagens de erro',
    'Revisar importação de horários', 'Preparar relatório de ocupação', 'Validar bloqueio de feriados',
    'Testar alteração de horário', 'Filtrar reservas por unidade',
  ],
  'Kit de onboarding': [
    'Mapear a primeira semana da equipe', 'Organizar o checklist de chegada', 'Revisar o guia no celular',
    'Definir responsáveis por cada etapa', 'Revisar acessibilidade do material', 'Publicar o guia de ferramentas',
    'Testar o fluxo de recuperação de acesso', 'Validar o roteiro de boas-vindas', 'Agendar lembrete de integração',
    'Importar a lista de materiais', 'Resumir dúvidas frequentes', 'Revisar o formulário de feedback',
    'Testar a versão para novos gestores', 'Agrupar orientações por equipe',
  ],
  'Catálogo de fornecedores': [
    'Definir campos do cadastro', 'Montar ficha do fornecedor', 'Validar listagem no celular',
    'Definir quem revisa cadastros', 'Revisar acessibilidade da busca', 'Documentar importação de fichas',
    'Tratar cadastros duplicados', 'Homologar dados de contato', 'Avisar sobre documentos vencidos',
    'Padronizar categorias de fornecimento', 'Exibir alterações recentes', 'Verificar fichas incompletas',
    'Testar filtros por região',
  ],
  'Expedição regional': [
    'Mapear etapas da expedição', 'Montar fila de remessas', 'Validar leitura de etiquetas no celular',
    'Definir quem confirma a coleta', 'Revisar acessibilidade da fila', 'Documentar entrega à transportadora',
    'Testar reenvio após falha de coleta', 'Homologar o roteiro regional', 'Avisar sobre atrasos de coleta',
    'Padronizar etiquetas de remessa', 'Resumir remessas do turno', 'Revisar ocorrências de entrega',
    'Testar busca por código de remessa',
  ],
  'Painel de qualidade': [
    'Definir critérios de inspeção', 'Montar resumo de não conformidades', 'Validar leitura dos indicadores no celular',
    'Definir papéis de revisão', 'Revisar contraste dos gráficos', 'Documentar origem dos indicadores',
    'Testar envio sem conexão', 'Homologar o registro de inspeção', 'Avisar sobre ações corretivas vencidas',
    'Padronizar importação das inspeções', 'Resumir ocorrências do mês', 'Revisar taxa de conformidade',
    'Testar filtros por unidade',
  ],
  'Central de documentos': [
    'Mapear o fluxo de aprovação', 'Organizar a biblioteca de modelos', 'Validar consulta de normas no celular',
    'Ajustar acesso aos documentos internos', 'Revisar acessibilidade dos modelos', 'Documentar o fluxo de versionamento',
    'Testar recuperação de uma revisão', 'Homologar o envio para aprovação', 'Revisar avisos de publicação',
    'Padronizar a importação de manuais', 'Resumir revisões recentes', 'Revisar documentos sem responsável',
    'Testar busca por categoria',
  ],
}

function taskDescription(title: string, project: string) {
  return title + ' no projeto ' + project + '. Combine os critérios com o responsável e anexe o resultado à tarefa para revisão.'
}

async function refreshShowcaseTitles(db: Connection, workspace: number, names: string[]) {
  await db.execute('SELECT id FROM TblWorkspace WHERE id=? FOR UPDATE', [workspace])
  for (const name of names) {
    // A descrição original identifica a carga fictícia e a versão protege alterações posteriores.
    const [originalTasks] = await db.execute<RowDataPacket[]>(`
      SELECT t.id,t.titulo FROM TblTarefa t JOIN TblProjeto p ON p.id=t.projetoId
      WHERE p.workspaceId=? AND p.nome=? AND t.versao=1 AND t.descricao=?`,
    [workspace, name, 'Validar esta etapa com a equipe responsável pelo projeto ' + name + '.'])
    for (const task of originalTasks) {
      const index = subjects.indexOf(task.titulo)
      if (index === -1) continue
      const title = projectSubjects[name][index]
      await db.execute('UPDATE TblTarefa SET titulo=?,descricao=? WHERE id=?',
        [title, taskDescription(title, name), task.id])
    }
  }
}

// A conta de demonstração já está bloqueada na transação externa do seed.
export async function seedShowcase(db: Connection, visitor: number) {
  const [existing] = await db.execute<RowDataPacket[]>(
    'SELECT w.id,w.nome FROM TblWorkspace w JOIN TblWorkspaceMembro m ON m.workspaceId=w.id WHERE m.usuarioId=? AND m.papel=?',
    [visitor, 'visualizador'])
  const matched = rooms.filter(room => existing.some(item => item.nome === room.name))
  if (matched.length === rooms.length) {
    for (const room of matched) {
      const workspace = existing.find(item => item.nome === room.name)!
      await refreshShowcaseTitles(db, Number(workspace.id), room.projects)
    }
    return
  }
  if (matched.length) throw seedFailure('SEED_VITRINE_PARCIAL')
  const members = []
  for (const [index, name] of people.entries()) {
    const email = 'colaborador-vitrine-' + (index + 1) + '@taskmanager.example.test'
    await db.execute("INSERT INTO TblUsuario (nome,email,senhaHash,papel) VALUES (?,?,?,'usuario') ON DUPLICATE KEY UPDATE id=id",
      [name, email, await bcrypt.hash(randomBytes(32).toString('hex'), 12)])
    const [[member]] = await db.execute<RowDataPacket[]>('SELECT id,ativo,papel FROM TblUsuario WHERE email=? FOR UPDATE', [email])
    if (!member?.ativo || member.papel !== 'usuario') throw seedFailure('SEED_IDENTIDADE_DIVERGENTE')
    members.push(Number(member.id))
  }
  for (const [roomIndex, room] of rooms.entries()) {
    const team = members.slice(roomIndex * 4, roomIndex * 4 + 4)
    const [workspace] = await db.execute<ResultSetHeader>('INSERT INTO TblWorkspace (nome) VALUES (?)', [room.name])
    await db.execute("INSERT INTO TblWorkspaceMembro VALUES (?,?,'visualizador')", [workspace.insertId, visitor])
    for (const [index, member] of team.entries()) {
      await db.execute('INSERT INTO TblWorkspaceMembro VALUES (?,?,?)', [workspace.insertId, member, index === 0 ? 'proprietario' : 'membro'])
    }
    const labels = []
    for (const label of room.labels) {
      const [created] = await db.execute<ResultSetHeader>('INSERT INTO TblEtiqueta (workspaceId,nome) VALUES (?,?)', [workspace.insertId, label])
      labels.push(created.insertId)
    }
    for (const [projectIndex, name] of room.projects.entries()) {
      const [project] = await db.execute<ResultSetHeader>(
        'INSERT INTO TblProjeto (workspaceId,nome,descricao,responsavelId) VALUES (?,?,?,?)',
        [workspace.insertId, name, 'Projeto fictício para acompanhar a preparação e a entrega desta iniciativa.', team[0]])
      const count = roomIndex === 0 ? 14 : 13
      for (let index = 0; index < count; index++) {
        const owner = team[(index + projectIndex) % team.length]
        const deadline = new Date(Date.now() + (index - 4) * 86_400_000).toISOString().slice(0, 10)
        const title = projectSubjects[name][index]
        const [task] = await db.execute<ResultSetHeader>(
          'INSERT INTO TblTarefa (projetoId,titulo,descricao,responsavelId,prioridade,status,ordem,prazo) VALUES (?,?,?,?,?,?,?,?)',
          [project.insertId, title, taskDescription(title, name),
            owner, priorities[(index + projectIndex) % priorities.length], stages[index % stages.length], index + 1, deadline])
        await db.execute('INSERT INTO TblTarefaEtiqueta VALUES (?,?)', [task.insertId, labels[index % labels.length]])
        if (index % 2 === 0) {
          await db.execute('INSERT INTO TblComentario (tarefaId,autorId,texto) VALUES (?,?,?)',
            [task.insertId, owner, 'Incluí o cenário de homologação e vou registrar o resultado nesta tarefa.'])
        }
        await db.execute('INSERT INTO TblHistoricoTarefa (tarefaId,autorId,acao) VALUES (?,?,?)',
          [task.insertId, owner, 'Criou a tarefa na carga fictícia'])
      }
    }
  }
}

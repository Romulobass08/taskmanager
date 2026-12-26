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

// A conta de demonstração já está bloqueada na transação externa do seed.
export async function seedShowcase(db: Connection, visitor: number) {
  const [existing] = await db.execute<RowDataPacket[]>(
    'SELECT w.nome FROM TblWorkspace w JOIN TblWorkspaceMembro m ON m.workspaceId=w.id WHERE m.usuarioId=? AND m.papel=?',
    [visitor, 'visualizador'])
  const matched = rooms.filter(room => existing.some(item => item.nome === room.name))
  if (matched.length === rooms.length) return
  if (matched.length) throw new Error('Carga demonstrativa parcial. Confira os vínculos antes de prosseguir.')
  const members = []
  for (const [index, name] of people.entries()) {
    const email = 'colaborador-vitrine-' + (index + 1) + '@taskmanager.example.test'
    await db.execute("INSERT INTO TblUsuario (nome,email,senhaHash,papel) VALUES (?,?,?,'usuario') ON DUPLICATE KEY UPDATE id=id",
      [name, email, await bcrypt.hash(randomBytes(32).toString('hex'), 12)])
    const [[member]] = await db.execute<RowDataPacket[]>('SELECT id,ativo,papel FROM TblUsuario WHERE email=? FOR UPDATE', [email])
    if (!member?.ativo || member.papel !== 'usuario') throw new Error('Colaborador fictício inválido.')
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
        const [task] = await db.execute<ResultSetHeader>(
          'INSERT INTO TblTarefa (projetoId,titulo,descricao,responsavelId,prioridade,status,ordem,prazo) VALUES (?,?,?,?,?,?,?,?)',
          [project.insertId, subjects[index], 'Validar esta etapa com a equipe responsável pelo projeto ' + name + '.',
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

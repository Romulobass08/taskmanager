import type { Connection, ResultSetHeader, RowDataPacket } from 'mysql2/promise'

const statuses = ['backlog', 'fazer', 'andamento', 'revisao', 'concluido']
const priorities = ['baixa', 'media', 'alta', 'urgente']
const titles = [
  'Revisar acessibilidade dos formulários', 'Atualizar inventário de componentes',
  'Validar a navegação mobile', 'Escrever roteiro de onboarding',
  'Preparar exemplos de integração', 'Revisar mensagens de erro',
  'Testar notificações do quadro', 'Simplificar etapas da entrega',
]

export async function seedBoard(db: Connection, emails: string[]) {
  // A transação externa já bloqueou as contas do seed na mesma ordem.
  const [existing] = await db.execute<RowDataPacket[]>('SELECT id FROM TblWorkspace WHERE nome=? LIMIT 1',
    ['Oficina Aurora'])
  if (existing.length) return
  const [users] = await db.query<RowDataPacket[]>('SELECT id,email FROM TblUsuario WHERE email IN (?)', [emails])
  const ids = emails.map(email => users.find(user => user.email === email)?.id)
  if (ids.some(value => !value)) throw new Error('Contas fictícias incompletas.')
  const [primary] = await db.execute<ResultSetHeader>('INSERT INTO TblWorkspace (nome) VALUES (?)', ['Oficina Aurora'])
  const [secondary] = await db.execute<ResultSetHeader>('INSERT INTO TblWorkspace (nome) VALUES (?)', ['Laboratório Horizonte'])
  await db.execute("INSERT INTO TblWorkspaceMembro VALUES (?,?,'proprietario'),(?,?,'administrador'),(?,?,'visualizador'),(?,?,'proprietario'),(?,?,'membro')",
    [primary.insertId, ids[0], primary.insertId, ids[1], primary.insertId, ids[2], secondary.insertId, ids[3], secondary.insertId, ids[1]])
  for (const [index, nome] of ['Experiência de cadastro', 'Componentes compartilhados', 'Pesquisa de navegação'].entries()) {
    const workspace = index === 2 ? secondary.insertId : primary.insertId
    const owner = index === 2 ? ids[3] : ids[0]
    const [project] = await db.execute<ResultSetHeader>(
      'INSERT INTO TblProjeto (workspaceId,nome,descricao,responsavelId) VALUES (?,?,?,?)',
      [workspace, nome, 'Projeto fictício para demonstrar colaboração e organização de entregas.', owner])
    const labelName = ['Experiência', 'Qualidade', 'Pesquisa'][index]
    const [label] = await db.execute<ResultSetHeader>('INSERT INTO TblEtiqueta (workspaceId,nome) VALUES (?,?)',
      [workspace, labelName])
    const count = index === 2 ? 12 : 14
    for (let task = 0; task < count; task++) {
      const title = titles[task % titles.length] + (task >= titles.length ? ' · Segunda rodada' : '')
      const deadline = new Date(Date.now() + ((task - 4) * 86_400_000)).toISOString().slice(0, 10)
      const [created] = await db.execute<ResultSetHeader>(`
        INSERT INTO TblTarefa (projetoId,titulo,descricao,responsavelId,prioridade,status,ordem,prazo)
        VALUES (?,?,?,?,?,?,?,?)`, [
        project.insertId, title, 'Tarefa fictícia incluída para validação do quadro e dos filtros.',
        task % 3 ? owner : ids[1], priorities[task % priorities.length], statuses[task % statuses.length], task + 1, deadline,
      ])
      if (task % 2 === 0) {
        await db.execute('INSERT INTO TblTarefaEtiqueta VALUES (?,?)', [created.insertId, label.insertId])
        await db.execute('INSERT INTO TblComentario (tarefaId,autorId,texto) VALUES (?,?,?)',
          [created.insertId, owner, 'Vamos validar esta etapa antes da próxima revisão.'])
      }
      await db.execute('INSERT INTO TblHistoricoTarefa (tarefaId,autorId,acao) VALUES (?,?,?)',
        [created.insertId, owner, 'Criou a tarefa'])
    }
  }
}

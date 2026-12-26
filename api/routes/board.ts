import { demoEmail } from '../demo-account.js'
import { Router, type RequestHandler } from 'express'
import type { Pool, PoolConnection, ResultSetHeader, RowDataPacket } from 'mysql2/promise'
import { z } from 'zod'
import { HttpError, reply } from '../http.js'
import { canManageMember, roles, withWorkspace, type Role } from '../database/workspaces.js'

export const statuses = ['backlog', 'fazer', 'andamento', 'revisao', 'concluido'] as const
const priorities = ['baixa', 'media', 'alta', 'urgente'] as const
const writers = ['proprietario', 'administrador', 'membro'] as const
const managers = ['proprietario', 'administrador'] as const
const id = z.coerce.number().int().min(1).max(4_294_967_295)
const assigned = id.nullable().optional()
const title = z.string().trim().min(1).max(100)
const projectBody = z.strictObject({
  nome: title, descricao: z.string().trim().max(1000).default(''), responsavelId: assigned,
  arquivado: z.boolean().default(false),
})
const taskBody = z.strictObject({
  titulo: z.string().trim().min(1).max(150),
  descricao: z.string().trim().max(2000).default(''),
  responsavelId: assigned,
  prioridade: z.enum(priorities).default('media'),
  prazo: z.iso.date().nullable().optional(),
  etiquetas: z.array(z.string().trim().min(1).max(40)).max(8).default([]),
})
const filters = z.strictObject({
  busca: z.string().trim().max(150).default(''), pagina: z.coerce.number().int().min(1).max(1000).default(1),
  prioridade: z.enum(priorities).optional(), status: z.enum(statuses).optional(),
  responsavelId: id.optional(), ate: z.iso.date().optional(),
})

export function taskPageOffset(page: number) {
  return (filters.shape.pagina.parse(page) - 1) * 60
}

async function getProject(db: PoolConnection, workspaceId: number, projectId: number) {
  const [[project]] = await db.execute<RowDataPacket[]>(
    'SELECT * FROM TblProjeto WHERE workspaceId=? AND id=?', [workspaceId, projectId])
  if (!project) throw new HttpError(404, 'Projeto não encontrado.')
  return project
}

async function getTask(db: PoolConnection, projectId: number, taskId: number) {
  const [[task]] = await db.execute<RowDataPacket[]>(
    'SELECT * FROM TblTarefa WHERE projetoId=? AND id=?', [projectId, taskId])
  if (!task) throw new HttpError(404, 'Tarefa não encontrada.')
  return task
}

async function requireAssignee(db: PoolConnection, workspaceId: number, userId?: number | null) {
  if (!userId) return
  const [[member]] = await db.execute<RowDataPacket[]>(`
    SELECT u.id FROM TblWorkspaceMembro m JOIN TblUsuario u ON u.id=m.usuarioId
    WHERE m.workspaceId=? AND m.usuarioId=? AND u.ativo=TRUE`, [workspaceId, userId])
  if (!member) throw new HttpError(400, 'Selecione um membro ativo do workspace.')
}

async function history(db: PoolConnection, taskId: number, userId: number, action: string) {
  await db.execute('INSERT INTO TblHistoricoTarefa (tarefaId,autorId,acao) VALUES (?,?,?)', [taskId, userId, action])
}

async function saveLabels(db: PoolConnection, workspaceId: number, taskId: number, labels: string[]) {
  await db.execute('DELETE FROM TblTarefaEtiqueta WHERE tarefaId=?', [taskId])
  for (const label of new Set(labels)) {
    await db.execute('INSERT INTO TblEtiqueta (workspaceId,nome) VALUES (?,?) ON DUPLICATE KEY UPDATE id=id',
      [workspaceId, label])
    await db.execute('INSERT INTO TblTarefaEtiqueta SELECT ?,id FROM TblEtiqueta WHERE workspaceId=? AND nome=?',
      [taskId, workspaceId, label])
  }
}

export function boardRouter(pool: Pool, publish: (workspaceId: number) => void) {
  const router = Router()
  router.get('/workspaces', async (_req, res) => {
    const [rows] = await pool.execute<RowDataPacket[]>(`
      SELECT w.id,w.nome,m.papel FROM TblWorkspace w JOIN TblWorkspaceMembro m ON m.workspaceId=w.id
      WHERE m.usuarioId=? ORDER BY w.nome LIMIT 100`, [res.locals.user.id])
    reply(res, 200, 'Workspaces carregados.', rows)
  })
  router.post('/workspaces', async (req, res) => {
    const { nome } = z.strictObject({ nome: title }).parse(req.body)
    const db = await pool.getConnection()
    try {
      await db.beginTransaction()
      const [result] = await db.execute<ResultSetHeader>('INSERT INTO TblWorkspace (nome) VALUES (?)', [nome])
      await db.execute("INSERT INTO TblWorkspaceMembro VALUES (?,?,'proprietario')", [result.insertId, res.locals.user.id])
      await db.commit()
      reply(res, 201, 'Workspace criado.', [{ id: result.insertId, nome }])
    } catch (error) {
      await db.rollback()
      throw error
    } finally { db.release() }
  })
  router.patch('/workspaces/:workspace', scoped(managers, true, async (db, workspace, _user, req) => {
    const { nome } = z.strictObject({ nome: title }).parse(req.body)
    await db.execute('UPDATE TblWorkspace SET nome=? WHERE id=?', [nome, workspace])
    return []
  }))
  router.get('/workspaces/:workspace/membros', scoped(roles, false, async (db, workspace) => {
    const [rows] = await db.execute<RowDataPacket[]>(`
      SELECT u.id,u.nome,m.papel FROM TblWorkspaceMembro m JOIN TblUsuario u ON u.id=m.usuarioId
      WHERE m.workspaceId=? ORDER BY u.nome LIMIT 100`, [workspace])
    return rows
  }))
  router.post('/workspaces/:workspace/membros', scoped(managers, true, async (db, workspace, _user, req, role) => {
    const data = z.strictObject({ email: z.email().max(254), papel: z.enum(roles) }).parse(req.body)
    if (data.email.toLowerCase() === demoEmail) throw new HttpError(403, 'A conta demonstrativa tem workspace exclusivo.')
    const [[member]] = await db.execute<RowDataPacket[]>('SELECT id FROM TblUsuario WHERE email=? AND ativo=TRUE',
      [data.email.toLowerCase()])
    if (!member) throw new HttpError(404, 'Usuário não encontrado.')
    await manageMember(db, workspace, member.id, role, data.papel)
    return []
  }))
  router.delete('/workspaces/:workspace/membros/:member', scoped(managers, true, async (db, workspace, _user, req, role) => {
    await manageMember(db, workspace, id.parse(req.params.member), role)
    return []
  }))
  router.get('/workspaces/:workspace/projetos', scoped(roles, false, async (db, workspace) => {
    const [rows] = await db.execute<RowDataPacket[]>(`
      SELECT p.*, COUNT(t.id) tarefas, SUM(CASE WHEN t.status='concluido' THEN 1 ELSE 0 END) concluidas,
      SUM(CASE WHEN t.status='andamento' THEN 1 ELSE 0 END) emAndamento,
      SUM(CASE WHEN t.prioridade='baixa' THEN 1 ELSE 0 END) baixa,
      SUM(CASE WHEN t.prioridade='media' THEN 1 ELSE 0 END) media,
      SUM(CASE WHEN t.prioridade='alta' THEN 1 ELSE 0 END) alta,
      SUM(CASE WHEN t.prioridade='urgente' THEN 1 ELSE 0 END) urgente,
      SUM(CASE WHEN t.prazo < CURRENT_DATE AND t.status<>'concluido' THEN 1 ELSE 0 END) atrasadas
      FROM TblProjeto p LEFT JOIN TblTarefa t ON t.projetoId=p.id WHERE p.workspaceId=?
      GROUP BY p.id,p.workspaceId,p.nome,p.descricao,p.responsavelId,p.arquivado ORDER BY p.arquivado,p.nome LIMIT 100`,
    [workspace])
    return rows
  }))
  router.get('/workspaces/:workspace/atividade', scoped(roles, false, async (db, workspace) => {
    const [rows] = await db.execute<RowDataPacket[]>(`
      SELECT h.id,h.acao,h.criadoEm,t.titulo,u.nome FROM TblHistoricoTarefa h
      JOIN TblTarefa t ON t.id=h.tarefaId JOIN TblProjeto p ON p.id=t.projetoId
      JOIN TblUsuario u ON u.id=h.autorId WHERE p.workspaceId=? ORDER BY h.id DESC LIMIT 20`, [workspace])
    return rows
  }))
  router.post('/workspaces/:workspace/projetos', scoped(writers, true, async (db, workspace, _user, req) => {
    const data = projectBody.parse(req.body)
    await requireAssignee(db, workspace, data.responsavelId)
    const [result] = await db.execute<ResultSetHeader>(
      'INSERT INTO TblProjeto (workspaceId,nome,descricao,responsavelId) VALUES (?,?,?,?)',
      [workspace, data.nome, data.descricao, data.responsavelId ?? null])
    return [{ id: result.insertId }]
  }))
  router.patch('/workspaces/:workspace/projetos/:project', scoped(managers, true, async (db, workspace, _user, req) => {
    const project = id.parse(req.params.project)
    await getProject(db, workspace, project)
    const data = projectBody.parse(req.body)
    await requireAssignee(db, workspace, data.responsavelId)
    await db.execute('UPDATE TblProjeto SET nome=?,descricao=?,responsavelId=?,arquivado=? WHERE id=?',
      [data.nome, data.descricao, data.responsavelId ?? null, data.arquivado, project])
    return []
  }))

  const tasks = '/workspaces/:workspace/projetos/:project/tarefas'
  router.get(tasks, scoped(roles, false, async (db, workspace, _user, req) => {
    const project = id.parse(req.params.project)
    await getProject(db, workspace, project)
    const query = filters.parse(req.query)
    const offset = taskPageOffset(query.pagina)
    const [rows] = await db.execute<RowDataPacket[]>(`
      SELECT t.id,t.titulo,t.descricao,t.responsavelId,t.prioridade,t.status,t.ordem,t.versao,t.criadaEm,
      DATE_FORMAT(t.prazo,'%Y-%m-%d') prazo,u.nome responsavel,
      (SELECT COUNT(*) FROM TblComentario c WHERE c.tarefaId=t.id) comentarios
      FROM TblTarefa t LEFT JOIN TblUsuario u ON u.id=t.responsavelId
      WHERE t.projetoId=? AND (?='' OR LOCATE(?,t.titulo)>0 OR LOCATE(?,t.descricao)>0)
      AND (? IS NULL OR t.status=?) AND (? IS NULL OR t.prioridade=?)
      AND (? IS NULL OR t.responsavelId=?) AND (? IS NULL OR t.prazo<=?)
      ORDER BY t.status,t.ordem,t.id LIMIT 61 OFFSET ${offset}`, [
      project, query.busca, query.busca, query.busca, query.status ?? null, query.status ?? null,
      query.prioridade ?? null, query.prioridade ?? null, query.responsavelId ?? null, query.responsavelId ?? null,
      query.ate ?? null, query.ate ?? null,
    ])
    const page = rows.slice(0, 60)
    const [labels] = await db.query<RowDataPacket[]>(`
      SELECT te.tarefaId,e.nome FROM TblTarefaEtiqueta te JOIN TblEtiqueta e ON e.id=te.etiquetaId
      WHERE te.tarefaId IN (?) AND e.workspaceId=? ORDER BY e.nome`, [page.map(row => row.id).concat(0), workspace])
    const byTask = new Map<number, string[]>()
    for (const label of labels) {
      const current = byTask.get(label.tarefaId) ?? []
      current.push(label.nome)
      byTask.set(label.tarefaId, current)
    }
    return [{ tarefas: page.map(row => ({ ...row, etiquetas: byTask.get(row.id) ?? [] })), temMais: rows.length > 60 }]
  }))
  router.post(tasks, scoped(writers, true, async (db, workspace, user, req) => {
    const project = id.parse(req.params.project)
    await writableProject(db, workspace, project)
    const data = taskBody.parse(req.body)
    await requireAssignee(db, workspace, data.responsavelId)
    const order = await nextOrder(db, project, 'backlog')
    const [result] = await db.execute<ResultSetHeader>(`
      INSERT INTO TblTarefa (projetoId,titulo,descricao,responsavelId,prioridade,prazo,ordem) VALUES (?,?,?,?,?,?,?)`,
    [project, data.titulo, data.descricao, data.responsavelId ?? null, data.prioridade, data.prazo ?? null, order])
    await saveLabels(db, workspace, result.insertId, data.etiquetas)
    await history(db, result.insertId, user, 'Criou a tarefa')
    return [{ id: result.insertId }]
  }))
  router.patch(tasks + '/:task', scoped(writers, true, async (db, workspace, user, req) => {
    const project = id.parse(req.params.project)
    const task = id.parse(req.params.task)
    await writableProject(db, workspace, project)
    await getTask(db, project, task)
    const data = taskBody.extend({ versao: id }).parse(req.body)
    await requireAssignee(db, workspace, data.responsavelId)
    const [updated] = await db.execute<ResultSetHeader>(`
      UPDATE TblTarefa SET titulo=?,descricao=?,responsavelId=?,prioridade=?,prazo=?,versao=versao+1
      WHERE projetoId=? AND id=? AND versao=?`,
    [data.titulo, data.descricao, data.responsavelId ?? null, data.prioridade, data.prazo ?? null, project, task, data.versao])
    if (!updated.affectedRows) throw conflict()
    await saveLabels(db, workspace, task, data.etiquetas)
    await history(db, task, user, 'Editou a tarefa')
    return []
  }))
  router.patch(tasks + '/:task/ordem', scoped(writers, true, async (db, workspace, user, req) => {
    const project = id.parse(req.params.project)
    const task = id.parse(req.params.task)
    await writableProject(db, workspace, project)
    const current = await getTask(db, project, task)
    const data = z.strictObject({ status: z.enum(statuses), versao: id, antesDe: id.optional() }).parse(req.body)
    if (Number(current.versao) !== data.versao) throw conflict()
    const before = data.antesDe
    let order: number
    if (before !== undefined) {
      if (before === task) throw new HttpError(400, 'Escolha outra tarefa como referência.')
      const target = await getTask(db, project, before)
      if (target.status !== data.status) throw conflict()
      order = Number(target.ordem)
      await db.execute('UPDATE TblTarefa SET ordem=ordem+1 WHERE projetoId=? AND status=? AND ordem>=? AND id<>?',
        [project, data.status, order, task])
    } else {
      order = await nextOrder(db, project, data.status)
    }
    await db.execute('UPDATE TblTarefa SET ordem=?,status=?,versao=versao+1 WHERE projetoId=? AND id=?',
      [order, data.status, project, task])
    await history(db, task, user, 'Moveu a tarefa para ' + data.status)
    return []
  }))
  router.get(tasks + '/:task/comentarios', scoped(roles, false, async (db, workspace, _user, req) => {
    const project = id.parse(req.params.project)
    const task = id.parse(req.params.task)
    await getProject(db, workspace, project)
    await getTask(db, project, task)
    const [comments] = await db.execute<RowDataPacket[]>(`
      SELECT c.id,c.texto,c.criadoEm,u.nome FROM TblComentario c JOIN TblUsuario u ON u.id=c.autorId
      WHERE c.tarefaId=? ORDER BY c.id DESC LIMIT 50`, [task])
    const [activity] = await db.execute<RowDataPacket[]>(`
      SELECT h.id,h.acao,h.criadoEm,u.nome FROM TblHistoricoTarefa h JOIN TblUsuario u ON u.id=h.autorId
      WHERE h.tarefaId=? ORDER BY h.id DESC LIMIT 50`, [task])
    return [{ comentarios: comments, historico: activity }]
  }))
  router.post(tasks + '/:task/comentarios', scoped(writers, true, async (db, workspace, user, req) => {
    const project = id.parse(req.params.project)
    const task = id.parse(req.params.task)
    await writableProject(db, workspace, project)
    await getTask(db, project, task)
    const { texto } = z.strictObject({ texto: z.string().trim().min(1).max(1500) }).parse(req.body)
    await db.execute('INSERT INTO TblComentario (tarefaId,autorId,texto) VALUES (?,?,?)', [task, user, texto])
    await history(db, task, user, 'Comentou na tarefa')
    return []
  }))
  return router

  function scoped(allowed: readonly Role[], changes: boolean, handler: (
    db: PoolConnection, workspace: number, user: number, req: Parameters<RequestHandler>[0], role: Role,
  ) => Promise<unknown[]>): RequestHandler {
    return async (req, res) => {
      const workspace = id.parse(req.params.workspace)
      const user = Number(res.locals.user.id)
      const rows = await withWorkspace(pool, workspace, user, allowed, (db, role) => handler(db, workspace, user, req, role))
      if (changes) publish(workspace)
      reply(res, 200, changes ? 'Alteração salva.' : 'Dados carregados.', rows)
    }
  }
}

function conflict() {
  return new HttpError(409, 'A tarefa mudou. Atualize o quadro antes de tentar novamente.')
}

async function writableProject(db: PoolConnection, workspaceId: number, projectId: number) {
  const project = await getProject(db, workspaceId, projectId)
  if (project.arquivado) throw new HttpError(409, 'O projeto está arquivado.')
}

async function nextOrder(db: PoolConnection, projectId: number, status: string) {
  const [[row]] = await db.execute<RowDataPacket[]>(
    'SELECT COALESCE(MAX(ordem),0)+1 AS nextOrder FROM TblTarefa WHERE projetoId=? AND status=?',
    [projectId, status])
  return Number(row.nextOrder)
}

async function manageMember(db: PoolConnection, workspace: number, member: number, actor: Role, next?: Role) {
  const [[current]] = await db.execute<RowDataPacket[]>(
    'SELECT papel FROM TblWorkspaceMembro WHERE workspaceId=? AND usuarioId=?', [workspace, member])
  if (!canManageMember(actor, current?.papel, next)) throw new HttpError(403, 'Papel fora da sua permissão.')
  if (current?.papel === 'proprietario' && next !== 'proprietario') {
    const [[other]] = await db.execute<RowDataPacket[]>(`
      SELECT m.usuarioId FROM TblWorkspaceMembro m JOIN TblUsuario u ON u.id=m.usuarioId
      WHERE m.workspaceId=? AND m.papel='proprietario' AND m.usuarioId<>? AND u.ativo=TRUE LIMIT 1`, [workspace, member])
    if (!other) throw new HttpError(409, 'O workspace precisa de pelo menos um proprietário ativo.')
  }
  if (next) {
    await db.execute('INSERT INTO TblWorkspaceMembro VALUES (?,?,?) ON DUPLICATE KEY UPDATE papel=?',
      [workspace, member, next, next])
    return
  }
  await db.execute(`UPDATE TblTarefa t JOIN TblProjeto p ON p.id=t.projetoId SET t.responsavelId=NULL,t.versao=t.versao+1
    WHERE p.workspaceId=? AND t.responsavelId=?`, [workspace, member])
  await db.execute('UPDATE TblProjeto SET responsavelId=NULL WHERE workspaceId=? AND responsavelId=?', [workspace, member])
  await db.execute('DELETE FROM TblWorkspaceMembro WHERE workspaceId=? AND usuarioId=?', [workspace, member])
}

import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { test } from 'node:test'
import { parseEnv } from 'node:util'
import { createPool, type RowDataPacket } from 'mysql2/promise'
import { io, type Socket } from 'socket.io-client'
import { databaseEnv, databaseOptions } from '../api/db-config.js'
import { roles, withWorkspace } from '../api/database/workspaces.js'

const api = 'http://localhost:3003'
const origin = 'http://localhost:5176'
type Session = { token: string; cookie: string; user: number }
type Data = { resultado: any[] }

async function request(path: string, token?: string, method = 'GET', body?: object, cookie?: string) {
  const response = await fetch(api + '/api' + path, {
    method, redirect: 'error', signal: AbortSignal.timeout(7000),
    headers: {
      Origin: origin, 'Content-Type': 'application/json',
      ...(token ? { Authorization: 'Bearer ' + token } : {}), ...(cookie ? { Cookie: cookie } : {}),
    },
    body: body && JSON.stringify(body),
  })
  return { response, body: await response.json() as Data }
}

function waitEvent(socket: Socket, name: string) {
  return new Promise<void>((resolve, reject) => {
    function received() { clearTimeout(timer); resolve() }
    const timer = setTimeout(() => {
      socket.off(name, received)
      reject(new Error('Evento não chegou: ' + name))
    }, 6000)
    socket.once(name, received)
  })
}

test('colaboração, papéis, versão, ordenação, filtros, comentários, reconexão e revogação', { timeout: 35_000 }, async t => {
  const env = parseEnv(await readFile('.env', 'utf8'))
  const config = databaseEnv.parse(env)
  assert.deepEqual([env.NODE_ENV, config.DB_PROFILE, config.DB_HOST, config.DB_PORT, config.DB_NAME, config.DB_USER],
    ['development', 'local', 'localhost', 3311, 'taskmanager', 'taskmanager'])
  const pool = createPool({ ...databaseOptions(config), connectionLimit: 3 })
  const credentials = (await readFile('ACESSOS-TESTE.txt', 'utf8')).trimEnd().split(/\r?\n/)
  async function login(index: number): Promise<Session> {
    const [email, senha] = credentials[index].split('\t')
    const { response, body } = await request('/auth/login', undefined, 'POST', { email, senha })
    assert.equal(response.status, 200)
    return { token: body.resultado[0].accessToken, cookie: response.headers.get('set-cookie')!.split(';')[0],
      user: body.resultado[0].usuario.id }
  }
  const sessions: Session[] = []
  const sockets: Socket[] = []
  let workspace = 0
  t.after(async () => {
    sockets.forEach(socket => socket.disconnect())
    try {
      for (const session of sessions) await request('/auth/logout', undefined, 'POST', {}, session.cookie)
      if (workspace) {
        const db = await pool.getConnection()
        try {
          await db.beginTransaction()
          for (const table of ['TblComentario', 'TblHistoricoTarefa', 'TblTarefaEtiqueta']) {
            await db.query(`DELETE child FROM ?? child JOIN TblTarefa t ON t.id=child.tarefaId
              JOIN TblProjeto p ON p.id=t.projetoId WHERE p.workspaceId=?`, [table, workspace])
          }
          await db.execute('DELETE t FROM TblTarefa t JOIN TblProjeto p ON p.id=t.projetoId WHERE p.workspaceId=?', [workspace])
          await db.execute('DELETE FROM TblEtiqueta WHERE workspaceId=?', [workspace])
          await db.execute('DELETE FROM TblProjeto WHERE workspaceId=?', [workspace])
          await db.execute('DELETE FROM TblWorkspaceMembro WHERE workspaceId=?', [workspace])
          await db.execute('DELETE FROM TblWorkspace WHERE id=?', [workspace])
          await db.commit()
        } catch (error) {
          await db.rollback()
          throw error
        } finally { db.release() }
      }
    } finally { await pool.end() }
  })
  for (const index of [0, 1, 3]) sessions.push(await login(index))
  const [owner, member, outsider] = sessions
  const name = 'Integração ' + randomUUID()
  const created = await request('/workspaces', owner.token, 'POST', { nome: name })
  assert.equal(created.response.status, 201)
  workspace = created.body.resultado[0].id
  const base = '/workspaces/' + workspace
  assert.equal((await request(base + '/projetos', outsider.token)).response.status, 404)
  assert.equal((await request(base + '/membros/' + owner.user, owner.token, 'DELETE')).response.status, 409)
  const [email] = credentials[1].split('\t')
  assert.equal((await request(base + '/membros', owner.token, 'POST', { email, papel: 'administrador' })).response.status, 200)
  assert.equal((await request(base + '/membros', member.token, 'POST', { email, papel: 'proprietario' })).response.status, 403)
  await request(base + '/membros', owner.token, 'POST', { email, papel: 'visualizador' })
  assert.equal((await request(base + '/projetos', member.token, 'POST', { nome: 'Negado' })).response.status, 403)
  await request(base + '/membros', owner.token, 'POST', { email, papel: 'membro' })
  await assert.rejects(withWorkspace(pool, workspace, owner.user, roles, async db => {
    await db.execute('UPDATE TblWorkspace SET nome=? WHERE id=?', ['Descartar', workspace])
    throw new Error('falha simulada')
  }), /falha simulada/)
  const [[preserved]] = await pool.execute<RowDataPacket[]>('SELECT nome FROM TblWorkspace WHERE id=?', [workspace])
  assert.equal(preserved.nome, name)

  async function socketFor(session: Session) {
    const socket = io(api, { transports: ['websocket'], reconnection: false, autoConnect: false, auth: { token: session.token },
      extraHeaders: { Origin: origin } })
    sockets.push(socket)
    const connected = waitEvent(socket, 'connect')
    socket.connect()
    await connected
    return socket
  }
  const outsideSocket = await socketFor(outsider)
  assert.equal(await outsideSocket.timeout(3000).emitWithAck('workspace:assinar', workspace), false)
  let leaked = false
  outsideSocket.on('workspace:alterado', () => { leaked = true })
  const activeSocket = await socketFor(member)
  assert.equal(await activeSocket.timeout(3000).emitWithAck('workspace:assinar', workspace), true)

  const project = await request(base + '/projetos', owner.token, 'POST', { nome: 'Pista' })
  const path = base + '/projetos/' + project.body.resultado[0].id + '/tarefas'
  let change = waitEvent(activeSocket, 'workspace:alterado')
  const first = await request(path, owner.token, 'POST', { titulo: 'Primeira', etiquetas: ['planejamento'] })
  assert.equal(first.response.status, 200)
  await change
  const task = first.body.resultado[0].id
  const second = await request(path, owner.token, 'POST', { titulo: 'Segunda' })
  const other = second.body.resultado[0].id
  const updates = await Promise.all(['alta','urgente'].map(prioridade =>
    request(path + '/' + task, owner.token, 'PATCH', { titulo: 'Primeira', prioridade, versao: 1 })))
  assert.deepEqual(updates.map(update => update.response.status).sort(), [200, 409])
  assert.equal((await request(path + '/' + task + '/ordem', member.token, 'PATCH',
    { versao: 2, status: 'andamento' })).response.status, 200)
  assert.equal((await request(path + '/' + other + '/ordem', owner.token, 'PATCH',
    { versao: 1, status: 'andamento', antesDe: task })).response.status, 200)
  const board = await request(path + '?status=andamento', member.token)
  assert.deepEqual(board.body.resultado[0].tarefas.map((row: { id: number }) => row.id), [other, task])
  assert.equal((await request(path + '?busca=Segunda', member.token)).body.resultado[0].tarefas.length, 1)
  assert.equal((await request(path + '?pagina=2', member.token)).body.resultado[0].tarefas.length, 0)

  activeSocket.disconnect()
  const reconnected = waitEvent(activeSocket, 'connect')
  activeSocket.connect()
  await reconnected
  assert.equal(await activeSocket.timeout(3000).emitWithAck('workspace:assinar', workspace), true)
  change = waitEvent(activeSocket, 'workspace:alterado')
  const notes = path + '/' + task + '/comentarios'
  assert.equal((await request(notes, member.token, 'POST', { texto: 'Comentário colaborativo.' })).response.status, 200)
  await change
  assert.equal((await request(notes, owner.token)).body.resultado[0].comentarios[0].texto, 'Comentário colaborativo.')
  assert.equal((await request('/auth/logout', undefined, 'POST', {}, member.cookie)).response.status, 200)
  assert.equal((await request(path, member.token)).response.status, 401)
  await new Promise(resolve => setTimeout(resolve, 450))
  assert.equal(await activeSocket.timeout(3000).emitWithAck('workspace:assinar', workspace), false)
  assert.equal(leaked, false)
})

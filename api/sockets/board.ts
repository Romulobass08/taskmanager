import { randomUUID } from 'node:crypto'
import type { Server as HttpServer } from 'node:http'
import type { Pool, RowDataPacket } from 'mysql2/promise'
import { Server } from 'socket.io'
import { z } from 'zod'
import { readAccessToken } from '../app.js'

const workspaceInput = z.number().int().min(1).max(4_294_967_295)

export function attachBoardSockets(server: HttpServer, pool: Pool, secret: string, origins: string[]) {
  const io = new Server(server, {
    transports: ['websocket'], maxHttpBufferSize: 4096, serveClient: false,
    allowRequest: (req, done) => done(null, origins.includes(req.headers.origin ?? '')),
  })

  async function validSession(token: unknown, workspace?: number) {
    const claims = readAccessToken(token, secret)
    const [rows] = await pool.execute<RowDataPacket[]>(`
      SELECT s.usuarioId FROM TblSessao s JOIN TblUsuario u ON u.id=s.usuarioId
      WHERE s.id=? AND s.usuarioId=? AND s.revogadaEm IS NULL AND s.expiraEm>CURRENT_TIMESTAMP AND u.ativo=TRUE
      AND (? IS NULL OR EXISTS (SELECT 1 FROM TblWorkspaceMembro m WHERE m.workspaceId=? AND m.usuarioId=s.usuarioId))`,
    [claims.sid, claims.sub, workspace ?? null, workspace ?? null])
    return rows.length === 1
  }

  io.use(async (socket, next) => {
    try {
      if (await validSession(socket.handshake.auth.token)) return next()
    } catch { /* Sessão inválida ou indisponível. */ }
    next(new Error('Sessão indisponível.'))
  })

  io.on('connection', socket => {
    let lastSubscription = 0
    socket.on('workspace:assinar', async (input: unknown, ack: unknown) => {
      if (typeof ack !== 'function') return
      const now = Date.now()
      if (now - lastSubscription < 400) return ack(false)
      lastSubscription = now
      const workspace = workspaceInput.safeParse(input)
      try {
        const previous = socket.data.workspace
        socket.data.workspace = undefined
        if (previous) await socket.leave('workspace:' + previous)
        if (!workspace.success || !await validSession(socket.handshake.auth.token, workspace.data)) return ack(false)
        await socket.join('workspace:' + workspace.data)
        socket.data.workspace = workspace.data
        ack(true)
      } catch { ack(false) }
    })
  })

  const timer = setInterval(() => {
    for (const socket of io.sockets.sockets.values()) {
      void validSession(socket.handshake.auth.token, socket.data.workspace).then(valid => {
        if (!valid) socket.disconnect()
      }).catch(() => socket.disconnect())
    }
  }, 15_000)
  timer.unref()

  return {
    async publish(workspace: number) {
      const event = { id: randomUUID(), workspace }
      const clients = await io.in('workspace:' + workspace).fetchSockets()
      for (const socket of clients) {
        try {
          if (await validSession(socket.handshake.auth.token, workspace) && socket.data.workspace === workspace) {
            socket.emit('workspace:alterado', event)
          } else {
            await socket.leave('workspace:' + workspace)
          }
        } catch { socket.disconnect() }
      }
    },
    close() { clearInterval(timer); io.disconnectSockets(true) },
  }
}

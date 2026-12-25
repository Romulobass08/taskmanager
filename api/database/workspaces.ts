import type { Pool, PoolConnection, RowDataPacket } from 'mysql2/promise'
import { HttpError } from '../http.js'

export const roles = ['proprietario', 'administrador', 'membro', 'visualizador'] as const
export type Role = typeof roles[number]

export async function withWorkspace<T>(
  pool: Pool, workspaceId: number, userId: number, allowed: readonly Role[],
  work: (db: PoolConnection, role: Role) => Promise<T>,
) {
  const db = await pool.getConnection()
  try {
    await db.beginTransaction()
    // Todas as mudanças deste workspace seguem a mesma ordem de bloqueio.
    const [[workspace]] = await db.execute<RowDataPacket[]>(
      'SELECT id FROM TblWorkspace WHERE id=? FOR UPDATE', [workspaceId])
    if (!workspace) throw new HttpError(404, 'Workspace não encontrado.')
    const [[member]] = await db.execute<RowDataPacket[]>(`
      SELECT m.papel FROM TblWorkspaceMembro m JOIN TblUsuario u ON u.id=m.usuarioId
      WHERE m.workspaceId=? AND m.usuarioId=? AND u.ativo=TRUE`, [workspaceId, userId])
    if (!member) throw new HttpError(404, 'Workspace não encontrado.')
    if (!allowed.includes(member.papel)) throw new HttpError(403, 'Seu papel não permite esta operação.')
    const result = await work(db, member.papel)
    await db.commit()
    return result
  } catch (error) {
    await db.rollback()
    throw error
  } finally { db.release() }
}

export function canManageMember(actor: Role, current: Role | undefined, next: Role | undefined) {
  if (actor === 'proprietario') return true
  return actor === 'administrador' && (current === undefined || current === 'membro' || current === 'visualizador')
    && (next === undefined || next === 'membro' || next === 'visualizador')
}

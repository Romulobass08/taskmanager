import { readFileSync } from 'node:fs'
import { createConnection, type RowDataPacket } from 'mysql2/promise'
import { z } from 'zod'
import { databaseEnv, databaseOptions } from '../api/db-config.js'

async function inspect() {
  const manifest = z.object({
    schema: z.string().regex(/^[a-z][a-z0-9_]{1,31}$/),
    tlsHost: z.string().endsWith('.tidbcloud.com'),
    tlsPort: z.number().int().min(1).max(65535),
    caFile: z.string().min(1),
  }).parse(JSON.parse(readFileSync('publication.json', 'utf8')))
  const { user, password } = z.strictObject({
    user: z.string().regex(/^[A-Za-z0-9]+\.root$/), password: z.string().min(1),
  }).parse(JSON.parse(readFileSync(0, 'utf8')))
  const config = databaseEnv.parse({
    DB_PROFILE: 'tidb', DB_HOST: manifest.tlsHost, DB_PORT: manifest.tlsPort, DB_NAME: manifest.schema,
    DB_TLS_CA_FILE: manifest.caFile, DB_USER: user, DB_PASSWORD: password,
  })
  const db = await createConnection({ ...databaseOptions(config), connectTimeout: 8000 })
  try {
    const [[session]] = await db.execute<RowDataPacket[]>(
      'SELECT DATABASE() AS nome, @@session.foreign_key_checks AS fk')
    const [[schema]] = await db.execute<RowDataPacket[]>(`
      SELECT DEFAULT_CHARACTER_SET_NAME charset, DEFAULT_COLLATION_NAME collation
      FROM information_schema.SCHEMATA WHERE SCHEMA_NAME=?`, [manifest.schema])
    if (!schema) throw new Error()
    const [objects] = await db.execute<RowDataPacket[]>(`
      SELECT TABLE_NAME nome, TABLE_TYPE tipo FROM information_schema.TABLES
      WHERE TABLE_SCHEMA=? ORDER BY TABLE_NAME`, [manifest.schema])
    console.log(JSON.stringify({ schema: session?.nome, foreignKeys: Number(session?.fk), charset: schema.charset,
      collation: schema.collation, objetos: objects }, null, 2))
    if (session?.nome !== manifest.schema || Number(session?.fk) !== 1 || schema.charset !== 'utf8mb4' ||
        schema.collation !== 'utf8mb4_bin' || objects.length !== 0) process.exitCode = 2
  } finally { await db.end() }
}
inspect().catch((error: { errno?: unknown }) => {
  const code = typeof error.errno === 'number' ? ' (MySQL ' + error.errno + ')' : ''
  console.error('Inspeção administrativa incompleta' + code + '. Confira o destino, a CA e a conta.')
  process.exitCode = 1
})

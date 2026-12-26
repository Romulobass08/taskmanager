import { seedShowcase } from './seed-showcase.js'
import { seedDemoIdentity } from './seed-demo-identity.js'
import { randomBytes } from 'node:crypto'
import { existsSync } from 'node:fs'
import { readFile, writeFile } from 'node:fs/promises'
import bcrypt from 'bcrypt'
import { createConnection, type RowDataPacket } from 'mysql2/promise'
import { seedBoard } from './seed-board.js'
import { databaseEnv, databaseOptions } from '../api/db-config.js'

async function seed() {
  if (process.env.NODE_ENV && process.env.NODE_ENV !== 'development') {
    throw new Error('Ambiente local não autorizado para o seed.')
  }
  if (existsSync('.env')) process.loadEnvFile('.env')
  const env = databaseEnv.safeParse(process.env)
  if (process.env.NODE_ENV !== 'development' || process.env.DB_PROFILE !== 'local' || !env.success
      || env.data.DB_HOST !== 'localhost' || env.data.DB_PORT !== 3311
      || env.data.DB_NAME !== 'taskmanager' || env.data.DB_USER !== 'taskmanager') {
    throw new Error('Ambiente local não autorizado para o seed.')
  }

  const users = [
    { email: 'pessoa@taskmanager.example.test', nome: 'Pessoa de teste', papel: 'usuario' },
    { email: 'gestor@taskmanager.example.test', nome: 'Camila Inventada', papel: 'admin' },
    { email: 'bia@taskmanager.example.test', nome: 'Bia Inventada', papel: 'usuario' },
    { email: 'davi@taskmanager.example.test', nome: 'Davi Inventado', papel: 'usuario' },
  ]
  const path = 'ACESSOS-TESTE.txt'
  try {
    const content = users.map(user => `${user.email}\t${randomBytes(24).toString('hex')}\t${user.papel}`).join('\n')
    await writeFile(path, content + '\n', { flag: 'wx', mode: 0o600 })
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error
  }
  const lines = (await readFile(path, 'utf8')).trimEnd().split(/\r?\n/)
  if (lines.length !== users.length) throw new Error('Arquivo de acessos incompatível.')
  const credentials = users.map((user, index) => {
    const [email, password, role] = lines[index].split('\t')
    if (email !== user.email || role !== user.papel || !/^[a-f0-9]{48}$/.test(password ?? '')) {
      throw new Error('Arquivo de acessos incompatível.')
    }
    return { ...user, password }
  })

  const connection = await createConnection(databaseOptions(env.data))
  try {
    await connection.beginTransaction()
    for (const user of credentials) {
      const hash = await bcrypt.hash(user.password, 12)
      await connection.execute(`
        INSERT INTO TblUsuario (nome,email,senhaHash,papel) VALUES (?,?,?,?)
        ON DUPLICATE KEY UPDATE id=id`, [user.nome, user.email, hash, user.papel])
      const [[stored]] = await connection.execute<RowDataPacket[]>(
        'SELECT papel,ativo,senhaHash FROM TblUsuario WHERE email=? FOR UPDATE', [user.email])
      if (!stored?.ativo || stored.papel !== user.papel || !(await bcrypt.compare(user.password, stored.senhaHash))) {
        throw new Error('A conta existente não corresponde ao seed.')
      }
    }
    await seedBoard(connection, users.map(user => user.email))
    await seedShowcase(connection, await seedDemoIdentity(connection, 'usuario'))
    await connection.commit()
    console.log('Seed local concluído. Consulte ACESSOS-TESTE.txt.')
  } catch (error) {
    await connection.rollback()
    throw error
  } finally {
    await connection.end()
  }
}

seed().catch(() => {
  console.error('Seed local interrompido. Confira o destino, o TLS, as migrações e o arquivo de acessos.')
  process.exitCode = 1
})

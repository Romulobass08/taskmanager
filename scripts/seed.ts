import { seedAccess, seedDiagnostic, seedFailure } from './seed-access.js'
import { seedShowcase } from './seed-showcase.js'
import { seedDemoIdentity } from './seed-demo-identity.js'
import { existsSync } from 'node:fs'
import bcrypt from 'bcrypt'
import { createConnection, type RowDataPacket } from 'mysql2/promise'
import { seedBoard } from './seed-board.js'
import { databaseEnv, databaseOptions } from '../api/db-config.js'

let stage = 'configuracao'

async function seed() {
  if (process.env.NODE_ENV && process.env.NODE_ENV !== 'development') {
    throw seedFailure('SEED_DESTINO_LOCAL_INVALIDO')
  }
  if (existsSync('.env')) process.loadEnvFile('.env')
  const env = databaseEnv.safeParse(process.env)
  if (!env.success) throw seedFailure('SEED_CONFIGURACAO_INVALIDA')
  if (process.env.NODE_ENV !== 'development' || process.env.DB_PROFILE !== 'local'
      || env.data.DB_HOST !== 'localhost' || env.data.DB_PORT !== 3311
      || env.data.DB_NAME !== 'taskmanager' || env.data.DB_USER !== 'taskmanager') {
    throw seedFailure('SEED_DESTINO_LOCAL_INVALIDO')
  }

  const users = [
    { email: 'pessoa@taskmanager.example.test', nome: 'Pessoa de teste', papel: 'usuario' },
    { email: 'gestor@taskmanager.example.test', nome: 'Camila Inventada', papel: 'admin' },
    { email: 'bia@taskmanager.example.test', nome: 'Bia Inventada', papel: 'usuario' },
    { email: 'davi@taskmanager.example.test', nome: 'Davi Inventado', papel: 'usuario' },
  ]
  stage = 'arquivo_de_acessos'
  const credentials = await seedAccess(users, 24)

  stage = 'conexao_tls'
  const connection = await createConnection(databaseOptions(env.data))
  try {
    stage = 'identidades'
    await connection.beginTransaction()
    for (const user of credentials) {
      const hash = await bcrypt.hash(user.senha, 12)
      await connection.execute(`
        INSERT INTO TblUsuario (nome,email,senhaHash,papel) VALUES (?,?,?,?)
        ON DUPLICATE KEY UPDATE id=id`, [user.nome, user.email, hash, user.papel])
      const [[stored]] = await connection.execute<RowDataPacket[]>(
        'SELECT papel,ativo,senhaHash FROM TblUsuario WHERE email=? FOR UPDATE', [user.email])
      if (!stored?.ativo || stored.papel !== user.papel || !(await bcrypt.compare(user.senha, stored.senhaHash))) {
        throw seedFailure('SEED_IDENTIDADE_DIVERGENTE')
      }
    }
    stage = 'workspaces'
    await seedBoard(connection, users.map(user => user.email))
    await seedShowcase(connection, await seedDemoIdentity(connection, 'usuario'))
    await connection.commit()
    console.log('Seed local concluído. Consulte ACESSOS-TESTE.txt.')
  } catch (error) {
    await connection.rollback().catch(() => {})
    throw error
  } finally {
    await connection.end()
  }
}

seed().catch(error => {
  console.error('Seed local interrompido. Confira o destino, o TLS, as migrações e o arquivo de acessos.', seedDiagnostic(error, stage))
  process.exitCode = 1
})

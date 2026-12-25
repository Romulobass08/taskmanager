import { test } from 'node:test'
import assert from 'node:assert/strict'
import { canManageMember } from './database/workspaces.js'
import { taskPageOffset } from './routes/board.js'

test('administradores só podem modificar papéis inferiores', () => {
  assert.equal(canManageMember('administrador', 'membro', 'visualizador'), true)
  assert.equal(canManageMember('administrador', 'membro', 'administrador'), false)
  assert.equal(canManageMember('administrador', 'proprietario', undefined), false)
  assert.equal(canManageMember('membro', undefined, 'visualizador'), false)
  assert.equal(canManageMember('proprietario', 'membro', 'administrador'), true)
})

test('OFFSET calculado no servidor é inteiro e limitado para MySQL e TiDB', () => {
  assert.equal(taskPageOffset(1), 0)
  assert.equal(taskPageOffset(2), 60)
  assert.throws(() => taskPageOffset(0))
  assert.throws(() => taskPageOffset(1.1))
  assert.throws(() => taskPageOffset(Infinity))
  assert.throws(() => taskPageOffset(1001))
})

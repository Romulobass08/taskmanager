import assert from 'node:assert/strict'
import { test } from 'node:test'
import express from 'express'
import cookieParser from 'cookie-parser'
import type { Pool } from 'mysql2/promise'
import request from 'supertest'
import { googleRouter } from './routes/google.js'

test('Google exige state, nonce, PKCE e conta ligada pelo sub no callback', async () => {
  let linked = false
  let sessions = 0
  let grants = 0
  const pool = {
    async execute(_sql: string, args: string[]) {
      assert.deepEqual(args, ['identidade-ficticia'])
      return [linked ? [{ id: 7 }] : []]
    },
  } as unknown as Pool
  const client = {
    discovery: async () => ({}),
    enableNonRepudiationChecks() {},
    randomState: () => 'state-local',
    randomNonce: () => 'nonce-local',
    randomPKCECodeVerifier: () => 'verifier-local',
    calculatePKCECodeChallenge: async () => 'challenge-local',
    buildAuthorizationUrl(_provider: unknown, params: Record<string, string>) {
      assert.equal(params.code_challenge_method, 'S256')
      assert.equal(params.nonce, 'nonce-local')
      return new URL('https://accounts.google.com/?state=' + params.state)
    },
    async authorizationCodeGrant(_provider: unknown, callback: URL, checks: Record<string, string>) {
      grants++
      assert.equal(checks.expectedState, 'state-local')
      assert.equal(checks.expectedNonce, 'nonce-local')
      assert.equal(checks.pkceCodeVerifier, 'verifier-local')
      if (checks.expectedState !== callback.searchParams.get('state')) throw new Error()
      return { claims: () => ({ sub: 'identidade-ficticia', iss: 'https://accounts.google.com', email: 'mesmo@email.test' }) }
    },
  } as unknown as NonNullable<Parameters<typeof googleRouter>[3]>
  const app = express()
  app.use(cookieParser())
  app.use('/api/auth/google', googleRouter(pool, {
    clientId: 'teste-mock', clientSecret: 'teste-mock', webOrigin: 'http://localhost:5176',
    secret: 'segredo-exclusivo-do-teste-automatizado', secureCookie: false,
  }, async (_res, id) => { assert.equal(id, 7); sessions++ }, client))
  const start = await request(app).get('/api/auth/google/start').expect(302)
  const flowCookie = (start.headers['set-cookie'] as unknown as string[])[0].split(';')[0]
  assert.match(start.headers.location, /state=state-local/)
  const callback = '/api/auth/google/callback?code=ficticio&state='
  await request(app).get(callback + 'state-local').expect(302).expect('Location', /google=indisponivel/)
  assert.equal(grants, 0)
  await request(app).get(callback + 'errado').set('Cookie', flowCookie).expect(302).expect('Location', /google=indisponivel/)
  await request(app).get(callback + 'state-local').set('Cookie', flowCookie).expect(302).expect('Location', /google=indisponivel/)
  assert.equal(sessions, 0)
  linked = true
  await request(app).get(callback + 'state-local').set('Cookie', flowCookie).expect(302).expect('Location', /dashboard/)
  assert.equal(sessions, 1)
})

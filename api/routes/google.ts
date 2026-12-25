import { Router, type Response } from 'express'
import { rateLimit } from 'express-rate-limit'
import jwt from 'jsonwebtoken'
import * as oidc from 'openid-client'
import type { Pool, RowDataPacket } from 'mysql2/promise'
import { z } from 'zod'

const flowSchema = z.object({ state: z.string(), nonce: z.string(), verifier: z.string() })
const issuer = new URL('https://accounts.google.com')
const cookie = 'taskmanager_google'
const cookiePath = '/api/auth/google'
const audience = 'taskmanager-google'

type GoogleClient = Pick<typeof oidc, 'discovery' | 'randomState' | 'randomNonce' | 'randomPKCECodeVerifier'
  | 'calculatePKCECodeChallenge' | 'buildAuthorizationUrl' | 'authorizationCodeGrant' | 'enableNonRepudiationChecks'>

export function googleRouter(pool: Pool, config: {
  clientId: string; clientSecret: string; webOrigin: string; callbackOrigin?: string; secret: string; secureCookie: boolean
}, establish: (res: Response, userId: number) => Promise<void>, client: GoogleClient = oidc) {
  const router = Router()
  const redirect = new URL(cookiePath + '/callback', config.callbackOrigin ?? config.webOrigin)
  const cookieOptions = { httpOnly: true, secure: config.secureCookie, sameSite: 'lax' as const, path: cookiePath }
  let provider: Promise<oidc.Configuration> | undefined
  function discover() {
    provider ??= client.discovery(issuer, config.clientId, config.clientSecret).then(server => {
      client.enableNonRepudiationChecks(server)
      return server
    }).catch(error => {
      provider = undefined
      throw error
    })
    return provider
  }
  router.use(rateLimit({ windowMs: 15 * 60_000, limit: 20 }))
  router.get('/start', async (_req, res) => {
    const provider = await discover()
    const flow = { state: client.randomState(), nonce: client.randomNonce(), verifier: client.randomPKCECodeVerifier() }
    const url = client.buildAuthorizationUrl(provider, {
      redirect_uri: redirect.href, scope: 'openid', state: flow.state, nonce: flow.nonce,
      code_challenge: await client.calculatePKCECodeChallenge(flow.verifier), code_challenge_method: 'S256',
    })
    res.cookie(cookie, jwt.sign(flow, config.secret, { algorithm: 'HS256', audience, expiresIn: '5m' }), {
      ...cookieOptions, maxAge: 5 * 60_000,
    })
    res.redirect(url.href)
  })
  router.get('/callback', async (req, res) => {
    res.clearCookie(cookie, cookieOptions)
    try {
      const flow = flowSchema.parse(jwt.verify(String(req.cookies[cookie] ?? ''), config.secret,
        { algorithms: ['HS256'], audience }))
      const callback = new URL(redirect.href)
      callback.search = new URL(req.originalUrl, redirect).search
      const tokens = await client.authorizationCodeGrant(await discover(), callback, {
        expectedState: flow.state, expectedNonce: flow.nonce, pkceCodeVerifier: flow.verifier, idTokenExpected: true,
      })
      const claims = tokens.claims()
      if (!claims?.sub || claims.iss !== issuer.origin) throw new Error()
      const [[account]] = await pool.execute<RowDataPacket[]>(`
        SELECT u.id FROM TblIdentidadeGoogle g JOIN TblUsuario u ON u.id=g.usuarioId
        WHERE g.googleSub=? AND u.ativo=TRUE`, [claims.sub])
      if (!account) throw new Error()
      await establish(res, account.id)
      res.redirect(new URL('/dashboard', config.webOrigin).href)
    } catch {
      res.redirect(new URL('/login?google=indisponivel', config.webOrigin).href)
    }
  })
  return router
}

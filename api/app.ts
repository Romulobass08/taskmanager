import { demoEmail } from './demo-account.js'
import { createHash, randomBytes, randomUUID } from 'node:crypto'
import bcrypt from 'bcrypt'
import cookieParser from 'cookie-parser'
import cors from 'cors'
import express, { type ErrorRequestHandler, type RequestHandler, type Response, type Router } from 'express'
import { rateLimit } from 'express-rate-limit'
import helmet from 'helmet'
import jwt from 'jsonwebtoken'
import winston from 'winston'
import { z, ZodError } from 'zod'
import type { Store, User } from './store.js'
import { diagnosticCode, diagnosticDetails } from './diagnostics.js'

import { HttpError, reply } from './http.js'

export function readAccessToken(token: unknown, secret: string) {
  if (typeof token !== 'string' || token.length > 2048) throw new Error()
  return claimsInput.parse(jwt.verify(token, secret, {
    algorithms: ['HS256'], issuer: 'portfolio-taskmanager', audience: 'taskmanager-api',
  }))
}

const cookieName = 'taskmanager_refresh'
const cookieLifetime = 7 * 24 * 60 * 60 * 1000
const email = z.string().trim().toLowerCase().max(254).email()
const password = z.string().min(12).refine(value => Buffer.byteLength(value, 'utf8') <= 72)
const loginInput = z.strictObject({ email, senha: password })
const registerInput = loginInput.extend({ nome: z.string().trim().min(2).max(100) })
  .refine(data => !data.email.endsWith('@taskmanager.example.test'))
const cookieInput = z.string().regex(/^[a-f0-9-]{36}\.[a-f0-9]{64}$/)
const claimsInput = z.object({ sub: z.string(), sid: z.uuid() })
const logger = winston.createLogger({
  format: winston.format.combine(winston.format.timestamp(), winston.format.json()),
  transports: [new winston.transports.Console()],
})

function tokenHash(token: string) {
  return createHash('sha256').update(token).digest('hex')
}

function readCookie(value: unknown) {
  const parsed = cookieInput.safeParse(value)
  if (!parsed.success) return
  const [id, token] = parsed.data.split('.')
  return { id, hash: tokenHash(token) }
}

export function createApp(store: Store, config: {
  secret: string; origins: string[]; secureCookie: boolean; bcryptCost?: number; registrationEnabled?: boolean; demoEnabled?: boolean; board?: Router; google?: (establish: (res: Response, userId: number) => Promise<void>) => Router
}) {
  const app = express()
  const cost = config.bcryptCost ?? 12
  const dummyHash = bcrypt.hashSync(randomBytes(32).toString('hex'), cost)
  const cookieOptions = {
    httpOnly: true, secure: config.secureCookie, sameSite: 'strict' as const, path: '/api/auth',
  }

  app.disable('x-powered-by')
  app.use('/api', (_req, res, next) => { res.set('Cache-Control', 'no-store'); next() })
  app.use(helmet())
  app.use(cors({ origin: config.origins, credentials: true }))
  app.use(rateLimit({
    windowMs: 60_000, limit: 120,
    handler: (_req, res) => reply(res, 429, 'Muitas solicitações. Tente novamente em instantes.'),
  }))
  app.use(express.json({ limit: '16kb' }))
  app.use(cookieParser())

  const allowedOrigin: RequestHandler = (req, _res, next) => {
    const origin = req.get('origin')
    if (!origin || !config.origins.includes(origin)) {
      throw new HttpError(403, 'Origem da solicitação não autorizada.')
    }
    next()
  }
  const authLimiter = rateLimit({
    windowMs: 15 * 60_000, limit: 20,
    handler: (_req, res) => reply(res, 429, 'Muitas tentativas. Aguarde antes de tentar novamente.'),
  })

  const invalidSession = () => new HttpError(401, 'Sessão inválida ou expirada.')

  const authenticate: RequestHandler = async (req, res, next) => {
    const bearer = /^Bearer (\S+)$/i.exec(req.get('authorization') ?? '')
    if (!bearer) throw invalidSession()
    let claims: z.infer<typeof claimsInput>
    try {
      claims = readAccessToken(bearer[1], config.secret)
    } catch {
      throw invalidSession()
    }
    const user = await store.sessionUser(claims.sid)
    if (!user || String(user.id) !== claims.sub) throw invalidSession()
    if (user.email === demoEmail && (user.papel !== 'usuario' || !['GET', 'HEAD'].includes(req.method))) {
      throw new HttpError(403, 'A demonstração é somente leitura.')
    }
    res.locals.user = user
    next()
  }

  function authorize(role: User['papel']): RequestHandler {
    return (_req, res, next) => {
      if (res.locals.user.email === demoEmail || res.locals.user.papel !== role) throw new HttpError(403, 'Permissão insuficiente.')
      next()
    }
  }

  function sendSession(res: Response, user: User, id: string, refresh: string) {
    const accessToken = jwt.sign({ sid: id }, config.secret, {
      algorithm: 'HS256', subject: String(user.id), expiresIn: '10m',
      issuer: 'portfolio-taskmanager', audience: 'taskmanager-api',
    })
    res.set('Cache-Control', 'no-store')
    res.cookie(cookieName, id + '.' + refresh, { ...cookieOptions, maxAge: cookieLifetime })
    reply(res, 200, 'Sessão autenticada.', [{ usuario: user, accessToken }])
  }

  app.get('/api/health', async (_req, res) => {
    try {
      await store.health()
      reply(res, 200, 'API e banco disponíveis.')
    } catch (error) {
      logger.warn('Verificação de saúde do banco indisponível.', {
        etapa: 'mysql.conectar',
        ...diagnosticDetails(error),
      })
      reply(res, 503, 'Banco indisponível no momento.')
    }
  })

  app.post('/api/auth/register', allowedOrigin, authLimiter, async (req, res) => {
    if (config.registrationEnabled === false) throw new HttpError(403, 'O cadastro público está desativado.')
    const data = registerInput.parse(req.body)
    res.locals.operation = 'cadastro.bcrypt'
    const hash = await bcrypt.hash(data.senha, cost)
    res.locals.operation = 'cadastro.mysql'
    try {
      await store.createUser(data.nome, data.email, hash)
    } catch (error) {
      if (diagnosticCode(error) === 'ER_DUP_ENTRY') {
        throw new HttpError(409, 'Já existe uma conta com este e-mail.')
      }
      throw error
    }
    reply(res, 201, 'Conta criada. Entre para continuar.')
  })

  async function openSession(res: Response, userId: number) {
    const id = randomUUID()
    const refresh = randomBytes(32).toString('hex')
    await store.createSession(id, userId, tokenHash(refresh))
    const user = await store.sessionUser(id)
    if (!user) throw invalidSession()
    sendSession(res, user, id, refresh)
  }

  async function demoAccount() {
    const account = await store.findAccount(demoEmail)
    return account?.ativo && account.papel === 'usuario' ? account : undefined
  }

  app.get('/api/auth/demo', async (_req, res) => {
    if (config.demoEnabled === false) throw new HttpError(404, 'Rota não encontrada.')
    reply(res, 200, 'Disponibilidade da demonstração.', [{ disponivel: Boolean(await demoAccount()) }])
  })

  app.post('/api/auth/demo', allowedOrigin, authLimiter, async (_req, res) => {
    if (config.demoEnabled === false) throw new HttpError(404, 'Rota não encontrada.')
    const account = await demoAccount()
    if (!account) throw new HttpError(503, 'Demonstração indisponível no momento.')
    await openSession(res, account.id)
  })

  app.post('/api/auth/login', allowedOrigin, authLimiter, async (req, res) => {
    const data = loginInput.parse(req.body)
    const account = await store.findAccount(data.email)
    const matches = await bcrypt.compare(data.senha, account?.ativo ? account.senhaHash : dummyHash)
    if (!account?.ativo || !matches || account.email === demoEmail) throw new HttpError(401, 'E-mail ou senha inválidos.')
    await openSession(res, account.id)
  })

  app.post('/api/auth/refresh', allowedOrigin, async (req, res) => {
    const previous = readCookie(req.cookies[cookieName])
    if (!previous) throw invalidSession()
    const refresh = randomBytes(32).toString('hex')
    const updated = await store.rotate(previous.id, previous.hash, tokenHash(refresh))
    if (!updated) throw invalidSession()
    const user = await store.sessionUser(previous.id)
    if (!user) throw invalidSession()
    sendSession(res, user, previous.id, refresh)
  })

  app.post('/api/auth/logout', allowedOrigin, async (req, res) => {
    const current = readCookie(req.cookies[cookieName])
    if (current) await store.revoke(current.id, current.hash)
    res.clearCookie(cookieName, cookieOptions)
    reply(res, 200, 'Sessão encerrada.')
  })

  app.get('/api/me', authenticate, (_req, res) => {
    res.set('Cache-Control', 'no-store')
    reply(res, 200, 'Perfil encontrado.', [res.locals.user])
  })
  app.get('/api/admin', authenticate, authorize('admin'), (_req, res) => {
    reply(res, 200, 'Acesso administrativo autorizado.')
  })
  app.get('/api/auth/providers', (_req, res) => reply(res, 200, 'Provedores disponíveis.', [{ google: Boolean(config.google) }]))
  if (config.google) app.use('/api/auth/google', config.google(async (res, userId) => {
    const id = randomUUID()
    const refresh = randomBytes(32).toString('hex')
    await store.createSession(id, userId, tokenHash(refresh))
    res.cookie(cookieName, id + '.' + refresh, { ...cookieOptions, maxAge: cookieLifetime })
  }))
  if (config.board) app.use('/api', authenticate, config.board)
  app.use((_req, res) => reply(res, 404, 'Rota não encontrada.'))

  const handleError: ErrorRequestHandler = (error, _req, res, _next) => {
    if (res.headersSent) {
      logger.error('Falha após o início da resposta.', diagnosticDetails(error))
      res.destroy()
      return
    }
    if (error instanceof HttpError) return reply(res, error.status, error.message)
    if (error instanceof ZodError) return reply(res, 400, 'Confira os campos informados.')
    if (error?.type === 'entity.parse.failed') return reply(res, 400, 'JSON inválido.')
    if (error?.type === 'entity.too.large') return reply(res, 413, 'Solicitação muito grande.')
    logger.error('Erro interno ao processar solicitação.', {
      etapa: res.locals.operation ?? 'processar.solicitacao',
      ...diagnosticDetails(error),
    })
    reply(res, 500, 'Não foi possível realizar a operação.')
  }
  app.use(handleError)
  return app
}

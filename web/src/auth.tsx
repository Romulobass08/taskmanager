import axios from 'axios'
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react'

type User = { id: number; nome: string; email: string; papel: 'usuario' | 'admin' }
type Session = { usuario: User; accessToken: string }
type Envelope<T> = { status: boolean; mensagem: string; resultado: T[] }
type Credentials = { email: string; senha: string }

export const api = axios.create({
  baseURL: import.meta.env.MODE === 'vercel' ? '/api' : (import.meta.env.VITE_API_URL ?? 'http://localhost:3003/api'),
  withCredentials: true,
  timeout: 10_000,
})

export function errorMessage(error: unknown) {
  if (axios.isAxiosError<Envelope<unknown>>(error)) {
    return error.response?.data?.mensagem ?? 'A API está indisponível. Tente novamente.'
  }
  return 'Não foi possível concluir a operação.'
}

type Auth = {
  demo: () => Promise<void>
  token: string | null
  user: User | null
  loading: boolean
  restoreError: string | null
  restore: () => Promise<void>
  login: (data: Credentials) => Promise<void>
  register: (data: Credentials & { nome: string }) => Promise<void>
  logout: () => Promise<void>
}
const AuthContext = createContext<Auth | undefined>(undefined)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [token, setToken] = useState<string | null>(null)
  const [user, setUser] = useState<User | null>(null)
  const [loading, setLoading] = useState(true)
  const [restoreError, setRestoreError] = useState<string | null>(null)
  const pending = useRef<Promise<void> | null>(null)
  const active = useRef(false)

  async function updateSession(path: 'login' | 'refresh' | 'demo', data?: Credentials) {
    try {
      const response = await api.post<Envelope<Session>>('/auth/' + path, data)
      const session = response.data.resultado[0]
      const profile = await api.get<Envelope<User>>('/me', {
        headers: { Authorization: 'Bearer ' + session.accessToken },
      })
      active.current = true
      setToken(session.accessToken)
      setUser(profile.data.resultado[0])
      setRestoreError(null)
    } catch (error) {
      if (path !== 'refresh') throw error
      active.current = false
      setToken(null)
      setUser(null)
      const expired = axios.isAxiosError(error) && error.response?.status === 401
      setRestoreError(expired ? null : errorMessage(error))
    }
  }

  function restore() {
    if (pending.current) return pending.current
    pending.current = updateSession('refresh').finally(() => {
      pending.current = null
      setLoading(false)
    })
    return pending.current
  }

  useEffect(() => {
    void restore()
    const timer = window.setInterval(() => {
      if (active.current) void restore()
    }, 8 * 60_000)
    return () => window.clearInterval(timer)
  }, [])

  async function logout() {
    await pending.current
    active.current = false
    try {
      await api.post('/auth/logout')
      setToken(null)
      setUser(null)
    } catch (error) {
      active.current = true
      throw error
    }
  }

  return (
    <AuthContext.Provider value={{
      token, user, loading, restoreError, restore, logout,
      login: data => updateSession('login', data),
      demo: () => updateSession('demo'),
      register: async data => { await api.post('/auth/register', data) },
    }}>
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  const auth = useContext(AuthContext)
  if (!auth) throw new Error('AuthProvider ausente.')
  return auth
}

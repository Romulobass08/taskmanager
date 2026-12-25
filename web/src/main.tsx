import { Board } from './pages/Board.js'
import { useEffect, useState, type FormEvent } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter, Link, Navigate, Outlet, Route, Routes, useLocation, useNavigate } from 'react-router-dom'
import { styled, ThemeProvider } from 'styled-components'
import { api, AuthProvider, errorMessage, useAuth } from './auth.js'
import { Button, ErrorMessage, Input, Loading } from './components.js'
import { GlobalStyle, theme } from './theme.js'

const Header = styled.header`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 14px;
  padding: 18px clamp(18px, 5vw, 72px);
  background: ${({ theme }) => theme.dark};
  color: white;
  a { color: white; font-weight: 650; text-decoration: none; }
`

const Main = styled.main`
  max-width: 1680px;
  margin: auto;
  padding: clamp(22px, 5vw, 56px) clamp(16px, 4vw, 36px);
`

const AuthLayout = styled.section`
  display: flex;
  flex-wrap: wrap;
  align-items: stretch;
  gap: 16px;
`

const Card = styled.section`
  display: flex;
  flex-direction: column;
  gap: 14px;
  padding: clamp(20px, 4vw, 36px);
  border: 1px solid ${({ theme }) => theme.line};
  border-radius: ${({ theme }) => theme.radius};
  background: ${({ theme }) => theme.surface};
  h1 { font-size: clamp(1.9rem, 4vw, 2.65rem); }
`

const Intro = styled(Card)`
  flex: 1 1 265px;
  justify-content: center;
  color: ${({ theme }) => theme.dark};
  background: ${({ theme }) => theme.accent};
  h2 { font-size: clamp(1.45rem, 3vw, 2.15rem); line-height: 1.2; }
`

const FormCard = styled(Card)`
  flex: 1.2 1 320px;
  min-width: 0;
`

const Form = styled.form`
  display: flex;
  flex-direction: column;
  gap: 15px;
`

const Muted = styled.p`color: ${({ theme }) => theme.muted};`
function SessionStatus() {
  const auth = useAuth()
  const [retrying, setRetrying] = useState(false)
  if (auth.loading) return <Loading />
  if (!auth.restoreError) return null
  return (
    <Card>
      <ErrorMessage>{auth.restoreError}</ErrorMessage>
      <Button disabled={retrying} onClick={async () => {
        setRetrying(true)
        try { await auth.restore() } finally { setRetrying(false) }
      }}>Tentar novamente</Button>
    </Card>
  )
}

const showSignup = import.meta.env.MODE !== 'vercel'

function AccessForm({ signup = false }: { signup?: boolean }) {
  const auth = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [demoAvailable, setDemoAvailable] = useState(false)
  useEffect(() => {
    const controller = new AbortController()
    void api.get('/auth/demo', { signal: controller.signal }).then(response => {
      setDemoAvailable(response.data.resultado?.[0]?.disponivel === true)
    }).catch(() => {})
    return () => controller.abort()
  }, [])
  const [googleEnabled, setGoogleEnabled] = useState(false)
  useEffect(() => {
    if (signup) return
    const controller = new AbortController()
    void api.get('/auth/providers', { signal: controller.signal }).then(response => {
      setGoogleEnabled(response.data.resultado?.[0]?.google === true)
    }).catch(() => {})
    return () => controller.abort()
  }, [signup])
  if (auth.loading) return <SessionStatus />
  if (auth.user) return <Navigate to="/dashboard" replace />

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    const fields = new FormData(event.currentTarget)
    const credentials = { email: String(fields.get('email')), senha: String(fields.get('senha')) }
    if (new TextEncoder().encode(credentials.senha).length > 72) {
      setError('A senha deve ter até 72 bytes em UTF-8.')
      return
    }
    setBusy(true)
    setError('')
    try {
      if (signup) {
        await auth.register({ ...credentials, nome: String(fields.get('nome')) })
        navigate('/login', { replace: true, state: { registered: true } })
      } else {
        await auth.login(credentials)
        navigate('/dashboard', { replace: true })
      }
    } catch (failure) {
      setError(errorMessage(failure))
    } finally {
      setBusy(false)
    }
  }

  return (
    <AuthLayout>
      <Intro as="aside">
        <h2>Trabalho em equipe</h2>
        <p>Organize projetos, acompanhe prazos e mova tarefas no quadro compartilhado.</p>
      </Intro>
      <FormCard>
        <h1>{signup ? 'Criar conta' : 'Entrar'}</h1>
        {!signup && location.state?.registered && <p role="status">Conta criada. Entre para continuar.</p>}
        {(error || auth.restoreError) && <ErrorMessage>{error || auth.restoreError}</ErrorMessage>}
        <Form onSubmit={submit} aria-busy={busy}>
          {signup && <Input label="Nome" name="nome" autoComplete="name" minLength={2} maxLength={100} required />}
          <Input label="E-mail" name="email" type="email" autoComplete="email" maxLength={254} required />
          <Input label="Senha" name="senha" type="password" autoComplete={signup ? 'new-password' : 'current-password'}
            minLength={12} maxLength={72} required aria-describedby={signup ? 'password-help' : undefined} />
          {signup && <Muted id="password-help">Use pelo menos 12 caracteres e até 72 bytes.</Muted>}
          <Button type="submit" disabled={busy}>{busy ? 'Aguarde…' : signup ? 'Criar conta' : 'Entrar'}</Button>
        </Form>
    {!signup && demoAvailable && <Button type="button" disabled={busy} onClick={async () => {
      setBusy(true)
      setError('')
      try { await auth.demo() }
      catch (failure) { setError(errorMessage(failure)) }
      finally { setBusy(false) }
    }}>Experimentar demonstração</Button>}
        {!signup && googleEnabled && <a href={api.defaults.baseURL + '/auth/google/start'}>Continuar com Google</a>}
        {!signup && new URLSearchParams(location.search).has('google') && <ErrorMessage>Não foi possível entrar com Google.</ErrorMessage>}
        {signup && <p>Já tem conta? <Link to="/login">Entrar</Link></p>}
        {!signup && showSignup && <p>Primeiro acesso? <Link to="/cadastro">Criar conta</Link></p>}
      </FormCard>
    </AuthLayout>
  )
}

function ProtectedRoute() {
  const auth = useAuth()
  if (auth.loading || auth.restoreError) return <SessionStatus />
  return auth.user ? <Outlet /> : <Navigate to="/login" replace />
}

function App() {
  return (
    <ThemeProvider theme={theme}>
      <GlobalStyle />
      <BrowserRouter>
        <AuthProvider>
          <Header><Link to="/">TaskManager</Link></Header>
          <Main>
            <Routes>
              <Route path="/" element={<Navigate to="/dashboard" replace />} />
              <Route path="/login" element={<AccessForm key="login" />} />
              <Route path="/cadastro" element={showSignup ? <AccessForm key="signup" signup /> : <Navigate to="/login" replace />} />
              <Route element={<ProtectedRoute />}><Route path="/dashboard" element={<Board />} /></Route>
              <Route path="*" element={<Card><h1>Página não encontrada</h1><Link to="/">Voltar ao início</Link></Card>} />
            </Routes>
          </Main>
        </AuthProvider>
      </BrowserRouter>
    </ThemeProvider>
  )
}

createRoot(document.getElementById('root')!).render(<App />)

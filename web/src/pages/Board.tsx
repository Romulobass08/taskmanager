import { lazy, Suspense, useContext, useEffect, useRef, useState, type FormEvent } from 'react'
import { Activity, BookOpen, Boxes, CheckCheck, ChevronRight, CircleHelp, FlaskConical, Folder, LayoutDashboard, LayoutPanelLeft, LogOut, PanelLeftClose, Plus, Radio, RotateCcw, Search, Settings, Users } from 'lucide-react'

import { HowItWorks, Tour } from './BoardGuide.js'
import { Avatar, Kanban } from './Kanban.js'
import { moveTask, priorities, shortDate, stages, type Activity as ActivityEntry, type Move, type Project, type Status, type Task, type TaskPage } from './board-data.js'
import { io } from 'socket.io-client'
import { api, AuthContext, errorMessage } from '../auth.js'
import { Button, ErrorMessage, Modal } from '../components.js'
import { Shell, Sidebar, Content, Row, SoftButton, Panel, StackedForm, Brand, ProjectHeader, Toolbar, Topbar } from './Board.styles.js'

import { boardFixture } from './board-fixture.js'
import { Link } from 'react-router-dom'

const Dashboard = lazy(() => import('./Dashboard.js').then(module => ({ default: module.Dashboard })))

const roles = { proprietario: 'Proprietário', administrador: 'Administrador', membro: 'Membro', visualizador: 'Visualizador' }
type Role = keyof typeof roles
type Workspace = { id: number; nome: string; papel: Role }
type Member = { id: number; nome: string; papel: Role }
type Comment = { id: number; nome: string; texto: string }
type Detail = { comentarios: Comment[]; historico: ActivityEntry[] }
type Dialog = 'workspace' | 'workspace-name' | 'projeto' | 'editar-projeto' | 'tarefa' | 'detalhe' | 'membros' | 'sair'

export function Board({ local = false }: { local?: boolean }) {
  const auth = useContext(AuthContext)
  const [workspaces, setWorkspaces] = useState<Workspace[]>([])
  const [workspaceId, setWorkspaceId] = useState(0)
  const [projects, setProjects] = useState<Project[]>([])
  const [projectId, setProjectId] = useState(0)
  const [members, setMembers] = useState<Member[]>([])
  const [activity, setActivity] = useState<ActivityEntry[]>([])
  const [tasks, setTasks] = useState<Task[]>([])
  const [hasMore, setHasMore] = useState(false)
  const [filter, setFilter] = useState({ busca: '', status: '', prioridade: '', responsavelId: '', ate: '' })
  const [page, setPage] = useState(1)
  const [revision, setRevision] = useState(0)
  const [online, setOnline] = useState(false)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [dialog, setDialog] = useState<Dialog | null>(null)
  const [selected, setSelected] = useState<Task | null>(null)
  const [detail, setDetail] = useState<Detail | null>(null)
  const lastEvent = useRef('')
  const [view, setView] = useState<'board' | 'overview' | 'guide'>('board')
  const [collapsed, setCollapsed] = useState(() => window.matchMedia('(max-width: 820px)').matches)
  const [tour, setTour] = useState<number | null>(null)
  const [resumeTour, setResumeTour] = useState(0)
  const [simulation, setSimulation] = useState(false)
  const [moves, setMoves] = useState<Record<number, Move[]>>({})
  const [workspaceTasks, setWorkspaceTasks] = useState<Record<number, Task[]> | null>(null)
  const [overviewError, setOverviewError] = useState('')
  const [taskLoading, setTaskLoading] = useState(true)
  const [workspaceLoading, setWorkspaceLoading] = useState(false)
  const [pendingMove, setPendingMove] = useState<(Move & { project: number }) | null>(null)
  const moveInFlight = useRef(false)
  const demo = local || auth?.user?.email === 'demo@taskmanager.example.test'
  const simulating = demo && simulation
  const needsWorkspaceTasks = view === 'overview' || simulating
  const current = workspaces.find(item => item.id === workspaceId)
  const project = projects.find(item => item.id === projectId)
  const writable = Boolean(current && current.papel !== 'visualizador' && !project?.arquivado)
  const manager = current?.papel === 'proprietario' || current?.papel === 'administrador'
  const base = '/workspaces/' + workspaceId
  const taskPath = base + '/projetos/' + projectId + '/tarefas'
  const headers = { Authorization: 'Bearer ' + auth?.token }

  async function load<T>(path: string, signal: AbortSignal, params?: object) {
    if (local) return boardFixture(path, params) as T[]
    const response = await api.get<{ resultado: T[] }>(path, { headers, signal, params })
    return response.data.resultado
  }

  useEffect(() => {
    if (!local && !auth?.token) return
    const controller = new AbortController()
    load<Workspace>('/workspaces', controller.signal).then(rows => {
      setWorkspaces(rows)
      setWorkspaceId(previous => rows.some(row => row.id === previous) ? previous : (rows[0]?.id ?? 0))
    }).catch(failure => { if (!controller.signal.aborted) setError(errorMessage(failure)) })
      .finally(() => { if (!controller.signal.aborted) setLoading(false) })
    return () => controller.abort()
  }, [auth?.token, revision])

  useEffect(() => {
    if (!workspaceId || (!local && !auth?.token)) return
    const controller = new AbortController()
    setWorkspaceLoading(true)
    Promise.all([
      load<Project>(base + '/projetos', controller.signal),
      load<Member>(base + '/membros', controller.signal),
      load<ActivityEntry>(base + '/atividade', controller.signal),
    ]).then(([rows, memberRows, recent]) => {
      setProjects(rows)
      setMembers(memberRows)
      setActivity(recent)
      setProjectId(previous => rows.some(row => row.id === previous) ? previous : (rows[0]?.id ?? 0))
    }).catch(failure => { if (!controller.signal.aborted) setError(errorMessage(failure)) })
      .finally(() => { if (!controller.signal.aborted) setWorkspaceLoading(false) })
    return () => controller.abort()
  }, [workspaceId, auth?.token, revision])

  useEffect(() => {
    if (!workspaceId || !projectId || (!local && !auth?.token)) return
    const controller = new AbortController()
    setTaskLoading(true)
    const params = { ...Object.fromEntries(Object.entries(filter).filter(([, value]) => value)), pagina: page }
    load<TaskPage>(taskPath, controller.signal, params).then(([result]) => {
      setTasks(result.tarefas)
      setHasMore(result.temMais)
      setPendingMove(null)
    }).catch(failure => { if (!controller.signal.aborted) { setPendingMove(null); setError(errorMessage(failure)) } })
      .finally(() => { if (!controller.signal.aborted) setTaskLoading(false) })
    return () => controller.abort()
  }, [workspaceId, projectId, auth?.token, filter, page, revision])

  useEffect(() => {
    if (!needsWorkspaceTasks || !workspaceId || (!local && !auth?.token) || workspaceLoading) return
    const controller = new AbortController()
    setOverviewError('')
    Promise.all(projects.filter(item => !item.arquivado || (simulating && item.id === projectId)).map(async item => {
      const list: Task[] = []
      let pageNumber = 1
      let more = true
      while (more && !controller.signal.aborted) {
        const [result] = await load<TaskPage>(base + '/projetos/' + item.id + '/tarefas', controller.signal, { pagina: pageNumber })
        list.push(...result.tarefas)
        more = result.temMais
        pageNumber += 1
      }
      return [item.id, list] as const
    })).then(entries => { if (!controller.signal.aborted) setWorkspaceTasks(Object.fromEntries(entries)) })
      .catch(failure => { if (!controller.signal.aborted) setOverviewError(errorMessage(failure)) })
    return () => controller.abort()
  }, [needsWorkspaceTasks, projects, workspaceId, auth?.token, workspaceLoading, simulating, projectId])

  useEffect(() => {
    if (local || !workspaceId || !auth?.token) return
    const origin = import.meta.env.MODE === 'vercel' ? import.meta.env.VITE_SOCKET_ORIGIN : 'http://localhost:3003'
    if (!origin) return
    const socket = io(origin, { autoConnect: false, transports: ['websocket'], auth: { token: auth?.token } })
    socket.on('connect', () => socket.emit('workspace:assinar', workspaceId, (ok: boolean) => {
      setOnline(ok)
      if (ok) setRevision(previous => previous + 1)
    }))
    socket.on('disconnect', () => setOnline(false))
    socket.on('connect_error', () => setOnline(false))
    socket.on('workspace:alterado', (event: { id: string; workspace: number }) => {
      if (event.workspace !== workspaceId || event.id === lastEvent.current) return
      lastEvent.current = event.id
      setRevision(previous => previous + 1)
    })
    socket.connect()
    return () => { socket.removeAllListeners(); socket.disconnect(); setOnline(false) }
  }, [workspaceId, auth?.token])

  useEffect(() => {
    if (dialog !== 'detalhe' || !selected || !projectId) return
    const controller = new AbortController()
    load<Detail>(taskPath + '/' + selected.id + '/comentarios', controller.signal).then(([value]) => setDetail(value))
      .catch(failure => { if (!controller.signal.aborted) setError(errorMessage(failure)) })
    return () => controller.abort()
  }, [dialog, selected?.id, projectId, auth?.token, revision])

  async function mutate(method: 'post' | 'patch' | 'delete', path: string, data?: object, close = true) {
    if (busy || local) return
    setBusy(true)
    setError('')
    try {
      await api.request({ method, url: path, data, headers })
      setRevision(previous => previous + 1)
      if (close) setDialog(null)
      return true
    } catch (failure) {
      setError(errorMessage(failure))
      setRevision(previous => previous + 1)
    } finally { setBusy(false) }
  }

  function chooseWorkspace(next: number) {
    if (next === workspaceId) return
    setWorkspaceId(next)
    setWorkspaceTasks(null)
    setMembers([])
    setActivity([])
    setWorkspaceLoading(true)
    setProjects([])
    setTasks([])
    setProjectId(0)
    setPage(1)
    setDialog(null)
  }

  function chooseProject(next: number) {
    setView('board')
    if (window.matchMedia('(max-width: 820px)').matches) setCollapsed(true)
    if (next === projectId) return
    setProjectId(next)
    setPage(1)
    setTasks([])
    setTaskLoading(true)
    setDialog(null)
  }

  async function move(task: Task, status: Status, before?: number) {
    if (before === task.id || busy || moveInFlight.current || (!writable && !simulating)) return
    const change = { id: task.id, status, before }
    if (simulating) {
      setMoves(previous => ({ ...previous, [projectId]: [...(previous[projectId] ?? []), change] }))
      return
    }
    moveInFlight.current = true
    setPendingMove({ ...change, project: projectId })
    try {
      if (!(await mutate('patch', taskPath + '/' + task.id + '/ordem', { status, versao: task.versao, antesDe: before }, false))) {
        setPendingMove(null)
      }
    } finally {
      moveInFlight.current = false
    }
  }

  function submitTask(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const values = new FormData(event.currentTarget)
    const payload = {
      titulo: String(values.get('titulo')), descricao: String(values.get('descricao')),
      responsavelId: Number(values.get('responsavelId')) || null,
      prioridade: String(values.get('prioridade')), prazo: String(values.get('prazo')) || null,
      etiquetas: String(values.get('etiquetas')).split(',').map(tag => tag.trim()).filter(Boolean),
      ...(selected ? { versao: selected.versao } : {}),
    }
    void mutate(selected ? 'patch' : 'post', selected ? taskPath + '/' + selected.id : taskPath, payload)
  }

  const dashboardTasks = Object.fromEntries(Object.entries(workspaceTasks ?? {}).map(([id, list]) => [
    id, simulating ? (moves[Number(id)] ?? []).reduce(moveTask, list) : list,
  ]))
  const simulatedTasks = dashboardTasks[projectId] ?? []
  const visibleTasks = simulating ? simulatedTasks.filter(task =>
    (!filter.busca || (task.titulo + ' ' + task.descricao).toLocaleLowerCase().includes(filter.busca.toLocaleLowerCase())) &&
    (!filter.status || task.status === filter.status) &&
    (!filter.prioridade || task.prioridade === filter.prioridade) &&
    (!filter.responsavelId || task.responsavelId === Number(filter.responsavelId)) &&
    (!filter.ate || (task.prazo && task.prazo <= filter.ate))) :
    pendingMove?.project === projectId ? moveTask(tasks, pendingMove) : tasks
  const collaborators = members.filter(member => member.papel !== 'visualizador')
  const projectTotal = simulating ? simulatedTasks.length : Number(project?.tarefas ?? 0)
  const projectDone = simulating ? simulatedTasks.filter(task => task.status === 'concluido').length : Number(project?.concluidas ?? 0)
  const projectPercent = projectTotal ? Math.round(100 * projectDone / projectTotal) : 0
  const activeTitle = view === 'overview' ? 'Visão geral' : view === 'guide' ? 'Como funciona' : project?.nome ?? 'Quadro Kanban'

  function show(next: typeof view) {
    setView(next)
    if (window.matchMedia('(max-width: 820px)').matches) setCollapsed(true)
  }

  function tryBoard() {
    setTour(null)
    if (demo) setSimulation(true)
    show('board')
  }

  return <Shell data-collapsed={collapsed}>
    <Sidebar aria-label="Navegação de workspaces e projetos" hidden={collapsed}>
      <Brand><span aria-hidden="true"><i /><i /><i /></span> TaskManager</Brand>
      <label className="workspace-picker"><span>Workspace</span>
        <select title={current?.nome} aria-label="Workspace" value={workspaceId} onChange={event => chooseWorkspace(Number(event.target.value))}>
          {!workspaceId && <option value={0}>Selecionar workspace</option>}
          {workspaces.map(item => <option key={item.id} value={item.id}>{item.nome}</option>)}
        </select>
      </label>
      {current && <small className="role">{roles[current.papel]}</small>}
      <nav aria-label="Seções">
        <SoftButton aria-pressed={view === 'overview'} onClick={() => show('overview')}><LayoutDashboard size={17} />Visão geral</SoftButton>
        <SoftButton aria-pressed={view === 'board'} onClick={() => show('board')}><LayoutPanelLeft size={17} />Quadro Kanban</SoftButton>
        {current && <SoftButton onClick={() => setDialog('membros')}><Users size={17} />Membros</SoftButton>}
      </nav>
      <div className="side-label">Projetos</div>
      <nav aria-label="Projetos">
        {projects.map(item => <SoftButton key={item.id} aria-current={item.id === projectId && view === 'board' ? 'page' : undefined}
          onClick={() => chooseProject(item.id)}><Folder size={16} />{item.nome}{Boolean(item.arquivado) && ' · Arquivado'}</SoftButton>)}
        {current && current.papel !== 'visualizador' && <SoftButton onClick={() => setDialog('projeto')}><Plus size={16} />Novo projeto</SoftButton>}
      </nav>
      <div className="side-bottom">
        {!demo && <SoftButton onClick={() => setDialog('workspace')}><Plus size={16} />Novo workspace</SoftButton>}
        {manager && <SoftButton onClick={() => setDialog('workspace-name')}><Settings size={16} />Editar workspace</SoftButton>}
        <SoftButton aria-pressed={view === 'guide'} onClick={() => show('guide')}><BookOpen size={17} />Como funciona</SoftButton>
        <div className="account"><Avatar name={auth?.user?.nome ?? 'Usuário'} /><span>{auth?.user?.nome}<small>{demo ? 'Demonstração pública' : 'Minha conta'}</small></span>
          {local ? <Link to="/login">Acesso operacional</Link> : <SoftButton title="Sair" aria-label="Sair" onClick={() => setDialog('sair')}><LogOut size={16} /></SoftButton>}</div>
      </div>
    </Sidebar>
    <Content>
      <Topbar>
        <Row><SoftButton className="icon-button" aria-label={collapsed ? 'Abrir navegação' : 'Recolher navegação'}
          aria-expanded={!collapsed} onClick={() => setCollapsed(value => !value)}><PanelLeftClose size={18} /></SoftButton>
          <span className="breadcrumb"><Boxes size={15} /> {current?.nome ?? 'TaskManager'} <ChevronRight size={13} /> <strong>{activeTitle}</strong></span></Row>
        <Row>{local && <Link to="/login">Acesso operacional</Link>}{current && <span className="connection" data-online={online} role="status"><Radio size={14} />{local ? 'Dados fictícios' : online ? 'Ao vivo' : 'Offline'}</span>}
          <SoftButton onClick={() => setTour(resumeTour)}><CircleHelp size={16} />{resumeTour ? 'Continuar tour' : 'Conheça o sistema'}</SoftButton></Row>
      </Topbar>
      <div className="page-body">
        {error && !dialog && <Row><ErrorMessage>{error}</ErrorMessage><SoftButton onClick={() => { setError(''); setRevision(value => value + 1) }}>Tentar novamente</SoftButton></Row>}
        {(loading || (workspaceLoading && !projects.length)) && <Panel role="status">Carregando workspace…</Panel>}
        {!current && !loading && !error && view !== 'guide' && <Panel>Crie um workspace para organizar seus projetos.</Panel>}
        {demo && current && view !== 'guide' && <div className="simulation">
          <Row><FlaskConical size={17} /><strong>{simulation ? 'Simulação interativa' : 'Demonstração pública'}</strong>
            <small>{simulation ? 'As mudanças ficam neste navegador durante a sessão.' : 'Explore os projetos fictícios e teste o fluxo do quadro.'}</small></Row>
          <Row>{simulation && <SoftButton onClick={() => setMoves({})}><RotateCcw size={15} />Restaurar cenário</SoftButton>}
            <SoftButton onClick={() => { if (simulation) { setSimulation(false); setMoves({}) } else tryBoard() }}>
              {simulation ? 'Encerrar simulação' : 'Experimentar Kanban'}</SoftButton></Row>
        </div>}
        {view === 'guide' && <><ProjectHeader><div><h1>Como funciona</h1><p>Da organização das equipes à entrega das tarefas.</p></div></ProjectHeader><HowItWorks /></>}
        {view === 'overview' && current && <>
          <ProjectHeader><div><h1>Visão geral</h1><p>Produtividade e prazos de {current.nome}</p></div><Activity size={29} /></ProjectHeader>
          {overviewError ? <Row><ErrorMessage>{overviewError}</ErrorMessage><SoftButton onClick={() => setRevision(value => value + 1)}>Tentar novamente</SoftButton></Row> :
            workspaceTasks ? <Suspense fallback={<Panel role="status">Carregando gráficos…</Panel>}>
              <Dashboard projects={projects} tasks={dashboardTasks} activity={activity} open={chooseProject} />
            </Suspense> :
              <Panel role="status">Carregando indicadores…</Panel>}
        </>}
        {view === 'board' && current && !project && !workspaceLoading && !error && <Panel>Nenhum projeto neste workspace.</Panel>}
        {view === 'board' && project && <>
          <ProjectHeader>
            <div className="project-title"><span className="project-icon"><Folder size={24} /></span><div><h1>{project.nome}</h1>
              {project.descricao && <p>{project.descricao}</p>}</div></div>
            <Row>
              <div className="team" aria-label="Colaboradores do workspace">{collaborators.slice(0, 5).map(member => <Avatar key={member.id} name={member.nome} />)}
                {collaborators.length > 5 && <button className="avatar" title="Ver colaboradores" onClick={() => setDialog('membros')}>+{collaborators.length - 5}</button>}</div>
              <div className="project-progress"><span><CheckCheck size={15} /> {projectDone}/{projectTotal} concluídas <strong>{projectPercent}%</strong></span>
                <progress aria-label="Conclusão do projeto" max={projectTotal || 1} value={projectDone} /></div>
              {manager && <SoftButton className="icon-button" title="Editar projeto" aria-label="Editar projeto" onClick={() => setDialog('editar-projeto')}><Settings size={17} /></SoftButton>}
              {writable && <Button onClick={() => { setSelected(null); setDialog('tarefa') }}><Plus size={17} /> Nova tarefa</Button>}
            </Row>
          </ProjectHeader>
          <Toolbar aria-label="Filtros de tarefas">
            <label className="search"><Search size={16} /><input aria-label="Busca" maxLength={150} placeholder="Buscar tarefas…" value={filter.busca} onChange={event => updateFilter('busca', event.target.value)} /></label>
            <label>Status<select value={filter.status} onChange={event => updateFilter('status', event.target.value)}>
              <option value="">Todos</option>{stages.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select></label>
            <label>Prioridade<select value={filter.prioridade} onChange={event => updateFilter('prioridade', event.target.value)}>
              <option value="">Todas</option>{Object.entries(priorities).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select></label>
            <label>Responsável<select value={filter.responsavelId} onChange={event => updateFilter('responsavelId', event.target.value)}>
              <option value="">Todos</option>{members.map(member => <option key={member.id} value={member.id}>{member.nome}</option>)}
            </select></label>
            <label>Prazo até<input type="date" value={filter.ate} onChange={event => updateFilter('ate', event.target.value)} /></label>
          </Toolbar>
          {simulating && overviewError && <Row><ErrorMessage>{overviewError}</ErrorMessage><SoftButton onClick={() => setRevision(value => value + 1)}>Tentar novamente</SoftButton></Row>}
          {(simulating ? !workspaceTasks && !overviewError : taskLoading && !tasks.length && !error) && <Panel role="status">Carregando tarefas…</Panel>}
          <Kanban key={project.id} tasks={visibleTasks} statusFilter={filter.status}
            writable={(simulating && !project.arquivado || writable) && !busy && !pendingMove} move={move}
            open={task => { setSelected(task); setDetail(null); setDialog('detalhe') }} />
          {!simulating && (page > 1 || hasMore) && <Row>
            <SoftButton disabled={page <= 1} onClick={() => setPage(previous => previous - 1)}>Anterior</SoftButton>
            <span>Página {page}</span>
            <SoftButton disabled={!hasMore} onClick={() => setPage(previous => previous + 1)}>Próxima</SoftButton>
          </Row>}
        </>}
      </div>
    </Content>
    {tour !== null && <Tour step={tour} change={setTour} close={() => { setTour(null); setResumeTour(0) }}
      tryBoard={() => { setResumeTour(4); tryBoard() }}
      showOverview={() => { setTour(null); setResumeTour(5); show('overview') }} />}
    {dialog && <Modal drawer={dialog === 'detalhe'} title={dialogTitle()} close={() => { if (!busy) { setDialog(null); setError('') } }}>
      {error && <ErrorMessage>{error}</ErrorMessage>}
      {(dialog === 'workspace' || dialog === 'workspace-name') && <StackedForm onSubmit={event => {
        event.preventDefault()
        const data = new FormData(event.currentTarget)
        void mutate(dialog === 'workspace' ? 'post' : 'patch', dialog === 'workspace' ? '/workspaces' : base,
          { nome: data.get('nome') })
      }}><label>Nome<input name="nome" maxLength={100} required defaultValue={dialog === 'workspace-name' ? current?.nome : ''} /></label>
        <Button disabled={busy}>Salvar</Button>
      </StackedForm>}
      {(dialog === 'projeto' || dialog === 'editar-projeto') && <StackedForm onSubmit={event => {
        event.preventDefault()
        const data = new FormData(event.currentTarget)
        void mutate(dialog === 'projeto' ? 'post' : 'patch', base + '/projetos' + (dialog === 'projeto' ? '' : '/' + projectId),
          { nome: data.get('nome'), descricao: data.get('descricao'), responsavelId: Number(data.get('responsavelId')) || null, arquivado: data.has('arquivado') })
      }}>
        <label>Nome<input name="nome" required maxLength={100} defaultValue={dialog === 'editar-projeto' ? project?.nome : ''} /></label>
        <label>Descrição<textarea name="descricao" maxLength={1000} defaultValue={dialog === 'editar-projeto' ? project?.descricao : ''} /></label>
        <Assignee members={members} current={dialog === 'editar-projeto' ? project?.responsavelId : null} />
        {dialog === 'editar-projeto' && <label><span><input name="arquivado" type="checkbox" defaultChecked={Boolean(project?.arquivado)} /> Arquivar projeto</span></label>}
        <Button disabled={busy}>Salvar</Button>
      </StackedForm>}
      {dialog === 'membros' && <>
        <ul>{members.map(item => <li key={item.id}><Row>{item.nome} · {roles[item.papel]}
          {manager && <SoftButton disabled={busy} onClick={() => {
            if (window.confirm('Remover ' + item.nome + ' deste workspace?')) void mutate('delete', base + '/membros/' + item.id, undefined, false)
          }}>Remover</SoftButton>}</Row></li>)}</ul>
        {manager && <StackedForm onSubmit={event => {
          event.preventDefault()
          const data = new FormData(event.currentTarget)
          void mutate('post', base + '/membros', { email: data.get('email'), papel: data.get('papel') }, false)
        }}><label>E-mail de usuário existente<input name="email" type="email" required /></label>
          <label>Papel<select name="papel" defaultValue="membro">
            {Object.entries(roles).filter(([role]) => current?.papel === 'proprietario' || ['membro', 'visualizador'].includes(role))
              .map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select></label><Button disabled={busy}>Salvar membro</Button></StackedForm>}
      </>}
      {dialog === 'tarefa' && <StackedForm onSubmit={submitTask}>
        <label>Título<input name="titulo" required maxLength={150} defaultValue={selected?.titulo} /></label>
        <label>Descrição<textarea name="descricao" maxLength={2000} defaultValue={selected?.descricao} /></label>
        <Assignee members={members} current={selected?.responsavelId} />
        <label>Prioridade<select name="prioridade" defaultValue={selected?.prioridade ?? 'media'}>
          {Object.entries(priorities).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
        <label>Prazo<input name="prazo" type="date" defaultValue={selected?.prazo ?? ''} /></label>
        <label>Etiquetas separadas por vírgula<input name="etiquetas" maxLength={320} defaultValue={selected?.etiquetas.join(', ')} /></label>
        <Button disabled={busy}>Salvar tarefa</Button>
      </StackedForm>}
      {dialog === 'detalhe' && selected && <>
        <Row className="detail-meta"><span>TM-{selected.id}</span><strong>{priorities[selected.prioridade]}</strong>
          <span>{stages.find(([status]) => status === selected.status)?.[1]}</span></Row>
        <p>{selected.responsavel ? 'Responsável · ' + selected.responsavel : 'Sem responsável'}<br />
          {selected.prazo ? 'Prazo · ' + shortDate(selected.prazo) : 'Sem prazo'}</p>
        <h3>Descrição</h3><p>{selected.descricao || 'Sem descrição.'}</p>
        {writable && <SoftButton onClick={() => setDialog('tarefa')}>Editar tarefa</SoftButton>}
        <h3>Comentários</h3>
        {!detail && !error && <p role="status">Carregando…</p>}
        {detail?.comentarios.length === 0 && <p>Sem comentários.</p>}
        <ul>{detail?.comentarios.map(item => <li key={item.id}><strong>{item.nome}</strong> — {item.texto}</li>)}</ul>
        {writable && <StackedForm onSubmit={event => {
          event.preventDefault()
          const form = event.currentTarget
          const data = new FormData(form)
          void mutate('post', taskPath + '/' + selected.id + '/comentarios', { texto: data.get('texto') }, false).then(saved => { if (saved) form.reset() })
        }}><label>Novo comentário<textarea name="texto" required maxLength={1500} /></label><Button disabled={busy}>Enviar</Button></StackedForm>}
        <h3>Histórico</h3><ul>{detail?.historico.map(item => <li key={item.id}>{item.nome} · {item.acao}</li>)}</ul>
      </>}
      {dialog === 'sair' && <Button onClick={async () => {
        try { await auth?.logout() } catch (failure) { setError(errorMessage(failure)) }
      }}>Confirmar saída</Button>}
    </Modal>}
  </Shell>

  function updateFilter(key: keyof typeof filter, value: string) {
    setFilter(previous => ({ ...previous, [key]: value }))
    setPage(1)
  }

  function dialogTitle() {
    switch (dialog) {
      case 'workspace': return 'Novo workspace'
      case 'workspace-name': return 'Editar workspace'
      case 'projeto': return 'Novo projeto'
      case 'editar-projeto': return 'Editar projeto'
      case 'membros': return 'Membros do workspace'
      case 'sair': return 'Encerrar sessão?'
      case 'detalhe': return selected?.titulo ?? 'Tarefa'
      default: return selected ? 'Editar tarefa' : 'Nova tarefa'
    }
  }
}

function Assignee({ members, current }: { members: Member[]; current?: number | null }) {
  return <label>Responsável<select name="responsavelId" defaultValue={current ?? ''}>
    <option value="">Sem responsável</option>
    {members.map(item => <option key={item.id} value={item.id}>{item.nome}</option>)}
  </select></label>
}

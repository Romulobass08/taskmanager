import { useEffect, useRef, useState, type FormEvent } from 'react'
import { DndContext, PointerSensor, useDraggable, useDroppable, useSensor, useSensors, type DragEndEvent } from '@dnd-kit/core'
import { io } from 'socket.io-client'
import { api, errorMessage, useAuth } from '../auth.js'
import { Button, ErrorMessage, Modal } from '../components.js'
import { Shell, Sidebar, Content, Row, SoftButton, Panel, Columns, Column, TaskCard, StackedForm } from './Board.styles.js'

const stages = [
  ['backlog', 'Backlog'], ['fazer', 'A fazer'], ['andamento', 'Em andamento'],
  ['revisao', 'Em revisão'], ['concluido', 'Concluído'],
] as const
const priorities = { baixa: 'Baixa', media: 'Média', alta: 'Alta', urgente: 'Urgente' }
const roles = { proprietario: 'Proprietário', administrador: 'Administrador', membro: 'Membro', visualizador: 'Visualizador' }
type Status = typeof stages[number][0]
type Role = keyof typeof roles
type Workspace = { id: number; nome: string; papel: Role }
type Member = { id: number; nome: string; papel: Role }
type Project = { id: number; nome: string; descricao: string; responsavelId: number | null; arquivado: number;
  tarefas: number; concluidas: number; emAndamento: number; atrasadas: number } & Record<keyof typeof priorities, number>
type Task = { id: number; titulo: string; descricao: string; responsavelId: number | null; prioridade: keyof typeof priorities;
  status: Status; versao: number; prazo: string | null; responsavel: string | null; etiquetas: string[] }
type Activity = { id: number; nome: string; acao: string; titulo?: string }
type Comment = { id: number; nome: string; texto: string }
type TaskPage = { tarefas: Task[]; temMais: boolean }
type Detail = { comentarios: Comment[]; historico: Activity[] }
type Dialog = 'workspace' | 'workspace-name' | 'projeto' | 'editar-projeto' | 'tarefa' | 'detalhe' | 'membros' | 'sair'

export function Board() {
  const auth = useAuth()
  const [workspaces, setWorkspaces] = useState<Workspace[]>([])
  const [workspaceId, setWorkspaceId] = useState(0)
  const [projects, setProjects] = useState<Project[]>([])
  const [projectId, setProjectId] = useState(0)
  const [members, setMembers] = useState<Member[]>([])
  const [activity, setActivity] = useState<Activity[]>([])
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
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 7 } }))
  const current = workspaces.find(item => item.id === workspaceId)
  const project = projects.find(item => item.id === projectId)
  const writable = Boolean(current && current.papel !== 'visualizador' && !project?.arquivado)
  const manager = current?.papel === 'proprietario' || current?.papel === 'administrador'
  const base = '/workspaces/' + workspaceId
  const taskPath = base + '/projetos/' + projectId + '/tarefas'
  const headers = { Authorization: 'Bearer ' + auth.token }

  async function load<T>(path: string, signal: AbortSignal, params?: object) {
    const response = await api.get<{ resultado: T[] }>(path, { headers, signal, params })
    return response.data.resultado
  }

  useEffect(() => {
    if (!auth.token) return
    const controller = new AbortController()
    load<Workspace>('/workspaces', controller.signal).then(rows => {
      setWorkspaces(rows)
      setWorkspaceId(previous => rows.some(row => row.id === previous) ? previous : (rows[0]?.id ?? 0))
    }).catch(failure => { if (!controller.signal.aborted) setError(errorMessage(failure)) })
      .finally(() => { if (!controller.signal.aborted) setLoading(false) })
    return () => controller.abort()
  }, [auth.token, revision])

  useEffect(() => {
    if (!workspaceId || !auth.token) return
    const controller = new AbortController()
    Promise.all([
      load<Project>(base + '/projetos', controller.signal),
      load<Member>(base + '/membros', controller.signal),
      load<Activity>(base + '/atividade', controller.signal),
    ]).then(([rows, memberRows, recent]) => {
      setProjects(rows)
      setMembers(memberRows)
      setActivity(recent)
      setProjectId(previous => rows.some(row => row.id === previous) ? previous : (rows[0]?.id ?? 0))
    }).catch(failure => { if (!controller.signal.aborted) setError(errorMessage(failure)) })
    return () => controller.abort()
  }, [workspaceId, auth.token, revision])

  useEffect(() => {
    if (!workspaceId || !projectId || !auth.token) return
    const controller = new AbortController()
    const params = { ...Object.fromEntries(Object.entries(filter).filter(([, value]) => value)), pagina: page }
    load<TaskPage>(taskPath, controller.signal, params).then(([result]) => {
      setTasks(result.tarefas)
      setHasMore(result.temMais)
    }).catch(failure => { if (!controller.signal.aborted) setError(errorMessage(failure)) })
    return () => controller.abort()
  }, [workspaceId, projectId, auth.token, filter, page, revision])

  useEffect(() => {
    if (!workspaceId || !auth.token) return
    const origin = import.meta.env.MODE === 'vercel' ? import.meta.env.VITE_SOCKET_ORIGIN : 'http://localhost:3003'
    if (!origin) return
    const socket = io(origin, { autoConnect: false, transports: ['websocket'], auth: { token: auth.token } })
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
  }, [workspaceId, auth.token])

  useEffect(() => {
    if (dialog !== 'detalhe' || !selected || !projectId) return
    const controller = new AbortController()
    load<Detail>(taskPath + '/' + selected.id + '/comentarios', controller.signal).then(([value]) => setDetail(value))
      .catch(failure => { if (!controller.signal.aborted) setError(errorMessage(failure)) })
    return () => controller.abort()
  }, [dialog, selected?.id, projectId, auth.token, revision])

  async function mutate(method: 'post' | 'patch' | 'delete', path: string, data?: object, close = true) {
    if (busy) return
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
    setWorkspaceId(next)
    setProjects([])
    setTasks([])
    setProjectId(0)
    setPage(1)
    setDialog(null)
  }

  function chooseProject(next: number) {
    setProjectId(next)
    setPage(1)
    setTasks([])
    setDialog(null)
  }

  function move(task: Task, status: Status, before?: number) {
    if (!writable || before === task.id) return
    void mutate('patch', taskPath + '/' + task.id + '/ordem', { status, versao: task.versao, antesDe: before }, false)
  }

  function drop(event: DragEndEvent) {
    const task = tasks.find(item => item.id === event.active.id)
    const destination = event.over?.data.current as { status?: Status; before?: number } | undefined
    if (task && destination?.status) move(task, destination.status, destination.before)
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

  const taskTotals = projects.filter(item => !item.arquivado).reduce((total, item) => ({
    count: total.count + Number(item.tarefas), done: total.done + Number(item.concluidas),
    late: total.late + Number(item.atrasadas), working: total.working + Number(item.emAndamento),
  }), { count: 0, done: 0, late: 0, working: 0 })

  return <Shell>
    <Sidebar aria-label="Navegação de workspaces e projetos">
      <strong>{auth.user?.nome}</strong>
      <SoftButton onClick={() => setDialog('sair')}>Sair</SoftButton>
      <h2>Workspaces</h2>
      {workspaces.map(item => <SoftButton key={item.id} aria-pressed={workspaceId === item.id}
        onClick={() => chooseWorkspace(item.id)}>{item.nome}</SoftButton>)}
      {auth.user?.email === 'demo@taskmanager.example.test'
        ? <small>Demonstração somente leitura</small>
        : <SoftButton onClick={() => setDialog('workspace')}>Novo workspace</SoftButton>}
      {current && <><small>{roles[current.papel]}</small>
        {manager && <SoftButton onClick={() => setDialog('workspace-name')}>Editar workspace</SoftButton>}
        <SoftButton onClick={() => setDialog('membros')}>Membros</SoftButton>
        <h2>Projetos</h2>
        {projects.map(item => <SoftButton key={item.id} aria-pressed={item.id === projectId}
          onClick={() => chooseProject(item.id)}>{item.nome}{Boolean(item.arquivado) && ' · Arquivado'}</SoftButton>)}
        {current.papel !== 'visualizador' && <SoftButton onClick={() => setDialog('projeto')}>Novo projeto</SoftButton>}
      </>}
    </Sidebar>
    <Content>
      <Row className="board-heading"><div><small>PLANEJAMENTO E ENTREGAS</small><h1>{current?.nome ?? 'TaskManager'}</h1></div>{current && <span role="status">{online ? 'Ao vivo' : 'Offline'}</span>}</Row>
      {error && !dialog && <ErrorMessage>{error}</ErrorMessage>}
      {loading && <p role="status">Carregando workspaces…</p>}
      {!current && !loading && <Panel>Crie um workspace para organizar seus projetos.</Panel>}
      {current && <Panel as="section" aria-label="Resumo do workspace">
        <Row><strong>{projects.filter(item => !item.arquivado).length} projetos</strong>
          <span>{taskTotals.count} tarefas</span><span>{taskTotals.done} concluídas</span>
          <span>{taskTotals.working} em andamento</span><span>{taskTotals.late} atrasadas</span></Row>
        <Row aria-label="Distribuição de prioridades">{Object.entries(priorities).map(([key, label]) =>
          <span key={key}>{label}: {projects.filter(item => !item.arquivado)
            .reduce((sum, item) => sum + Number(item[key as keyof typeof priorities]), 0)}</span>)}</Row>
        {activity.length > 0 && <details><summary>Atividade recente</summary><ul>
          {activity.map(item => <li key={item.id}>{item.nome} · {item.acao} — {item.titulo}</li>)}
        </ul></details>}
      </Panel>}
      {project && <>
        <Panel>
          <Row><h2>{project.nome}</h2>
            <label className="project-progress"><progress max={Math.max(1, Number(project.tarefas))} value={Number(project.concluidas)} />{project.concluidas} de {project.tarefas} concluídas</label>
            {manager && <SoftButton onClick={() => setDialog('editar-projeto')}>Editar projeto</SoftButton>}
            {writable && <Button onClick={() => { setSelected(null); setDialog('tarefa') }}>Nova tarefa</Button>}
          </Row>
          {project.descricao && <p>{project.descricao}</p>}
          <Row>
            <label>Busca<input value={filter.busca} onChange={event => updateFilter('busca', event.target.value)} /></label>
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
          </Row>
        </Panel>
        <DndContext sensors={sensors} onDragEnd={drop}>
          <Columns aria-label="Quadro Kanban">
            {stages.filter(([status]) => !filter.status || filter.status === status).map(([status, label]) =>
              <Stage key={status} status={status} title={label} tasks={tasks.filter(item => item.status === status)}
                writable={writable && !busy} move={move} open={task => { setSelected(task); setDetail(null); setDialog('detalhe') }} />)}
          </Columns>
        </DndContext>
        {(page > 1 || hasMore) && <Row>
          <SoftButton disabled={page <= 1} onClick={() => setPage(previous => previous - 1)}>Anterior</SoftButton>
          <span>Página {page}</span>
          <SoftButton disabled={!hasMore} onClick={() => setPage(previous => previous + 1)}>Próxima</SoftButton>
        </Row>}
      </>}
    </Content>
    {dialog && <Modal title={dialogTitle()} close={() => { if (!busy) { setDialog(null); setError('') } }}>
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
        <p>{selected.descricao || 'Sem descrição.'}</p>
        {writable && <SoftButton onClick={() => setDialog('tarefa')}>Editar tarefa</SoftButton>}
        <h3>Comentários</h3>
        {!detail && <p role="status">Carregando…</p>}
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
        try { await auth.logout() } catch (failure) { setError(errorMessage(failure)) }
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

type StageProps = {
  status: Status; title: string; tasks: Task[]; writable: boolean
  move: (task: Task, status: Status, before?: number) => void; open: (task: Task) => void
}

function Stage({ status, title, tasks, writable, move, open }: StageProps) {
  const drop = useDroppable({ id: 'coluna-' + status, data: { status }, disabled: !writable })
  return <Column ref={drop.setNodeRef} data-over={drop.isOver} data-stage={status}>
    <h2>{title} · {tasks.length}</h2>
    {tasks.length === 0 && <small>Nenhuma tarefa.</small>}
    {tasks.map((task, index) => <Card key={task.id} task={task} previous={tasks[index - 1]} writable={writable} move={move} open={open} />)}
  </Column>
}

function Card({ task, previous, writable, move, open }: {
  task: Task; previous?: Task; writable: boolean; move: StageProps['move']; open: StageProps['open']
}) {
  const drag = useDraggable({ id: task.id, disabled: !writable })
  const drop = useDroppable({ id: 'tarefa-' + task.id, data: { status: task.status, before: task.id }, disabled: !writable })
  const transform = drag.transform ? 'translate(' + drag.transform.x + 'px,' + drag.transform.y + 'px)' : undefined
  return <TaskCard ref={node => { drag.setNodeRef(node); drop.setNodeRef(node) }} style={{ transform }} data-over={drop.isOver}>
    <div className="card-meta"><span>#T{task.id}</span><strong data-priority={task.prioridade}>{priorities[task.prioridade]}</strong></div>
    <SoftButton className="task-title" onClick={() => open(task)}>{task.titulo}</SoftButton>
    {!!task.etiquetas.length && <ul aria-label="Etiquetas">{task.etiquetas.map(label => <li key={label}>{label}</li>)}</ul>}
    <div className="task-footer">
      {task.responsavel ? <span className="task-owner"><span aria-hidden="true" className="avatar">{task.responsavel.split(' ').slice(0, 2).map(name => name[0]).join('')}</span>{task.responsavel}</span> : <small>Sem responsável</small>}
      {task.prazo && <time dateTime={task.prazo} data-late={task.status !== 'concluido' && task.prazo < new Date().toLocaleDateString('sv-SE')}>{task.prazo.split('-').reverse().join('/')}</time>}
    </div>
    {writable && <Row>
      <SoftButton className="handle" aria-label={'Arrastar ' + task.titulo} {...drag.attributes} {...drag.listeners}>↕</SoftButton>
      <select aria-label={'Status de ' + task.titulo} value={task.status} onChange={event => move(task, event.target.value as Status)}>
        {stages.map(([status, title]) => <option value={status} key={status}>{title}</option>)}
      </select>
      {previous && <SoftButton aria-label={'Subir ' + task.titulo} onClick={() => move(task, task.status, previous.id)}>↑</SoftButton>}
    </Row>}
  </TaskCard>
}

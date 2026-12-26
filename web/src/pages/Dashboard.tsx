import { useEffect, useRef } from 'react'
import { Chart, ArcElement, DoughnutController, Tooltip } from 'chart.js'
import { Activity as ActivityIcon, CalendarDays, CheckCheck, CircleDashed, Clock3, FolderKanban, ListTodo, Percent, Users } from 'lucide-react'
import { Panel, Row, Metrics, DashboardPanels } from './Board.styles.js'
import { overdue, priorities, shortDate, stages, type Activity, type Project, type Task } from './board-data.js'

Chart.register(ArcElement, DoughnutController, Tooltip)

function Distribution({ title, rows }: { title: string; rows: { label: string; value: number; color: string }[] }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    if (!canvas.current) return
    const chart = new Chart(canvas.current, {
      type: 'doughnut',
      data: { labels: rows.map(row => row.label), datasets: [{
        data: rows.map(row => row.value), backgroundColor: rows.map(row => row.color), borderWidth: 0, spacing: 3,
      }] },
      options: { cutout: '76%', animation: false },
    })
    return () => chart.destroy()
  }, [rows])
  return <Panel><h2>{title}</h2><div className="distribution">
    {rows.some(row => row.value > 0) && <div className="chart"><canvas ref={canvas} aria-hidden="true" /></div>}
    <ul>{rows.map(row => <li key={row.label}><span><i style={{ background: row.color }} />{row.label}</span><strong>{row.value}</strong></li>)}</ul>
  </div></Panel>
}

export function Dashboard({ projects, tasks, activity, open }: {
  projects: Project[]; tasks: Record<number, Task[]>; activity: Activity[]; open: (id: number) => void
}) {
  const active = projects.filter(project => !project.arquivado)
  const all = active.flatMap(project => (tasks[project.id] ?? []).map(task => ({ ...task, project })))
  const done = all.filter(task => task.status === 'concluido').length
  const completion = all.length ? Math.round(done / all.length * 100) : 0
  const owners = new Map<number | null, { name: string; total: number; done: number }>()
  for (const task of all) {
    const current = owners.get(task.responsavelId) ?? { name: task.responsavel ?? 'Sem responsável', total: 0, done: 0 }
    current.total += 1
    if (task.status === 'concluido') current.done += 1
    owners.set(task.responsavelId, current)
  }
  const upcoming = all.filter(task => task.prazo && task.status !== 'concluido' && !overdue(task))
    .sort((a, b) => a.prazo!.localeCompare(b.prazo!)).slice(0, 5)
  const metrics = [
    ['Projetos ativos', active.length, FolderKanban, '#bc9aff'],
    ['Total de tarefas', all.length, ListTodo, '#80b3ff'],
    ['Concluídas', done, CheckCheck, '#69dfb4'],
    ['Em andamento', all.filter(task => task.status === 'andamento').length, CircleDashed, '#bc9aff'],
    ['Atrasadas', all.filter(task => overdue(task)).length, Clock3, '#ff9da9'],
    ['Conclusão', completion + '%', Percent, '#69dfb4'],
  ] as const
  return <>
    <Metrics>{metrics.map(([label, value, Icon, color]) => <Panel key={label}>
      <Icon size={18} color={color} /><strong>{value}</strong><span>{label}</span>
    </Panel>)}</Metrics>
    <DashboardPanels>
      <Distribution title="Tarefas por status" rows={stages.map(([status, label, , color]) =>
        ({ label, color, value: all.filter(task => task.status === status).length }))} />
      <Distribution title="Tarefas por prioridade" rows={Object.entries(priorities).map(([key, label], index) =>
        ({ label, color: ['#69dfb4', '#80b3ff', '#ffc477', '#ff9da9'][index], value: all.filter(task => task.prioridade === key).length }))} />
      <Panel><h2><FolderKanban size={17} /> Progresso dos projetos</h2>
        {!active.length && <p>Nenhum projeto ativo.</p>}
        {active.map(project => {
          const list = tasks[project.id] ?? []
          const completed = list.filter(task => task.status === 'concluido').length
          return <div key={project.id}><Row className="spread"><button className="text-button" onClick={() => open(project.id)}>{project.nome}</button>
            <small>{completed}/{list.length}</small></Row><progress aria-label={'Progresso de ' + project.nome} max={list.length || 1} value={completed} /></div>
        })}
      </Panel>
      <Panel><h2><Users size={17} /> Produtividade da equipe</h2>
        <p>{done} de {all.length} tarefas concluídas nos projetos ativos.</p>
        {!owners.size && <p>Nenhuma tarefa distribuída.</p>}
        <ul>{[...owners.values()].sort((a, b) => b.total - a.total).map(owner =>
          <li key={owner.name}><span>{owner.name}</span><small>{owner.done} de {owner.total} concluídas</small></li>)}</ul>
      </Panel>
      <Panel><h2><CalendarDays size={17} /> Próximos prazos</h2>
        {!upcoming.length && <p>Nenhum prazo próximo.</p>}
        <ul>{upcoming.map(task => <li key={task.id}><button className="text-button" onClick={() => open(task.project.id)}>{task.titulo}</button>
          <time dateTime={task.prazo!}>{shortDate(task.prazo!)}</time></li>)}</ul>
      </Panel>
      <Panel><h2><ActivityIcon size={17} /> Atividade recente</h2>
        {!activity.length && <p>Nenhuma atividade registrada.</p>}
        <ul>{activity.slice(0, 5).map(item => <li key={item.id}><span><strong>{item.nome}</strong> · {item.acao}{item.titulo && ' — ' + item.titulo}</span></li>)}</ul>
      </Panel>
    </DashboardPanels>
  </>
}

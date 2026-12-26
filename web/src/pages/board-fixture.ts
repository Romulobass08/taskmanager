import { overdue, priorities, stages, type Task } from './board-data.js'

const workspaces = ['Operações', 'Produto', 'Tecnologia'].map((nome, index) => ({ id: index + 1, nome, papel: 'visualizador' }))
const members = ['Lia Prado', 'Caio Luz', 'Iara Fontes', 'Nilo Serra', 'Bela Vieira', 'Davi Reis',
  'Malu Vale', 'Ivo Lima', 'Nina Reis', 'Tom Costa', 'Luna Moura', 'Cora Dias'].map((nome, i) => ({ id: i + 1, nome, papel: 'membro' }))
const names = ['Planejamento de entregas', 'Rotina da operação', 'Evolução do produto', 'Melhorias de experiência', 'Plataforma web', 'Qualidade e testes']
const subjects = ['Revisar critérios de aceite', 'Mapear dependências', 'Validar fluxo de revisão', 'Documentar decisões',
  'Conferir permissões', 'Testar versão mobile', 'Preparar relatório', 'Revisar fila de trabalho']
const priorityKeys = Object.keys(priorities) as Task['prioridade'][]
const tasks: Task[] = Array.from({ length: 80 }, (_, i) => {
  const member = members[i % members.length]
  return { id: i + 1, titulo: subjects[i % subjects.length] + ' · etapa ' + (Math.floor(i / 8) + 1),
    descricao: 'Atividade fictícia do cenário demonstrativo.', responsavelId: member.id, responsavel: member.nome,
    prioridade: priorityKeys[(i + Math.floor(i / 6)) % priorityKeys.length], status: stages[(i + Math.floor(i / 6)) % stages.length][0],
    versao: 1, prazo: null, etiquetas: [i % 2 ? 'revisão' : 'entrega'], comentarios: 0 }
})
const projectTasks = (project: number) => tasks.filter(task => (task.id - 1) % names.length + 1 === project)
const projects = names.map((nome, i) => {
  const items = projectTasks(i + 1)
  return { id: i + 1, nome, descricao: 'Planejamento e acompanhamento de tarefas da equipe fictícia.', responsavelId: i + 1, arquivado: 0,
    tarefas: items.length, concluidas: items.filter(task => task.status === 'concluido').length,
    emAndamento: items.filter(task => task.status === 'andamento').length,
    atrasadas: items.filter(task => overdue(task)).length,
    ...Object.fromEntries(priorityKeys.map(priority => [priority, items.filter(task => task.prioridade === priority).length])) }
})

export function boardFixture(path: string, params?: object): unknown[] {
  if (path === '/workspaces') return workspaces
  const parts = path.split('/')
  const workspace = Number(parts[2])
  const project = Number(parts[4])
  if (path.endsWith('/membros')) return members
  if (path.endsWith('/atividade')) return []
  if (path.endsWith('/projetos')) return projects.filter(item => Math.ceil(item.id / 2) === workspace)
  if (path.endsWith('/comentarios')) return [{ comentarios: [], historico: [] }]
  if (path.endsWith('/tarefas')) {
    const filter = params as { busca?: string; status?: string; prioridade?: string; responsavelId?: string; ate?: string } | undefined
    const results = projectTasks(project).filter(task =>
      (!filter?.busca || (task.titulo + ' ' + task.descricao).toLowerCase().includes(filter.busca.toLowerCase())) &&
      (!filter?.status || task.status === filter.status) &&
      (!filter?.prioridade || task.prioridade === filter.prioridade) &&
      (!filter?.responsavelId || task.responsavelId === Number(filter.responsavelId)) &&
      (!filter?.ate || (task.prazo && task.prazo <= filter.ate)))
    return [{ tarefas: results, temMais: false }]
  }
  throw new Error('Consulta indisponível no cenário fictício.')
}

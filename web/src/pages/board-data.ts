import { Archive, Circle, CircleCheck, CircleDashed, ScanEye } from 'lucide-react'

export const stages = [
  ['backlog', 'Backlog', Archive, '#a6a1bb'],
  ['fazer', 'A fazer', Circle, '#80b3ff'],
  ['andamento', 'Em andamento', CircleDashed, '#bc9aff'],
  ['revisao', 'Em revisão', ScanEye, '#ffc477'],
  ['concluido', 'Concluído', CircleCheck, '#69dfb4'],
] as const

export const priorities = { baixa: 'Baixa', media: 'Média', alta: 'Alta', urgente: 'Urgente' }
export type Status = typeof stages[number][0]
export type Project = { id: number; nome: string; descricao: string; responsavelId: number | null; arquivado: number;
  tarefas: number; concluidas: number; emAndamento: number; atrasadas: number } & Record<keyof typeof priorities, number>
export type Task = { id: number; titulo: string; descricao: string; responsavelId: number | null; prioridade: keyof typeof priorities;
  status: Status; versao: number; prazo: string | null; responsavel: string | null; etiquetas: string[]; comentarios: number }
export type Activity = { id: number; nome: string; acao: string; titulo?: string }
export type TaskPage = { tarefas: Task[]; temMais: boolean }
export type Move = { id: number; status: Status; before?: number }

export function moveTask(tasks: Task[], { id, status, before }: Move) {
  const task = tasks.find(item => item.id === id)
  if (!task || before === id) return tasks
  const remaining = tasks.filter(item => item.id !== id)
  const position = remaining.findIndex(item => item.id === before && item.status === status)
  remaining.splice(position === -1 ? remaining.length : position, 0, { ...task, status })
  return remaining
}

export function overdue(task: Task, today = new Date().toLocaleDateString('sv-SE')) {
  return task.status !== 'concluido' && Boolean(task.prazo && task.prazo < today)
}

export function shortDate(date: string) {
  return new Intl.DateTimeFormat('pt-BR', { day: 'numeric', month: 'short' }).format(new Date(date + 'T12:00:00'))
}

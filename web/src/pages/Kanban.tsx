import { useRef, useState } from 'react'
import { DndContext, DragOverlay, KeyboardSensor, PointerSensor, closestCenter, pointerWithin, useDroppable, useSensor, useSensors, type DragEndEvent, type DragOverEvent, type KeyboardCoordinateGetter, type UniqueIdentifier } from '@dnd-kit/core'
import { SortableContext, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable'
import { ArrowDown, ArrowUp, CalendarDays, GripVertical, MessageSquare, UserRound } from 'lucide-react'
import { Columns, Column, TaskCard, SoftButton } from './Board.styles.js'
import { overdue, priorities, shortDate, stages, type Status, type Task } from './board-data.js'

export function Avatar({ name }: { name: string }) {
  const hue = [...name].reduce((sum, letter) => sum * 31 % 360 + letter.charCodeAt(0), 0) % 360
  return <span className="avatar" title={name} role="img" aria-label={name} style={{ background: 'hsl(' + hue + ' 42% 31%)' }}>
    {name.trim().split(/\s+/).slice(0, 2).map(part => part[0]).join('')}
  </span>
}

type MoveTask = (task: Task, status: Status, before?: number) => void

export function Kanban({ tasks, statusFilter, writable, move, open }: {
  tasks: Task[]; statusFilter: string; writable: boolean; move: MoveTask; open: (task: Task) => void
}) {
  const [active, setActive] = useState<Task | null>(null)
  const keyboardTarget = useRef<UniqueIdentifier | null>(null)
  const filteredStages = stages.filter(([status]) => !statusFilter || statusFilter === status)

  const keyboardCoordinates: KeyboardCoordinateGetter = (event, { active: activeId, currentCoordinates, context }) => {
    const currentId = keyboardTarget.current ?? activeId
    const currentStatus = tasks.find(task => task.id === currentId)?.status ??
      filteredStages.find(([status]) => currentId === 'coluna-' + status)?.[0]
    const stageIndex = filteredStages.findIndex(([status]) => status === currentStatus)
    if (stageIndex < 0 || !context.collisionRect) return
    const column = tasks.filter(task => task.status === currentStatus)
    const index = currentId === 'coluna-' + currentStatus ? column.length : column.findIndex(task => task.id === currentId)
    let nextStatus = currentStatus
    let nextIndex = index
    switch (event.code) {
      case 'ArrowUp': nextIndex -= 1; break
      case 'ArrowDown': nextIndex += 1; break
      case 'ArrowLeft': nextStatus = filteredStages[stageIndex - 1]?.[0]; break
      case 'ArrowRight': nextStatus = filteredStages[stageIndex + 1]?.[0]; break
      default: return
    }
    event.preventDefault()
    if (!nextStatus || nextIndex < 0) return
    const nextColumn = tasks.filter(task => task.status === nextStatus)
    if (nextStatus === currentStatus && nextIndex > nextColumn.length) return
    const nextId = nextColumn[nextIndex]?.id ?? 'coluna-' + nextStatus
    const rect = context.droppableRects.get(nextId)
    if (!rect) return
    keyboardTarget.current = nextId
    return {
      x: currentCoordinates.x + rect.left + rect.width / 2 - context.collisionRect.left - context.collisionRect.width / 2,
      y: currentCoordinates.y + rect.top + rect.height / 2 - context.collisionRect.top - context.collisionRect.height / 2,
    }
  }

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: keyboardCoordinates }),
  )

  const [after, setAfter] = useState<number>()

  function afterTarget(event: DragOverEvent | DragEndEvent) {
    if (!(event.activatorEvent instanceof KeyboardEvent)) return undefined
    const origin = tasks.findIndex(task => task.id === event.active.id)
    const target = tasks.findIndex(task => task.id === event.over?.id)
    if (target > origin && origin >= 0 && tasks[target].status === tasks[origin].status) return tasks[target].id
  }

  function drop(event: DragEndEvent) {
    setActive(null)
    keyboardTarget.current = null
    setAfter(undefined)
    const task = tasks.find(item => item.id === event.active.id)
    const destination = event.over?.data.current as { status?: Status; before?: number } | undefined
    if (!task || !destination?.status) return
    const afterId = afterTarget(event)
    let before = destination.before
    if (afterId) {
      const column = tasks.filter(item => item.status === destination.status)
      before = column[column.findIndex(item => item.id === afterId) + 1]?.id
    }
    move(task, destination.status, before)
  }

  return <DndContext sensors={sensors} collisionDetection={args => {
      if (args.pointerCoordinates) return pointerWithin(args)
      if (keyboardTarget.current !== null) return [{ id: keyboardTarget.current }]
      return closestCenter(args)
    }}
    onDragStart={event => setActive(tasks.find(task => task.id === event.active.id) ?? null)} onDragOver={event => setAfter(afterTarget(event))}
    onDragCancel={() => { keyboardTarget.current = null; setActive(null); setAfter(undefined) }} onDragEnd={drop}
    accessibility={{
      screenReaderInstructions: { draggable: 'Pressione Espaço para selecionar, use as setas para mover, Espaço para soltar e Escape para cancelar.' },
      announcements: {
        onDragStart: () => 'Tarefa selecionada para movimentação.',
        onDragOver: ({ over }) => over ? 'Destino: ' + (stages.find(([status]) => status === over.data.current?.status)?.[1] ?? 'quadro') : 'Fora de uma área de destino.',
        onDragEnd: ({ over }) => over ? 'Movimentação solicitada.' : 'Movimentação cancelada.',
        onDragCancel: () => 'Movimentação cancelada.',
      },
    }}>
    <Columns aria-label="Quadro Kanban" data-dragging={Boolean(active)}>
      {filteredStages.map((stage) =>
        <Stage key={stage[0]} stage={stage} tasks={tasks.filter(item => item.status === stage[0])} writable={writable} move={move} open={open} after={after} />)}
    </Columns>
    <DragOverlay dropAnimation={null}>{active && <TaskCard className="drag-preview">
      <CardContents task={active} />
    </TaskCard>}</DragOverlay>
  </DndContext>
}

function Stage({ stage: [status, title, Icon, color], tasks, writable, move, open, after }: {
  stage: typeof stages[number]; tasks: Task[]; after?: number; writable: boolean; move: MoveTask; open: (task: Task) => void
}) {
  const drop = useDroppable({ id: 'coluna-' + status, data: { status }, disabled: !writable })
  return <Column data-stage={status} style={{ '--stage': color } as React.CSSProperties} aria-label={title}>
    <header><Icon size={17} /><h2>{title}</h2><span>{tasks.length}</span></header>
    <SortableContext items={tasks.map(task => task.id)} strategy={verticalListSortingStrategy}>
      {tasks.map((task, index) =>
        <Card key={task.id} task={task} previous={tasks[index - 1]} next={tasks[index + 1]} afterNext={tasks[index + 2]}
          writable={writable} move={move} open={open} insertAfter={after === task.id} />)}
    </SortableContext>
    {(writable || !tasks.length) && <div className="drop-zone" ref={drop.setNodeRef} data-over={drop.isOver}>
      {tasks.length ? 'Fim da coluna' : 'Nenhuma tarefa'}
    </div>}
  </Column>
}

function CardContents({ task, open, handle }: { task: Task; open?: () => void; handle?: React.ReactNode }) {
  return <>
    <div className="card-meta"><span className="task-id">TM-{task.id}</span>
      <strong data-priority={task.prioridade}>{priorities[task.prioridade]}</strong>{handle}</div>
    {open ? <button type="button" className="task-title" onClick={open}>{task.titulo}</button> : <strong>{task.titulo}</strong>}
    {!!task.etiquetas.length && <ul aria-label="Etiquetas">{[...new Set(task.etiquetas)].map(label => <li key={label}>{label}</li>)}</ul>}
    <div className="task-footer">
      {task.responsavel ? <Avatar name={task.responsavel} /> : <span title="Sem responsável"><UserRound size={15} /></span>}
      {task.prazo && <time dateTime={task.prazo} title={overdue(task) ? 'Prazo atrasado' : 'Prazo'} data-late={overdue(task)}>
        <CalendarDays size={13} /> {shortDate(task.prazo)}{overdue(task) && <span className="sr-only"> · Atrasada</span>}
      </time>}
      <span title="Comentários" aria-label={task.comentarios + ' comentários'}><MessageSquare size={13} /> {task.comentarios}</span>
    </div>
  </>
}

function Card({ task, previous, next, afterNext, writable, move, open, insertAfter }: {
  task: Task; previous?: Task; next?: Task; afterNext?: Task; insertAfter: boolean; writable: boolean; move: MoveTask; open: (task: Task) => void
}) {
  const sortable = useSortable({ id: task.id, data: { status: task.status, before: task.id }, disabled: !writable })
  return <TaskCard ref={sortable.setNodeRef} data-over={sortable.isOver && !sortable.isDragging} data-moving={sortable.isDragging} data-insert-after={insertAfter}>
    <CardContents task={task} open={() => open(task)} handle={writable &&
      <SoftButton className="handle" title="Arrastar tarefa" aria-label={'Arrastar ' + task.titulo}
        ref={sortable.setActivatorNodeRef} {...sortable.attributes} {...sortable.listeners}><GripVertical size={17} /></SoftButton>} />
    {writable && <details className="move-controls"><summary>Mover tarefa</summary><div>
      <select aria-label={'Status de ' + task.titulo} value={task.status} onChange={event => move(task, event.target.value as Status)}>
        {stages.map(([status, title]) => <option value={status} key={status}>{title}</option>)}
      </select>
      <SoftButton disabled={!previous} title="Subir tarefa" aria-label={'Subir ' + task.titulo}
        onClick={() => previous && move(task, task.status, previous.id)}><ArrowUp size={15} /></SoftButton>
      <SoftButton disabled={!next} title="Descer tarefa" aria-label={'Descer ' + task.titulo}
        onClick={() => next && move(task, task.status, afterNext?.id)}><ArrowDown size={15} /></SoftButton>
    </div></details>}
  </TaskCard>
}

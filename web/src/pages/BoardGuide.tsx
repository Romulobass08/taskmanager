import { ArrowRight, Boxes, ClipboardCheck, Database, GitMerge, LayoutDashboard, ListTodo, LockKeyhole, ShieldCheck, Users, Zap } from 'lucide-react'
import { Panel, DashboardPanels, Row } from './Board.styles.js'
import { Button, Modal } from '../components.js'

const steps = [
  [Users, 'Organize suas equipes', 'Um workspace reúne colaboradores, projetos e papéis. Abra Membros para ver quem participa do espaço atual.'],
  [Boxes, 'Separe os projetos por workspace', 'Troque de workspace pelo seletor lateral. A lista de projetos acompanha o espaço selecionado.'],
  [ListTodo, 'Distribua as tarefas', 'Cada cartão pode ter um responsável, prazo, prioridade e etiquetas. Abra uma tarefa para ver a descrição e a conversa da equipe.'],
  [GitMerge, 'Experimente o quadro Kanban', 'Arraste um cartão pela alça até outra coluna ou solte antes de outro cartão para reordenar. Use as setas no modo teclado ou o menu de movimentação no celular.'],
  [LayoutDashboard, 'Acompanhe prazos e produtividade', 'Na Visão geral, compare os projetos, confira a carga por responsável e veja quais prazos estão próximos.'],
  [Zap, 'Colabore em tempo real', 'Quando alguém autorizado move uma tarefa, as sessões conectadas ao mesmo workspace recebem a atualização.'],
] as const

export function Tour({ step, change, close, tryBoard, showOverview }: {
  step: number; change: (step: number) => void; close: () => void; tryBoard: () => void; showOverview: () => void
}) {
  const [Icon, title, description] = steps[step]
  return <Modal title={title} close={close}>
    <p className="tour-indicator"><Icon size={22} /> Etapa {step + 1} de {steps.length}</p>
    <p>{description}</p>
    {step === 3 && <Button onClick={tryBoard}>Experimentar o quadro</Button>}
    {step === 4 && <Button onClick={showOverview}>Abrir visão geral</Button>}
    <Row className="spread">
      <button className="text-button" onClick={step ? () => change(step - 1) : close}>{step ? 'Voltar' : 'Fechar'}</button>
      <Button onClick={step === steps.length - 1 ? close : () => change(step + 1)}>{step === steps.length - 1 ? 'Concluir' : 'Próximo'} <ArrowRight size={15} /></Button>
    </Row>
  </Modal>
}

const principles = [
  [Zap, 'Sincronização ao vivo', 'Uma tarefa movida aparece na nova coluna para as outras pessoas conectadas ao mesmo workspace.'],
  [GitMerge, 'Edições simultâneas', 'Se duas pessoas moverem a mesma tarefa, a segunda recebe a versão atualizada antes de tentar novamente.'],
  [LockKeyhole, 'Isolamento', 'Uma equipe só consegue abrir projetos e receber atualizações dos espaços aos quais pertence.'],
  [ShieldCheck, 'Permissões', 'Administradores gerenciam o espaço, membros colaboram nas tarefas e visualizadores acompanham o trabalho.'],
  [Database, 'Persistência', 'O quadro compartilhado lê o estado gravado no banco, inclusive após atualizar a página.'],
  [ClipboardCheck, 'Testes automatizados', 'Os testes verificam regras como permissões, movimentação e conflitos entre edições.'],
] as const

export function HowItWorks() {
  return <>
    <Panel className="flow" aria-label="Fluxo de organização">
      <span><Users size={18} /> Equipe</span><ArrowRight size={16} /><span><Boxes size={18} /> Workspace</span>
      <ArrowRight size={16} /><span><ListTodo size={18} /> Projetos e tarefas</span>
    </Panel>
    <DashboardPanels>{principles.map(([Icon, title, description]) =>
      <Panel key={title}><h2><Icon size={20} /> {title}</h2><p>{description}</p></Panel>)}</DashboardPanels>
  </>
}

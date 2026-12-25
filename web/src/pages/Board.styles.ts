import { styled } from 'styled-components'

export const Shell = styled.div`
  display: flex; gap: 26px; align-items: flex-start;
  @media (max-width: 900px) { flex-direction: column; }
  button, select, input, textarea { font: inherit; }
  select, input, textarea { color: #212547; border: 1px solid #cbd1e4; border-radius: 8px; padding: 8px 10px; min-width: 0; max-width: 100%; background: white; }
  textarea { resize: vertical; }
  button { cursor: pointer; }
  :focus-visible { outline: 2px solid #5154cc; outline-offset: 2px; }
`
export const Sidebar = styled.aside`
  display: flex; flex-direction: column; gap: 12px; flex: 0 0 240px; width: 100%;
  padding: 18px; background: #fff; border: 1px solid #dce0ee; border-radius: 14px;
  h2 { font-size: 15px; margin: 4px 0; }
  @media (max-width: 900px) { flex: auto; }
`
export const Content = styled.section`
  display: flex; flex: 1 1 auto; flex-direction: column; min-width: 0; width: 100%; gap: 18px;
  h1 { margin: 0; color: #202448; font-size: clamp(1.65rem, 4vw, 2.5rem); }
  h2 { margin: 0; font-size: 1rem; color: #202448; }
  p { margin: 0; }
`
export const Row = styled.div`
  display: flex; gap: 8px; flex-wrap: wrap; align-items: center;
  label { display: flex; flex-direction: column; gap: 4px; font-size: .88rem; color: #44486a; }
`
export const SoftButton = styled.button`
  padding: 8px 12px; border-radius: 8px; border: 1px solid #cbd1e4; background: #fff; color: #262963;
  &:hover { background: #eef0ff; }
  &[aria-pressed="true"] { background: #282a79; color: white; border-color: #282a79; }
`
export const Panel = styled.div`
  display: flex; flex-direction: column; gap: 12px; background: white;
  border: 1px solid #dce0ee; border-radius: 14px; padding: 15px;
`
export const Columns = styled.section`
  display: flex; gap: 12px; overflow-x: auto; scrollbar-color: #adb1db transparent;
  padding-bottom: 12px; align-items: flex-start;
  @media (max-width: 560px) { scroll-snap-type: x proximity; }
`
export const Column = styled.section`
  flex: 1 0 200px; min-height: 230px; display: flex; flex-direction: column; gap: 8px;
  padding: 11px; background: #eff0fa; border: 1px solid #dce0ee; border-radius: 12px; scroll-snap-align: start;
  &[data-over="true"] { border-color: #5558cd; }
  @media (max-width: 560px) { flex-basis: 78%; }
`
export const TaskCard = styled.article`
  padding: 10px; display: flex; flex-direction: column; gap: 8px;
  border: 1px solid #d8dcec; background: white; border-radius: 9px; overflow-wrap: anywhere;
  &[data-over="true"] { border-top: 3px solid #5154cc; }
  small { color: #525776; }
  .handle { touch-action: none; }
`
export const StackedForm = styled.form`
  display: flex; gap: 9px; flex-direction: column;
  label { display: flex; flex-direction: column; gap: 4px; }
`

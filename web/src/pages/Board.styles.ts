import { styled } from 'styled-components'

export const Shell = styled.div`
  display: flex; gap: 26px; align-items: flex-start;
  @media (max-width: 900px) { flex-direction: column; }
  button, select, input, textarea { font: inherit; }
  select, input, textarea { color: #302243; border: 1px solid #D8CDEA; border-radius: 8px; padding: 8px 10px; min-width: 0; max-width: 100%; background: white; }
  textarea { resize: vertical; }
  button { cursor: pointer; }
  :focus-visible { outline: 2px solid #7C3AED; outline-offset: 2px; }
`
export const Sidebar = styled.aside`
  display: flex; flex-direction: column; gap: 12px; flex: 0 0 240px; width: 100%;
  padding: 18px; background: #fff; border: 1px solid #DED5F0; border-radius: 14px;
  h2 { font-size: 15px; margin: 4px 0; }
  @media (max-width: 900px) { flex: auto; }
`
export const Content = styled.section`
  display: flex; flex: 1 1 auto; flex-direction: column; min-width: 0; width: 100%; gap: 18px;
  h1 { margin: 0; color: #2E174F; font-size: clamp(1.65rem, 4vw, 2.5rem); }
  h2 { margin: 0; font-size: 1rem; color: #2E174F; }
  p { margin: 0; }
`
export const Row = styled.div`
  display: flex; gap: 8px; flex-wrap: wrap; align-items: center;
  label { display: flex; flex-direction: column; gap: 4px; font-size: .88rem; color: #57446F; }
`
export const SoftButton = styled.button`
  padding: 8px 12px; border-radius: 8px; border: 1px solid #D8CDEA; background: #fff; color: #5B279F;
  &:hover { background: #F1E9FF; }
  &[aria-pressed="true"] { background: #6D28D9; color: white; border-color: #6D28D9; }
`
export const Panel = styled.div`
  display: flex; flex-direction: column; gap: 12px; background: white;
  border: 1px solid #DED5F0; border-radius: 14px; padding: 15px;
`
export const Columns = styled.section`
  display: flex; gap: 12px; overflow-x: auto; scrollbar-color: #AC96CF transparent;
  padding-bottom: 12px; align-items: flex-start;
  @media (max-width: 560px) { scroll-snap-type: x proximity; }
`
export const Column = styled.section`
  flex: 1 0 200px; min-height: 230px; display: flex; flex-direction: column; gap: 8px;
  padding: 11px; background: #F3ECFC; border: 1px solid #DED5F0; border-radius: 12px; scroll-snap-align: start;
  &[data-over="true"] { border-color: #7C3AED; }
  @media (max-width: 560px) { flex-basis: 78%; }
`
export const TaskCard = styled.article`
  padding: 10px; display: flex; flex-direction: column; gap: 8px;
  border: 1px solid #DDD1F0; background: white; border-radius: 9px; overflow-wrap: anywhere;
  &[data-over="true"] { border-top: 3px solid #7C3AED; }
  small { color: #625276; }
  .handle { touch-action: none; }
`
export const StackedForm = styled.form`
  display: flex; gap: 9px; flex-direction: column;
  label { display: flex; flex-direction: column; gap: 4px; }
`

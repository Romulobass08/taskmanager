import { styled } from 'styled-components'

export const Shell = styled.div`
  display: flex; min-height: 100dvh; align-items: flex-start;
  color-scheme: dark; font-size: 14px;
  svg { flex-shrink: 0; vertical-align: middle; }
  button, select, input, textarea { font: inherit; }
  select, input, textarea {
    color: #ede9fe; border: 1px solid #403850; border-radius: 8px;
    padding: 7px 10px; min-width: 0; max-width: 100%; background: #1b1728;
  }
  textarea { resize: vertical; }
  button, summary { cursor: pointer; }
  button:disabled { cursor: default; opacity: .48; }
  .sr-only { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
  .spread { justify-content: space-between; }
  .text-button { border: 0; color: #c5afff; background: transparent; padding: 2px 0; text-align: left; }
  .text-button:hover { text-decoration: underline; }
  progress { accent-color: #a78bfa; width: 100%; height: 7px; border: 0; border-radius: 20px; overflow: hidden; }
  progress::-webkit-progress-bar { background: #3a314e; }
  progress::-webkit-progress-value { background: linear-gradient(90deg,#7c3aed,#bf9dff); border-radius: 20px; }
  .avatar {
    display: inline-flex; width: 27px; height: 27px; flex: 0 0 27px; align-items: center; justify-content: center;
    border-radius: 50%; font-size: 10px; font-weight: 750; color: white; background: #4b3868; border: 1px solid #ffffff3d;
  }
`

export const Brand = styled.div`
  display: flex; align-items: center; gap: 10px; font-weight: 750; font-size: 17px; letter-spacing: -.035em;
  span { display: inline-flex; place-content: center; align-items: center; gap: 3px; width: 34px; height: 34px;
    border-radius: 10px; background: linear-gradient(145deg,#9c62fa,#6526d1); color: white; box-shadow: 0 3px 12px #7c3aed54; }
  i { display: block; width: 4px; height: 12px; border-radius: 2px; background: #fff; }
  i:first-child { transform: translateY(3px); opacity: .68; }
  i:last-child { transform: translateY(-3px); }
`

export const Sidebar = styled.aside`
  display: flex; flex-direction: column; gap: 14px; flex: 0 0 234px; width: 234px; min-height: 100dvh;
  position: sticky; top: 0; max-height: 100dvh; overflow-y: auto;
  padding: 18px 14px; background: #191625; border-right: 1px solid #302941;
  &[hidden] { display: none; }
  .workspace-picker { color: #c5b9d8; display: flex; flex-direction: column; gap: 5px; font-size: 12px; }
  .workspace-picker select { width: 100%; background: #252033; font-size: 13px; font-weight: 650; }
  .role { color: #ac9fc2; margin-top: -9px; }
  nav, .side-bottom { display: flex; flex-direction: column; gap: 4px; }
  button { justify-content: flex-start; text-align: left; overflow-wrap: anywhere; }
  nav button, .side-bottom > button { border-color: transparent; background: transparent; }
  .side-label { font-size: 11px; color: #b8a9cc; text-transform: uppercase; letter-spacing: .12em; margin: 4px 9px -8px; font-weight: 750; }
  .side-bottom { margin-top: auto; }
  .account { border-top: 1px solid #352b48; padding-top: 12px; margin-top: 8px; display: flex; gap: 8px; align-items: center; }
  .account > span:nth-child(2) { flex: 1; min-width: 0; overflow-wrap: anywhere; }
  .account small { display: block; color: #bcafcc; }
  .account button { padding: 7px; }
  @media (max-width: 820px) {
    position: fixed; z-index: 5; top: 55px; left: 0; width: min(290px, 88vw);
    max-height: calc(100dvh - 55px); min-height: calc(100dvh - 55px); box-shadow: 14px 0 28px #080610a3;
  }
`

export const Content = styled.main`
  flex: 1 1 auto; min-width: 0;
  .page-body { display: flex; flex-direction: column; gap: 15px; padding: 20px clamp(12px, 2vw, 30px) 28px; }
  h1 { margin: 0; font-size: clamp(1.48rem, 2.7vw, 2.2rem); overflow-wrap: anywhere; }
  h2 { margin: 0; font-size: .94rem; }
  p { margin: 0; }
  .simulation {
    border: 1px solid #534071; background: #211a35; border-radius: 11px; padding: 8px 11px;
    display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 8px;
  }
  .simulation svg { color: #c5afff; }
  .simulation small { color: #cbbfdf; }
`

export const Row = styled.div`
  display: flex; gap: 8px; flex-wrap: wrap; align-items: center; min-width: 0;
`

export const SoftButton = styled.button`
  display: inline-flex; align-items: center; justify-content: center; gap: 7px; min-height: 34px; max-width: 100%;
  padding: 5px 9px; border-radius: 7px; border: 1px solid #423751; background: #211c30; color: #ddd3f0;
  transition: background .15s, border-color .15s;
  &:hover:not(:disabled) { background: #302645; border-color: #665283; }
  &[aria-pressed="true"], &[aria-current="page"] { background: #39265a; color: #f3eaff; border-color: #61418c; }
`

export const Topbar = styled.header`
  min-height: 55px; padding: 8px clamp(12px, 2vw, 30px); border-bottom: 1px solid #302941;
  display: flex; align-items: center; justify-content: space-between; gap: 8px; background: #181522;
  > div:last-child { justify-content: flex-end; }
  .breadcrumb { display: flex; align-items: center; gap: 7px; color: #b6a9c9; font-size: 12px; }
  .breadcrumb strong { color: #ede9fe; overflow-wrap: anywhere; }
  .connection { display: inline-flex; align-items: center; gap: 5px; color: #c6b6d7; font-size: 12px; }
  .connection[data-online="true"] { color: #78e2b9; }
  @media (max-width: 820px) {
    position: sticky; top: 0; z-index: 6;
    .breadcrumb { display: none; }
  }
`

export const Panel = styled.div`
  display: flex; flex-direction: column; gap: 10px; background: #211d30;
  border: 1px solid #383046; border-radius: 12px; padding: 15px; min-width: 0;
  h2 { display: flex; align-items: center; gap: 7px; }
  h2 svg { color: #ba9aff; }
  p { color: #c6bad8; }
  &.flow { flex-direction: row; align-items: center; flex-wrap: wrap; gap: 10px; }
  &.flow span { display: inline-flex; align-items: center; gap: 6px; background: #322548; padding: 7px 10px; border-radius: 7px; }
`

export const ProjectHeader = styled.header`
  display: flex; flex-wrap: wrap; gap: 16px; align-items: center; justify-content: space-between;
  border: 1px solid #403351; border-radius: 14px; padding: clamp(14px, 2vw, 24px);
  background: radial-gradient(ellipse at 0% 0%,#372450 0%,transparent 73%), #211d30;
  .project-title { display: flex; align-items: center; gap: 13px; flex: 1 1 290px; min-width: 0; }
  p { color: #c9bdd9; margin-top: 5px; max-width: 65ch; }
  .project-icon { display: inline-flex; place-content: center; align-items: center; flex: 0 0 46px; height: 46px;
    background: #49326c; color: #d1b6ff; border: 1px solid #604389; border-radius: 12px; }
  .team { display: flex; padding: 0 5px; }
  .team .avatar { margin-left: -4px; box-shadow: 0 0 0 1px #211d30; }
  .project-progress { width: min(185px,100%); padding: 0 4px; }
  .project-progress span { display: flex; align-items: center; gap: 5px; font-size: 12px; color: #d5c6e9; }
  .project-progress strong { margin-left: auto; color: #dfccff; }
  button { min-height: 34px; padding: 5px 9px; }
`

export const Toolbar = styled.div`
  display: flex; flex-wrap: wrap; align-items: center; gap: 7px 10px;
  label { display: inline-flex; align-items: center; gap: 5px; min-width: 0; font-size: 12px; color: #ccbfde; }
  label:not(.search) select { max-width: min(160px, 42vw); }
  .search { flex: 1 1 165px; position: relative; }
  .search svg { position: absolute; left: 9px; pointer-events: none; }
  .search input { padding-left: 30px; width: 100%; }
  @media (max-width: 550px) {
    .search { flex-basis: 100%; }
    label:not(.search) { flex: 1 1 calc(50% - 5px); justify-content: space-between; }
    label:not(.search) :is(select,input) { max-width: 65%; }
  }
`

export const Columns = styled.section`
  display: flex; gap: 10px; overflow-x: auto; scrollbar-color: #665481 #1a1525;
  padding: 2px 2px 12px; align-items: stretch; scroll-snap-type: x proximity;
  &[data-dragging="true"] .drop-zone { opacity: 1; border-color: #70569b; }
`

export const Column = styled.section`
  flex: 1 0 174px; min-width: 0; min-height: 210px; display: flex; flex-direction: column; gap: 8px;
  padding: 8px; background: #1a1725; border: 1px solid #322a40; border-top: 2px solid var(--stage);
  border-radius: 10px; scroll-snap-align: start;
  header { display: flex; align-items: center; gap: 5px; color: var(--stage); padding: 5px 2px 7px; }
  header h2 { font-size: 13px; overflow-wrap: anywhere; }
  header span { margin-left: auto; min-width: 21px; text-align: center; border-radius: 6px; background: #2e283c; font-size: 11px; }
  .drop-zone {
    display: flex; align-items: center; justify-content: center; padding: 6px; min-height: 39px; border: 1px dashed #514464;
    color: #c5b8d6; border-radius: 8px; font-size: 11px; text-align: center;
  }
  .drop-zone:not(:first-child)[data-over="true"] { background: #372251; border-color: #c4a7ff; color: white; }
  @media (max-width: 560px) { flex: 0 0 min(74vw, 260px); }
`

export const TaskCard = styled.article`
  padding: 9px; display: flex; flex-direction: column; gap: 7px; position: relative;
  border: 1px solid #3e354f; background: #252033; color: #ede9fe; border-radius: 9px; overflow-wrap: anywhere;
  transition: border-color .15s, background .15s;
  &:hover, &:focus-within { border-color: #782095; }
  &[data-moving="true"] { opacity: .35; }
  &[data-over="true"] { border-color: #a78bfa; background: #312443; }
  &[data-over="true"]::before { content: ""; position: absolute; inset: -5px 3px auto; height: 3px; background: #c6a9ff; border-radius: 3px; }
  &[data-over="true"][data-insert-after="true"]::before { inset: auto 3px -5px; }
  &.drag-preview { border-color: #bb98ff; background: #452972; box-shadow: 0 12px 24px #080610aa; transform: rotate(-2deg); }
  .card-meta, .task-footer { display: flex; align-items: center; flex-wrap: wrap; gap: 6px; font-size: 11px; color: #c6bad8; }
  .task-id { font-family: ui-monospace, monospace; color: #b9aacd; margin-right: auto; }
  .card-meta strong { padding: 1px 5px; border-radius: 4px; background: #3a3052; color: #d5baff; }
  .card-meta strong[data-priority="baixa"] { background: #233f3c; color: #a6e1cb; }
  .card-meta strong[data-priority="alta"] { background: #493625; color: #ffd292; }
  .card-meta strong[data-priority="urgente"], time[data-late="true"] { background: #4c293c; color: #ffb2c0; }
  .task-title { font-weight: 650; font-size: 13px; line-height: 1.35; padding: 1px 0; text-align: left; border: 0; background: none; color: #f3eeff; }
  .task-title:hover { color: #d9bbff; }
  ul { display: flex; flex-wrap: wrap; gap: 4px; list-style: none; padding: 0; margin: 0; }
  li { padding: 1px 5px; border-radius: 4px; background: #342943; color: #dcc8fa; font-size: 10px; }
  .task-footer { border-top: 1px solid #ffffff13; padding-top: 6px; }
  .task-footer > :first-child { margin-right: auto; }
  .task-footer > span, time { display: inline-flex; align-items: center; gap: 3px; white-space: nowrap; }
  time { padding: 1px 3px; border-radius: 4px; }
  .handle { touch-action: none; cursor: grab; min-height: 24px; padding: 2px; border-color: transparent; background: transparent; }
  .handle:active { cursor: grabbing; }
  .move-controls { font-size: 11px; color: #bfb0d3; }
  .move-controls > div { display: flex; gap: 3px; padding-top: 4px; flex-wrap: wrap; }
  .move-controls button { min-height: 27px; padding: 3px 5px; }
  .move-controls select { padding: 3px 4px; }
`

export const Metrics = styled.section`
  display: flex; flex-wrap: wrap; gap: 10px;
  > div { flex: 1 1 126px; gap: 4px; }
  strong { font-size: 26px; line-height: 1.22; }
  span { color: #c9bdd8; font-size: 12px; }
`

export const DashboardPanels = styled.section`
  display: flex; flex-wrap: wrap; gap: 12px;
  > div { flex: 1 1 min(100%, 330px); }
  ul { padding: 0; margin: 0; list-style: none; }
  li { padding: 5px 0; display: flex; gap: 10px; align-items: center; justify-content: space-between; border-bottom: 1px solid #ffffff12; }
  small, time { color: #cfbfdc; white-space: nowrap; }
  .distribution { display: flex; flex-wrap: wrap; gap: 16px; align-items: center; }
  .distribution ul { flex: 1 1 135px; }
  .chart { width: 108px; height: 108px; }
  i { display: inline-block; width: 8px; height: 8px; border-radius: 50%; margin-right: 5px; }
`

export const StackedForm = styled.form`
  display: flex; gap: 10px; flex-direction: column;
  label { display: flex; flex-direction: column; gap: 4px; }
`

import { createGlobalStyle } from 'styled-components'

export const theme = {
  bg: '#F7F4FE',
  surface: '#ffffff',
  ink: '#242039',
  muted: '#625773',
  line: '#DED5F0',
  brand: '#7C3AED',
  hover: '#6326C3',
  dark: '#2E174F',
  accent: '#EEE5FF',
  danger: '#9d272c',
  dangerBg: '#fff1ef',
  radius: '14px',
  font: '"Segoe UI", system-ui, sans-serif',
}

declare module 'styled-components' {
  export interface DefaultTheme extends Readonly<typeof theme> {}
}

export const GlobalStyle = createGlobalStyle`
  * { box-sizing: border-box; }
  body {
    margin: 0;
    background: ${({ theme }) => theme.bg};
    color: ${({ theme }) => theme.ink};
    font-family: ${({ theme }) => theme.font};
    line-height: 1.55;
  }
  h1, h2, p { margin: 0; }
  h1 { line-height: 1.12; letter-spacing: -.04em; }
  button, input { font: inherit; }
  a { color: ${({ theme }) => theme.brand}; text-underline-offset: 3px; }
  :focus-visible { outline: 3px solid #7C3AED; outline-offset: 3px; }
`

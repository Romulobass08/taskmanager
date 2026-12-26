import { createGlobalStyle } from 'styled-components'

export const theme = {
  bg: '#13111C',
  surface: '#211D30',
  ink: '#EDE9FE',
  muted: '#C6B9D5',
  line: '#413750',
  brand: '#7C3AED',
  hover: '#6326C3',
  dark: '#EDE9FE',
  accent: '#2C2242',
  danger: '#FFBDC6',
  dangerBg: '#482638',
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
    color-scheme: dark;
    background: ${({ theme }) => theme.bg};
    color: ${({ theme }) => theme.ink};
    font-family: ${({ theme }) => theme.font};
    line-height: 1.55;
  }
  h1, h2, p { margin: 0; }
  h1 { line-height: 1.12; letter-spacing: -.04em; }
  button, input { font: inherit; }
  a { color: ${({ theme }) => "#C2A6FF"}; text-underline-offset: 3px; }
  :focus-visible { outline: 3px solid #7C3AED; outline-offset: 3px; }
`

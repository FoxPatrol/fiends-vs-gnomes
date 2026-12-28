import { RATE_DIGITS, SHORT_DIGITS, SHORT_FROM, SHORT_RATE_FROM } from './consts.ts'

// Plain number text. Kept apart from format.ts, which needs Vite's icon imports, so views.ts loads in node.
export const num = (n: number) => Math.floor(n + 1e-6).toLocaleString('en-US')
export const time = (t: number) => Math.floor(t / 60) + ':' + String(Math.floor(t % 60)).padStart(2, '0')
const shortFormat = new Intl.NumberFormat('en-US', { notation: 'compact', maximumSignificantDigits: SHORT_DIGITS })
const rateFormat = new Intl.NumberFormat('en-US', { notation: 'compact', maximumSignificantDigits: RATE_DIGITS })
// Top bar numbers stay whole up to SHORT_FROM, then shorten to fit their box.
export const short = (n: number) => (n < SHORT_FROM ? num(n) : shortFormat.format(n))
export const rate = (n: number) =>
  n < SHORT_RATE_FROM ? String(Number(n.toPrecision(SHORT_DIGITS))) : rateFormat.format(n)

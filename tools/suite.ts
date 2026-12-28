import type { Browser, Page } from 'playwright'

export type TestWindow = Window & { testSocket?: WebSocket }

// Where the browser suites point. Build first, start your own server, and pass URL to test it.
export const origin = process.env.URL || 'http://127.0.0.1:5173/'

// Records each uncaught page error in list, so the suite fails on it.
export function collectErrors(page: Page, list: string[]) {
  page.on('pageerror', (e) => list.push(String(e)))
}

// Saves /tmp/<name>.png, only when SHOTS is set.
export async function shot(page: Page, name: string) {
  if (process.env.SHOTS) await page.screenshot({ path: '/tmp/' + name + '.png' })
}

// Rounded boxes of the top bar, so any size or position change fails the check.
export const topBoxes = (page: Page) =>
  page.evaluate(() =>
    JSON.stringify(
      ['#top .board', '#top .clock', '#top .cell'].flatMap((sel) =>
        [...document.querySelectorAll(sel)].map((e) => {
          const r = e.getBoundingClientRect()
          return [r.x, r.y, r.width, r.height].map(Math.round)
        }),
      ),
    ),
  )

// A new player in its own context, with nickname and role filled in on the start page.
// The WebSocket is wrapped so a test can reach it as window.testSocket.
export async function player(browser: Browser, errors: string[], name: string, role = 'Gnome', link = origin) {
  const context = await browser.newContext({ viewport: { width: 1366, height: 768 } })
  await context.addInitScript(() => {
    const Native = window.WebSocket
    window.WebSocket = class extends Native {
      constructor(...args: ConstructorParameters<typeof Native>) {
        super(...args)
        ;(window as TestWindow).testSocket = this
      }
    }
  })
  const p = await context.newPage()
  p.setDefaultTimeout(15000)
  collectErrors(p, errors)
  await p.goto(link)
  if (link === origin) await p.click('#multi-tab')
  await p.fill('#nickname', name)
  await p.selectOption('#preference', role)
  return p
}

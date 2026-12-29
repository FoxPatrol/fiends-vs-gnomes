import { join } from 'node:path'
import { tmpdir } from 'node:os'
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

// Saves a screenshot of a failed flow to the OS temp dir and returns its path.
export async function failShot(page: Page, name: string) {
  const path = join(tmpdir(), 'fvg-' + name.replace(/\W+/g, '-') + '.png')
  await page.screenshot({ path }).catch(() => {})
  return path
}

// Retries a check for up to 5 seconds, so a slow frame doesn't fail it. Throws the last error.
export async function eventually<T>(check: () => T | Promise<T>, ms = 5000): Promise<T> {
  const until = Date.now() + ms
  for (;;) {
    try {
      return await check()
    } catch (error) {
      if (Date.now() >= until) throw error
    }
    await new Promise((done) => setTimeout(done, 100))
  }
}

// Waits until the curtain has opened on a match whose HUD is already there. Software drawing can take 10 seconds.
export const opened = (page: Page) => page.waitForSelector('#curtain:not(.down)', { state: 'attached', timeout: 20000 })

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

// A new player in its own context, with the nickname filled in on the start page.
// The WebSocket is wrapped so a test can reach it as window.testSocket.
export async function player(browser: Browser, errors: string[], name: string, link = origin) {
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
  if (link === origin) await p.click('#to-friends')
  await p.fill('#nickname', name)
  return p
}

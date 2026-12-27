import { chromium } from 'playwright'
import assert from 'node:assert/strict'
const browser = await chromium.launch({ args: ['--disable-webgl'] })
const origin = process.env.URL || 'http://127.0.0.1:5173/'
const errors = []
async function seat(name, role) {
  const p = await browser.newPage({ viewport: { width: 1366, height: 768 } })
  p.setDefaultTimeout(7500)
  p.on('pageerror', (err) => errors.push(String(err)))
  await p.goto(origin)
  await p.click('#multi-tab')
  await p.fill('#nickname', name)
  await p.selectOption('#preference', role)
  return p
}
try {
  const a = await seat('Aspen', 'Gnome'),
    b = await seat('Fang', 'Fiend')
  await a.click('#create')
  await a.uncheck('#fill')
  await a.waitForSelector('#launch:disabled')
  await b.fill('#code', await a.innerText('#room-code'))
  await b.click('#join')
  await b.click('#launch')
  await a.click('#launch')
  await a.waitForSelector('#game #top button')
  await b.waitForSelector('#objective:has-text("emerge")')
  // Cinder Hollow. Move from (56,48) to (60,55) just inside the Pit.
  const zoom = 1366 / 42,
    tilt = 0.824
  await a.waitForTimeout(500)
  await a.mouse.click(683 + 4 * zoom, 321 + 7 * zoom * tilt, { button: 'right' })
  await b.waitForSelector('#objective:has-text("emerge")', { state: 'hidden', timeout: 55000 })
  await a.mouse.click(683 + 3.5 * zoom, 321 + 0.5 * zoom * tilt)
  await a.waitForSelector('.inspect-items:has-text("0 / 6")')
  console.log('Visible inventory selected')
  await b.waitForSelector('.money:has-text("100 gold")', { timeout: 80000 })
  await b.keyboard.press('b')
  await b.click('[data-act="buy:Blade"]')
  await a.waitForSelector('.inspect-items:has-text("Blade 1")')
  if (process.env.SHOTS) await a.screenshot({ path: '/tmp/inspect.png' })
  await b.keyboard.press('Escape')
  await b.mouse.click(683 - 3.5 * zoom, 321 - 0.5 * zoom * tilt, { button: 'right' })
  await a.waitForSelector('dialog:has-text("Defeat")')
  await b.waitForSelector('dialog:has-text("Victory")')
  await a.click('[data-act="lobby"]')
  await b.waitForSelector('#lobby')
  await a.selectOption('#battlefield', { index: 2 })
  await b.waitForSelector('#battlefield:disabled')
  await b.click('#launch')
  await a.click('#launch')
  await a.waitForSelector('#deck [data-act=build]')
  await b.waitForSelector('#objective:has-text("emerge")')
  for (const p of [a, b]) {
    await p.click('[data-act=menu]')
    await p.waitForSelector('dialog:has-text("Drowned Reach")')
    await p.click('[data-act=leave]')
  }
  assert.deepEqual(errors, [])
  console.log('Two-player duel passed, including a live gear purchase, kills and a map-changing rematch.')
} finally {
  await browser.close()
}

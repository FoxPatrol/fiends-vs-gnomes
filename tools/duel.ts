import assert from 'node:assert/strict'
import { launchPlain } from './chromium.ts'
import { player, shot } from './suite.ts'
const browser = await launchPlain(['--disable-webgl'])
const errors: string[] = []
try {
  const a = await player(browser, errors, 'Aspen'),
    b = await player(browser, errors, 'Fang')
  await a.click('#create')
  await a.click('#skill [data-value=Off]')
  await a.click('#dash [data-value=Veil]')
  await a.waitForSelector('#launch:disabled')
  await b.fill('#code', await a.innerText('#room-code'))
  await b.click('#join')
  await b.click('#choices [data-value=Fiend]')
  await b.click('#launch')
  await a.click('#launch')
  await a.waitForSelector('#game #top button')
  await b.waitForSelector('#objective:has-text("emerge")')
  const zoom = 1366 / 42,
    tilt = 0.824
  // The Gnome waits at his spawn, out of the Fiend's sight. An idle Fiend attacks any Gnome he sees.
  await b.waitForSelector('#objective:has-text("emerge")', { state: 'hidden', timeout: 55000 })
  await b.waitForSelector('.gold-cell[title="100 gold"]', { timeout: 80000 })
  // Cinder Hollow. Under Veil (10 seconds), move from (56,48) to (60,55) just inside the Pit.
  await a.click('[data-act="spell:Veil"]')
  await a.mouse.click(683 + 4 * zoom, 321 + 7 * zoom * tilt, { button: 'right' })
  await a.waitForTimeout(2500)
  await a.mouse.click(683 + 3.5 * zoom, 321 + 0.5 * zoom * tilt)
  await a.waitForFunction(() => document.querySelectorAll('#deck .gear .no').length === 6)
  console.log('Visible inventory selected')
  await b.keyboard.press('b')
  await b.click('[data-act="buy:Claw"]')
  await a.waitForSelector('#deck .gear .tip:has-text("Quills 1")', { state: 'attached' })
  await shot(a, 'inspect')
  await b.keyboard.press('Escape')
  // Veil ends and the idle Fiend attacks on his own.
  await a.waitForSelector('dialog:has-text("Defeat")', { timeout: 20000 })
  await b.waitForSelector('dialog:has-text("Victory")')
  await a.click('[data-act="lobby"]')
  await b.waitForSelector('#lobby')
  await a.click('#battlefield [data-value="2"]')
  await b.waitForSelector('#battlefield [data-value="2"][aria-pressed=true]:disabled')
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

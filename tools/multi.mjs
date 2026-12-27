import { chromium } from 'playwright'
import assert from 'node:assert/strict'
const browser = await chromium.launch({ args: ['--disable-webgl'] })
const origin = process.env.URL || 'http://127.0.0.1:5173/'
const errors = []
async function player(name, role = 'Warden', link = origin) {
  const context = await browser.newContext({ viewport: { width: 1366, height: 768 } })
  await context.addInitScript(() => {
    const Native = window.WebSocket
    window.WebSocket = class extends Native {
      constructor(...args) {
        super(...args)
        window.testSocket = this
      }
    }
  })
  const p = await context.newPage()
  p.setDefaultTimeout(15000)
  p.on('pageerror', (err) => errors.push(String(err)))
  await p.goto(link)
  if (link === origin) await p.click('#multi-tab')
  await p.fill('#nickname', name)
  await p.selectOption('#preference', role)
  return p
}
async function shot(page, id) {
  if (process.env.SHOTS) await page.screenshot({ path: '/tmp/' + id + '.png' })
}
async function say(p, text) {
  await p.fill('#message', text)
  await p.press('#message', 'Enter')
}
try {
  const host = await player('Aster')
  await shot(host, 'room-entry')
  await host.click('#create')
  await host.waitForSelector('#lobby')
  const code = await host.innerText('#room-code')
  assert.match(code, /^[A-Z2-9]{6}$/)
  await host.waitForSelector('#copy-link:enabled', { timeout: 30000 })
  await host
    .context()
    .grantPermissions(['clipboard-write', 'clipboard-read'], { origin: new URL(origin).origin })
  await host.click('#copy-link')
  await host.waitForSelector('#copy-link:has-text("Copied")')
  const link = new URL(await host.evaluate(() => navigator.clipboard.readText()))
  assert.equal(link.href, await host.inputValue('#invite'))
  assert.equal(link.search, '?room=' + code)
  assert.equal(link.hash, '')
  await host.selectOption('#battlefield', { index: 1 })
  await host.uncheck('#fill')
  await host.waitForSelector('#launch:disabled')
  const publicLink = link.hostname.endsWith('.trycloudflare.com')
  const guest = await player('Fern <b>', 'Warden', publicLink ? link.href : origin)
  if (publicLink) {
    assert.equal(link.protocol, 'https:')
    assert.equal(await guest.inputValue('#code'), code)
    assert.equal(await guest.isVisible('#create'), false)
    assert.equal(await guest.isVisible('#solo-tab'), false)
  }
  await guest.fill('#code', code.toLowerCase())
  await guest.click('#join')
  await guest.waitForSelector('#lobby')
  assert.ok(await guest.isDisabled('#battlefield'))
  await guest.selectOption('#assist', 'Ward')
  await guest.selectOption('#dash', 'Fleet')
  await guest.waitForSelector('#dash:has(option:checked[value="Fleet"])')
  const hunter = await player('Ember', 'Either', link.href)
  assert.equal(await hunter.inputValue('#code'), code)
  await hunter.click('#join')
  await hunter.click('#choices button:has-text("Ravager")')
  await host.waitForSelector('#players:has-text("Ravager")')
  await guest.click('#launch')
  await guest.waitForSelector('#launch:has-text("Cancel ready")')
  await host.check('#fill')
  await guest.waitForSelector('#launch:has-text("Ready up")')
  await say(guest, '<img src=x> Meet at the gate!')
  await host.waitForSelector('#lines:has-text("Meet at the gate")')
  assert.equal(await host.locator('#lines img').count(), 0)
  await guest.click('#launch')
  await hunter.click('#launch')
  await host.waitForSelector('#launch:enabled')
  await shot(host, 'room-lobby')
  await guest.reload()
  await guest.waitForSelector('#launch:has-text("Ready up")')
  await guest.click('#launch')
  await host.click('#launch')
  await Promise.all([host, guest, hunter].map((page) => page.waitForSelector('#game #top button')))
  await hunter.waitForSelector('#objective:has-text("emerge")')
  assert.equal(await hunter.locator('[data-act=skip]').count(), 0)
  await guest.waitForSelector('#deck:has-text("Ward")')
  await guest.waitForSelector('#deck:has-text("Fleet")')
  await host.click('[data-act=plot]')
  await host.keyboard.press('Enter')
  await say(host, 'Build here')
  await guest.waitForSelector('#top .unread')
  await guest.keyboard.press('Enter')
  await guest.waitForSelector('#lines:has-text("Build here")')
  assert.doesNotMatch(await guest.innerText('#lines'), /Meet at the gate/)
  await shot(guest, 'room-game')
  await hunter.keyboard.press('Enter')
  await say(hunter, 'My plan')
  await hunter.waitForSelector('#top .unread')
  assert.doesNotMatch(await hunter.textContent('#lines'), /Build here/)
  await guest.evaluate(() => {
    window.oldSocket = window.testSocket
    window.testSocket.close()
  })
  await guest.waitForFunction(
    () =>
      window.testSocket !== window.oldSocket &&
      window.testSocket.readyState === 1 &&
      document.getElementById('connection').hidden,
  )
  await guest.waitForSelector('#deck:has-text("Ward")')
  await guest.reload()
  await guest.waitForSelector('#game #top button')
  await guest.keyboard.press('Enter')
  await guest.waitForSelector('#lines:has-text("Build here")')
  assert.doesNotMatch(await guest.innerText('#lines'), /My plan/)
  await guest.press('#message', 'Escape')
  await guest.click('[data-act=menu]')
  await guest.waitForSelector('dialog:has-text("Fern <b> (you)")')
  assert.match(await guest.innerText('dialog'), /Bot 3/)
  assert.equal(await guest.locator('[data-act=pause]').count(), 0)
  await guest.click('[data-act=close]')
  const ctx = guest.context()
  const linkBack = guest.url()
  await guest.close()
  await host.click('[data-act=menu]')
  await host.waitForSelector('dialog:has-text("Offline")')
  const back = await ctx.newPage()
  await back.goto(linkBack)
  await back.click('#rejoin')
  await back.waitForSelector('#game #top button')
  await back.click('[data-act=menu]')
  await back.waitForSelector('dialog:has-text("Fern <b> (you)")')
  await host.click('[data-act=leave]')
  await hunter.click('[data-act=menu]')
  await hunter.waitForSelector('dialog:has-text("Bot 1")')
  await hunter.click('[data-act=leave]')
  await back.click('[data-act=leave]')
  assert.deepEqual(errors, [])
  console.log(
    'Passed private lobby, code + invite, loadouts, bots, launch, team routing, reconnects and leave.',
  )
} finally {
  await browser.close()
}

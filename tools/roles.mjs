import { chromium } from 'playwright'
import assert from 'node:assert/strict'
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] })
try {
  const page = await browser.newPage({ viewport: { width: 1366, height: 768 } })
  await page.addInitScript(() => {
    window.audioStarts = 0
    const start = AudioBufferSourceNode.prototype.start
    AudioBufferSourceNode.prototype.start = function (...args) {
      window.audioStarts++
      if (this.loop) window.loopLength = this.buffer.duration
      return start.apply(this, args)
    }
  })
  const errors = [],
    sounds = new Set()
  page.on('pageerror', (e) => errors.push(String(e)))
  page.on('console', (m) => {
    if (m.text().includes('Missing audio')) errors.push(m.text())
  })
  page.on('response', (r) => {
    if (r.url().endsWith('.mp3') && r.ok()) sounds.add(r.url())
  })
  page.setDefaultTimeout(7500)
  await page.goto(process.env.URL || 'http://127.0.0.1:5173/')
  const shot = async (n) => {
    if (process.env.SHOTS) await page.screenshot({ path: '/tmp/' + n + '.png' })
  }
  const wait = async () => page.waitForTimeout(330)
  const click = async (id) => {
    await page
      .locator('[data-act="' + id + '"]:visible')
      .last()
      .click()
    await wait()
  }
  const press = async (k) => {
    await page.keyboard.press(k)
    await wait()
  }
  const deck = async () => page.locator('#deck').innerText()
  await page.selectOption('#difficulty', 'Veteran')
  await shot('newmenu')
  await page.locator('#play').click()
  await page.locator('#deck button[data-act=character]').waitFor()
  await click('character')
  assert.match(await page.locator('#inspect').innerText(), /Warden/)
  await click('menu')
  await shot('practice')
  await page.locator('#volume').fill('37')
  await page.locator('#music').fill('26')
  assert.equal(await page.evaluate(() => localStorage.getItem('thornhold-music')), '26')
  await click('practice:cart')
  await shot('cart')
  assert.match(await deck(), /Warden/)
  assert.match(await page.locator('#inspect').innerText(), /5 seats/)
  await click('cart:board')
  assert.match(await page.locator('#inspect').innerText(), /Leave cart/)
  assert.match(await deck(), /Character/)
  await press('j')
  await page.mouse.click(555, 320)
  await wait()
  await shot('jump')
  assert.match(await page.locator('#inspect').innerText(), /1[2345]s/)
  await page.mouse.click(800, 320, { button: 'right' })
  await wait()
  await click('cart:unload')
  assert.match(await deck(), /Warden/)
  await click('menu')
  await click('practice:Shade')
  await shot('shade')
  assert.match(await deck(), /Hex/)
  await click('spell:Hex')
  assert.match(await page.locator('#objective').innerText(), /Click the visible Ravager within 6 tiles/)
  await press('Escape')
  await press('r')
  assert.match(await deck(), /4[34-5]s/)
  await click('menu')
  await click('again')
  await click('menu')
  await click('practice:Thrall')
  await shot('thrall')
  assert.match(await deck(), /350 HP/)
  await press('f')
  await shot('thrallshop')
  assert.match(await page.locator('#popup').innerText(), /Blade/)
  assert.ok(await page.evaluate(() => window.audioStarts >= 4))
  assert.equal(sounds.size, 9)
  assert.ok(await page.evaluate(() => window.loopLength > 59))
  assert.deepEqual(errors, [])
  console.log('Roles, cart and audio checks passed')
} finally {
  await browser.close()
}

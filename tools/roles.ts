import assert from 'node:assert/strict'
import { launch } from './chromium.ts'
import { collectErrors, origin, shot } from './suite.ts'
type RoleWindow = Window & { audioStarts?: number; loopLength?: number }
const browser = await launch()
try {
  const page = await browser.newPage({ viewport: { width: 1366, height: 768 } })
  await page.addInitScript(() => {
    const w = window as RoleWindow
    w.audioStarts = 0
    const start = AudioBufferSourceNode.prototype.start
    AudioBufferSourceNode.prototype.start = function (...args) {
      w.audioStarts!++
      if (this.loop) w.loopLength = this.buffer!.duration
      return start.apply(this, args)
    }
  })
  const errors: string[] = []
  const sounds = new Set<string>()
  collectErrors(page, errors)
  page.on('console', (m) => {
    if (m.text().includes('Missing audio')) errors.push(m.text())
  })
  page.on('response', (r) => {
    if (/\.(mp3|wav)$/.test(r.url()) && r.ok()) sounds.add(r.url())
  })
  page.setDefaultTimeout(7500)
  await page.goto(origin)
  const wait = async () => page.waitForTimeout(330)
  const click = async (id: string) => {
    await page
      .locator('[data-act="' + id + '"]:visible')
      .last()
      .click()
    await wait()
  }
  const press = async (k: string) => {
    await page.keyboard.press(k)
    await wait()
  }
  const deck = async () => page.locator('#deck').innerText()
  // Rounded boxes of the top bar boards and clock, so a size or position change fails the check.
  const topBoxes = () =>
    page.evaluate(() =>
      JSON.stringify(
        [...document.querySelectorAll('#top .board, #top .clock')].map((e) => {
          const r = e.getBoundingClientRect()
          return [r.x, r.y, r.width, r.height].map(Math.round)
        }),
      ),
    )
  await page.selectOption('#difficulty', 'Veteran')
  await shot(page, 'newmenu')
  await page.locator('#play').click()
  await page.locator('#deck button[data-act=build]').waitFor()
  await wait()
  await page.mouse.click(683, 321)
  await wait()
  assert.match(await page.locator('#inspect').innerText(), /Gnome/)
  await click('menu')
  await shot(page, 'practice')
  await page.locator('#volume').fill('37')
  await page.locator('#music').fill('26')
  assert.equal(await page.evaluate(() => localStorage.getItem('thornhold-music')), '26')
  await click('practice:cart')
  await shot(page, 'cart')
  assert.match(await deck(), /Gnome/)
  assert.match(await page.locator('#inspect').innerText(), /5 seats/)
  await click('cart:board')
  assert.match(await page.locator('#inspect').innerText(), /Leave cart/)
  assert.match(await deck(), /Gnome/)
  await press('j')
  await page.mouse.click(555, 320)
  await wait()
  await shot(page, 'jump')
  assert.match(await page.locator('#inspect').innerText(), /1[2345]s/)
  await page.mouse.click(800, 320, { button: 'right' })
  await wait()
  await click('cart:unload')
  assert.match(await deck(), /Gnome/)
  const gnomeBoxes = await topBoxes()
  await click('menu')
  await click('practice:Spirit')
  assert.equal(await topBoxes(), gnomeBoxes, 'Top bar moved when the Gnome became a Spirit')
  const spiritLogo = await page.locator('#top .me .logo').getAttribute('src')
  assert.match(String(spiritLogo), /logo-spirit-/)
  assert.equal(await page.locator('#deck .avatar .logo').getAttribute('src'), spiritLogo)
  await shot(page, 'spirit')
  assert.match(await deck(), /Hex/)
  await click('spell:Hex')
  assert.match(await page.locator('#objective').innerText(), /Click the visible Fiend within 6 tiles/)
  await press('Escape')
  await press('r')
  assert.match(await deck(), /4[34-5]s/)
  await click('menu')
  await click('again')
  await click('menu')
  await click('practice:Hound')
  await shot(page, 'hound')
  assert.match(await deck(), /350 HP/)
  await press('b')
  await shot(page, 'houndshop')
  const houndShop = await page.locator('#popup').innerText()
  assert.match(houndShop, /Claw/)
  assert.match(houndShop, /Bracers/)
  assert.doesNotMatch(houndShop, /Blade|Gloves/)
  assert.ok(await page.evaluate(() => (window as RoleWindow).audioStarts! >= 4))
  assert.equal(sounds.size, 22)
  assert.ok(await page.evaluate(() => (window as RoleWindow).loopLength! > 59))
  assert.deepEqual(errors, [])
  console.log('Roles, cart and audio checks passed')
} finally {
  await browser.close()
}

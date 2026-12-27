import assert from 'node:assert/strict'
import { loadMap } from '../src/sim/map.ts'
import { launch } from './chromium.mjs'
const browser = await launch()
try {
  const page = await browser.newPage({ viewport: { width: 1366, height: 768 } })
  const errors = []
  page.on('pageerror', (e) => errors.push(String(e)))
  page.setDefaultTimeout(7500)
  await page.goto(process.env.URL || 'http://127.0.0.1:5173/')
  const shot = async (n) => {
    if (process.env.SHOTS) await page.screenshot({ path: '/tmp/' + n + '.png' })
  }
  const click = async (id) => {
    await page
      .locator('[data-act="' + id + '"]')
      .first()
      .click()
    await page.waitForTimeout(140)
  }
  const wait = (t) => page.waitForTimeout(t)
  const key = (k) => page.keyboard.press(k)
  await shot('menu')
  await page.locator('#minus').click()
  await page.locator('#play').click()
  await page.locator('#mini').waitFor()
  const world = loadMap(0)
  const mini = await page.locator('#mini').boundingBox()
  for (const [kind, label] of [['*', 'Blue crystal seam'], ['$', 'Yellow crystal seam']]) {
    const seam = world.mines.find(({ x, y }) => world.rows[y][x] === kind)
    await page.mouse.click(mini.x + (seam.x + 0.5) * mini.width / world.w, mini.y + (seam.y + 0.5) * mini.height / world.h)
    await wait(160)
    await page.mouse.click(683, 321)
    assert.match(await page.locator('#inspect').innerText(), new RegExp(label))
  }
  const following = () => page.locator('#deck .avatar').getAttribute('aria-pressed')
  assert.equal(await following(), 'false')
  await key('Space')
  await wait(160)
  assert.equal(await following(), 'true')
  await key('Space')
  await wait(160)
  assert.equal(await following(), 'false')
  await key('Space')
  await wait(160)
  assert.equal(await page.locator('[data-act=plot], [data-act=character]').count(), 0)
  await page.mouse.click(683, 321)
  assert.match(await page.locator('#inspect').innerText(), /Health/)
  assert.equal(await page.locator('[data-act=plot]').count(), 0)
  // Round up to the first whole pixel inside the tile, so the hero stops exactly on the stand.
  const { stand } = world.plots[0]
  await page.mouse.click(
    Math.ceil(mini.x + (stand.x * mini.width) / world.w),
    Math.ceil(mini.y + (stand.y * mini.height) / world.h),
    { button: 'right' },
  )
  await wait(4650)
  await shot('plot')
  assert.equal(await page.locator('#objective').innerText(), '')
  for (const [kind, x, y] of [
    ['Mint', 536, 334],
    ['Wall', 797, 334],
    ['Tower', 699, 281],
  ]) {
    await click('build')
    await click('place:' + kind)
    await page.mouse.move(x, y)
    if (kind === 'Wall') {
      await page.waitForFunction(() => {
        const ctx = document.querySelector('#overlay').getContext('2d')
        const [r, , b] = ctx.getImageData(534, 325, 1, 1).data
        const [r2, , b2] = ctx.getImageData(637, 383, 1, 1).data
        return r > b && b2 > r2
      })
      await shot('grid')
    }
    await page.mouse.click(x, y)
    await wait(300)
  }
  await shot('base')
  await page.mouse.click(796, 333)
  assert.match(await page.locator('#deck .info').innerText(), /Gnome/)
  assert.equal(await page.locator('#inspect').isVisible(), true)
  assert.match(await page.locator('#inspect').innerText(), /Wall/)
  assert.match(await page.locator('#inspect').innerText(), /Armour/)
  await click('repair')
  await wait(500)
  await key('p')
  await wait(280)
  await page.locator('#objective:has-text("Paused")').waitFor()
  await key('p')
  await wait(300)
  await click('speed')
  await click('speed')
  await wait(2000)
  await key('u')
  await wait(1600)
  await shot('up')
  assert.match(await page.locator('#inspect').innerText(), /Wall · 2/)
  await click('speed')
  await wait(2800)
  await shot('attack')
  await page.locator('dialog[open]').waitFor({ timeout: 26000 })
  await shot('end')
  await page.locator('dialog [data-act=again]').click()
  await page.locator('#deck [data-act=build]').waitFor()
  await click('menu')
  await click('leave')
  await page.waitForSelector('#menu:visible')
  await page.locator('[data-role=fiend]').click()
  await page.locator('#play').click()
  await click('skip')
  await wait(700)
  await shot('hunter')
  await click('menu')
  await click('practice:bots')
  await wait(250)
  assert.match(await page.locator('#top').innerText(), /Bots idle/)
  await click('menu')
  await click('practice:funds')
  await wait(250)
  assert.match(await page.locator('#top').innerText(), /1,0/)
  await click('menu')
  await click('practice:bots')
  await key('b')
  await shot('shop')
  const shopSize = async () => {
    const { width, height } = await page.locator('#popup').boundingBox()
    const content = await page.locator('#popup').evaluate((e) => e.scrollHeight)
    const cells = await page.locator('#popup .grid').evaluateAll((all) => all.map((e) => [e.offsetWidth, e.offsetHeight]))
    return JSON.stringify({ width, height, content, cells })
  }
  const size = await shopSize()
  for (let tier = 2; tier <= 14; tier++) {
    await click('tier:1')
    assert.equal(await shopSize(), size, 'Shop size changed at tier ' + tier)
  }
  await shot('shoplast')
  await page.mouse.click(230, 300)
  await page.mouse.click(683, 321, { button: 'right' }) // Move in place, still inside the Pit
  await wait(160)
  assert.ok(await page.locator('#popup').isVisible())
  await key('Escape')
  await click('speed')
  await click('speed')
  await click('speed')
  await wait(8100)
  await key('b')
  await click('buy:Blade')
  await wait(400)
  assert.match(await page.locator('#popup').innerText(), /Blade 1/)
  assert.equal(await shopSize(), size, 'Shop size changed after a purchase')
  await click('sellItem:1')
  await wait(500)
  await key('Escape')
  await key('w')
  await page.mouse.click(230, 300, { button: 'right' })
  await wait(1000)
  await key('q')
  await wait(330)
  assert.match(await page.locator('#deck').innerText(), /Recall/)
  assert.deepEqual(errors, [])
  console.log('Solo browser flows passed')
} finally {
  await browser.close()
}

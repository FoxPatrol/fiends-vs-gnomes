import assert from 'node:assert/strict'
import type { Browser, Page } from 'playwright'
import { loadMap } from '../src/sim/map.ts'
import { den, start } from '../src/shared/balance.ts'
import { atShop, type Point } from '../src/shared/model.ts'
import { launch, launchPlain } from './chromium.ts'
import { type Stage, stage } from './stage.ts'
import { collectErrors, eventually, failShot, opened, origin, shot, topBoxes } from './suite.ts'

// Cinder Hollow (map 0), plot 0. Corners and sizes of the buildings the flows place.
const world = loadMap(0)
const plot = world.plots[0]
const spots = {
  Mint: { x: 32, y: 48, size: 4 },
  Wall: { x: 42, y: 49, size: 2 },
  Tower: { x: plot.towers[0].x, y: plot.towers[0].y, size: 1 },
}
// Tile middles. A click here lands on the building, and the client rounds it back to the corner.
const middle = ({ x, y, size }: { x: number; y: number; size: number }): Point => ({ x: x + size / 2, y: y + size / 2 })
// Two cells the grid check samples: one red when the Wall is blocked, one green when it fits.
const cells: Point[] = [
  { x: 34.5, y: 50.5 },
  { x: 37.5, y: 52.5 },
]
// Empty ground left of the Pit, which the old suite clicked to close the shop. Not a world thing.
const outside = { x: 230, y: 300 }
// The walk box: its corners sit inside the old drag box, around Mint, Wall, Tower and the hero.
const box: Point[] = [
  { x: 30.5, y: 45 },
  { x: 45.5, y: 54.5 },
]

type Ctx = { page: Page; s: Stage }
// flat: a flow about the HUD only. It runs without WebGL, which is far faster on software drawing.
type Flow = [name: string, run: (c: Ctx) => Promise<void>, flat?: boolean]

const act = (page: Page, id: string) =>
  page
    .locator('[data-act="' + id + '"]')
    .first()
    .click()
const key = (page: Page, k: string) => page.keyboard.press(k)
const following = (page: Page) => page.locator('#top .me').getAttribute('aria-pressed')
const tray = (page: Page) => page.locator('#deck .tr')
const inspect = (page: Page) => tray(page).innerText()
const top = (page: Page) => page.locator('#top').innerText()
// Rounded boxes of the tray, its slots and the dock, so any size or position change fails the check.
const trayBoxes = (page: Page) =>
  page.locator('#deck .bd, #deck .hd > *, #deck .gr .sw, #deck .dl .sw, #deck .it').evaluateAll((all) =>
    JSON.stringify(
      all.map((e) => {
        const r = e.getBoundingClientRect()
        return [r.x, r.y, r.width, r.height].map(Math.round)
      }),
    ),
  )

// Where a minimap point (world tiles) sits on the page.
async function onMini(page: Page, p: Point) {
  const mini = (await page.locator('#mini').boundingBox())!
  return { x: mini.x + (p.x * mini.width) / world.w, y: mini.y + (p.y * mini.height) / world.h }
}

// Starts a match from the menu, as a Gnome or as the Fiend, with one Gnome.
async function play(page: Page, role: 'Gnome' | 'Fiend' = 'Gnome') {
  await page.locator('#to-solo').click()
  if (role === 'Fiend') await page.locator('[data-role=fiend]').click()
  await page.locator('#gnomes button').first().click()
  await page.locator('#play').click()
  await page.locator('#mini').waitFor()
  await opened(page)
}

// Sends the hero to the plot stand by a right click on the minimap, then plays the walk until he is there.
async function walk(page: Page, s: Stage) {
  const stand = plot.stand
  const at = await onMini(page, stand)
  await page.mouse.click(Math.ceil(at.x), Math.ceil(at.y), { button: 'right' })
  await eventually(() => assert.ok(s.game.players[s.game.me].order, 'The walk order did not arrive'))
  await s.until((g) => !g.players[g.me].order, 30)
  const { x, y } = s.game.players[s.game.me].unit
  assert.deepEqual({ x, y }, stand)
}

// Waits until the game has the Fiend released, as the skip button promises.
async function released(s: Stage) {
  await eventually(() => assert.ok(s.game.t >= start))
  await s.show()
}

const flows: Flow[] = [
  [
    'menu and minimap',
    async ({ page, s }) => {
      await shot(page, 'home')
      await page.locator('#to-solo').click()
      await shot(page, 'menu')
      await page.locator('#gnomes button').first().click()
      await page.locator('#play').click()
      await page.locator('#mini').waitFor()
      await opened(page)
      for (const [kind, label] of [
        ['*', 'Blue crystal seam'],
        ['$', 'Yellow crystal seam'],
      ] as const) {
        const seam = world.mines.find(({ x, y }) => world.rows[y][x] === kind)!
        const at = await onMini(page, { x: seam.x + 0.5, y: seam.y + 0.5 })
        await page.mouse.click(at.x, at.y)
        await page.mouse.click(s.centre().x, s.centre().y)
        await eventually(async () => assert.match(await inspect(page), new RegExp(label)))
      }
    },
  ],
  [
    'camera follow',
    async ({ page, s }) => {
      await play(page)
      // A minimap click moves the camera off the hero, as the old suite did first.
      const seam = world.mines[0]
      const at = await onMini(page, { x: seam.x + 0.5, y: seam.y + 0.5 })
      await page.mouse.click(at.x, at.y)
      const expectFollow = (value: string) => eventually(async () => assert.equal(await following(page), value))
      await expectFollow('false')
      await key(page, 'Space')
      await expectFollow('true')
      await key(page, 'Space')
      await expectFollow('false')
      await key(page, 'Space')
      // The sleeping Fiend is out of sight, so his medal does nothing. Your own logo follows your hero.
      await act(page, 'follow:0')
      await expectFollow('true')
      await key(page, 'Space')
      await act(page, 'follow:0')
      await eventually(async () =>
        assert.equal(await page.locator('#top .medal').getAttribute('aria-pressed'), 'false'),
      )
      await act(page, 'follow:1')
      await expectFollow('true')
      assert.equal(await page.locator('[data-act=plot], [data-act=character]').count(), 0)
      await page.mouse.click(s.centre().x, s.centre().y)
      await eventually(async () => assert.match(await inspect(page), /10 \/ 10/))
      assert.equal(await page.locator('[data-act=plot]').count(), 0)
    },
  ],
  [
    'base building',
    async ({ page, s }) => {
      await play(page)
      await walk(page, s)
      await shot(page, 'plot')
      await eventually(async () => assert.equal(await page.locator('#objective').innerText(), ''))
      await act(page, 'follow:0')
      await eventually(async () => assert.equal(await following(page), 'true'))
      const built = (kind: string) =>
        s.game.units.filter((u) => u.kind === kind && u.owner === s.game.players[s.game.me].id).length
      // A right click on the ground, here a move in place, keeps the build tray open.
      await act(page, 'build')
      await tray(page).waitFor()
      await page.mouse.click(s.centre().x, s.centre().y, { button: 'right' })
      assert.ok(await tray(page).isVisible(), 'A right click closed the build tray')
      // The first click walks a little, so the one with Shift has a move to wait for.
      await page.mouse.click(s.centre().x + 90, s.centre().y, { button: 'right' })
      await page.keyboard.down('Shift')
      await page.mouse.click(s.centre().x, s.centre().y, { button: 'right' })
      await page.keyboard.up('Shift')
      await eventually(() => assert.equal(s.game.players[s.game.me].order?.queue.length, 1, 'Shift did not queue'))
      await s.until((g) => !g.players[g.me].order, 30)
      await key(page, 'Escape')
      for (const kind of ['Mint', 'Wall', 'Tower'] as const) {
        await act(page, 'build')
        await act(page, 'place:' + kind)
        const at = s.onScreen(middle(spots[kind]))
        await page.mouse.move(at.x, at.y)
        if (kind === 'Wall') {
          const pixels = cells.map((c) => s.onScreen(c)).map((p) => ({ x: Math.round(p.x), y: Math.round(p.y) }))
          await page.waitForFunction(([red, green]: { x: number; y: number }[]) => {
            const ctx = (document.querySelector('#overlay') as HTMLCanvasElement).getContext('2d')!
            const [r, , b] = ctx.getImageData(red.x, red.y, 1, 1).data
            const [r2, , b2] = ctx.getImageData(green.x, green.y, 1, 1).data
            return r > b && b2 > r2
          }, pixels)
          await shot(page, 'grid')
        }
        await page.mouse.click(at.x, at.y)
        await eventually(() => assert.equal(built(kind), 1, kind + ' was not placed'))
      }
      await shot(page, 'base')
      const from = s.onScreen(box[0])
      const to = s.onScreen(box[1])
      await page.mouse.move(from.x, from.y)
      await page.mouse.down()
      await page.mouse.move(to.x, to.y, { steps: 4 })
      await shot(page, 'box')
      await page.mouse.up()
      await eventually(async () => assert.match(await inspect(page), /4 selected/))
      await shot(page, 'group')
      await page.locator('#deck .grp [aria-label^=Gnome]').click({ button: 'right' })
      await eventually(async () => assert.match(await inspect(page), /3 selected/))
      await page.locator('#deck .grp [aria-label^=Tower]').click()
      await eventually(async () => assert.match(await page.locator('#deck .hd strong').innerText(), /Tower/))
      // The ground just behind a building is not the building. The point is right of the roof, which rises over the back edge.
      const { x: left, y: back, size } = spots.Mint
      const mint = s.onScreen(middle(spots.Mint))
      await page.mouse.click(mint.x, mint.y)
      await eventually(async () => assert.match(await inspect(page), /Foundry/))
      const behind = s.onScreen({ x: left + size - 0.1, y: back - 0.5 })
      await page.mouse.click(behind.x, behind.y)
      await eventually(async () => assert.equal(await page.locator('#deck .hd').count(), 0))
      const wall = s.onScreen(middle(spots.Wall))
      await page.mouse.click(wall.x, wall.y)
      await eventually(async () => assert.match(await inspect(page), /Wall/))
      // The first Sell asks. Any other key only takes it back.
      await key(page, 'w')
      await eventually(async () => assert.match(await inspect(page), /Confirm\?/))
      await key(page, 'r')
      await eventually(async () => assert.doesNotMatch(await inspect(page), /Confirm\?/))
      // Space must not click the Sell button the mouse just pressed.
      await act(page, 'sell')
      await key(page, 'Space')
      await eventually(async () => assert.doesNotMatch(await inspect(page), /Confirm\?/))
      assert.ok(s.game.units.every((u) => !u.demolishAt))
      assert.equal(s.game.players[s.game.me].order, undefined)
      const gnomeBoxes = await topBoxes(page)
      const clockMid = await page.evaluate(() => {
        const r = document.querySelector('#top .clock')!.getBoundingClientRect()
        return [r.x + r.width / 2, innerWidth / 2]
      })
      assert.ok(Math.abs(clockMid[0] - clockMid[1]) <= 1, 'Top bar clock is off centre')
      await act(page, 'repair')
      await s.run(0.5)
      await key(page, 'p')
      await page.locator('#objective:has-text("Paused")').waitFor()
      await key(page, 'p')
      await eventually(async () => assert.equal(await topBoxes(page), gnomeBoxes, 'Top bar moved on pause'))
      await act(page, 'speed')
      await act(page, 'speed')
      await s.run(8)
      await key(page, 'q')
      await s.run(6.5)
      await shot(page, 'up')
      await eventually(async () => assert.equal(await page.locator('#deck .pt em').innerText(), '2'))
      await act(page, 'speed')
      await s.run(22)
      await shot(page, 'attack')
      await eventually(async () => assert.equal(await topBoxes(page), gnomeBoxes, 'Top bar moved in the hunt'))
    },
  ],
  [
    'defeat dialog and play again',
    async ({ page, s }) => {
      await play(page)
      await walk(page, s)
      await s.until((g) => !!g.winner, 300)
      await page.locator('dialog[open]').waitFor()
      await shot(page, 'end')
      await page.locator('dialog [data-act=again]').click()
      await page.locator('#deck [data-act=build]').waitFor()
      await act(page, 'menu')
      await act(page, 'leave')
      await page.waitForSelector('#menu:visible')
    },
  ],
  [
    'fiend practice tools',
    async ({ page, s }) => {
      await play(page, 'Fiend')
      await act(page, 'skip')
      await released(s)
      await shot(page, 'hunter')
      const fiendBoxes = await topBoxes(page)
      await act(page, 'menu')
      await act(page, 'practice:bots')
      await eventually(async () => assert.match(await top(page), /Bots idle/))
      await act(page, 'menu')
      await act(page, 'practice:funds')
      await eventually(async () => assert.match(await top(page), /1,0/))
      await eventually(async () => assert.equal(await topBoxes(page), fiendBoxes, 'Top bar moved after practice:funds'))
      const overflow = await page
        .locator('#top .cell')
        .evaluateAll((cells) => cells.filter((e) => e.scrollWidth > e.clientWidth).length)
      assert.equal(overflow, 0, 'A top bar cell overflows after practice:funds')
      await act(page, 'menu')
      if (await page.locator('[data-act="practice:rich"]').count()) {
        await act(page, 'practice:rich')
        await eventually(async () =>
          assert.equal(await topBoxes(page), fiendBoxes, 'Top bar moved after practice:rich'),
        )
      } else await act(page, 'menu')
      await act(page, 'menu')
      await act(page, 'practice:bots')
    },
    true,
  ],
  [
    // In 3D: the roof stands over ground that is not the stall's, so only the ray finds it.
    'shop click',
    async ({ page, s }) => {
      await play(page, 'Fiend')
      await act(page, 'skip')
      await released(s)
      await act(page, 'menu')
      await act(page, 'practice:bots')
      const pit = middle(world.pit),
        { x, y } = den.props['imp-bazaar']
      const roof = () => {
        const p = s.onScreen({ x: pit.x + x, y: pit.y + y })
        return { x: p.x, y: p.y - 45 }
      }
      const first = roof()
      await page.mouse.click(first.x, first.y)
      await eventually(async () => assert.match(await inspect(page), /Lv 1/))
      await key(page, 'Escape')
      await tray(page).waitFor({ state: 'hidden' })
      const again = roof()
      await page.mouse.click(again.x, again.y, { button: 'right' })
      await eventually(async () => assert.match(await inspect(page), /Lv 1/))
      await s.run(4)
      const { unit } = s.game.players[0]
      assert.ok(atShop(world.pit, unit), 'A right click on the shop did not bring the Fiend to the counter')
    },
  ],
  [
    'shop size',
    async ({ page, s }) => {
      await play(page, 'Fiend')
      await act(page, 'skip')
      await released(s)
      await act(page, 'menu')
      await act(page, 'practice:bots')
      await key(page, 'b')
      await tray(page).waitFor()
      await shot(page, 'shop')
      const size = await trayBoxes(page)
      for (let tier = 2; tier <= 14; tier++) {
        await key(page, '2')
        await eventually(async () => assert.match(await inspect(page), new RegExp('Lv ' + tier)))
        await eventually(async () => assert.equal(await trayBoxes(page), size, 'Shop size changed at tier ' + tier))
      }
      await shot(page, 'shoplast')
    },
    true,
  ],
  [
    'shop purchase and recall',
    async ({ page, s }) => {
      await play(page, 'Fiend')
      await act(page, 'skip')
      await released(s)
      await act(page, 'menu')
      await act(page, 'practice:bots')
      await key(page, 'b')
      await tray(page).waitFor()
      const size = await trayBoxes(page)
      await page.mouse.click(outside.x, outside.y)
      // Move in place, still inside the Pit
      await page.mouse.click(s.centre().x, s.centre().y, { button: 'right' })
      await tray(page).waitFor()
      await key(page, 'Escape')
      await act(page, 'speed')
      await act(page, 'speed')
      await act(page, 'speed')
      // About 65 game seconds, so the Fiend earns enough gold at eight times speed.
      await s.run(65)
      await key(page, 'b')
      await key(page, 'q')
      await page.locator('#deck .bg3 .tip:has-text("Quills 1")').waitFor({ state: 'attached' })
      await eventually(async () => assert.equal(await trayBoxes(page), size, 'Shop size changed after a purchase'))
      // A click on a bag item sells it, also without sell mode.
      await page.locator('#deck .bg3 [data-act="sellItem:1"]').click()
      await page.locator('#deck .bg3 em').waitFor({ state: 'detached' })
      await key(page, 'q')
      await page.locator('#deck .bg3 em').waitFor()
      // 3 lends Q to the bag, so the same key now sells.
      await key(page, '3')
      await page.locator('#deck .bg3.red').waitFor()
      await key(page, 'q')
      await page.locator('#deck .bg3 em').waitFor({ state: 'detached' })
      await s.run(0.5)
      await key(page, 'Escape')
      await key(page, 'Escape')
      await key(page, 'x')
      await page.mouse.click(outside.x, outside.y, { button: 'right' })
      await s.run(1)
      await key(page, 'z')
      await s.run(0.33)
      await eventually(() => assert.equal(s.game.players[0].unit.cast?.key, 'Recall'))
    },
    true,
  ],
]

const only = process.argv[2]
const solid: Browser = await launch()
const plain: Browser = await launchPlain(['--disable-webgl', '--mute-audio'])
let failed = false
const began = Date.now()
try {
  for (const [name, run, flat] of flows) {
    if (only && !name.includes(only)) continue
    const from = Date.now()
    const errors: string[] = []
    const page = await (flat ? plain : solid).newPage({ viewport: { width: 1366, height: 768 } })
    collectErrors(page, errors)
    page.setDefaultTimeout(7500)
    let status = 'ok'
    try {
      const s = await stage(page)
      await page.goto(origin)
      await run({ page, s })
      assert.deepEqual(errors, [])
    } catch (error) {
      failed = true
      status = 'FAIL'
      console.log(String(error))
      console.log('screenshot: ' + (await failShot(page, name)))
    } finally {
      await page.close()
    }
    console.log(`${name}, ${status}, ${((Date.now() - from) / 1000).toFixed(1)}s`)
  }
} finally {
  await Promise.all([solid.close(), plain.close()])
}
console.log(`total ${((Date.now() - began) / 1000).toFixed(1)}s`)
if (failed) process.exitCode = 1

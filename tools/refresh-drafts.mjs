// Renders the refresh studies: sheets and GLBs in art/refresh. Run: node tools/refresh-drafts.mjs
import { mkdir, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { chromium } from 'playwright'

const out = 'art/refresh/'
await mkdir(out, { recursive: true })
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader', '--mute-audio'] })
try {
  const page = await browser.newPage()
  page.on('pageerror', (e) => console.error(e))
  await page.route('http://draft.local/**', (route) => {
    const file = new URL(route.request().url()).pathname
    if (file === '/')
      return route.fulfill({
        contentType: 'text/html',
        body: '<script type="importmap">{"imports":{"three":"/build/three.module.js","three/addons/":"/examples/jsm/"}}</script>',
      })
    if (file === '/refresh-models.mjs') return route.fulfill({ path: resolve('tools' + file), contentType: 'text/javascript' })
    return route.fulfill({ path: resolve((file.startsWith('/models/') ? 'src/client' : 'node_modules/three') + file) })
  })
  await page.goto('http://draft.local/')
  await page.exposeFunction('save', (name, data) => writeFile(out + name, Buffer.from(data, 'base64')))
  await page.evaluate(async () => {
    const T = await import('three')
    const { GLTFExporter } = await import('three/addons/exporters/GLTFExporter.js')
    const { load, build, fiend, items, models: m } = await import('/refresh-models.mjs')
    await load(['ravager', 'wall', 'tower', 'hearth', 'market', 'shaft', 'cart', 'sellsword', 'depot', 'shade', 'warden', 'mote'])

    const renderer = new T.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true })
    const scene = new T.Scene()
    const sun = new T.DirectionalLight('#fff0cb', 2.3)
    sun.position.set(-5, 9, 5)
    scene.add(sun, new T.HemisphereLight('#e1faff', '#af9f85', 1.72))
    const HEAD = 84, FOOT = 34

    // cell: { label, make (or parts, set `gap` tiles apart), span: tiles across, mid: height of the frame center, yaw, tilt, px: pixels per tile }
    async function sheet(file, title, tag, cols, w, h, cells) {
      const paper = document.createElement('canvas')
      paper.width = cols * w
      paper.height = HEAD + Math.ceil(cells.length / cols) * (h + FOOT) + 10
      const ctx = paper.getContext('2d')
      ctx.fillStyle = '#efeada'
      ctx.fillRect(0, 0, paper.width, paper.height)
      ctx.fillStyle = '#173935'
      ctx.fillRect(0, 0, paper.width, HEAD)
      ctx.font = 'bold 38px DejaVu Serif'
      ctx.fillStyle = '#fff4d8'
      ctx.fillText(title, 30, 55)
      ctx.textAlign = 'right'
      ctx.font = 'bold 17px DejaVu Sans Mono'
      ctx.fillStyle = '#e6bc74'
      ctx.fillText(tag, paper.width - 30, 51)
      ctx.textAlign = 'center'
      cells.forEach(({ label, make, parts = [make], gap = 0, span, mid = 1, dx = 0, yaw = 28, tilt = 30, px }, i) => {
        const x = (i % cols) * w, y = HEAD + Math.floor(i / cols) * (h + FOOT)
        const model = new T.Group()
        parts.forEach((part, k) => {
          const one = build(label, part)
          one.position.x = (k - (parts.length - 1) / 2) * gap
          model.add(one)
        })
        scene.add(model)
        const wide = px ? w / px : span, tall = (wide * h) / w
        const camera = new T.OrthographicCamera(-wide / 2, wide / 2, tall / 2, -tall / 2, 0.1, 100)
        const a = T.MathUtils.degToRad(yaw), b = T.MathUtils.degToRad(tilt)
        camera.position.set(Math.sin(a) * Math.cos(b), Math.sin(b), Math.cos(a) * Math.cos(b)).multiplyScalar(30)
        camera.position.x += dx
        camera.position.y += mid
        camera.lookAt(dx, mid, 0)
        renderer.setSize(px ? w : w * 2, px ? h : h * 2)
        renderer.render(scene, camera)
        ctx.drawImage(renderer.domElement, x, y, w, h)
        scene.remove(model)
        ctx.fillStyle = '#28524b'
        ctx.font = 'bold 15px DejaVu Sans Mono'
        ctx.fillText(label, x + w / 2, y + h + 18)
      })
      await window.save(file, paper.toDataURL().split(',')[1])
    }
    async function mesh(file, parts) {
      const root = new T.Group()
      for (const [name, make] of parts) root.add(build(name, make))
      const bytes = new Uint8Array(await new GLTFExporter().parseAsync(root, { binary: true }))
      let text = ''
      for (let i = 0; i < bytes.length; i += 8192) text += String.fromCharCode(...bytes.subarray(i, i + 8192))
      await window.save(file, btoa(text))
    }
    const levels = (n) => Array.from({ length: n }, (_, i) => i + 1)
    const PLAY = { tilt: 55.5, yaw: 0, px: 32 }

    // ----- Fiend -----
    const early = { vest: 1, helm: 1, heart: [5, 5] }
    const middle = { vest: 7, helm: 7, heart: [9, 9] }
    const late = { boots: 14, vest: 14, helm: 11, heart: [12, 12] }
    const look = (label, gear, extra = {}, clip, at) => ({ label, make: () => fiend(gear, clip, at), span: 4.6, mid: 1.5, tilt: 18, yaw: 24, ...extra })
    await sheet('fiend-gear.png', 'Fiend: every item shows', 'FIENDS VS GNOMES / GEAR DRAFT', 4, 400, 360, [
      look('NO ITEMS', {}),
      look('ARMOUR: VEST', { vest: 1 }),
      look('SALVE: HELM', { helm: 1 }),
      look('1 HEART: ONE SHOULDER', { heart: [3] }),
      look('2+ HEARTS: BOTH SHOULDERS', { heart: [3, 3] }),
      look('BOOTS', { boots: 1 }),
      look('CLOAK (BACK)', { cloak: 1 }, { yaw: 205 }),
      look('RING OF SIGHT', { ring: 1 }),
      look('MIXED FORMS', { vest: 7, helm: 1, boots: 7 }),
    ])
    await sheet('fiend-forms.png', 'Fiend: full builds by form', 'FIENDS VS GNOMES / GEAR DRAFT', 3, 480, 420, [
      look('FORM 1 / LEVELS 1-6', early),
      look('FORM 2 / LEVELS 7-12', middle),
      look('FORM 3 / LEVELS 13-14', late),
      look('WALK', early, {}, 'Walk', 0.25),
      look('SWING, TODAY\'S HIT CLIP', middle, {}, 'Hit', 0.25),
      look('BACK', { ...late, cloak: 1 }, { yaw: 205 }),
      look('PLAY 32 PX/TILE: BARE', {}, PLAY),
      look('PLAY: FORM 1', early, PLAY),
      look('PLAY: FORM 3', late, PLAY),
      look('PLAY: VEST, BACK', { vest: 1 }, { ...PLAY, yaw: 180 }),
      look('PLAY: CLOAK, BACK', { cloak: 1 }, { ...PLAY, yaw: 180 }),
    ])

    // ----- Items -----
    const frame = { Heart: [2.1, 2.1, 1.03], Armour: [2.5, 1.7], Salve: [2.1, 2.7], Boots: [2, 0.35], Ring: [1, 2.88, 0.65], Cloak: [2.8, 1.3] }
    const icon = (name, level, label) => {
      const [span, mid, dx = 0] = frame[name]
      return { label, span, mid, yaw: name === 'Cloak' ? 205 : 24, tilt: 18, make: () => items[name](level), dx }
    }
    const steps = { Armour: [1, 6, 7, 12, 13, 14], Boots: [1, 6, 7, 12, 13, 14], Heart: [1, 6, 7, 12], Salve: [1, 6, 7, 11] }
    const cells = []
    for (const [name, list] of Object.entries(steps)) {
      for (const level of list) cells.push(icon(name, level, name.toUpperCase() + ' ' + level))
      if (name === 'Salve') cells.push(icon('Ring', 1, 'RING OF SIGHT'), icon('Cloak', 1, 'CLOAK'))
      if (name === 'Heart') cells.push({ label: '', make() {}, span: 1 }, { label: '', make() {}, span: 1 })
    }
    await sheet('items.png', 'Items', 'FIRST AND LAST LEVEL OF EACH FORM', 6, 270, 250, cells)
    // The last level of a form carries all its parts.
    for (const [name, list] of Object.entries(steps))
      await mesh('item-' + name.toLowerCase() + '.glb', list.filter((_, i) => i % 2).map((l) => [name + '_Form' + Math.ceil(l / 6), () => items[name](l)]))
    await mesh('item-ring.glb', [['Ring', items.Ring]])
    await mesh('item-cloak.glb', [['Cloak', items.Cloak]])

    // ----- Buildings and units that level up -----
    const strip = (name, title, n, cols, span, mid) =>
      sheet(name + '-levels.png', title, 'FIENDS VS GNOMES / LEVEL DRAFT', cols, 260, 250, levels(n).map((l) => ({ label: 'LEVEL ' + l, make: () => m[name](l), span, mid })))
    await strip('wall', 'Wall: all 18 levels', 18, 6, 4.2, 1.45)
    await strip('tower', 'Tower: all 13 levels', 13, 6, 5.2, 2.2)
    await sheet('shoulder-levels.png', 'Heart: all 12 shoulder plates', 'NEW FORM EVERY 6 LEVELS', 6, 260, 250, levels(12).map((l) => icon('Heart', l, 'HEART ' + l)))
    await strip('mint', 'Mint: all 10 levels', 10, 5, 6.6, 2.2)
    await strip('market', 'Market: 3 levels', 3, 3, 6.6, 1.9)
    await strip('shaft', 'Deep Shaft: all 8 levels', 8, 4, 6.4, 1.9)
    await strip('cart', 'Cart: 3 sizes', 3, 3, 2.7, 0.6)
    await strip('sellsword', 'Sellsword: all 11 levels', 11, 6, 2.9, 1.15)
    await strip('mole', 'Mole: all 8 levels', 8, 4, 1.8, 0.6)
    for (const [name, list] of Object.entries({ wall: [6, 12, 18], tower: [6, 12, 13], mint: [6, 10], market: levels(3), shaft: [1, 6, 8], cart: levels(3), sellsword: [6, 11], mole: levels(8) }))
      await mesh(name + '.glb', list.map((l) => [name + '_Level' + l, () => m[name](l)]))

    const play = (label, name, list, gap = 2.4) => ({ label, ...PLAY, parts: list.map((l) => () => m[name](l)), gap })
    await sheet('in-play.png', 'Forms at play size', '32 PX PER TILE / GAME CAMERA', 2, 460, 200, [
      play('WALL 1, 6, 7, 12, 13, 18', 'wall', [1, 6, 7, 12, 13, 18], 2.3),
      play('TOWER 1, 6, 7, 12, 13', 'tower', [1, 6, 7, 12, 13]),
      play('MINT 1, 6, 7', 'mint', [1, 6, 7], 4.4),
      play('MARKET 1, 2, 3', 'market', [1, 2, 3], 4.4),
      play('SHAFT 1, 2, 6, 7', 'shaft', [1, 2, 6, 7], 3.4),
      play('SELLSWORD 1, 6, 7, 11', 'sellsword', [1, 6, 7, 11], 2),
      play('MOLE 1 TO 8', 'mole', levels(8), 1.6),
      play('CART 1, 2, 3', 'cart', [1, 2, 3], 2),
    ])

    // ----- Rebrand -----
    const old = (name) => () => m.finished(name)
    const pose = (label, make, span, mid, extra) => ({ label, make, span, mid, ...extra })
    await sheet('rebrand.png', 'Rebrand: old and new', 'FIENDS VS GNOMES / DRAFT', 4, 340, 320, [
      pose('GNOME: TODAY', old('warden'), 2.7, 1),
      pose('GNOME: NEW', m.gnome, 2.7, 0.9),
      pose('GNOME: FRONT', m.gnome, 2.7, 0.9, { yaw: 0, tilt: 5 }),
      pose('GNOME: PLAY 32 PX/TILE', m.gnome, 1, 0.8, PLAY),
      pose('MOLE: TODAY', old('mote'), 2, 0.6),
      pose('MOLE: NEW', () => m.mole(2), 2, 0.4),
      pose('SPIRIT: TODAY', old('shade'), 3.2, 1.2),
      pose('SPIRIT: NEW', m.spirit, 3.2, 1.4),
      pose('BURROW: TODAY', old('depot'), 6.6, 1.8),
      pose('BURROW: NEW', m.burrow, 6.6, 1.8),
      pose('MINT: TODAY', old('hearth'), 6.6, 2),
      pose('MINT: NEW', () => m.mint(1), 6.6, 2),
    ])
    for (const name of ['gnome', 'burrow', 'spirit']) await mesh(name + '.glb', [[name, m[name]]])
  })
} finally {
  await browser.close()
}

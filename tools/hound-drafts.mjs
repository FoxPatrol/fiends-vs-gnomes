// Three Hound designs for the user to pick from. Shape helpers match tools/imp-drafts.mjs.
// Run: node tools/hound-drafts.mjs -> art/hound-drafts/draft.png
import { writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { chromium } from 'playwright'

const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader', '--mute-audio'] })
try {
  const page = await browser.newPage()
  page.on('pageerror', (e) => console.error(e))
  page.on('console', (m) => m.type() === 'log' && console.log(m.text()))
  await page.route('http://draft.local/**', (route) => {
    const file = new URL(route.request().url()).pathname
    return file === '/'
      ? route.fulfill({ contentType: 'text/html', body: '<script type="importmap">{"imports":{"three":"/build/three.module.js"}}</script>' })
      : route.fulfill({ path: resolve('node_modules/three' + file) })
  })
  await page.goto('http://draft.local/')
  const draft = await page.evaluate(async () => {
    const T = await import('three')
    const V = (p) => new T.Vector3(p[0], p[1], p[2])
    let root, glow = false

    // Rings of points, joined by flat faces. `colors` is one color, or one for each section.
    function skin(rings, colors) {
      const n = rings[0].length, pos = [], col = []
      const tri = (a, b, c, color) => {
        for (const p of [a, b, c]) pos.push(p.x, p.y, p.z), col.push(...new T.Color(color).toArray())
      }
      const pick = (k) => (typeof colors === 'string' ? colors : colors[Math.min(k, colors.length - 1)])
      for (let k = 0; k < rings.length - 1; k++)
        for (let j = 0; j < n; j++) {
          const i = (j + 1) % n, [a, b, c, d] = [rings[k][j], rings[k][i], rings[k + 1][i], rings[k + 1][j]]
          tri(a, b, c, pick(k)), tri(a, c, d, pick(k))
        }
      const cap = (ring, color, flip) => {
        for (let j = 1; j < n - 1; j++) flip ? tri(ring[0], ring[j + 1], ring[j], color) : tri(ring[0], ring[j], ring[j + 1], color)
      }
      cap(rings[0], pick(0), true)
      cap(rings.at(-1), pick(rings.length - 2), false)
      const g = new T.BufferGeometry()
      g.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
      g.setAttribute('color', new T.Float32BufferAttribute(col, 3))
      g.computeVertexNormals()
      root.add(new T.Mesh(g, glow ? new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide }) : new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, side: T.DoubleSide })))
    }
    // Upright mass. Rings: [y, half width, half depth, z shift, x shift].
    const mass = (rings, colors, n = 10, x = 0, z = 0) =>
      skin(rings.map(([y, w, d, dz = 0, dx = 0]) => Array.from({ length: n }, (_, j) => {
        const a = ((j + 0.5) / n) * 2 * Math.PI
        return new T.Vector3(x + dx + Math.sin(a) * w, y, z + dz + Math.cos(a) * d)
      })), colors)
    // Limb, claw, horn or tail along points [x, y, z, radius].
    function tube(points, colors, n = 7) {
      const all = points.map(V), whole = all.at(-1).clone().sub(all[0])
      const ref = Math.abs(whole.y) > Math.abs(whole.z) ? new T.Vector3(0, 0, 1) : new T.Vector3(0, 1, 0)
      skin(points.map((p, k) => {
        const along = all[Math.min(k + 1, all.length - 1)].clone().sub(all[Math.max(k - 1, 0)]).normalize()
        const u = ref.clone().cross(along).normalize(), v = along.clone().cross(u)
        return Array.from({ length: n }, (_, j) => {
          const a = ((j + 0.5) / n) * 2 * Math.PI
          return all[k].clone().addScaledVector(u, Math.cos(a) * p[3]).addScaledVector(v, Math.sin(a) * p[3])
        })
      }), colors)
    }
    // Bar with four corners per end: [corner, corner, corner, corner].
    const bar = (ends, color) => skin(ends.map((e) => e.map(V)), color)
    const box = (x, y, z, w, h, d, color) =>
      bar([z - d / 2, z + d / 2].map((q) => [[x - w / 2, y - h / 2, q], [x + w / 2, y - h / 2, q], [x + w / 2, y + h / 2, q], [x - w / 2, y + h / 2, q]]), color)
    // Slanted glowing slit in a dark socket. The inner end is low.
    function eye(s, x, y, z, w, h, slant, glow, turn = 0.35) {
      const slab = (grow, front, color) => {
        const a = x - w / 2 - grow, b = x + w / 2 + grow
        const end = (q, dy, hh, dz) => [[s * q, y + dy - hh, z + dz + front - 0.08], [s * q, y + dy - hh, z + dz + front], [s * q, y + dy + hh, z + dz + front], [s * q, y + dy + hh, z + dz + front - 0.08]]
        bar([end(a, -slant / 2, h * 0.35 + grow, 0), end((a + b) / 2, 0, h / 2 + grow, -w * turn * 0.4), end(b, slant / 2, h * 0.3 + grow, -w * turn)], color)
      }
      slab(0.035, 0, '#171724')
      slab(0, 0.025, glow)
    }
    // Half of a heavy V brow. Points: [x, y, z] of the front lower edge, from the nose outward.
    const brow = (s, pts, h, color) =>
      bar(pts.map(([x, y, z], i) => {
        const t = h * (1 - i * 0.18)
        return [[s * x, y, z - 0.25], [s * x, y, z], [s * x, y + t, z - 0.05], [s * x, y + t, z - 0.27]]
      }), color)

    const iron = '#2b3752', edge = '#66768a', steel = '#a9b8c0', ivory = '#f7e2b8', gold = '#e9ad50', shadow = '#171724', hide = '#432936'

    // Mass lying along z. Rings: [z, half width, half height, y].
    const trunk = (rings, colors, n = 10) =>
      skin(rings.map(([z, w, h, y]) => Array.from({ length: n }, (_, j) => {
        const a = ((j + 0.5) / n) * 2 * Math.PI
        return new T.Vector3(Math.sin(a) * w, y + Math.cos(a) * h, z)
      })), colors)
    // Draws `make` in its own turned and scaled space.
    function part([x, y, z], k, yaw, pitch, make) {
      const outer = root
      root = new T.Group()
      root.position.set(x, y, z)
      root.scale.setScalar(k)
      root.rotation.set(pitch, yaw, 0, 'YXZ')
      outer.add(root)
      make()
      root = outer
    }
    // Paw with three thick toes, each with a hooked claw that ends on the ground.
    function paw(x, z, k, flesh, claw, long = 1) {
      mass([[0, 0.23 * k, 0.24 * k], [0.14 * k, 0.25 * k, 0.26 * k], [0.32 * k, 0.17 * k, 0.17 * k, -0.05 * k]], flesh, 8, x, z)
      for (const i of [-1, 0, 1]) {
        const at = (f, h, r) => [x + (i * 0.17 + i * f * 0.22) * k, h * k, z + (0.12 + f) * k, r * k]
        tube([at(0, 0.14, 0.11), at(0.16, 0.17, 0.115), at(0.27, 0.13, 0.09)], flesh, 6)
        tube([at(0.22, 0.16, 0.085), at(0.24 + 0.14 * long, 0.19, 0.075), at(0.24 + 0.3 * long, 0.12, 0.045), at(0.24 + 0.38 * long, 0.01, 0.004)], claw, 5)
      }
    }
    // Dog head, looking along +z from the middle of the skull.
    function head({ skin: s0, deep, light, wide = 1, snout = 1, jaw = 0.3, eyes = '#ffd84a', under = false }) {
      const w = wide, tip = 0.34 + 0.5 * snout
      trunk([[-0.36, 0.22 * w, 0.2, 0.02], [-0.12, 0.4 * w, 0.32, 0.04], [0.16, 0.38 * w, 0.29, 0.03], [0.36, 0.24 * w, 0.19, -0.03]], [s0, light, s0])
      trunk([[0.2, 0.27 * w, 0.17, -0.06], [tip - 0.12, 0.2 * w, 0.14, -0.08], [tip, 0.13 * w, 0.09, -0.07]], [s0, light], 8)
      box(0, 0.02, tip - 0.01, 0.17 * w, 0.1, 0.1, shadow)
      // Open mouth: dark throat, then the jaw hinged below it.
      const low = (z) => -0.24 - (z - 0.05) * jaw
      trunk([[0.05, 0.22 * w, 0.12, -0.2], [tip - 0.14, 0.12 * w, 0.05 + jaw * 0.12, -0.2 - jaw * 0.2]], shadow, 8)
      const end = under ? tip + 0.08 : tip - 0.08
      trunk([[-0.1, 0.24 * w, 0.12, -0.2], [0.25, 0.24 * w, 0.09, low(0.25) - 0.04], [end, 0.15 * w, 0.07, low(end) - 0.02]], [deep, under ? s0 : deep], 8)
      for (const s of [-1, 1]) {
        eye(s, 0.21 * w, 0.12, 0.35, 0.2 * w, 0.085, 0.1, eyes)
        brow(s, [[0, 0.13, 0.45], [0.2 * w, 0.2, 0.41], [0.38 * w, 0.27, 0.2]], 0.12, deep)
        const teeth = (z, y, side, h, r) => tube([[s * side * w, y, z, r], [s * side * w, y + h, z + 0.02, 0.004]], ivory, 5)
        if (!under) teeth(tip - 0.1, -0.13, 0.13, -0.25, 0.05)
        for (const z of [0.42, 0.56]) if (z < tip - 0.16) teeth(z, -0.17, 0.18, -0.12, 0.036)
        teeth(end - 0.06, low(end) + 0.01, 0.11, under ? 0.36 : 0.15, under ? 0.075 : 0.036)
        if (under) teeth(end - 0.22, low(end - 0.2), 0.17, 0.16, 0.045)
      }
    }
    const foreleg = (s, x, z, r, top, colors, k, flesh, claw, long) => {
      tube([[s * (x - 0.1), top, z - 0.1, r * 1.35], [s * x, top * 0.72, z - 0.16, r * 1.1], [s * (x + 0.04), top * 0.42, z - 0.02, r * 0.85], [s * (x + 0.04), 0.2, z + 0.06, r * 0.8]], colors, 8)
      paw(s * (x + 0.04), z + 0.12, k, flesh, claw, long)
    }
    const hindleg = (s, x, z, r, top, colors, k, flesh, claw) => {
      tube([[s * (x - 0.08), top, z, r * 1.5], [s * x, top * 0.68, z + 0.2, r * 1.25], [s * (x + 0.02), top * 0.42, z - 0.16, r * 0.7], [s * (x + 0.02), 0.16, z - 0.04, r * 0.65]], colors, 8)
      paw(s * (x + 0.02), z + 0.02, k, flesh, claw, 0.7)
    }

    // A: lean hellhound. Swept horns, coal legs, ember claws and spine: the Demon as a dog.
    function hellhound() {
      const s0 = '#8f2f45', deep = '#4a1a30', light = '#b0455a', coal = '#2a1a28', ember = '#ff9a3c'
      trunk([[-0.98, 0.2, 0.2, 1.14], [-0.72, 0.36, 0.33, 1.12], [-0.25, 0.3, 0.27, 1.2], [0.2, 0.5, 0.45, 1.2], [0.6, 0.57, 0.5, 1.28], [0.92, 0.34, 0.36, 1.42]], [s0, s0, s0, light, s0])
      tube([[0, 1.36, 0.6, 0.42], [0, 1.62, 0.9, 0.34], [0, 1.8, 1.1, 0.28]], [s0, s0], 9)
      part([0, 1.86, 1.2], 1.12, 0, 0.12, () => {
        head({ skin: s0, deep, light, jaw: 0.36 })
        for (const s of [-1, 1]) {
          tube([[s * 0.24, 0.24, -0.02, 0.12], [s * 0.46, 0.42, -0.16, 0.105], [s * 0.6, 0.66, -0.3, 0.075], [s * 0.58, 0.9, -0.28, 0.045], [s * 0.48, 1.06, -0.18, 0.004]], [coal, coal, '#5b3a3c', ember], 7)
          tube([[s * 0.32, 0.12, -0.16, 0.12], [s * 0.6, 0.18, -0.34, 0.075], [s * 0.82, 0.26, -0.5, 0.004]], s0, 5)
        }
      })
      for (const s of [-1, 1]) {
        mass([[1.0, 0.2, 0.26], [1.28, 0.28, 0.34], [1.54, 0.16, 0.2]], light, 8, s * 0.46, 0.52)
        foreleg(s, 0.6, 0.62, 0.2, 1.2, [s0, deep, coal], 1.2, coal, ember, 1.25)
        hindleg(s, 0.42, -0.74, 0.2, 1.08, [s0, deep, coal], 1.0, coal, ember)
      }
      for (const [y, z, l] of [[1.96, 0.72, 0.3], [1.74, 0.4, 0.34], [1.6, 0.08, 0.3], [1.46, -0.26, 0.26], [1.44, -0.6, 0.22]]) tube([[0, y - 0.12, z, 0.1], [0, y + l * 0.6, z - l, 0.004]], ember, 5)
      tube([[0, 1.18, -0.9, 0.12], [0.08, 1.12, -1.2, 0.085], [0.22, 1.3, -1.46, 0.06], [0.26, 1.6, -1.5, 0.04]], [s0, deep, coal], 6)
      tube([[0.26, 1.56, -1.5, 0.03], [0.26, 1.68, -1.5, 0.14], [0.26, 1.96, -1.46, 0.004]], ember, 4)
    }

    // B: heavy mastiff. Underbite, tusks, spiked iron collar and one iron shoulder.
    function mastiff() {
      const s0 = '#a83a48', deep = '#6b1f36', light = '#c9525a'
      trunk([[-0.86, 0.26, 0.24, 1.0], [-0.62, 0.46, 0.4, 1.0], [-0.15, 0.52, 0.42, 1.06], [0.3, 0.76, 0.58, 1.16], [0.7, 0.78, 0.58, 1.2], [1.0, 0.48, 0.42, 1.26]], [s0, s0, s0, light, s0])
      tube([[0, 1.3, 0.78, 0.5], [0, 1.44, 1.02, 0.5]], iron, 10)
      for (const a of [-75, -38, 0, 38, 75]) {
        const q = T.MathUtils.degToRad(a), x = Math.sin(q), y = Math.cos(q)
        tube([[x * 0.46, 1.38 + y * 0.42, 0.88 - y * 0.05, 0.1], [x * 0.78, 1.38 + y * 0.74, 0.84 - y * 0.2, 0.004]], steel, 6)
      }
      part([0, 1.46, 1.24], 1.4, 0, 0.05, () => {
        head({ skin: s0, deep, light, wide: 1.22, snout: 0.45, jaw: 0.16, eyes: '#ffe060', under: true })
        for (const s of [-1, 1]) tube([[s * 0.36, 0.24, -0.1, 0.13], [s * 0.56, 0.36, -0.14, 0.09], [s * 0.66, 0.22, 0.0, 0.004]], deep, 5)
      })
      for (const s of [-1, 1]) {
        mass([[0.86, 0.26, 0.32], [1.2, 0.36, 0.42], [1.52, 0.2, 0.24]], light, 8, s * 0.64, 0.5)
        foreleg(s, 0.8, 0.58, 0.27, 1.1, [s0, s0, light], 1.45, s0, ivory, 0.95)
        hindleg(s, 0.52, -0.6, 0.24, 0.94, [s0, s0, deep], 1.12, s0, ivory)
        tube([[s * 0.84, 0.5, 0.52, 0.27], [s * 0.84, 0.34, 0.6, 0.27]], iron, 8)
      }
      tube([[0.44, 1.72, 0.44, 0.2], [0.68, 1.6, 0.44, 0.42], [0.92, 1.3, 0.44, 0.48], [0.98, 1.18, 0.44, 0.45]], [edge, iron, steel], 8)
      for (const [x, y, z] of [[0.7, 1.9, 0.36], [0.98, 1.66, 0.4]]) tube([[x, y, z, 0.11], [x + 0.14, y + 0.3, z, 0.004]], steel, 6)
      tube([[0, 1.1, -0.8, 0.13], [0, 1.28, -1.04, 0.09], [0, 1.5, -1.1, 0.004]], [s0, deep], 6)
    }

    // C: two heads on one wide chest. Tall ears, bone plates, violet eyes and a broken chain.
    function twins() {
      const s0 = '#5a2b4a', deep = '#33172f', light = '#7a3c5e', glowing = '#ff6a4a'
      trunk([[-0.96, 0.2, 0.2, 1.1], [-0.7, 0.38, 0.35, 1.1], [-0.2, 0.36, 0.3, 1.16], [0.25, 0.62, 0.46, 1.2], [0.62, 0.72, 0.5, 1.26], [0.9, 0.5, 0.36, 1.32]], [s0, s0, s0, light, s0])
      for (const s of [-1, 1]) {
        tube([[s * 0.24, 1.36, 0.56, 0.38], [s * 0.42, 1.58, 0.86, 0.29], [s * 0.5, 1.74, 1.04, 0.25]], s0, 9)
        tube([[s * 0.36, 1.5, 0.76, 0.36], [s * 0.41, 1.57, 0.86, 0.35]], iron, 9)
        box(s * 0.43, 1.26, 1.08, 0.14, 0.18, 0.06, gold)
        part([s * 0.54, s < 0 ? 1.84 : 1.74, 1.14], 0.95, s * 0.3, s < 0 ? 0 : 0.2, () => {
          head({ skin: s0, deep, light, snout: 1.1, jaw: s < 0 ? 0.5 : 0.2, eyes: glowing })
          for (const q of [-1, 1]) tube([[q * 0.24, 0.2, -0.12, 0.15], [q * 0.32, 0.52, -0.2, 0.12], [q * 0.34, 0.9, -0.34, 0.004]], [s0, deep], 5)
          // Bone plate over the forehead.
          bar([[[-0.12, 0.33, 0.24], [0.12, 0.33, 0.24], [0.12, 0.39, 0.22], [-0.12, 0.39, 0.22]], [[-0.17, 0.35, -0.14], [0.17, 0.35, -0.14], [0.13, 0.43, -0.14], [-0.13, 0.43, -0.14]]], ivory)
        })
        foreleg(s, 0.7, 0.58, 0.21, 1.16, [s0, deep, deep], 1.25, deep, ivory, 1.15)
        mass([[0.94, 0.22, 0.28], [1.24, 0.3, 0.34], [1.5, 0.16, 0.2]], light, 8, s * 0.58, 0.5)
        hindleg(s, 0.44, -0.72, 0.21, 1.06, [s0, s0, deep], 1.02, deep, ivory)
        for (const [z, y] of [[0.22, 1.5], [-0.08, 1.38], [-0.38, 1.36]]) tube([[s * 0.2, y, z, 0.12], [s * 0.36, y + 0.26, z - 0.18, 0.004]], ivory, 5)
      }
      // Chain hangs off the left collar.
      for (let i = 0; i < 4; i++) box(-0.6 - i * 0.05, 1.22 - i * 0.16, 0.98 + i * 0.03, i % 2 ? 0.07 : 0.13, 0.17, i % 2 ? 0.13 : 0.07, steel)
      tube([[0, 1.16, -0.88, 0.12], [-0.08, 1.02, -1.2, 0.09], [-0.2, 1.04, -1.5, 0.06], [-0.26, 1.24, -1.72, 0.004]], [s0, deep, ivory], 6)
    }

    const options = [
      ['A  HELLHOUND', 'lean, horned, ember claws', hellhound],
      ['B  MASTIFF', 'heavy, tusks, iron collar', mastiff],
      ['C  TWO HEADS', 'dark hide, bone claws', twins],
    ]
    const views = [
      ['', 32, 24, 600, 480, 135], ['FRONT', 0, 4, 300, 270, 70], ['SIDE', 90, 4, 300, 270, 70],
      ['BACK', 212, 22, 300, 270, 70], ['GAME CAMERA', 0, 55.5, 300, 270, 72],
    ]
    const renderer = new T.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true })
    const scene = new T.Scene()
    const sun = new T.DirectionalLight('#fff0cb', 2.3)
    sun.position.set(-5, 9, 5)
    scene.add(sun, new T.HemisphereLight('#e1faff', '#af9f85', 1.72))
    const paper = document.createElement('canvas')
    paper.width = 1800
    paper.height = 1260
    const ctx = paper.getContext('2d')
    ctx.fillStyle = '#efeada'
    ctx.fillRect(0, 0, 1800, 1260)
    ctx.fillStyle = '#173935'
    ctx.fillRect(0, 0, 1800, 84)
    ctx.font = 'bold 38px DejaVu Serif'
    ctx.fillStyle = '#fff4d8'
    ctx.fillText('Hound: pick one', 30, 55)
    ctx.textAlign = 'center'
    const shot = (yaw, tilt, w, h, px, mid = 1.25) => {
      root.position.z = -0.45
      const camera = new T.OrthographicCamera(-w / px / 2, w / px / 2, h / px / 2, -h / px / 2, 0.1, 100)
      const a = T.MathUtils.degToRad(yaw), b = T.MathUtils.degToRad(tilt)
      camera.position.set(Math.sin(a) * Math.cos(b), Math.sin(b), Math.cos(a) * Math.cos(b)).multiplyScalar(30)
      camera.position.y += mid
      camera.lookAt(0, mid, 0)
      renderer.setSize(w * 2, h * 2)
      renderer.render(scene, camera)
      return renderer.domElement
    }
    options.forEach(([name, note, make], i) => {
      root = new T.Group()
      make()
      scene.add(root)
      const size = new T.Box3().setFromObject(root).getSize(new T.Vector3())
      console.log(name, size.toArray().map((v) => v.toFixed(2)).join(' x '))
      const left = i * 600
      views.forEach(([label, yaw, tilt, w, h, px], k) => {
        const x = left + (k ? ((k - 1) % 2) * 300 : 0), y = k ? 640 + Math.floor((k - 1) / 2) * 305 : 150
        ctx.drawImage(shot(yaw, tilt, w, h, px), x, y, w, h)
        ctx.font = 'bold 14px DejaVu Sans Mono'
        ctx.fillStyle = '#28524b'
        ctx.fillText(label, x + w / 2, y + h + 14)
      })
      ctx.drawImage(shot(0, 55.5, 110, 125, 32), left + 485, 526, 110, 125)
      ctx.fillText('REAL SIZE', left + 535, 520)
      ctx.font = 'bold 28px DejaVu Serif'
      ctx.fillText(name, left + 300, 122)
      ctx.font = '17px DejaVu Sans Mono'
      ctx.fillText(note, left + 300, 148)
      if (i) ctx.fillRect(left, 104, 1, 1130)
      scene.remove(root)
    })
    return paper.toDataURL().split(',')[1]
  })
  await writeFile('art/hound-drafts/draft.png', Buffer.from(draft, 'base64'))
} finally {
  await browser.close()
}

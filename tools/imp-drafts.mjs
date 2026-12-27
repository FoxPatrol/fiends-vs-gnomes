// Three Imp designs with claws, and three ways the chosen Demon shows his Blade and Gloves.
// Run: node tools/imp-drafts.mjs -> art/test-imp-4/draft.png and items.png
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
  const [draft, items] = await page.evaluate(async () => {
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
    // Raking hand: palm, three thick fingers and a thumb, each with a long curved claw.
    function hand(s, [x, y, z], k, flesh, claw, long = 1, knuckle = flesh, { shine, thick = 1, fin, plate } = {}) {
      tube([[x, y + 0.14 * k, z - 0.2 * k, 0.17 * k], [x, y + 0.04 * k, z, 0.27 * k], [x, y - 0.02 * k, z + 0.16 * k, 0.22 * k]], flesh, 8)
      const finger = (ox, oz, lean, size) => {
        const at = (f, h, r) => [x + ox * k + lean * f * k, y + h * k, z + (oz + f) * k, r * k * size]
        tube([at(0, 0.03, 0.11), at(0.16, 0.05, 0.12), at(0.3, -0.05, 0.095)], [flesh, knuckle], 6)
        glow = !!shine
        tube([at(0.24, 0, 0.105 * thick), at(0.3 + 0.18 * long, -0.08, 0.095 * thick), at(0.3 + 0.32 * long, -0.1 - 0.15 * long, 0.06 * thick), at(0.3 + 0.33 * long, -0.1 - 0.34 * long, 0.004)], claw, 5)
        glow = false
        if (plate) tube([at(0.1, 0.07, 0.15), at(0.2, 0.06, 0.16), at(0.3, -0.01, 0.13)], plate, 6)
        // Cutting edge along the back of the claw.
        if (fin) {
          const top = (f, h, up) => { const [a, b, c] = at(f, h, 0); return [[a - 0.02, b, c], [a + 0.02, b, c], [a + 0.012, b + up, c + up * 0.8], [a - 0.012, b + up, c + up * 0.8]] }
          bar([top(0.28, 0.04, 0.05), top(0.3 + 0.2 * long, -0.02, 0.13), top(0.3 + 0.36 * long, -0.1 - 0.14 * long, 0.09), top(0.3 + 0.34 * long, -0.1 - 0.36 * long, 0)], fin)
        }
      }
      for (const i of [-1, 0, 1]) finger(i * 0.18, 0.12, i * 0.28, 1)
      finger(-s * 0.24, -0.04, -s * 0.35, 0.85)
    }
    function foot(s, x, z, k, flesh, claw) {
      mass([[0.0, 0.2 * k, 0.25 * k], [0.1 * k, 0.21 * k, 0.26 * k], [0.24 * k, 0.14 * k, 0.16 * k, -0.06 * k]], flesh, 8, x, z)
      for (const i of [-1, 0, 1]) {
        const q = x + i * 0.13 * k
        tube([[q, 0.08 * k, z + 0.12 * k, 0.085 * k], [q + i * 0.03, 0.085 * k, z + 0.3 * k, 0.08 * k]], flesh, 6)
        tube([[q + i * 0.03, 0.09 * k, z + 0.28 * k, 0.06 * k], [q + i * 0.05, 0.075 * k, z + 0.4 * k, 0.045 * k], [q + i * 0.06, 0.01, z + 0.5 * k, 0.004]], claw, 5)
      }
    }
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

    // A: heavy, one horn, bone claws. The Thrall's own kin.
    function brute() {
      const s0 = '#9c3b58', deep = '#6a213f', light = '#b84e6c'
      mass([[0.62, 0.42, 0.34], [0.85, 0.46, 0.36], [1.2, 0.6, 0.42, 0.02], [1.62, 0.8, 0.5, 0.02], [1.95, 0.7, 0.46, -0.04], [2.12, 0.4, 0.3, -0.02]], [deep, s0, s0, light, s0], 10)
      mass([[0.8, 0.5, 0.4], [0.96, 0.5, 0.4]], iron, 10)
      box(0, 0.88, 0.41, 0.24, 0.2, 0.08, gold)
      box(0, 0.88, 0.46, 0.1, 0.1, 0.03, shadow)
      bar([[[-0.24, 0.84, 0.3], [0.24, 0.84, 0.3], [0.24, 0.84, 0.4], [-0.24, 0.84, 0.4]], [[-0.17, 0.44, 0.36], [0.2, 0.36, 0.36], [0.2, 0.36, 0.42], [-0.17, 0.44, 0.42]]], hide)
      // Head: low, forward, wide jaw.
      mass([[1.56, 0.3, 0.26, 0.04], [1.7, 0.47, 0.38, 0.03], [1.95, 0.46, 0.4], [2.2, 0.4, 0.35, -0.03], [2.34, 0.2, 0.18, -0.06]], [deep, s0, s0, light], 10, 0, 0.6)
      mass([[1.5, 0.28, 0.18], [1.62, 0.41, 0.27], [1.78, 0.39, 0.26], [1.92, 0.24, 0.17, -0.03]], [deep, deep, s0], 10, 0, 0.86)
      box(0, 1.735, 1.11, 0.52, 0.055, 0.06, shadow)
      tube([[0, 2.26, 0.62, 0.17], [0, 2.46, 0.6, 0.13], [0, 2.68, 0.5, 0.075], [0, 2.84, 0.36, 0.005]], ['#b67b32', gold, ivory], 7)
      for (const s of [-1, 1]) {
        eye(s, 0.21, 2.0, 0.985, 0.21, 0.07, 0.08, '#ffe060')
        brow(s, [[0, 1.985, 1.08], [0.24, 2.07, 1.02], [0.42, 2.12, 0.76]], 0.15, deep)
        tube([[s * 0.27, 1.68, 1.05, 0.085], [s * 0.34, 1.82, 1.12, 0.07], [s * 0.35, 2.0, 1.12, 0.005]], ivory, 6)
        tube([[s * 0.4, 1.98, 0.5, 0.11], [s * 0.62, 2.1, 0.4, 0.06], [s * 0.76, 2.18, 0.32, 0.005]], s0, 5)
        tube([[s * 0.62, 1.86, 0, 0.27], [s * 0.86, 1.55, 0.03, 0.27], [s * 0.93, 1.24, 0.1, 0.22], [s * 0.95, 1.05, 0.26, 0.27], [s * 0.93, 0.86, 0.42, 0.2]], [s0, s0, s0, light], 8)
        tube([[s * 0.95, 1.12, 0.2, 0.285], [s * 0.94, 0.98, 0.32, 0.27]], iron, 8)
        hand(s, [s * 0.93, 0.76, 0.56], 1.12, s0, ivory, 0.8, light)
        mass([[0.18, 0.17, 0.18], [0.4, 0.22, 0.24, 0.02], [0.75, 0.25, 0.27]], [deep, hide], 8, s * 0.3)
        foot(s, s * 0.32, 0.06, 1.15, s0, ivory)
      }
      // One shoulder of iron, one bare.
      tube([[0.5, 2.1, 0, 0.2], [0.7, 2.02, 0, 0.39], [0.9, 1.78, 0.02, 0.42], [0.96, 1.66, 0.03, 0.4]], [edge, iron, steel], 8)
      for (const [x, y, z] of [[0.72, 2.3, 0.08], [0.98, 2.1, 0.08]]) tube([[x, y, z, 0.1], [x + 0.13, y + 0.26, z, 0.005]], steel, 6)
    }

    // B: lean demon. Two swept horns, long arms, ember claws, tail.
    function demon(gear = {}) {
      const s0 = '#8f2f45', deep = '#4a1a30', light = '#b0455a', coal = '#2a1a28', ember = '#ff9a3c'
      mass([[0.86, 0.27, 0.22, -0.04], [1.08, 0.3, 0.23], [1.4, 0.5, 0.34, 0.1], [1.74, 0.66, 0.4, 0.14], [1.98, 0.5, 0.34, 0.12], [2.1, 0.24, 0.2, 0.16]], [deep, s0, s0, light, s0], 10)
      for (const [y, w] of [[1.52, 0.2], [1.72, 0.24]]) for (const s of [-1, 1]) mass([[y - 0.1, w * 0.7, 0.08], [y, w, 0.12], [y + 0.08, w * 0.75, 0.08]], light, 7, s * 0.21, 0.42)
      mass([[0.84, 0.34, 0.28], [0.95, 0.36, 0.29], [1.02, 0.33, 0.26]], coal, 10, 0, -0.02)
      box(0, 0.94, 0.28, 0.16, 0.16, 0.06, ember)
      for (const z of [0.26, -0.3]) bar([[[-0.2, 0.92, z - 0.03], [0.2, 0.92, z - 0.03], [0.2, 0.92, z + 0.03], [-0.2, 0.92, z + 0.03]], [[-0.08, 0.42, z - 0.02], [0.08, 0.42, z - 0.02], [0.08, 0.42, z + 0.04], [-0.08, 0.42, z + 0.04]]], deep)
      // Wedge head, sharp chin, forward.
      mass([[1.78, 0.13, 0.12, 0.17], [1.9, 0.29, 0.26, 0.08], [2.1, 0.38, 0.35], [2.32, 0.34, 0.32, -0.04], [2.44, 0.17, 0.17, -0.07]], [deep, s0, s0, light], 10, 0, 0.56)
      mass([[1.78, 0.15, 0.1], [1.88, 0.26, 0.17], [1.99, 0.22, 0.15, -0.02]], [deep, s0], 8, 0, 0.82)
      box(0, 1.925, 0.985, 0.34, 0.05, 0.05, shadow)
      for (const x of [-0.13, -0.045, 0.045, 0.13]) tube([[x, 1.95, 0.99, 0.034], [x, 1.86, 1.01, 0.003]], ivory, 4)
      for (const s of [-1, 1]) {
        eye(s, 0.17, 2.13, 0.9, 0.2, 0.075, 0.1, '#ffd84a')
        brow(s, [[0, 2.12, 0.97], [0.2, 2.21, 0.92], [0.33, 2.27, 0.72]], 0.12, deep)
        tube([[s * 0.24, 2.32, 0.52, 0.13], [s * 0.5, 2.46, 0.44, 0.115], [s * 0.7, 2.68, 0.34, 0.08], [s * 0.7, 2.94, 0.34, 0.045], [s * 0.58, 3.1, 0.42, 0.004]], [coal, coal, '#5b3a3c', ember], 7)
        tube([[s * 0.32, 2.1, 0.5, 0.09], [s * 0.56, 2.14, 0.36, 0.05], [s * 0.74, 2.2, 0.24, 0.004]], s0, 5)
        // Long arms fade to coal and end in ember claws.
        mass([[1.6, 0.2, 0.22], [1.78, 0.27, 0.28], [1.96, 0.16, 0.17]], light, 8, s * 0.68, 0.1)
        tube([[s * 0.66, 1.8, 0.1, 0.2], [s * 0.86, 1.46, 0, 0.17], [s * 0.94, 1.2, 0.0, 0.14], [s * 0.93, 0.98, 0.2, 0.2], [s * 0.9, 0.76, 0.42, 0.14]], [s0, s0, deep, coal], 8)
        tube([[s * 0.94, 1.22, -0.04, 0.09], [s * 1.0, 1.3, -0.26, 0.004]], coal, 5)
        const own = (s < 0 || gear.both) && gear.blade
        hand(s, [s * 0.9, 0.68, 0.54], 1.0, coal, own?.claw ?? ember, own?.long ?? 1.05, coal, own || {})
        own?.add?.(s)
        gear.gloves?.(s)
        // Legs bend back like a goat's.
        tube([[s * 0.2, 0.98, -0.02, 0.23], [s * 0.29, 0.66, 0.16, 0.2], [s * 0.31, 0.5, 0.12, 0.14]], [s0, deep], 8)
        tube([[s * 0.31, 0.58, 0.16, 0.14], [s * 0.32, 0.34, -0.14, 0.11], [s * 0.32, 0.1, -0.02, 0.12]], coal, 7)
        foot(s, s * 0.33, 0.04, 0.95, coal, ember)
      }
      for (const [y, z, l] of [[2.0, -0.2, 0.26], [1.78, -0.28, 0.3], [1.52, -0.24, 0.26], [1.28, -0.2, 0.2]]) tube([[0, y, z + 0.06, 0.09], [0, y + 0.12, z - l, 0.004]], ember, 5)
      tube([[0, 0.96, -0.2, 0.12], [0.1, 0.66, -0.5, 0.09], [0.32, 0.5, -0.78, 0.07], [0.56, 0.66, -0.92, 0.055], [0.62, 0.94, -0.92, 0.04]], [s0, s0, deep, coal], 6)
      tube([[0.62, 0.9, -0.92, 0.03], [0.62, 1.02, -0.92, 0.14], [0.62, 1.3, -0.9, 0.004]], ember, 4)
    }

    // C: squat devil. Big head and grin, bull horns, small wings, iron claw gauntlets.
    function devil() {
      const s0 = '#a83a55', deep = '#6b1f3c', light = '#c65570', wing = '#54203c'
      mass([[0.4, 0.4, 0.34], [0.62, 0.52, 0.42, 0.02], [0.98, 0.6, 0.46, 0.02], [1.32, 0.62, 0.42], [1.55, 0.4, 0.3]], [deep, s0, s0, s0], 10)
      mass([[0.54, 0.3, 0.1], [0.8, 0.38, 0.13], [1.06, 0.32, 0.1]], light, 8, 0, 0.4)
      mass([[0.44, 0.5, 0.41], [0.58, 0.54, 0.44]], iron, 10)
      box(0, 0.51, 0.45, 0.22, 0.18, 0.07, gold)
      // Head: a third of him.
      mass([[1.16, 0.4, 0.32, 0.06], [1.32, 0.6, 0.46, 0.06], [1.62, 0.62, 0.5, 0.02], [1.92, 0.52, 0.44, -0.03], [2.1, 0.28, 0.26, -0.07]], [deep, s0, s0, light], 10, 0, 0.36)
      // Wide grin: dark mouth, jagged teeth.
      const grin = (x) => [x, 1.37 + x * x * 0.42, 0.87 - x * x * 0.62]
      bar([-0.46, -0.24, 0, 0.24, 0.46].map((x) => { const [a, y, z] = grin(x), h = 0.085 - Math.abs(x) * 0.1; return [[a, y - h, z - 0.12], [a, y - h, z + 0.045], [a, y + h, z + 0.045], [a, y + h, z - 0.12]] }), shadow)
      for (const x of [-0.33, -0.2, -0.067, 0.067, 0.2, 0.33]) {
        const [a, y, z] = grin(x), up = Math.abs(x) === 0.2
        tube([[a, y + (up ? -0.08 : 0.08), z + 0.05, 0.062], [a, y + (up ? 0.09 : -0.07), z + 0.07, 0.004]], ivory, 4)
      }
      mass([[1.52, 0.1, 0.06], [1.59, 0.13, 0.09], [1.67, 0.08, 0.05]], light, 6, 0, 0.85)
      for (const s of [-1, 1]) {
        eye(s, 0.27, 1.7, 0.83, 0.27, 0.12, 0.12, '#ffe060')
        brow(s, [[0, 1.68, 0.93], [0.28, 1.79, 0.86], [0.5, 1.87, 0.62]], 0.14, deep)
        tube([[s * 0.4, 1.94, 0.32, 0.17], [s * 0.7, 2.02, 0.32, 0.15], [s * 0.92, 2.22, 0.36, 0.095], [s * 0.9, 2.46, 0.44, 0.005]], ['#b67b32', gold, ivory], 7)
        tube([[s * 0.54, 1.62, 0.3, 0.13], [s * 0.82, 1.68, 0.18, 0.08], [s * 1.04, 1.76, 0.08, 0.004]], s0, 5)
        tube([[s * 0.52, 1.28, 0.02, 0.21], [s * 0.76, 1.06, 0.06, 0.18], [s * 0.86, 0.86, 0.22, 0.18]], s0, 8)
        // Gauntlet: flared cuff, steel rim, blade claws.
        tube([[s * 0.8, 1.04, 0.1, 0.27], [s * 0.82, 0.98, 0.15, 0.285], [s * 0.87, 0.78, 0.38, 0.2]], [steel, iron], 8)
        hand(s, [s * 0.88, 0.68, 0.52], 1.18, iron, steel, 0.85, edge)
        mass([[0.14, 0.18, 0.2], [0.32, 0.22, 0.24], [0.52, 0.22, 0.25]], [deep, s0], 8, s * 0.3)
        foot(s, s * 0.32, 0.08, 1.05, s0, ivory)
        // Small bat wing: three bones and two webs.
        const hub = [s * 0.22, 1.3, -0.34], tips = [[s * 0.98, 1.98, -0.62], [s * 1.12, 1.46, -0.7], [s * 0.82, 1.04, -0.62]]
        const web = (a, b) => { const m = a.map((v, i) => (v + b[i]) / 2 * 0.72 + hub[i] * 0.28); bar([[hub, hub, hub, hub].map((p, i) => [p[0], p[1], p[2] - (i > 1 ? 0.02 : 0)]), [a, m, m, a].map((p, i) => [p[0], p[1], p[2] - (i > 1 ? 0.02 : 0)])], wing); bar([[hub, hub, hub, hub].map((p, i) => [p[0], p[1], p[2] - (i > 1 ? 0.02 : 0)]), [m, b, b, m].map((p, i) => [p[0], p[1], p[2] - (i > 1 ? 0.02 : 0)])], wing) }
        web(tips[0], tips[1]), web(tips[1], tips[2])
        for (const t of tips) tube([[...hub, 0.055], [...t, 0.02]], deep, 5)
      }
      tube([[0, 0.55, -0.36, 0.11], [-0.12, 0.36, -0.62, 0.08], [-0.36, 0.4, -0.84, 0.05]], s0, 6)
      tube([[-0.34, 0.39, -0.82, 0.03], [-0.42, 0.44, -0.88, 0.12], [-0.6, 0.6, -0.96, 0.004]], deep, 4)
    }

    // A spot on the Demon's arm: t 0 to 4 from shoulder to wrist, angle 0 outside, 90 on top or front.
    function arm(s, t, angle, out = 0) {
      const joints = [[0.66, 1.8, 0.1, 0.2], [0.86, 1.46, 0, 0.17], [0.94, 1.2, 0, 0.14], [0.93, 0.98, 0.2, 0.2], [0.9, 0.76, 0.42, 0.14]]
      const i = Math.min(3, Math.floor(t)), f = t - i, [a, b] = [joints[i], joints[i + 1]]
      const mid = a.map((v, k) => v + (b[k] - v) * f), along = V(b).sub(V(a)).normalize()
      const side = new T.Vector3(1, 0, 0).addScaledVector(along, -along.x).normalize(), front = side.clone().cross(along).normalize()
      if (front.z < 0) front.negate()
      const w = T.MathUtils.degToRad(angle), spot = V(mid).addScaledVector(side, Math.cos(w) * (mid[3] + out)).addScaledVector(front, Math.sin(w) * (mid[3] + out))
      return [spot.x * s, spot.y, spot.z]
    }
    const center = (s, t, r) => { const a = arm(s, t, 0), b = arm(s, t, 180); return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2, r] }
    const shining = (draw) => { glow = true; draw(); glow = false }
    const flame = (s, t, angle, size, colors) => {
      const [x, y, z] = arm(s, t, angle, -0.03)
      tube([[x, y, z, 0.07 * size], [x + s * 0.03, y + 0.13 * size, z - 0.05 * size, 0.075 * size], [x + s * 0.02, y + 0.36 * size, z - 0.17 * size, 0.004]], colors, 5)
    }
    const link = (x, y, z, turned, color) => {
      const ring = new T.Mesh(new T.TorusGeometry(0.066, 0.024, 4, 8), new T.MeshStandardMaterial({ color, roughness: 0.8, flatShading: true }))
      ring.position.set(x, y, z)
      ring.rotation.y = turned ? Math.PI / 2 : 0
      ring.scale.y = 1.35
      root.add(ring)
    }
    const violet = '#a65cff', night = '#3b3560', fire = '#ff7a26', hot = '#ffe9a8'

    // 1: metal over the claws, finned bracers.
    const bracer = (metal, trim, fins) => (s) => {
      tube([center(s, 2.55, 0.225), center(s, 2.68, 0.235), center(s, 3.3, 0.225), center(s, 3.75, 0.2), center(s, 3.85, 0.205)], [trim, metal, metal, trim], 8)
      for (const [t, size] of fins) {
        const [x, y, z] = arm(s, t, 20, 0)
        tube([[x, y, z, 0.1], [x + s * 0.16 * size, y + 0.1 * size, z - 0.16 * size, 0.07], [x + s * 0.24 * size, y + 0.3 * size, z - 0.42 * size, 0.004]], [metal, trim], 4)
      }
    }
    const war = [
      { blade: { claw: [edge, steel, '#ff9a3c'], long: 1.12, thick: 1.12, plate: edge }, gloves: bracer(edge, steel, [[2.9, 0.8]]) },
      { both: true, blade: { claw: [night, night, violet], long: 1.35, thick: 1.2, plate: night, fin: violet }, gloves: bracer(night, violet, [[2.7, 1.1], [3.2, 0.9]]) },
      { both: true, blade: { claw: [shadow, fire, hot], long: 1.65, thick: 1.3, plate: shadow, fin: fire }, gloves: bracer(night, violet, [[2.7, 1.35], [3.2, 1.1]]) },
    ]
    // 2: no gear, his own fire grows.
    const veins = (color, from, flames) => (s) => shining(() => {
      for (const a of [15, 75, 135]) {
        const steps = []
        for (let t = 3.95, k = 0; t >= from; t -= 0.3, k++) steps.push([...arm(s, t, a + (k % 2 ? 16 : -12), -0.004), 0.028])
        steps.at(-1)[3] = 0.004
        tube(steps, color, 4)
      }
      for (const [t, size] of flames) flame(s, t, 60, size, [color, hot])
    })
    const hell = [
      { blade: { claw: ['#ff9a3c', '#ffb347', hot], long: 1.25, thick: 1.12, shine: true }, gloves: veins('#ff8a2e', 2.4, []) },
      { both: true, blade: { claw: ['#7a3be0', violet, '#e3c8ff'], long: 1.45, thick: 1.2, shine: true }, gloves: veins('#ff8a2e', 0.4, [[2.2, 0.8], [2.8, 1], [3.5, 0.8]]) },
      { both: true, blade: { claw: [fire, '#ffd36b', '#fffbe8'], long: 1.75, thick: 1.32, shine: true }, gloves: veins('#ffb04a', 0.1, [[0.9, 1], [1.6, 1.1], [2.2, 1.2], [2.8, 1.4], [3.5, 1.2]]) },
    ]
    // 3: spiked knuckles, prisoner's cuffs that break.
    const knuckles = (metal, trim, size) => (s) => {
      const x = s * 0.9, y = 0.79, z = 0.72, w = 0.29 + size * 0.03
      bar([-1, 1].map((e) => [[x + e * w, y - 0.09, z - 0.11], [x + e * w, y - 0.07, z + 0.11], [x + e * w, y + 0.08, z + 0.07], [x + e * w, y + 0.08, z - 0.11]]), metal)
      for (const i of [-1, 0, 1]) {
        const q = x + i * w * 0.72
        tube([[q, y + 0.03, z + 0.02, 0.085], [q, y + 0.06 + 0.1 * size, z + 0.04 + 0.08 * size, 0.055], [q, y + 0.08 + 0.2 * size, z + 0.06 + 0.2 * size, 0.004]], [metal, trim], 5)
      }
    }
    const cuff = (metal, links, cracked) => (s) => {
      tube([center(s, 3.05, 0.245), center(s, 3.12, 0.265), center(s, 3.55, 0.25), center(s, 3.62, 0.225)], metal, 8)
      if (cracked) shining(() => {
        for (const a of cracked) tube([[...arm(s, 3.02, a, 0.055), 0.035], [...arm(s, 3.3, a + 14, 0.075), 0.045], [...arm(s, 3.64, a - 4, 0.07), 0.03]], '#ffb04a', 4)
      })
      const [x, y, z] = arm(s, 3.25, 0, 0.08)
      for (let i = 0; i < links; i++) link(x + s * 0.02, y - 0.06 - i * 0.125, z, i % 2, '#8b99a6')
    }
    const chained = [
      { blade: { add: knuckles(edge, steel, 1) }, gloves: cuff(edge, 7) },
      { both: true, blade: { add: knuckles(night, violet, 1.7) }, gloves: cuff(edge, 3, [70]) },
      { both: true, blade: { add: knuckles('#4a2a2c', fire, 2.5) }, gloves: cuff('#4f5568', 1, [10, 70, 130]) },
    ]
    const looks = [
      ['1  WAR CLAWS', 'Blade: metal over his claws', 'Gloves: finned bracers', war],
      ['2  HELLFIRE', 'Blade: his claws grow and burn', 'Gloves: burning cracks on his arms', hell],
      ['3  UNCHAINED', 'Blade: spiked knuckles', 'Gloves: cuffs, the chain breaks', chained],
    ]

    const options = [
      ['A  BRUTE', 'one horn, bone claws', brute],
      ['B  DEMON', 'long arms, ember claws', demon],
      ['C  DEVIL', 'big grin, iron claw gauntlets', devil],
    ]
    const views = [
      ['', 32, 24, 600, 480, 142], ['FRONT', 0, 4, 300, 270, 78], ['SIDE', 90, 4, 300, 270, 78],
      ['BACK', 212, 22, 300, 270, 78], ['GAME CAMERA', 0, 55.5, 300, 270, 85],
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
    ctx.fillText('Imp with claws: pick one', 30, 55)
    ctx.textAlign = 'center'
    const shot = (yaw, tilt, w, h, px, mid = 1.4) => {
      root.position.z = -0.25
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
      ctx.drawImage(shot(0, 55.5, 110, 110, 32), left + 485, 530, 110, 110)
      ctx.fillText('REAL SIZE', left + 535, 520)
      ctx.font = 'bold 28px DejaVu Serif'
      ctx.fillText(name, left + 300, 122)
      ctx.font = '17px DejaVu Sans Mono'
      ctx.fillText(note, left + 300, 148)
      if (i) ctx.fillRect(left, 104, 1, 1130)
      scene.remove(root)
    })
    const gearPaper = document.createElement('canvas'), W = 390, H = 370
    gearPaper.width = 240 + W * 4
    gearPaper.height = 124 + 3 * (H + 20)
    const g = gearPaper.getContext('2d')
    const text = (words, x, y, font, color = '#28524b', align = 'center') => { g.font = font; g.fillStyle = color; g.textAlign = align; g.fillText(words, x, y) }
    g.fillStyle = '#efeada'
    g.fillRect(0, 0, gearPaper.width, gearPaper.height)
    g.fillStyle = '#173935'
    g.fillRect(0, 0, gearPaper.width, 84)
    text('Demon Imp: Blade and Gloves, pick one', 30, 55, 'bold 38px DejaVu Serif', '#fff4d8', 'left')
    const mono = 'bold 14px DejaVu Sans Mono'
    ;['1 BLADE AND GLOVES, LEVEL 1', '2 BLADES AND GLOVES, LEVEL 7', '2 BLADES 13, GLOVES 8', 'THE SAME, GAME CAMERA'].forEach((words, i) => text(words, 240 + W * (i + 0.5), 110, mono))
    const pose = (gear, draw) => { root = new T.Group(); demon(gear); scene.add(root); draw(); scene.remove(root) }
    looks.forEach(([name, blade, gloves, levels], row) => {
      const top = 124 + row * (H + 20)
      text(name, 20, top + 40, 'bold 23px DejaVu Serif', '#28524b', 'left')
      ;[blade, gloves].forEach((words, i) => {
        const [item, ...rest] = words.split(': '), half = rest[0].split(' ')
        text(item, 20, top + 72 + i * 66, mono, '#a5692f', 'left')
        const cut = Math.ceil(half.length / 2)
        text(half.slice(0, cut).join(' '), 20, top + 92 + i * 66, '15px DejaVu Sans Mono', '#28524b', 'left')
        text(half.slice(cut).join(' '), 20, top + 111 + i * 66, '15px DejaVu Sans Mono', '#28524b', 'left')
      })
      text('REAL SIZE', 20, top + 212, mono, '#28524b', 'left')
      ;[{}, ...levels].forEach((gear, i) => pose(gear, () => {
        g.drawImage(shot(0, 55.5, 104, 84, 31, 1.1), 10 + (i % 2) * 108, top + 218 + Math.floor(i / 2) * 82, 104, 84)
      }))
      levels.forEach((gear, i) => pose(gear, () => g.drawImage(shot(32, 24, W, H, 98, 1.25), 240 + i * W, top, W, H)))
      pose(levels[2], () => g.drawImage(shot(0, 55.5, W, H, 110, 0.95), 240 + 3 * W, top, W, H))
      if (row) g.fillRect(20, top - 8, gearPaper.width - 40, 1)
    })
    return [paper, gearPaper].map((c) => c.toDataURL().split(',')[1])
  })
  await writeFile('art/test-imp-4/draft.png', Buffer.from(draft, 'base64'))
  await writeFile('art/test-imp-4/items.png', Buffer.from(items, 'base64'))
} finally {
  await browser.close()
}

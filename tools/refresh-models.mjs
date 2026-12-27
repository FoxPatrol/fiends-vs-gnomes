// Draft shapes for art/refresh. Runs in the browser, loaded by refresh-drafts.mjs.
import * as T from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { clone } from 'three/addons/utils/SkeletonUtils.js'

const form = (level) => Math.floor((level - 1) / 6) + 1
const rank = (level) => ((level - 1) % 6) + 1

const ink = 0x203042, iron = 0x3a4a63, steel = 0x9daeb5, stone = 0x89969c, light = 0xd8dacf,
  brass = 0xe6a649, gold = 0xffdb76, wood = 0x784332, oak = 0xb36940, teal = 0x116c67, mint = 0x4bddab,
  ice = 0x75edff, red = 0xcc4141, plum = 0x662038, violet = 0x9151c4, bone = 0xffe6b3,
  night = 0x1c1a2b, ember = 0xff7a1f, heal = 0x54e07a, dirt = 0x5b4334, tan = 0xd0a868
const lilac = 0xb76bff
const glowing = new Set([ember, heal, ice, lilac])
const TAU = Math.PI * 2
const sides = [-1, 1]

let group
const paints = new Map()
function paint(c) {
  if (!paints.has(c))
    paints.set(c, new T.MeshStandardMaterial({
      color: c, flatShading: true, side: T.DoubleSide,
      ...(glowing.has(c) && { emissive: c, emissiveIntensity: 0.4 }),
    }))
  return paints.get(c)
}
function mesh(geo, c, x, y, z) {
  const m = new T.Mesh(geo, paint(c))
  m.position.set(x, y, z)
  group.add(m)
  return m
}
const box = (c, x, y, z, w, h, d) => mesh(new T.BoxGeometry(w, h, d), c, x, y, z)
const drum = (c, x, y, z, r, h, top = r, n = 8) => mesh(new T.CylinderGeometry(top, r, h, n), c, x, y, z)
const hoop = (c, x, y, z, r, t = 0.05) => mesh(new T.TorusGeometry(r, t, 5, 12), c, x, y, z)
function orb(c, x, y, z, w, h = w, d = w) {
  const m = mesh(new T.IcosahedronGeometry(1, 1), c, x, y, z)
  m.scale.set(w, h, d)
  return m
}
function gem(c, x, y, z, r, h = r * 1.5, d = r) {
  const m = mesh(new T.OctahedronGeometry(1), c, x, y, z)
  m.scale.set(r, h, d)
  return m
}
// Rings run bottom to top: [height, half width, half depth, depth offset]. `open` leaves the ends uncapped.
function loft(c, rings, n = 12, x = 0, z = 0, open = false) {
  const p = [], ids = []
  rings.forEach(([y, w, d, dz = 0]) => {
    for (let j = 0; j < n; j++) {
      const a = ((j + 0.5) * TAU) / n
      p.push(Math.sin(a) * w, y, Math.cos(a) * d + dz)
    }
  })
  for (let k = 0; k + 1 < rings.length; k++)
    for (let j = 0; j < n; j++) {
      const a = k * n + j, b = k * n + ((j + 1) % n)
      ids.push(a, b, b + n, a, b + n, a + n)
    }
  if (!open)
    for (let j = 1; j + 1 < n; j++) {
      const t = (rings.length - 1) * n
      ids.push(0, j + 1, j, t, t + j, t + j + 1)
    }
  const geo = new T.BufferGeometry().setAttribute('position', new T.Float32BufferAttribute(p, 3))
  geo.setIndex(ids)
  geo.computeVertexNormals()
  return mesh(geo, c, x, 0, z)
}
// Flat outline in x/y, pushed out along z.
function plate(c, points, depth, x = 0, y = 0, z = 0) {
  const geo = new T.ExtrudeGeometry(new T.Shape(points.map(([a, b]) => new T.Vector2(a, b))), {
    depth, bevelEnabled: true, bevelSize: 0.02, bevelThickness: 0.03, bevelSegments: 1,
  })
  geo.translate(0, 0, -depth / 2)
  return mesh(geo, c, x, y, z)
}
// Six sockets; one more lights up per level.
function studs(level, from, to, r = 0.09, lit = gold) {
  for (let i = 0; i < 6; i++) {
    const p = new T.Vector3(...from).lerp(new T.Vector3(...to), i / 5)
    gem(i < rank(level) ? lit : night, p.x, p.y, p.z, r, r, r)
  }
}
// The same six sockets around the front of a cuff or brim.
function arc(level, x, y, z, w, d, lit = gold, r = 0.05) {
  for (let i = 0; i < 6; i++) {
    const a = i * 0.36 - 0.9
    gem(i < rank(level) ? lit : night, x + Math.sin(a) * w, y, z + Math.cos(a) * d, r, r, r)
  }
}
export function build(name, fn) {
  const outer = group
  const mine = (group = new T.Group())
  mine.name = name
  fn()
  group = outer
  return mine
}
const place = (name, fn) => {
  const g = build(name, fn)
  group.add(g)
  return g
}

const assets = {}
export async function load(names) {
  const loader = new GLTFLoader()
  await Promise.all(names.map(async (n) => (assets[n] = await loader.loadAsync('/models/' + n + '.glb'))))
}
function finished(name, scale = 1) {
  const m = clone(assets[name].scene)
  m.scale.setScalar(scale)
  group.add(m)
  return m
}
// Recolour a finished model's Team or Tier slot.
function tint(root, slot, color) {
  root.traverse((o) => {
    if (!o.isMesh || o.material.name !== slot) return
    o.material = o.material.clone()
    o.material.color.set(color)
  })
}

// ---------- Buildings ----------
function wall(level) {
  const r = rank(level)
  if (form(level) === 1) {
    const h = 0.95 + r * 0.07
    box(r >= 3 ? stone : dirt, 0, 0.13, 0, 1.96, 0.26, 1.96)
    box(dirt, 0, h * 0.5, 0, 1.5, h * 0.85, 1.5)
    for (let i = -2; i <= 2; i++)
      for (const j of sides)
        for (const turn of [0, 1]) {
          if (turn && Math.abs(i) === 2) continue
          const [x, z] = turn ? [j * 0.8, i * 0.4] : [i * 0.4, j * 0.8]
          const c = (i + 2) % 2 ? wood : oak
          drum(c, x, h / 2 + 0.1, z, 0.17, h, 0.17, 7)
          drum(bone, x, h + 0.2, z, 0.17, 0.22, 0.02, 7)
        }
    for (const j of sides) {
      box(r >= 5 ? iron : wood, 0, h * 0.72, j * 0.99, 1.9, 0.13, 0.07)
      box(r >= 5 ? iron : wood, j * 0.99, h * 0.72, 0, 0.07, 0.13, 1.9)
    }
    box(teal, 0, 0.55, 1.02, 0.42, 0.42, 0.06)
    studs(level, [-0.75, h * 0.72, 1.05], [0.75, h * 0.72, 1.05], 0.085)
  } else if (form(level) === 2) {
    const m = finished('wall')
    tint(m, 'Tier', r >= 3 ? brass : 0xb8c5c6)
    if (r >= 5)
      for (const i of sides) for (const j of sides) {
        loft(stone, [[0, 0.24, 0.24], [1.5, 0.15, 0.15]], 4, i * 0.81, j * 0.81)
        drum(brass, i * 0.72, 2.04, j * 0.72, 0.2, 0.12, 0.05, 4)
      }
    studs(level, [-0.75, 1.62, 1.02], [0.75, 1.62, 1.02])
  } else {
    loft(ink, [[0, 1.38, 1.38], [0.35, 1.38, 1.38], [0.6, 1.24, 1.24], [2, 1.24, 1.24]], 4)
    for (const y of [0.62, 1.05, 1.48]) loft(iron, [[y, 1.29, 1.29], [y + 0.3, 1.26, 1.26]], 4)
    loft(brass, [[1.98, 1.37, 1.37], [2.16, 1.37, 1.37]], 4)
    box(iron, 0, 2.15, 0, 1.6, 0.1, 1.6)
    for (const i of sides) for (const j of sides) {
      box(iron, i * 0.7, 2.4, j * 0.7, 0.56, 0.5, 0.56)
      box(brass, i * 0.7, 2.68, j * 0.7, 0.6, 0.08, 0.6)
      if (r >= 3) gem(ice, i * 0.7, 2.98, j * 0.7, 0.17, 0.3)
      if (r >= 5) loft(brass, [[0, 0.2, 0.2], [2, 0.12, 0.12]], 4, i * 0.84, j * 0.84)
    }
    box(teal, 0, 1.2, 0.95, 0.75, 1.25, 0.08)
    gem(gold, 0, 1.25, 1.02, 0.2, 0.36, 0.08)
    if (r === 6) {
      gem(gold, 0, 2.9, 0, 0.36, 0.7)
      hoop(brass, 0, 2.75, 0, 0.5, 0.06).rotation.x = Math.PI / 2
    }
    studs(level, [-0.8, 2.07, 1.02], [0.8, 2.07, 1.02], 0.1)
  }
}
function tower(level) {
  const r = rank(level)
  if (form(level) === 1) {
    const h = 1.35 + r * 0.08
    box(r >= 3 ? stone : dirt, 0, 0.1, 0, 1.9, 0.2, 1.9)
    for (const i of sides) for (const j of sides) {
      const p = drum(wood, i * 0.62, h / 2 + 0.1, j * 0.62, 0.11, h, 0.1, 6)
      p.rotation.set(-j * 0.1, 0, i * 0.1)
      drum(oak, i * 0.62, h + 0.42, j * 0.62, 0.07, 0.4, 0.07, 6)
    }
    for (const j of sides)
      for (const a of sides) {
        box(oak, 0, h * 0.52, j * 0.68, 1.5, 0.09, 0.07).rotation.z = a * 0.6
        box(oak, j * 0.68, h * 0.52, 0, 0.07, 0.09, 1.5).rotation.x = a * 0.6
      }
    box(oak, 0, h + 0.15, 0, 1.6, 0.16, 1.6)
    box(teal, 0, h + 0.02, 0, 1.66, 0.12, 1.66)
    if (r >= 5) box(iron, 0, h + 0.25, 0, 1.68, 0.07, 1.68)
    drum(wood, 0, h + 0.35, 0, 0.3, 0.3, 0.2)
    gem(ice, 0, h + 0.8, 0, 0.17 + r * 0.02, 0.32 + r * 0.03)
    studs(level, [-0.66, h + 0.12, 0.88], [0.66, h + 0.12, 0.88], 0.085)
  } else if (form(level) === 2) {
    const m = finished('tower')
    tint(m, 'Tier', brass)
    if (r >= 3) for (let i = 0; i < 4; i++) gem(ice, Math.sin(i * TAU / 4) * 0.78, 2.75, Math.cos(i * TAU / 4) * 0.78, 0.13, 0.34)
    if (r >= 5) hoop(gold, 0, 2.85, 0, 0.68, 0.05).rotation.x = Math.PI / 2
    studs(level, [-0.62, 0.5, 0.99], [0.62, 0.5, 0.99])
  } else {
    box(ink, 0, 0.13, 0, 1.98, 0.26, 1.98)
    box(teal, 0, 0.31, 0, 1.84, 0.12, 1.84)
    loft(iron, [[0.36, 0.86, 0.86], [1, 0.56, 0.56], [2.3, 0.4, 0.4], [2.6, 0.75, 0.75]], 8)
    for (const [y, w] of [[0.6, 0.8], [1.5, 0.54], [2.6, 0.83]]) drum(gold, 0, y, 0, w, 0.13)
    for (let i = 0; i < 4; i++) {
      const a = (i + 0.5) * TAU / 4
      const p = drum(gold, Math.sin(a) * 0.76, 3.05, Math.cos(a) * 0.76, 0.12, 0.95, 0.01, 5)
      p.rotation.set(Math.cos(a) * 0.35, 0, -Math.sin(a) * 0.35)
      gem(ice, Math.sin(i * TAU / 4) * 1.02, 3.35, Math.cos(i * TAU / 4) * 1.02, 0.14, 0.36)
    }
    gem(ice, 0, 3.6, 0, 0.5, 0.95)
    hoop(gold, 0, 3.55, 0, 0.74, 0.06).rotation.x = Math.PI / 2
    gem(ice, 0, 1.15, 0.6, 0.18, 0.4)
  }
}
// A 4x4 house in plain shapes, for the forms that have no finished model.
function house(roof, walls, trim) {
  box(ink, 0, 0.16, 0, 3.9, 0.32, 3.9)
  box(trim, 0, 0.38, 0, 3.7, 0.12, 3.7)
  box(walls, 0, 1.3, 0, 3.1, 1.8, 2.8)
  for (const i of sides) for (const j of sides) box(trim, i * 1.52, 1.35, j * 1.38, 0.3, 1.95, 0.3)
  for (let j = 0; j < 3; j++) loft(j % 2 ? red : roof, [[2.15 + j * 0.42, 2.7 - j * 0.65, 2.7 - j * 0.65], [2.6 + j * 0.42, 1.85 - j * 0.6, 1.85 - j * 0.6]], 4)
}
function coin(x, y, z, r, flat) {
  drum(brass, x, y, z, r, r * 0.22, r, 14).rotation.x = flat ? 0 : Math.PI / 2
  const inner = drum(gold, x, y + (flat ? r * 0.03 : 0), z + (flat ? 0 : r * 0.03), r * 0.78, r * 0.24, r * 0.78, 14)
  inner.rotation.x = flat ? 0 : Math.PI / 2
  const mark = gem(brass, x, y + (flat ? r * 0.14 : 0), z + (flat ? 0 : r * 0.14), r * 0.34, r * 0.5, r * 0.1)
  if (flat) mark.rotation.x = -Math.PI / 2
}
function mintHouse(level) {
  const r = rank(level)
  if (form(level) === 1) {
    finished('hearth')
    coin(0, 3.95, 0.25, 0.85)
    for (let i = 0; i < r; i++) for (let k = 0; k <= i % 3; k++) drum(k % 2 ? gold : brass, -1.6 + i * 0.64, 0.42 + k * 0.13, 1.85, 0.24, 0.13)
  } else {
    house(brass, light, ink)
    for (const i of sides) {
      drum(stone, i * 1.45, 1.9, 1.35, 0.4, 3.2, 0.36)
      drum(gold, i * 1.45, 3.7, 1.35, 0.55, 0.6, 0.02)
    }
    box(teal, 0, 2.05, 1.46, 1.6, 0.35, 0.12)
    box(wood, 0, 1.05, 1.44, 0.9, 1.3, 0.12)
    coin(0, 4.25, 0.1, 1.1)
    for (let i = 0; i < 4; i++) for (let k = 0; k < (i < r ? 5 : 1); k++) drum(k % 2 ? gold : brass, -1.2 + i * 0.8, 0.5 + k * 0.15, 1.85, 0.3, 0.15)
  }
}
function market(level) {
  if (level === 1) {
    box(wood, 0, 0.12, 0, 3.7, 0.24, 3.7)
    for (const i of sides) for (const j of sides) box(wood, i * 1.55, 1.2, j * 1.2, 0.16, 2.2 - j * 0.3, 0.16)
    for (let i = -4; i <= 4; i++) box(i % 2 ? bone : red, i * 0.4, 2.3, 0, 0.4, 0.13, 3.1).rotation.x = 0.13
    box(oak, 0, 0.7, 1, 3, 0.9, 0.8)
    for (let i = -5; i <= 5; i++) orb([mint, red, gold][(i + 6) % 3], i * 0.25, 1.24, 1.05, 0.17)
    for (const x of [-1, 0, 1]) box(oak, x, 0.55, -0.9, 0.7, 0.6, 0.7)
    box(teal, 0, 0.72, 1.43, 0.6, 0.6, 0.06)
  } else {
    finished('market')
    if (level === 3) {
      for (const i of sides) for (const j of sides) {
        drum(light, i * 1.6, 1.6, j * 1.6, 0.36, 2.7)
        drum(red, i * 1.6, 3.2, j * 1.6, 0.55, 0.75, 0.02)
        orb(gold, i * 1.6, 3.65, j * 1.6, 0.13)
      }
      drum(gold, 0, 3.5, 0, 0.75, 0.3, 0.75)
      orb(gold, 0, 3.7, 0, 0.7, 0.75, 0.7)
      gem(mint, 0, 4.7, 0, 0.2, 0.4)
    }
  }
}
function shaft(level) {
  if (level === 1) return finished('shaft')
  if (form(level) === 1) {
    finished('shaft', 2)
    const r = rank(level)
    for (let i = 0; i < r - 1; i++) orb(gold, -0.8 + i * 0.4, 0.38, 0.82, 0.17, 0.15, 0.15)
    return
  }
  box(ink, 0, 0.15, 0, 3.9, 0.3, 3.9)
  loft(stone, [[0.3, 2.1, 2.1], [0.6, 1.75, 1.75]], 8, 0, 0, true)
  drum(night, 0, 0.36, 0, 1.6, 0.1)
  for (const i of sides) {
    for (const j of sides) {
      const p = box(iron, i * 1.45, 1.75, j * 0.75, 0.28, 3.1, 0.28)
      p.rotation.x = -j * 0.3
    }
    box(brass, i * 1.45, 3.15, 0, 0.42, 0.42, 0.7)
    drum(oak, i * 0.6, 1.4, 0, 0.36, 0.6, 0.48)
    orb(gold, i * 0.6, 1.75, 0, 0.4, 0.28, 0.4)
    drum(bone, i * 0.6, 2.4, 0, 0.04, 1.4)
  }
  drum(wood, 0, 3.1, 0, 0.26, 2.9).rotation.z = Math.PI / 2
  for (const x of [-0.6, 0.6]) drum(brass, x, 3.1, 0, 0.36, 0.4).rotation.z = Math.PI / 2
  for (let i = 0; i < (level === 8 ? 9 : 4); i++) orb(gold, Math.sin(i * 0.7 - 1.4) * 1.55, 0.6, 1.3 + Math.cos(i * 0.7 - 1.4) * 0.2, 0.3, 0.26, 0.26)
  box(teal, 0, 3.65, 0, 0.9, 0.55, 0.1)
  if (level === 8) gem(gold, 0, 4.3, 0, 0.3, 0.55)
}
function cart(level) {
  const m = finished('cart')
  tint(m, 'Tier', [0xb48852, 0xa6bbc5, 0xffcf6a][level - 1])
  if (level === 1) return
  const c = level === 2 ? iron : gold
  for (const i of sides) {
    box(level === 2 ? steel : plum, i * 0.37, 0.72, 0, 0.07, 0.34, 1.05)
    for (const z of [-0.5, 0, 0.5]) box(c, i * 0.39, 0.72, z, 0.08, 0.42, 0.1)
  }
  if (level === 3) {
    for (const z of [-0.45, 0, 0.45]) {
      const h = mesh(new T.TorusGeometry(0.38, 0.045, 5, 10, Math.PI), gold, 0, 0.85, z)
      h.name = 'Hoop'
    }
    box(teal, 0, 1.27, 0, 0.42, 0.05, 1.05)
    gem(gold, 0, 0.8, 0.75, 0.14, 0.24)
  }
}
function burrow() {
  finished('depot')
  loft(dirt, [[0, 1.15, 0.5], [0.9, 1.05, 0.45], [1.5, 0.65, 0.35], [1.75, 0.2, 0.2]], 9, 0, 1.6)
  drum(oak, 0, 0.72, 2.05, 0.72, 0.16, 0.72, 12).rotation.x = Math.PI / 2
  drum(night, 0, 0.72, 2.1, 0.58, 0.16, 0.58, 12).rotation.x = Math.PI / 2
}

// ---------- Creatures ----------
function hat(c, y) {
  drum(c, 0, y, 0, 0.42, 0.12, 0.38, 10)
  drum(c, 0, y + 0.24, -0.02, 0.33, 0.42, 0.19, 9)
  drum(c, 0.05, y + 0.52, -0.06, 0.19, 0.3, 0.09, 8).rotation.z = -0.4
  drum(c, 0.18, y + 0.67, -0.08, 0.1, 0.26, 0.01, 7).rotation.z = -1
}
function gnome() {
  const skin = 0xf0a878
  for (const i of sides) {
    box(wood, i * 0.16, 0.09, 0.05, 0.24, 0.18, 0.36)
    orb(teal, i * 0.38, 0.58, 0.04, 0.13, 0.2, 0.14)
    orb(skin, i * 0.42, 0.4, 0.14, 0.09)
    orb(skin, i * 0.3, 0.92, 0, 0.07)
    orb(night, i * 0.1, 0.97, 0.27, 0.036)
  }
  loft(teal, [[0.14, 0.32, 0.28], [0.4, 0.38, 0.32], [0.78, 0.26, 0.22]], 10)
  drum(wood, 0, 0.4, 0, 0.385, 0.1, 0.385, 10).scale.z = 0.86
  box(brass, 0, 0.4, 0.33, 0.17, 0.14, 0.05)
  box(oak, -0.29, 0.33, 0.2, 0.16, 0.18, 0.14)
  orb(skin, 0, 0.92, 0, 0.29, 0.26, 0.26)
  loft(bone, [[0.38, 0.03, 0.03, 0.3], [0.6, 0.2, 0.1, 0.25], [0.86, 0.27, 0.13, 0.19], [0.93, 0.2, 0.08, 0.2]], 8)
  orb(0xe07a5a, 0, 0.9, 0.32, 0.085)
  hat(mint, 1.1)
  // Wrench.
  drum(brass, 0.46, 0.62, 0.22, 0.045, 0.8, 0.045, 6)
  for (const i of sides) box(brass, 0.46 + i * 0.12, 1.15, 0.22, 0.1, 0.17, 0.1)
  box(brass, 0.46, 1.0, 0.22, 0.34, 0.15, 0.1)
}
// Bottom of a helmet: covers the mole's crown at any level.
const cap = (c, top = 0.3) => loft(c, [[0, 0.35, 0.34], [0.1, 0.34, 0.33], [top * 0.75, 0.23, 0.23], [top, 0.09, 0.09]], 9)
const brim = (c, w = 0.4, h = 0.06) => loft(c, [[-0.02, w, w], [h, w * 0.94, w * 0.94]], 10)
// One helmet per level. From above each has its own colour and outline.
const helmets = [
  () => { // Knotted cloth
    cap(bone, 0.2)
    for (const i of sides) for (const z of [-0.26, 0.26]) gem(bone, i * 0.29, 0.07, z, 0.1, 0.07)
  },
  () => { // Miner's lamp
    cap(brass)
    brim(brass)
    drum(ink, 0, 0.17, 0.3, 0.12, 0.12).rotation.x = Math.PI / 2
    orb(0xfff3b0, 0, 0.17, 0.37, 0.09)
  },
  () => { // Kettle hat
    brim(steel, 0.53, 0.05)
    cap(steel, 0.27)
    loft(ink, [[0.05, 0.36, 0.35], [0.1, 0.355, 0.345]], 9)
  },
  () => { // Horns
    cap(wood, 0.32)
    brim(ink, 0.37)
    for (const i of sides) {
      drum(bone, i * 0.42, 0.14, 0, 0.1, 0.26, 0.085, 6).rotation.z = -i * 1.3
      drum(bone, i * 0.55, 0.32, 0, 0.085, 0.32, 0.01, 6).rotation.z = -i * 0.12
    }
  },
  () => { // Knight's plume
    cap(ink, 0.32)
    brim(steel, 0.37)
    box(steel, 0, 0.08, 0.34, 0.07, 0.3, 0.06)
    for (let i = 0; i < 5; i++) orb(red, 0, 0.42 - Math.abs(i - 1.5) * 0.05, 0.22 - i * 0.15, 0.1, 0.16, 0.12)
  },
  () => { // Drill
    brim(ink, 0.42, 0.1)
    const orange = 0xf07a24
    for (let i = 0; i < 4; i++) loft(i % 2 ? steel : orange, [[0.08 + i * 0.15, 0.37 - i * 0.085, 0.37 - i * 0.085], [0.23 + i * 0.15, 0.25 - i * 0.075, 0.25 - i * 0.075]], 8)
    drum(steel, 0, 0.75, 0, 0.055, 0.18, 0.005, 6)
  },
  () => { // Emerald crest
    cap(night, 0.28)
    brim(ink, 0.39)
    for (let i = 0; i < 6; i++) gem(heal, Math.sin((i * TAU) / 6) * 0.33, 0.24, Math.cos((i * TAU) / 6) * 0.33, 0.09, 0.24)
    gem(heal, 0, 0.42, 0, 0.14, 0.3)
  },
  () => { // Crown
    orb(red, 0, 0.16, 0, 0.33, 0.24, 0.33)
    loft(gold, [[0, 0.41, 0.4], [0.17, 0.43, 0.42]], 10, 0, 0, true)
    for (let i = 0; i < 6; i++) drum(gold, Math.sin((i * TAU) / 6) * 0.41, 0.28, Math.cos((i * TAU) / 6) * 0.41, 0.11, 0.28, 0.01, 4)
    for (const a of [0, 1]) box(gold, 0, 0.39, 0, a ? 0.09 : 0.55, 0.06, a ? 0.55 : 0.09)
    orb(gold, 0, 0.5, 0, 0.1)
  },
]
function mole(level) {
  const fur = 0x4a3a40, pink = 0xff9d9a, claw = 0xf6dfc0
  orb(fur, 0, 0.34, -0.05, 0.37, 0.33, 0.44)
  orb(0x66525a, 0, 0.3, 0.12, 0.27, 0.22, 0.34)
  orb(pink, 0, 0.36, 0.52, 0.08)
  for (const i of sides) {
    orb(fur, i * 0.32, 0.2, 0.28, 0.13)
    for (const j of [-1, 0, 1]) drum(claw, i * 0.36 + j * 0.075, 0.12, 0.47, 0.045, 0.26, 0.01, 5).rotation.x = Math.PI / 2
    orb(night, i * 0.13, 0.43, 0.4, 0.035)
  }
  // A low basket, so it never hides the helmet.
  drum(oak, 0, 0.36, -0.46, 0.16, 0.2, 0.2)
  for (const i of [-1, 0, 1]) gem(0xc8d2d8, i * 0.09, 0.48, -0.47, 0.06, 0.1)
  place('Helmet' + level, helmets[level - 1]).position.set(0, 0.54, 0.08)
}
function spirit() {
  finished('shade')
  const top = place('Hat', () => {
    hat(violet, 0)
    loft(0xb9a4ea, [[-0.7, 0.03, 0.03, 0.42], [-0.52, 0.17, 0.08, 0.38], [-0.34, 0.22, 0.1, 0.34]], 7)
  })
  top.position.set(0, 1.95, 0.02)
  top.scale.setScalar(1.35)
}
function sellsword(level) {
  const m = finished('sellsword')
  const top = form(level) === 2
  m.updateMatrixWorld(true)
  const on = (bone, fn) => m.getObjectByName(bone).attach(build('Kit', fn))
  if (top) {
    on('Spine', () => {
      for (const i of sides) {
        loft(night, [[1.18, 0.24, 0.27], [1.3, 0.27, 0.3], [1.48, 0.1, 0.12]], 8, i * 0.42, 0)
        loft(gold, [[1.17, 0.28, 0.31], [1.23, 0.28, 0.31]], 8, i * 0.42, 0)
      }
      plate(red, [[-0.42, 1.3], [0.42, 1.3], [0.52, 0.3], [-0.52, 0.3]], 0.05, 0, 0, -0.42)
    })
    on('Head', () => {
      loft(gold, [[1.83, 0.42, 0.42, -0.02], [2.02, 0.36, 0.36, -0.04], [2.18, 0.14, 0.14, -0.05]], 8)
      for (let i = 0; i < 5; i++) gem(red, 0, 2.2 - i * 0.03, 0.2 - i * 0.14, 0.08, 0.3)
    })
  }
  on('Spine', () => studs(level, [-0.3, 0.86, 0.45], [0.3, 0.86, 0.45], 0.055))
}

// ---------- Fiend and items ----------
// base, trim, glow, stud for each form.
const kit = [null, [iron, brass, steel, gold], [night, violet, lilac, lilac], [0x2a1216, ember, ember, gold]]

// Modelled in the Fiend's own rest pose, so it can be attached to his bones as is.
function vest(level) {
  const f = form(level), [base, trim, glow, lit] = kit[f]
  const body = f === 1 ? tan : base
  loft(body, [[1.22, 0.68, 0.55], [1.36, 0.71, 0.58], [1.68, 0.92, 0.69], [2, 0.98, 0.74, -0.04], [2.3, 0.8, 0.66, -0.1], [2.47, 0.44, 0.42, -0.1]], 12, 0, 0, true)
  loft(trim, [[1.24, 0.72, 0.6], [1.33, 0.74, 0.62]], 12, 0, 0, true)
  for (const i of sides) box(f === 1 ? wood : trim, i * 0.5, 2.33, -0.08, 0.2, 0.16, 1.2)
  if (f === 1) box(wood, 0, 1.62, 0.66, 0.1, 0.62, 0.08)
  else {
    plate(base, [[-0.5, 1.95], [0.5, 1.95], [0.36, 1.5], [0, 1.32], [-0.36, 1.5]], 0.1, 0, 0, 0.72)
    gem(glow, 0, 1.62, 0.82, 0.13, 0.2, 0.07)
    for (const i of [-1, 0, 1]) drum(glow, i * 0.32, 1.98 - Math.abs(i) * 0.1, -0.78, 0.1, 0.42, 0.01, 5).rotation.x = -1.1
  }
  studs(level, [-0.42, 1.85, 0.82], [0.42, 1.85, 0.82], 0.055, lit)
}
function helm(level) {
  const f = form(level), [base, trim] = kit[f]
  loft(base, [[2.55, 0.71, 0.58, 0.44], [2.72, 0.63, 0.55, 0.44], [2.95, 0.38, 0.38, 0.42], [3.03, 0.15, 0.18, 0.4]], 10)
  loft(trim, [[2.52, 0.74, 0.61, 0.44], [2.63, 0.73, 0.6, 0.44]], 10)
  orb(trim, 0, 2.84, 0.4, 0.1, 0.32, 0.62)
  gem(heal, 0, 2.72, 1.03, f === 1 ? 0.15 : 0.2, f === 1 ? 0.19 : 0.27, 0.12)
  if (f > 1) {
    for (const i of sides) box(base, i * 0.68, 2.3, 0.62, 0.08, 0.5, 0.36)
    for (let i = 0; i < 4; i++) gem(heal, 0, 3.16 - i * 0.05, 0.66 - i * 0.2, 0.07, 0.24)
  }
  arc(level, 0, 2.575, 0.44, 0.75, 0.62, heal)
}
function shoulder(level, i) {
  const f = form(level), r = rank(level), [base, trim, glow, lit] = kit[f]
  const main = f === 1 ? 0x8494a8 : base
  // Built around the joint, then tipped outward so the plates follow the arm.
  const g = place('Pauldron', () => {
    // Three plates overlap down the arm, only the lowest has a rolled edge.
    for (const [y, w, c] of [[-0.42, 0.43, base], [-0.22, 0.49, main], [0, 0.56, base]]) {
      loft(c, [[y, w, w * 0.98], [y + 0.26, w * 0.93, w * 0.92]], 8)
    }
    loft(trim, [[-0.44, 0.465, 0.45], [-0.375, 0.465, 0.45]], 8)
    loft(main, [[0.2, 0.59, 0.57], [0.34, 0.55, 0.53], [0.5, 0.36, 0.37], [0.57, 0.14, 0.16]], 8)
    loft(trim, [[0.17, 0.62, 0.6], [0.24, 0.62, 0.6]], 8)
    // Ridge over the top, front to back.
    for (const [z, y, t] of [[-0.36, 0.45, -0.62], [0, 0.58, 0], [0.36, 0.45, 0.62]]) box(trim, 0, y, z, 0.1, 0.07, 0.44).rotation.x = t
    for (const z of [-0.3, 0.3]) for (const x of [-0.3, 0.3]) orb(trim, x, 0.42, z, 0.05)
    // Upright neck guard from the third level, spikes from the fifth.
    if (r >= 3) {
      const guard = [[-0.44, 0], [0.44, 0], [0.36, 0.34], [0, 0.44], [-0.36, 0.34]]
      plate(trim, guard, 0.05, -i * 0.38, 0.32).rotation.y = Math.PI / 2
      plate(main, guard.map(([a, b]) => [a * 0.82, b * 0.8]), 0.13, -i * 0.38, 0.34).rotation.y = Math.PI / 2
    }
    const spikes = r >= 5 ? [-1, 0, 1] : f > 1 ? [0] : []
    for (const a of spikes) drum(f > 1 ? glow : steel, i * 0.5, 0.5 - Math.abs(a) * 0.04, a * 0.3, 0.1, 0.5, 0.01, 6).rotation.z = -i * 0.75
    arc(level, 0, 0.205, 0, 0.62, 0.6, lit)
  })
  g.position.set(i * 1.02, 1.98, 0)
  g.rotation.z = -i * 0.2
}
function boot(level, i) {
  const f = form(level), [base, trim, glow, lit] = kit[f], x = i * 0.41
  loft(f === 1 ? wood : base, [[0, 0.34, 0.5, 0.08], [0.15, 0.35, 0.5, 0.08], [0.34, 0.31, 0.36, 0], [0.62, 0.34, 0.34, 0]], 8, x)
  loft(trim, [[0.56, 0.36, 0.37, 0], [0.66, 0.37, 0.38, 0]], 8, x)
  arc(level, x, 0.61, 0, 0.38, 0.39, lit)
  orb(f === 1 ? steel : base, x, 0.17, 0.44, 0.31, 0.17, 0.25)
  if (f > 1) for (const a of [0, 1, 2]) drum(glow, x + i * 0.34, 0.42 + a * 0.12, -0.12 - a * 0.1, 0.07, 0.5 - a * 0.08, 0.01, 4).rotation.set(-0.9, 0, -i * 0.35)
  if (f === 3) loft(ember, [[0, 0.37, 0.54, 0.08], [0.06, 0.37, 0.54, 0.08]], 8, x)
}
function cape() {
  const p = plate(plum, [[-0.62, 2.2], [0.62, 2.2], [0.98, 0.42], [0.5, 0.56], [0.2, 0.36], [-0.2, 0.56], [-0.55, 0.36], [-0.98, 0.5]], 0.06, 0, 0, -1.04)
  p.rotation.x = 0.1
  p.position.y = 0.05
  for (const i of sides) gem(gold, i * 0.55, 2.27, -0.8, 0.13, 0.13)
}
function ring() {
  hoop(gold, 0.62, 2.88, 0.24, 0.17, 0.05).rotation.set(Math.PI / 2 - 0.2, 0.42, 0)
  orb(bone, 0.69, 2.88, 0.45, 0.13)
  gem(ember, 0.7, 2.88, 0.56, 0.07, 0.09, 0.04)
}

// The hammer, plates, bracers, greaves and straps come off, so that every piece he wears is a bought item.
function strip(fiend) {
  const metal = ['263149', '65758a', '9daeb5', 'ffbd50', 'b96b27'].map((c) => new T.Color('#' + c))
  const hide = new T.Color('#502330')
  fiend.traverse((o) => {
    if (!o.isSkinnedMesh) return
    const g = (o.geometry = o.geometry.toNonIndexed())
    const { position: p, color, skinIndex, skinWeight } = g.attributes
    const keep = []
    for (let i = 0; i < p.count; i += 3) {
      let slot = 0
      for (let k = 1; k < 4; k++) if (skinWeight.getComponent(i, k) > skinWeight.getComponent(i, slot)) slot = k
      const bone = o.skeleton.bones[skinIndex.getComponent(i, slot)].name
      const c = new T.Color(color.getX(i), color.getY(i), color.getZ(i))
      const like = (a) => Math.hypot(a.r - c.r, a.g - c.g, a.b - c.b) < 0.012
      const worn = metal.some(like)
      const hip = bone === 'Pelvis' && Math.abs(p.getX(i)) > 0.46 && worn && p.getY(i) < 1.06
      if (bone === 'Hammer' || hip || (worn && !['Head', 'Pelvis'].includes(bone)) || (bone === 'Spine' && like(hide))) continue
      keep.push(i, i + 1, i + 2)
    }
    g.setIndex(keep)
  })
}
let bare
// items: { vest, helm, heart: [levels], boots, cloak, ring }
export function fiend(items = {}, clip = 'Idle', at = 0) {
  if (!bare) {
    bare = assets.ravager.scene
    strip(bare)
  }
  const m = clone(bare)
  group.add(m)
  m.updateMatrixWorld(true)
  const on = (bone, fn) => m.getObjectByName(bone).attach(build('Gear', fn))
  const hands = ['L', 'R']
  ;(items.heart ?? []).slice(0, 2).forEach((level, k) => on('Shoulder' + hands[k], () => shoulder(level, k ? -1 : 1)))
  hands.forEach((h, k) => {
    const i = k ? -1 : 1
    if (items.boots) on('Boot' + h, () => boot(items.boots, i))
  })
  if (items.vest) on('Spine', () => vest(items.vest))
  if (items.helm) on('Head', () => helm(items.helm))
  if (items.cloak) on('Spine', cape)
  if (items.ring) on('Head', ring)
  const mixer = new T.AnimationMixer(m)
  mixer.clipAction(T.AnimationClip.findByName(assets.ravager.animations, clip)).play()
  mixer.setTime(at)
  return m
}

const pair = (fn) => (level) => sides.forEach((i) => fn(level, i))
export const items = {
  Heart: (l) => shoulder(l, 1),
  Armour: vest,
  Salve: helm,
  Boots: pair(boot),
  Ring: ring,
  Cloak: cape,
}
export const models = { wall, tower, mint: mintHouse, market, shaft, cart, sellsword, mole, burrow, gnome, spirit, finished }

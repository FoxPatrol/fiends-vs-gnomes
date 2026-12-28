import * as T from 'three'
import { Fiend, loadFiend } from './fiend.ts'
import { TEXT } from '../shared/text.ts'
import { Models, UNIT_MODELS, type Place } from './models.ts'
import { AIM_SLACK, DRAG_PIXELS, FIEND_BAR_LIFT, GNOME_COLORS } from './consts.ts'
import { Terrain, paintRamp, rampPoint, buildGrid, fitsBuilding } from './terrain.ts'
import { spellTarget } from './selection.ts'
import { buildReach, buildings, durations, isBuilding, start, jump, spells, spirits, tiersOf, type BuildingKind, type SpellKey } from '../shared/balance.ts'
import {
  hunter,
  distance,
  mid,
  overlaps,
  sees,
  seesTile,
  type Point,
  type Box,
  type BuildingHit,
  type Snapshot,
  type World,
  type Entity,
} from '../shared/model.ts'

const color: Record<string, string> = {
  Wall: '#ced5d1',
  Tower: '#6cdee6',
  Mint: '#ffb552',
  Market: '#ed9753',
  Burrow: '#68aafa',
  Library: '#bb8ced',
  Lantern: '#ffff83',
  Hall: '#ee725e',
  Shaft: '#dcac6a',
  Granary: '#ddd68d',
  Mole: '#5ccfff',
  Sellsword: '#efede2',
  Barrier: '#ac8cff',
}
const green = '#83ffd2',
  red = '#ff7768',
  gold = '#ffd37d',
  blue = '#6dcaff'
const clamp = (x: number, min: number, max: number) => Math.max(min, Math.min(x, max))
const canvas = (id: string) => document.getElementById(id) as HTMLCanvasElement
const overlay = canvas('overlay'),
  ctx = overlay.getContext('2d')!,
  mini = canvas('mini'),
  mc = mini.getContext('2d')!
const fog = document.createElement('canvas'),
  fc = fog.getContext('2d')!
const tilt = 0.824
const incline = Math.sqrt(1 - tilt * tilt) / tilt
const rock = '#586470'
const geometries = {
  box: new T.BoxGeometry(),
  cone: new T.ConeGeometry(0.5, 1, 6),
  ball: new T.IcosahedronGeometry(0.54, 0),
  pillar: new T.CylinderGeometry(0.5, 0.52, 1, 8),
  gem: new T.OctahedronGeometry(0.55),
}
type Shape = keyof typeof geometries
type Part = [Shape, number, number, number, number, number, number, string, number?]
const material = new T.MeshLambertMaterial({ flatShading: true })
const matrix = new T.Object3D()
class Batch {
  group = new T.Group()
  meshes = new Map<Shape, T.InstancedMesh>()
  counts = new Map<Shape, number>()
  add(parts: Part[]) {
    for (const [shape, x, y, z, w, h, d, col, turn = 0] of parts) {
      let mesh = this.meshes.get(shape)
      const n = this.counts.get(shape) || 0
      if (!mesh || n >= mesh.instanceMatrix.count) {
        const old = mesh
        mesh = new T.InstancedMesh(geometries[shape], material, old ? n * 2 : 128)
        mesh.frustumCulled = false
        if (old) {
          mesh.instanceMatrix.array.set(old.instanceMatrix.array)
          mesh.setColorAt(0, new T.Color())
          mesh.instanceColor!.array.set(old.instanceColor!.array)
          this.group.remove(old)
          old.dispose()
        }
        this.meshes.set(shape, mesh)
        this.group.add(mesh)
      }
      matrix.position.set(x, z, y)
      matrix.rotation.set(0, turn, 0)
      matrix.scale.set(w, h, d)
      matrix.updateMatrix()
      mesh.setMatrixAt(n, matrix.matrix)
      mesh.setColorAt(n, new T.Color(col))
      this.counts.set(shape, n + 1)
    }
  }
  finish() {
    for (const [k, m] of this.meshes) {
      m.count = this.counts.get(k) || 0
      m.instanceMatrix.needsUpdate = true
      if (m.instanceColor) m.instanceColor.needsUpdate = true
    }
    this.counts.clear()
  }
  dispose() {
    for (const m of this.meshes.values()) m.dispose()
  }
}
function parts(a: Entity, pos: Point, t: number, me: number): Part[] {
  const { x, y } = pos,
    s = a.size,
    k = a.kind
  const h = a.ready > t ? 0.38 : 1
  const top = a.ghost ? '#899399' : color[k] || green
  const base = a.ghost ? '#485059' : a.owner !== me ? '#4657a3' : '#175c59'
  const stone = '#9da6a0'
  if (k === 'Cart')
    return [
      ['box', x, y, 0.54, 1.22, 0.42, 1.02, '#87512e'],
      ['box', x, y, 0.85, 0.96, 0.33, 0.72, a.passengers?.length ? '#ffcf6a' : '#b48955'],
      ...[-1, 1].flatMap((side): Part[] =>
        [-0.39, 0.39].map((i) => ['ball', x + i, y + side * 0.53, 0.34, 0.54, 0.67, 0.24, '#38312d'] as Part),
      ),
    ]
  if (k === 'Spirit')
    return [
      ['cone', x, y, 0.91, 1.1, 1.2, 1.1, '#7684da'],
      ['gem', x, y, 1.55 + 0.12 * Math.sin(5 * t), 0.96, 1.14, 0.91, '#b3f7ff'],
      ['box', x, y + 0.32, 1.56, 0.54, 0.12, 0.12, '#364c77'],
    ]
  if (k === 'Hound')
    return [
      ['ball', x, y, 0.9, 1.9, 1.77, 1.67, '#722049'],
      ['box', x, y + 0.15, 1.8, 1.35, 1.02, 1.06, '#c14761'],
      ['box', x, y + 0.7, 1.89, 1, 0.18, 0.1, '#ffd66c'],
      ['cone', x, y, 2.52, 0.46, 0.88, 0.49, '#ffb56a'],
    ]
  if (k === 'Fiend')
    return [
      ['ball', x, y, 1, 2.1, 2, 1.8, '#982c38'],
      ['ball', x, y + 0.2, 2, 1.3, 1.2, 1.4, '#ed5a3f'],
      ...[-1, 1].flatMap((i): Part[] => [
        ['cone', x + i * 0.55, y, 2.7, 0.45, 1.1, 0.5, '#ffcb83'],
        ['ball', x + i * 0.87, y + 0.23, 1, 0.8, 1, 0.9, '#752539'],
        ['box', x + i * 0.24, y + 0.86, 2.06, 0.22, 0.14, 0.12, '#ffe774'],
      ]),
      ['pillar', x + 1.23, y + 0.6, 1.1, 0.18, 2.1, 0.18, '#553c32'],
      ['box', x + 1.23, y + 0.6, 2.1, 0.94, 0.64, 0.6, '#ac9490'],
    ]
  if (k === 'Gnome' || k === 'Sellsword')
    return [
      ['cone', x, y, 0.6, 1.23, 1.45, 1.1, base],
      ['ball', x, y, 1.35, 0.96, 1, 0.92, k === 'Sellsword' ? stone : a.owner === me ? '#56e7ad' : '#90aaff'],
      ['box', x, y + 0.4, 1.32, 0.56, 0.27, 0.15, '#152637'],
      ['box', x, y + 0.49, 1.37, 0.38, 0.07, 0.07, '#ffeb9c'],
      ['pillar', x - 0.61, y, 1, 0.094, 1.86, 0.1, '#744425'],
      ['gem', x - 0.61, y, 2, 0.4, 0.68, 0.44, gold],
    ]
  if (k === 'Mole') return [['gem', x, y, 0.88 + 0.15 * Math.sin(t * 5), 0.85, 0.99, 0.85, blue]]
  const out: Part[] = [['box', x, y, 0.24, s - 0.07, 0.48, s - 0.07, base]]
  if (k === 'Wall' || k === 'Barrier') {
    out.push(
      ['box', x, y, 0.79 * h, 1.92, 1.45 * h, 1.92, k === 'Wall' ? stone : top],
      ['box', x, y, 1.5 * h, 1.99, 0.23, 1.99, base],
    )
    for (const i of [-0.68, 0.68])
      for (const j of [-0.68, 0.68]) out.push(['box', x + i, y + j, 1.8 * h, 0.48, 0.52, 0.48, top])
  } else if (k === 'Tower' || k === 'Lantern') {
    out.push(
      ['pillar', x, y, 1 * h, 1.33, 2 * h, 1.33, stone],
      ['pillar', x, y, 2 * h, 1.9, 0.45, 1.9, base],
      ['gem', x, y, 2.91 * h, 1.1, 1.6, 1.1, top, t],
    )
  } else {
    out.push(
      ['box', x, y, 1 * h, s * 0.8, 1.25 * h, s * 0.8, stone],
      ['cone', x, y, 2 * h + 0.28, s * 1.07, 1.76 * h, s * 1.07, top, Math.PI / 4],
      ['box', x, y + s * 0.407, 0.84 * h, s * 0.28, 1, 0.14, base],
      ['gem', x, y, 3 * h, 0.64, 1, 0.64, k === 'Mint' ? '#ffeb92' : base],
    )
  }
  return out
}
export class Board {
  w: World
  ground: Terrain
  plane: T.Mesh<T.PlaneGeometry, T.MeshBasicMaterial>
  cells = new Set<number>()
  gridKey = ''
  cam = { x: 0, y: 0 }
  zoom = 32
  pointer = { x: 0, y: 0 }
  // Id of the player the camera follows, if any
  follow?: number
  // Ids of everything selected, the lead first
  group: number[] = [1]
  // Screen point where a left press began, while a box may be drawn
  drag?: Point
  build: BuildingKind | '' = ''
  tier = 1
  skill: SpellKey | 'Jump' | '' = ''
  preview?: { target: string; range?: number; radius?: number }
  keys = new Set<string>()
  click?: Point & { time: number }
  scene = new T.Scene()
  camera = new T.OrthographicCamera()
  renderer?: T.WebGLRenderer
  private fiend?: Fiend
  private disposed = false
  private models = new Models(this.scene)
  land = new T.Group()
  actors = new Batch()
  floor = document.createElement('canvas')
  map = document.createElement('canvas')
  positions = new Map<number, Point>()
  jumps = new Map<number, { from: Point; end: number; height: number }>()
  last = 0
  frame = 0
  names: string[] = []
  state?: Snapshot
  constructor(w: World) {
    this.w = w
    this.ground = new Terrain(w)
    this.cam = mid(w.pit)
    const canvas3d = canvas('terrain')
    if (canvas3d.getContext('webgl2', { antialias: true })) {
      this.renderer = new T.WebGLRenderer({ canvas: canvas3d, antialias: true })
      this.renderer.setClearColor('#102029')
      loadFiend()
        .then((actor) => {
          if (this.disposed) return actor.dispose()
          this.fiend = actor
          this.scene.add(actor.model)
        })
        .catch((error) => console.warn('Using fallback Fiend', error))
      for (const name of [...UNIT_MODELS, 'gold-pickup', 'hunter-cache']) this.models.load(name)
    }
    const sun = new T.DirectionalLight('#fff0cb', 2.3)
    sun.position.set(-5, 9, 5)
    this.scene.add(sun, new T.HemisphereLight('#e1faff', '#af9f85', 1.72), this.land, this.actors.group)
    const z = 16
    this.floor.width = w.w * z
    this.floor.height = w.h * z
    this.map.width = mini.width = w.w * 3
    this.map.height = mini.height = w.h * 3
    const c = this.floor.getContext('2d')!,
      m = this.map.getContext('2d')!
    const scenery = new Map<string, { batch: Batch; places: Place[] }>()
    const stand = (name: string, place: Place, fallback: Part[]) => {
      let kind = scenery.get(name)
      if (!kind) scenery.set(name, (kind = { batch: new Batch(), places: [] }))
      kind.places.push(place)
      kind.batch.add(fallback)
    }
    for (let j = 0; j < w.h; j++)
      for (let i = 0; i < w.w; i++) {
        const k = w.rows[j][i],
          x = i + 0.5,
          y = j + 0.5,
          n = Math.abs(Math.sin(i * 17 + j * 161) * 418.39) % 1
        const blocked = '#~T'.includes(k)
        const height = this.ground.at(x, y)
        const high = w.heights[j][i] === 'H'
        const ramp = w.heights[j][i] === 'R'
        const col = (
          { '#': rock, '~': '#337ba1', T: '#244b43', '*': blue, $: gold, D: '#8e4741' } as Record<
            string,
            string
          >
        )[k]
        m.fillStyle = col || (high ? '#81ae71' : ramp ? '#f7cf8e' : '#425951')
        m.fillRect(i * 3, j * 3, 3, 3)
        c.fillStyle =
          col ||
          (high
            ? ['#709d5a', '#739e5b', '#739956', '#6b9554']
            : ['#425f55', '#446155', '#48645a', '#466458'])[Math.floor(n * 4)]
        c.fillRect(i * z, j * z, z, z)
        if (high || (!blocked && k === '.')) {
          for (const [dx, dy] of [
            [-1, 0],
            [1, 0],
            [0, -1],
            [0, 1],
          ]) {
            if (w.heights[j + dy]?.[i + dx] === 'R' || !'#~T'.includes(w.rows[j + dy]?.[i + dx] ?? ''))
              continue
            const edge = high ? 2 : 6
            c.fillStyle = high ? '#c3d883' : '#12232577'
            c.fillRect(
              i * z + (dx > 0 ? z - edge : 0),
              j * z + (dy > 0 ? z - edge : 0),
              dx ? edge : z,
              dy ? edge : z,
            )
          }
        }
        c.fillStyle = '#182a3718'
        c.fillRect(i * z, j * z, z, 1)
        c.fillRect(i * z, j * z, 1, z)
        if (!blocked && n > 0.66) {
          c.fillStyle = '#b9da943b'
          c.fillRect(i * z + 4, j * z + 6, 2, 1)
          c.fillRect(i * z + 7, j * z + 4, 1, 1)
        }
        const spot = { x, y, z: height, turn: n * 5 }
        if (k === '#')
          stand('boulder', spot, [
            [
              'ball',
              x,
              y,
              0.3 + height * 0.65,
              1.47,
              1.32 + n * 0.7 + height * 0.4,
              1.42,
              height > 0.2 ? '#8a8869' : n > 0.5 ? '#657377' : '#53616b',
              n * 5,
            ],
          ])
        if (k === 'T')
          stand('pine', { ...spot, z: 0 }, [
            ['cone', x, y, 1.15, 1.68, 2 + n, 1.68, n > 0.5 ? '#25614a' : '#194837', n * 5],
          ])
        if (k === '*' || k === '$')
          stand(k === '*' ? 'crystal-seam' : 'gold-seam', spot, [
            ['gem', x, y, 0.8 + height, 0.91, 1.75 + n, 0.94, col, n * 5],
          ])
      }
    for (const plot of w.plots) {
      paintRamp(c, plot, z)
      for (const depth of [0.12, 2.88])
        for (const offset of [-0.03, 4.03]) {
          const { x, y } = rampPoint(plot, depth, offset),
            base = this.ground.at(x, y)
          stand('ramp-beacon', { x, y, z: base, turn: 0 }, [
            ['pillar', x, y, base + 0.5, 0.51, 1.05, 0.51, '#443a32'],
            ['pillar', x, y, base + 1.02, 0.58, 0.17, 0.58, '#b3894f'],
            ['gem', x, y, base + 1.37, 0.37, 0.75, 0.37, '#ffb747'],
          ])
        }
    }
    const center = mid(w.pit)
    c.strokeStyle = '#ed955e'
    c.lineWidth = 1.5
    for (const r of [2.4, 4.6, 5]) {
      c.beginPath()
      c.arc(center.x * z, center.y * z, r * z, 0, Math.PI * 2)
      c.stroke()
    }
    for (const i of [-5, 5])
      for (const j of [-5, 5])
        stand('pit-pillar', { x: center.x + i, y: center.y + j, z: 0, turn: 0 }, [
          ['pillar', center.x + i, center.y + j, 0.88, 1.18, 1.76, 1.18, '#402c38'],
          ['gem', center.x + i, center.y + j, 2.38, 0.85, 1.5, 0.85, '#ff8338'],
        ])
    for (const [name, { batch, places }] of scenery) {
      batch.finish()
      this.land.add(batch.group)
      if (this.renderer)
        this.models.load(name, () => {
          this.land.remove(batch.group)
          batch.dispose()
          this.models.place(name, places)
        })
    }
    const tex = new T.CanvasTexture(this.floor)
    tex.colorSpace = T.SRGBColorSpace
    tex.magFilter = T.NearestFilter
    const geo = new T.PlaneGeometry(w.w, w.h, w.w, w.h)
    const points = geo.attributes.position
    for (let i = 0; i < points.count; i++) points.setZ(i, this.ground.vertices[i])
    const plane = (this.plane = new T.Mesh(geo, new T.MeshBasicMaterial({ map: tex })))
    plane.rotation.x = -Math.PI / 2
    plane.position.set(w.w / 2, 0, w.h / 2)
    this.scene.add(plane)
    this.resize()
    this.draw(performance.now())
  }
  resize() {
    overlay.width = fog.width = innerWidth
    overlay.height = fog.height = innerHeight
    this.renderer?.setSize(innerWidth, innerHeight)
  }
  get cy() {
    return (innerHeight - 126) / 2
  }
  flatY(x: number, y: number) {
    return this.renderer ? y - this.ground.at(x, y) * incline : y
  }
  screen(a: Point) {
    return {
      x: (a.x - this.cam.x) * this.zoom + innerWidth / 2,
      y: (this.flatY(a.x, a.y) - this.flatY(this.cam.x, this.cam.y)) * this.zoom * tilt + this.cy,
    }
  }
  point(x: number, y: number) {
    const wx = (x - innerWidth / 2) / this.zoom + this.cam.x
    const base = (y - this.cy) / this.zoom / tilt + this.flatY(this.cam.x, this.cam.y)
    if (!this.renderer) return { x: wx, y: base }
    // Projection is monotonic even at the steepest cliff. Invert it at the cursor.
    let lo = base,
      hi = base + 1
    for (let i = 0; i < 14; i++) {
      const v = (lo + hi) / 2
      if (this.flatY(wx, v) < base) lo = v
      else hi = v
    }
    return { x: wx, y: (lo + hi) / 2 }
  }
  tile(x: number, y: number, size = 1): Box {
    const a = this.point(x, y)
    return { x: Math.round(a.x - size / 2), y: Math.round(a.y - size / 2), size }
  }
  focus(a: Point) {
    this.follow = undefined
    this.cam = { ...a }
  }
  // The lead is the first id; a single id selects just that one.
  get selected() {
    return this.group[0]
  }
  set selected(id: number) {
    this.group = [id]
  }
  // Whether the left press has moved far enough to draw a box.
  boxing() {
    return !!this.drag && Math.hypot(this.pointer.x - this.drag.x, this.pointer.y - this.drag.y) > DRAG_PIXELS
  }
  // Everything under the cursor, or inside the box between two screen points, nearest to the camera first.
  under(a: Point, b = a) {
    const left = Math.min(a.x, b.x), right = Math.max(a.x, b.x)
    const top = Math.min(a.y, b.y), bottom = Math.max(a.y, b.y)
    return (this.state?.units ?? [])
      .filter((u) => {
        const pos = this.screen(this.positions.get(u.id) ?? mid(u))
        const r = (this.zoom * u.size) / 2
        return (
          left <= pos.x + r + 3 &&
          right >= pos.x - r - 3 &&
          top <= pos.y + r * tilt &&
          bottom >= pos.y - r * tilt - this.zoom * Math.max(u.kind === 'Tower' ? 1.5 : 0.85, 0.57 * this.models.top(u.id))
        )
      })
      .sort((a, b) => b.y + b.size - a.y - a.size)
  }
  // The unit or building an aimed spell takes at the cursor, or just beside it when none is right under.
  aimed() {
    const { x, y } = this.pointer
    const find = (slack: number) =>
      spellTarget(this.under({ x: x - slack, y: y - slack }, { x: x + slack, y: y + slack }), this.preview!.target, this.state!.me)
    return find(0) ?? find(AIM_SLACK)
  }
  ghost() {
    const size = tiersOf(this.build)?.[this.tier - 1]?.size ?? 2
    const b = this.tile(this.pointer.x, this.pointer.y, size)
    if (this.build === 'Wall')
      for (const p of this.w.plots) if (distance(b, p.gate) <= 1.1) Object.assign(b, p.gate)
    return b
  }
  numbers: (BuildingHit & { born: number })[] = []
  eventNumbers: { id: number; x: number; y: number; t: number; label: string; kind: string; born: number }[] = []
  private seenEvents = new Set<number>()
  private statusStarts = new Map<string, { end: number; start: number }>()
  private impactFxs: { key: string; pos: Point; born: number; hunt: boolean }[] = []
  private sightTiles = new Map<string, Point[]>()
  impacts(s: Snapshot) {
    const previous = this.state
    if (!previous || s.t < previous.t) {
      this.numbers = []
      this.eventNumbers = []
      this.seenEvents.clear()
      this.impactFxs = []
      return
    }
    const born = performance.now()
    for (const hit of s.hits) if (hit.t > previous.t && !s.events.some(
      (event) => event.kind === 'damage' && event.t === hit.t && Math.hypot(event.x - hit.x, event.y - hit.y) < 0.05,
    )) this.numbers.push({ ...hit, born })
    for (const event of s.events) {
      if (!this.seenEvents.has(event.id) && event.t >= previous.t - 0.1)
        this.eventNumbers.push({ ...event, label: event.text, born })
      this.seenEvents.add(event.id)
    }
    if (this.seenEvents.size > 2000) this.seenEvents = new Set(s.events.map((event) => event.id))
  }
  damageText(now: number) {
    if (!this.numbers.length && !this.eventNumbers.length) return
    this.numbers = this.numbers.filter((n) => now - n.born < 1800)
    this.eventNumbers = this.eventNumbers.filter((n) => now - n.born < 1800)
    const heights = new Map<number, number>()
    ctx.save()
    ctx.textAlign = 'center'
    ctx.lineJoin = 'round'
    ctx.lineWidth = 4
    for (let i = this.numbers.length - 1; i >= 0; i--) {
      const n = this.numbers[i],
        age = Math.max(0, now - n.born) / 1800
      const pt = this.screen(n)
      const y = Math.min(pt.y - n.lift * this.zoom - 23 - age * 72, (heights.get(n.id) ?? Infinity) - 23)
      heights.set(n.id, y)
      const value = n.amount >= 10 ? Math.round(n.amount) : Number(n.amount.toFixed(1)) || '<0.1'
      const label = '−' + value
      const stackHeight = pt.y - n.lift * this.zoom - y
      if (stackHeight > 130) continue
      ctx.globalAlpha = Math.min(1, (1 - age) * 3.25, (130 - stackHeight) / 40)
      ctx.font = 'bold ' + Math.round(18 + 5 * Math.max(0, 1 - age * 7)) + 'px system-ui'
      ctx.strokeStyle = '#2d100e'
      ctx.fillStyle = age < 0.13 ? '#fff2bb' : '#ff9672'
      ctx.strokeText(label, pt.x, y)
      ctx.fillText(label, pt.x, y)
    }
    const eventStacks = new Map<string, number>()
    for (let i = this.eventNumbers.length - 1; i >= 0; i--) {
      const n = this.eventNumbers[i], age = Math.max(0, now - n.born) / 1800, pt = this.screen(n)
      const cell = Math.round(n.x * 2) + ':' + Math.round(n.y * 2)
      const stack = eventStacks.get(cell) ?? 0
      eventStacks.set(cell, stack + 1)
      const unit = this.state?.units.find((a) => distance(mid(a), n) < 1.5)
      const top = unit ? Math.max(unit.size * 0.65, this.models.top(unit.id) * 0.8) * this.zoom : 24
      const y = pt.y - top - 22 - age * 58 - stack * 19
      ctx.globalAlpha = Math.min(1, (1 - age) * 2.8)
      ctx.font = 'bold 15px system-ui'
      ctx.strokeStyle = '#172027'
      ctx.fillStyle = n.kind === 'heal' ? '#9affbf' : n.kind === 'buy' || n.kind === 'sell' || n.kind === 'bounty' ? '#ffe18a' : '#ffae91'
      ctx.strokeText(n.label, pt.x, y)
      ctx.fillText(n.label, pt.x, y)
    }
    ctx.restore()
  }
  dispose() {
    cancelAnimationFrame(this.frame)
    this.disposed = true
    this.fiend?.dispose()
    for (const mesh of this.land.children.flatMap((g) => g.children)) (mesh as T.InstancedMesh).dispose()
    this.models.dispose()
    this.actors.dispose()
    this.plane.geometry.dispose()
    this.plane.material.map?.dispose()
    this.plane.material.dispose()
    this.renderer?.dispose()
  }
  draw = (now: number) => {
    this.frame = requestAnimationFrame(this.draw)
    const s = this.state
    if (!s) return
    const delta = Math.min(0.1, (now - this.last) / 1000)
    this.last = now
    const mine = s.units.find((a) => a.id === (s.riding ?? s.me))
    for (const a of s.units) {
      const dst = a.motion ?? mid(a),
        p = this.positions.get(a.id) ?? dst
      if (a.kind === 'Cart' && a.jumpAt) {
        const age = s.t - (a.jumpAt - jump.cooldown)
        let arc = this.jumps.get(a.id)
        if (age < 0.45 && (!arc || arc.end !== a.jumpAt)) {
          arc = { from: { ...p }, end: a.jumpAt, height: 0 }
          this.jumps.set(a.id, arc)
        }
        if (arc) {
          const fraction = Math.min(1, Math.max(0, age / 0.45))
          arc.height = 10 * fraction * (1 - fraction)
          this.positions.set(a.id, {
            x: arc.from.x + (dst.x - arc.from.x) * fraction,
            y: arc.from.y + (dst.y - arc.from.y) * fraction,
          })
          if (fraction >= 1) this.jumps.delete(a.id)
          continue
        }
      }
      const v = distance(p, dst) > 3 || !s.speed ? 1 : 1 - Math.exp(-delta * 15 * s.speed)
      p.x += (dst.x - p.x) * v
      p.y += (dst.y - p.y) * v
      this.positions.set(a.id, p)
    }
    const dx = Number(this.keys.has('ArrowRight')) - Number(this.keys.has('ArrowLeft'))
    const dy = Number(this.keys.has('ArrowDown')) - Number(this.keys.has('ArrowUp'))
    if (dx || dy) {
      this.follow = undefined
      this.cam.x += (dx * delta * 650) / this.zoom
      this.cam.y += (dy * delta * 650) / this.zoom
    }
    const followed = this.follow === s.me ? mine : s.units.find((a) => a.id === this.follow)
    if (followed) this.cam = { ...this.positions.get(followed.id)! }
    // Another player who goes out of sight is dropped, so the camera never jumps when they come back.
    else if (this.follow !== s.me) this.follow = undefined
    this.cam.x = clamp(this.cam.x, 0, this.w.w)
    this.cam.y = clamp(this.cam.y, 0, this.w.h)
    const z = this.zoom,
      w = innerWidth,
      h = innerHeight,
      x = this.cam.x,
      y = this.flatY(x, this.cam.y) + 63 / z / tilt
    const projectedVertices = new Map<string, Point>()
    const tileVertex = (x: number, y: number) => {
      const key = x + ':' + y
      let point = projectedVertices.get(key)
      if (!point) projectedVertices.set(key, (point = this.screen({ x, y })))
      return point
    }
    const camera = this.camera
    Object.assign(camera, {
      left: -w / 2 / z,
      right: w / 2 / z,
      top: h / 2 / z,
      bottom: -h / 2 / z,
      near: 1,
      far: 400,
    })
    camera.position.set(x, 150 * tilt, y + 150 * Math.sqrt(1 - tilt * tilt))
    camera.lookAt(x, 0, y)
    camera.updateProjectionMatrix()
    ctx.clearRect(0, 0, w, h)
    const corner = this.screen({ x: 0, y: 0 })
    if (!this.renderer) ctx.drawImage(this.floor, corner.x, corner.y, this.w.w * z, this.w.h * z * tilt)
    let drewFiend = false
    const modelled = new Set<number>()
    for (const a of s.units) {
      const pos = this.positions.get(a.id)!
      if (this.renderer) {
        if (a.kind === 'Fiend' && this.fiend) {
          this.fiend.update(s, pos, this.ground.at(pos.x, pos.y), delta, a, a.id === s.me ? s.items : s.fiendItems)
          drewFiend = true
          continue
        }
        const height = this.ground.at(pos.x, pos.y) + (this.jumps.get(a.id)?.height ?? 0)
        // The cart's Jump clip lifts it, so it only gets the ground height.
        const jumping = this.jumps.has(a.id)
        const base = a.kind === 'Cart' ? this.ground.at(pos.x, pos.y) : height
        if (this.models.update(a, s, pos, base, delta, this.w, jumping)) {
          modelled.add(a.id)
          continue
        }
        const model = parts(a, pos, s.t, s.me)
        if (height) for (const part of model) part[3] += height
        this.actors.add(model)
      } else {
        const p = this.screen(pos)
        ctx.globalAlpha = a.hidden > s.t || (a.stealthUntil ?? 0) > s.t ? 0.38 : 1
        ctx.fillStyle = a.ghost ? rock : color[a.kind] || (hunter(a) ? red : green)
        ctx.fillRect(p.x - z * a.size * 0.44, p.y - z * a.size * 0.4, z * a.size * 0.88, z * a.size * 0.8)
        ctx.globalAlpha = 1
      }
    }
    if (!drewFiend && this.fiend) this.fiend.model.visible = false
    this.actors.finish()
    if (this.renderer) this.models.finish(s, modelled, (i, j) => this.ground.at(i, j))
    this.renderer?.render(this.scene, camera)
    fc.globalCompositeOperation = 'source-over'
    fc.clearRect(0, 0, w, h)
    fc.fillStyle = '#071327aa'
    fc.fillRect(0, 0, w, h)
    fc.globalCompositeOperation = 'destination-out'
    fc.save()
    fc.scale(1, tilt)
    for (const a of s.sight) {
      const p = this.screen(a),
        r = z * a.radius
      if (p.x < -r * 1.1 || p.x > w + r * 1.1 || p.y < -r * 1.1 || p.y > h + r * 1.1) continue
      const gradient = fc.createRadialGradient(p.x, p.y / tilt, r * 0.78, p.x, p.y / tilt, r * 1.1)
      gradient.addColorStop(0, 'black')
      gradient.addColorStop(1, 'transparent')
      const clipped = a.height < 1
      if (clipped) {
        // Clip each sight disk to the tiles its observer sees. This leaves raised
        // shelves in fog, past their first tiles, for a scout on the low ground.
        fc.save()
        fc.beginPath()
        const key = [Math.floor(a.x), Math.floor(a.y), a.radius.toFixed(2), a.height].join(':')
        let tiles = this.sightTiles.get(key)
        if (!tiles) {
          tiles = []
          const x0 = Math.max(0, Math.floor(a.x - a.radius)), x1 = Math.min(this.w.w - 1, Math.ceil(a.x + a.radius))
          const y0 = Math.max(0, Math.floor(a.y - a.radius)), y1 = Math.min(this.w.h - 1, Math.ceil(a.y + a.radius))
          for (let ty = y0; ty <= y1; ty++) for (let tx = x0; tx <= x1; tx++) {
            const center = { x: tx + 0.5, y: ty + 0.5 }
            if (distance(center, a) <= a.radius + 0.72 && seesTile(this.w, a.height, tx, ty)) tiles.push({ x: tx, y: ty })
          }
          if (this.sightTiles.size > 256) this.sightTiles.clear()
          this.sightTiles.set(key, tiles)
        }
        for (const { x: tx, y: ty } of tiles) {
          const corners = [
            tileVertex(tx, ty), tileVertex(tx + 1, ty),
            tileVertex(tx + 1, ty + 1), tileVertex(tx, ty + 1),
          ]
          fc.moveTo(corners[0].x, corners[0].y / tilt)
          for (let i = 1; i < corners.length; i++) fc.lineTo(corners[i].x, corners[i].y / tilt)
          fc.closePath()
        }
        fc.clip()
      }
      fc.fillStyle = gradient
      fc.fillRect(p.x - r * 1.1, p.y / tilt - r * 1.1, r * 2.2, r * 2.2)
      if (clipped) fc.restore()
    }
    fc.restore()
    ctx.drawImage(fog, 0, 0)
    const ring = (pt: Point, r: number, col: string) => {
      const p = this.screen(pt)
      ctx.beginPath()
      ctx.ellipse(p.x, p.y, r * z, r * z * tilt, 0, 0, Math.PI * 2)
      ctx.lineWidth = 2
      ctx.strokeStyle = col
      ctx.stroke()
    }
    // The ground a spell will hit
    const area = (pt: Point, r: number, col: string) => {
      ring(pt, r, col)
      ctx.fillStyle = col + '25'
      ctx.fill()
    }
    const text = (x: number, y: number, msg: string, col: string) => {
      ctx.font = 'bold 12px system-ui'
      ctx.textAlign = 'center'
      ctx.lineWidth = 4
      ctx.strokeStyle = '#0a1a22'
      ctx.strokeText(msg, x, y)
      ctx.fillStyle = col
      ctx.fillText(msg, x, y)
    }
    const outline = (b: Box) => {
      ctx.beginPath()
      for (let edge = 0; edge < 4; edge++) {
        for (let i = 0; i < b.size; i++) {
          const p = this.screen({
            x: b.x + [i, b.size, b.size - i, 0][edge],
            y: b.y + [0, i, b.size, b.size - i][edge],
          })
          ctx.lineTo(p.x, p.y)
        }
      }
      ctx.closePath()
    }
    const box = (b: Box, col: string) => {
      outline(b)
      ctx.fillStyle = col + '42'
      ctx.fill()
      ctx.strokeStyle = col
      ctx.lineWidth = 2
      ctx.stroke()
    }
    const pit = this.screen(mid(this.w.pit))
    if (s.t < start || distance(this.cam, mid(this.w.pit)) > 6) text(pit.x, pit.y + 4, TEXT.board.pit, gold)
    for (const drop of s.drops) {
      const pt = mid({ ...drop, size: 1 }),
        p = this.screen(pt)
      ring(pt, 0.29, gold)
      if (this.models.assets.has(drop.cache ? 'hunter-cache' : 'gold-pickup')) continue
      ctx.fillStyle = gold
      ctx.fillRect(p.x - 3, p.y - 4, 6, 8)
    }
    if (this.skill === 'Jump') {
      const cart = s.units.find((a) => a.id === this.selected)
      if (cart) {
        const tile = this.tile(this.pointer.x, this.pointer.y)
        ring(mid(cart), jump.range, gold)
        const ok =
          distance(cart, tile) <= jump.range &&
          '.DS'.includes(this.w.rows[tile.y]?.[tile.x] ?? '!') &&
          !s.units.some((a) => overlaps(tile, a))
        box(tile, ok ? green : red)
      }
    }
    if (this.preview && mine) {
      const { target, range = Infinity, radius = 0.3 } = this.preview
      const origin = mid(mine), near = (b: Box) => distance(origin, mid(b)) <= range
      if (range < Infinity) ring(origin, range, '#b8eaffbb')
      if (target === 'Ground') {
        const tile = this.skill === 'Barrier' ? this.ghost() : this.tile(this.pointer.x, this.pointer.y)
        const ok = near(tile) && (this.skill !== 'Blink' || s.sight.some((a) => sees(this.w, a, tile)))
        area(mid(tile), radius, ok ? '#ffe49b' : '#ff8278')
      } else {
        const hit = this.aimed()
        for (const a of s.units)
          if (near(a) && spellTarget([a], target, s.me))
            ring(this.positions.get(a.id) ?? mid(a), a.size * 0.7, a === hit ? '#ffe49b' : green)
        if (!hit || !near(hit)) ring(this.point(this.pointer.x, this.pointer.y), 0.3, '#ff8278')
      }
    }
    if (mine && (this.build || this.skill === 'Barrier')) {
      const b = this.ghost(),
        center = mid(mine),
        reach = this.build ? buildReach : spells.Barrier.range!,
        obstacles = [...s.units, ...s.rubble]
      const key = [s.t, s.me, reach, b.size, center.x, center.y].join(',')
      if (key !== this.gridKey) {
        this.gridKey = key
        this.cells = buildGrid(this.w, obstacles, center, reach, b.size)
      }
      const radius = reach + b.size * 0.5
      for (const allowed of [false, true]) {
        ctx.fillStyle = allowed ? '#116dff8a' : '#e830416c'
        ctx.strokeStyle = allowed ? '#7ecaffc5' : '#ff868488'
        ctx.lineWidth = 1
        ctx.beginPath()
        for (let y = Math.floor(center.y - radius); y <= center.y + radius; y++)
          for (let x = Math.floor(center.x - radius); x <= center.x + radius; x++) {
            if (x < 0 || x >= this.w.w || y < 0 || y >= this.w.h) continue
            if (this.cells.has(x + y * this.w.w) !== allowed) continue
            if (!allowed && Math.hypot(center.x - x - 0.5, center.y - y - 0.5) > reach + 0.5) continue
            const a = this.screen({ x, y }),
              right = this.screen({ x: x + 1, y }),
              bottom = this.screen({ x, y: y + 1 }),
              corner = this.screen({ x: x + 1, y: y + 1 })
            ctx.moveTo(a.x + 1, a.y + 1)
            ctx.lineTo(right.x - 1, right.y + 1)
            ctx.lineTo(corner.x - 1, corner.y - 1)
            ctx.lineTo(bottom.x + 1, bottom.y - 1)
            ctx.closePath()
          }
        ctx.fill()
        ctx.stroke()
      }
      const ok = fitsBuilding(this.w, obstacles, center, reach, b)
      outline(b)
      ctx.lineWidth = 4
      ctx.strokeStyle = ok ? '#bceaff' : '#ff9b94'
      ctx.fillStyle = ok ? '#067eff9c' : '#ea2334a8'
      ctx.fill()
      ctx.stroke()
      const v = this.screen(mid(b))
      text(
        v.x,
        v.y + 4,
        ok ? this.build || this.skill : distance(center, mid(b)) > reach ? 'Out of reach' : 'Blocked',
        ok ? '#d9f6ff' : '#ffb2a1',
      )
      if (this.build === 'Tower') ring(mid(b), 6, '#ffda8fcc')
    }
    if (this.click && now >= this.click.time && now - this.click.time < 500)
      ring(this.click, (now - this.click.time) / 400, green)
    if (s.goal && mine) {
      const pt = this.screen(s.goal),
        p = this.screen(mid(mine))
      ctx.strokeStyle = '#fffffc77'
      ctx.lineWidth = 1.5
      ctx.setLineDash([4, 6])
      ctx.beginPath()
      ctx.moveTo(p.x, p.y)
      ctx.lineTo(pt.x, pt.y)
      ctx.stroke()
      ctx.setLineDash([])
      ring(s.goal, 0.39, gold)
    }
    for (const a of s.units) {
      const pos = this.positions.get(a.id)!,
        p = this.screen(pos)
      if (p.x < -4 * z || p.y < -4 * z || p.x > w + 4 * z || p.y > h + 4 * z) continue
      const col = hunter(a) !== s.hunter ? red : a.owner === s.me ? green : blue
      if (this.group.includes(a.id)) {
        ring(pos, a.size * 0.7, '#fff6b8')
        if (this.group.length === 1 && a.kind === 'Spirit') ring(pos, spirits.aura, '#adbeffcc')
        if (this.group.length === 1 && a.kind === 'Tower') ring(pos, buildings.Tower[a.level - 1].range, '#ffdd9b99')
      }
      if (a.ghost) continue
      const yy =
          p.y -
          z *
            (0.57 * (this.jumps.get(a.id)?.height ?? 0) +
              Math.max(
                a.size * 0.43 + (a.kind === 'Tower' ? 1.72 : a.kind === 'Fiend' ? FIEND_BAR_LIFT : 1.04),
                0.57 * this.models.top(a.id) + a.size * 0.2,
              )),
        len = clamp(z * a.size, 32, 90)
      ctx.fillStyle = '#07121b'
      ctx.fillRect(p.x - len / 2 - 2, yy - 2, len + 4, 8)
      ctx.fillStyle = col
      ctx.fillRect(p.x - len / 2, yy, (len * a.hp) / a.max, 4)
      const wait = Math.max(a.finish, a.ready) - s.t
      let label =
        wait > 0
          ? Math.ceil(wait) + 's'
          : a.id === s.me
            ? 'YOU'
            : a.kind === 'Fiend'
              ? TEXT.game.fiend
              : a.kind === 'Gnome'
                ? TEXT.board.gnome(a.owner)
                : a.level > 1
                  ? 'Lv ' + a.level
                  : ''
      if (a.id === a.owner && a.id !== s.me && this.names[a.id]) label = this.names[a.id]
      if (a.kind === 'Cart') label = 'Cart · ' + (a.passengers?.length ?? 0)
      if (a.kind === 'Spirit' || a.kind === 'Hound') label = (a.id === s.me ? 'YOU · ' : '') + a.kind
      if ((a.hex ?? 0) > s.t) label = 'Hexed'
      if ((a.haste ?? 0) > s.t) label = 'Haste'
      if (a.stun > s.t) label = 'Stunned'
      if (a.hidden > s.t || (a.stealthUntil ?? 0) > s.t)
        label = a.stealthKind === 'Spawn' ? 'Spawn Veil' : a.stealthKind ?? 'Stealthed'
      if (a.ward > s.t) label = 'Warded'
      if (a.surge > s.t) label = 'Surge'
      if (a.demolishAt) label = 'Removing · ' + Math.ceil(a.demolishAt - s.t) + 's'
      else if (a.finish > s.t && isBuilding(a.kind)) label = 'Upgrading · ' + Math.ceil(a.finish - s.t) + 's'
      if (label) text(p.x, yy - 7, label, wait > 0 ? gold : a.kind === 'Gnome' ? GNOME_COLORS[a.owner - 1] : col)
      const bars: [string, number, string, number?][] = [
        ['stun', a.stun, '#ff8177', a.stun - durations.Snare],
        ['hidden', Math.max(a.hidden, a.stealthUntil ?? 0), '#aebcff', a.stealthStart ?? (Math.max(a.hidden, a.stealthUntil ?? 0) - durations[a.stealthKind ?? 'Prowl'])],
        ['ward', a.ward, '#6ee9ff', a.ward - durations.Ward], ['surge', a.surge, '#ffe47a', a.surge - durations.Surge],
        ['hex', a.hex ?? 0, '#d4a0ff', (a.hex ?? 0) - durations.Hex], ['haste', a.haste ?? 0, '#83ffd2', (a.haste ?? 0) - durations.Haste],
      ]
      if (a.cast && a.cast.end > s.t) bars.push(['cast', a.cast.end, '#c6a5ff', a.cast.start])
      if (a.finish > s.t) bars.push(['build', a.finish, '#ffc477', a.finish - (tiersOf(a.kind)?.[a.level]?.seconds ?? 6)])
      if (a.ready > s.t) bars.push(['ready', a.ready, '#ffc477', a.ready - (tiersOf(a.kind)?.[a.level - 1]?.seconds ?? 6)])
      let barY = yy + 11
      if (a.kind === 'Mint' && (a.incomePenalty ?? 0) > 0) {
        text(p.x, barY + 9, '−' + Math.round(a.incomePenalty! * 100) + '% income', '#ffbc87')
        barY += 13
      }
      for (const [key, end, barColor, startAt] of bars) {
        if (end <= s.t) { this.statusStarts.delete(a.id + ':' + key); continue }
        const mapKey = a.id + ':' + key
        let timing = this.statusStarts.get(mapKey)
        if (!timing || Math.abs(timing.end - end) > 0.15) {
          timing = { start: startAt ?? s.t, end }
          this.statusStarts.set(mapKey, timing)
        }
        const progress = clamp((end - s.t) / Math.max(0.01, timing.end - timing.start), 0, 1)
        const bw = Math.min(42, len * 0.72)
        ctx.fillStyle = '#07121b'
        ctx.fillRect(p.x - bw / 2, barY, bw, 4)
        ctx.fillStyle = barColor ?? gold
        ctx.fillRect(p.x - bw / 2, barY, bw * progress, 3)
        const name = key === 'cast' ? a.cast?.key ?? 'Casting' : key === 'hidden' ? a.stealthKind ?? 'Stealth' : key
        ctx.font = '9px system-ui'
        ctx.textAlign = 'left'
        ctx.lineWidth = 3
        ctx.strokeStyle = '#07121b'
        ctx.fillStyle = barColor ?? gold
        ctx.strokeText(name + ' ' + Math.ceil(end - s.t) + 's', p.x + bw / 2 + 5, barY + 4)
        ctx.fillText(name + ' ' + Math.ceil(end - s.t) + 's', p.x + bw / 2 + 5, barY + 4)
        barY += 11
      }
      if (a.cast && a.cast.end > s.t) {
        const center = this.screen(pos)
        const pulse = 0.5 + 0.5 * Math.sin(s.t * 12)
        const recall = a.cast.key === 'Recall'
        ring(pos, a.size * (0.8 + pulse * 0.18), recall ? '#ffc77ccc' : '#c6a5ffcc')
        for (let dot = 0; dot < 3; dot++) {
          const angle = s.t * (recall ? -3 : 3.8) + dot * (Math.PI * 2 / 3)
          const orbit = a.size * (0.72 + pulse * 0.16)
          const q = this.screen({ x: pos.x + Math.cos(angle) * orbit, y: pos.y + Math.sin(angle) * orbit })
          ctx.beginPath(); ctx.arc(q.x, q.y, 3 + pulse * 2, 0, Math.PI * 2)
          ctx.fillStyle = recall ? '#ffda91' : '#e1caff'; ctx.fill()
        }
        const { key, target, x, y, radius } = a.cast
        let to = target === undefined ? undefined : this.positions.get(target)
        if (x !== undefined && y !== undefined) {
          to = { x, y }
          if (radius) area(to, radius, col)
          if (key === 'Barrier') {
            box({ x, y, size: 2 }, col)
            to = mid({ x, y, size: 2 })
          }
        } else if (to) ring(to, 0.8 + pulse * 0.18, '#c6a5ff')
        if (to) {
          ctx.lineWidth = 2
          ctx.setLineDash([5, 5])
          ctx.beginPath(); ctx.moveTo(center.x, center.y); const dest = this.screen(to); ctx.lineTo(dest.x, dest.y)
          ctx.strokeStyle = recall ? '#ffc77c99' : '#c6a5ff99'; ctx.stroke(); ctx.setLineDash([])
        }
      }
      if (s.t - a.hit < 0.22) ring(pos, a.size * 0.66, red)
    }
    for (const shot of s.shots) {
      const start = this.screen(shot.a), target = this.screen(shot.b)
      const length = distance(shot.a, shot.b), travel = length / (shot.speed ?? 26)
      const progress = clamp((s.t - shot.t) / Math.max(0.01, travel), 0, 1)
      const b = { x: start.x + (target.x - start.x) * progress, y: start.y + (target.y - start.y) * progress }
      const key = [shot.t, shot.a.x, shot.a.y, shot.b.x, shot.b.y].join(':')
      if (shot.spell === 'Snare' && progress < 1) area(shot.b, spells.Snare.radius!, s.hunter ? red : blue)
      ctx.beginPath()
      ctx.moveTo(start.x, start.y - z)
      ctx.lineTo(b.x, b.y - z * 0.5)
      ctx.strokeStyle = shot.hunt ? red : shot.spell ? '#d9b4ff' : '#b4faff'
      ctx.lineWidth = shot.spell ? 4 : 3
      ctx.stroke()
      ctx.beginPath()
      ctx.arc(b.x, b.y - z * 0.5, shot.spell ? 5 : 3.5, 0, Math.PI * 2)
      ctx.fillStyle = shot.hunt ? '#ffb2a1' : shot.spell ? '#f0d7ff' : '#d8ffff'
      ctx.fill()
      if (progress >= 1 && !this.impactFxs.some((fx) => fx.key === key))
        this.impactFxs.push({ key, pos: shot.b, born: now, hunt: shot.hunt })
    }
    this.impactFxs = this.impactFxs.filter((fx) => now - fx.born < 320)
    for (const fx of this.impactFxs) {
      const age = (now - fx.born) / 320, p = this.screen(fx.pos), r = (0.18 + age * 0.34) * z
      ctx.beginPath(); ctx.ellipse(p.x, p.y, r, r * tilt, 0, 0, Math.PI * 2)
      ctx.strokeStyle = fx.hunt ? `rgba(255,119,104,${1 - age})` : `rgba(180,250,255,${1 - age})`
      ctx.lineWidth = 3 * (1 - age) + 1
      ctx.stroke()
    }
    if (this.drag && this.boxing()) {
      const x0 = Math.min(this.drag.x, this.pointer.x), y0 = Math.min(this.drag.y, this.pointer.y)
      const x1 = Math.max(this.drag.x, this.pointer.x), y1 = Math.max(this.drag.y, this.pointer.y)
      ctx.fillStyle = '#83ffd21f'
      ctx.fillRect(x0, y0, x1 - x0, y1 - y0)
      ctx.strokeStyle = green
      ctx.lineWidth = 1.5
      ctx.strokeRect(x0, y0, x1 - x0, y1 - y0)
    }
    this.damageText(now)
    mc.drawImage(this.map, 0, 0)
    mc.fillStyle = '#0916226e'
    mc.fillRect(0, 0, mini.width, mini.height)
    for (const plot of this.w.plots) {
      const pt = plot.stand
      mc.fillStyle = plot.id === s.plot ? 'white' : plot.gold ? gold : '#a1b3c1'
      mc.fillRect(pt.x * 3 - 3, pt.y * 3 - 3, 6, 6)
    }
    for (const a of s.units) {
      const pt = mid(a),
        r = a.id === s.me ? 7 : 4
      mc.fillStyle = a.ghost
        ? '#aab0a6'
        : s.t - a.hit < 0.5
          ? 'white'
          : hunter(a) === s.hunter
            ? a.owner === s.me
              ? green
              : blue
            : red
      mc.fillRect(pt.x * 3 - r, pt.y * 3 - r, 2 * r, 2 * r)
    }
    const tl = this.point(0, 0)
    mc.lineWidth = 2
    // Long ranges leave the screen, so the minimap shows them too.
    if (this.preview?.range && mine) {
      const pt = mid(mine)
      mc.beginPath()
      mc.arc(pt.x * 3, pt.y * 3, this.preview.range * 3, 0, Math.PI * 2)
      mc.strokeStyle = '#b8eaff'
      mc.stroke()
    }
    mc.strokeStyle = '#fffc'
    mc.strokeRect(tl.x * 3, tl.y * 3, (w * 3) / z, (h * 3) / z / tilt)
  }
}

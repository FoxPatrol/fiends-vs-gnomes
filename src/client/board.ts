import { Stealth, renderUnits } from './stealth.ts'
import { TowerSpells } from './towerSpells.ts'
import { Snare } from './snare.ts'
import { Recall } from './recall.ts'
import { WindupRam, barricade } from './clockwork.ts'
import { SpellFx } from './spellFx.ts'
import { flag } from './spellArt.ts'
import * as T from 'three'
import { type Fiend, loadFiend } from './fiend.ts'
import { TEXT } from '../shared/text.ts'
import { Models, UNIT_MODELS } from './models.ts'
import {
  GNOME_COLORS,
  GNOME_FALL,
  FIEND_FALL,
  DEN_ART,
  STEALTH,
  AIM_SLACK,
  DRAG_PIXELS,
  MIN_PICK_RISE,
  MARK_SIZE,
  NIGHT,
} from './consts.ts'
import { Terrain } from './terrain.ts'
import { spellTarget } from './selection.ts'
import { den, isBuilding, jump, start, tiersOf, type BuildingKind, type SpellKey } from '../shared/balance.ts'
import { distance, hunter, mid, type Box, type Point, type Snapshot, type World } from '../shared/model.ts'
import { Batch, color, parts } from './shapes.ts'
import { Paint, canvas, clamp, ctx, gold, green, incline, overlay, red, rock, tilt } from './paint.ts'
import { buildLand } from './scenery.ts'
import { LandBake } from './landBake.ts'
import { PitGlow } from './pit.ts'
import { UnitLight } from './unitLight.ts'
import { Fog } from './fog.ts'
import { Numbers } from './numbers.ts'
import { buildingFx, flatWork } from './buildingFx.ts'
import { HitFx } from './hitFx.ts'
import { Circles } from './circles.ts'
import { drawAim, drawCircles } from './aim.ts'
import { drawUnits } from './status.ts'
import { drawShots } from './shots.ts'
import { drawMinimap } from './minimap.ts'

export class Board {
  w: World
  ground: Terrain
  plane: T.Mesh<T.PlaneGeometry, T.MeshLambertMaterial | T.MeshBasicMaterial>
  bake?: LandBake
  private moon?: T.DirectionalLight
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
  skill: SpellKey | 'Jump' | 'Attack' | '' = ''
  preview?: { target: string; range?: number; radius?: number }
  keys = new Set<string>()
  click?: Point & { time: number; attack?: boolean }
  scene = new T.Scene()
  camera = new T.OrthographicCamera()
  renderer?: T.WebGLRenderer
  private fog = new Fog()
  private circles: Circles
  towerSpells = new TowerSpells()
  private stealth = new Stealth()
  private snare = new Snare()
  private recall = new Recall()
  private ram?: WindupRam
  private spells = new SpellFx()
  private lastGameTime = 0
  private landings = new Map<number, number>()
  private fiend?: Fiend
  private pit?: PitGlow
  private hitFx?: HitFx
  private unitLight?: UnitLight
  get fiendModelVisible() {
    return this.fiend?.model.visible ?? false
  }
  disposed = false
  // Everything the first view of the match needs. None of these reject.
  pending: Promise<unknown>[] = []
  models = new Models(this.scene)
  land = new T.Scene()
  actors = new Batch()
  floor = document.createElement('canvas')
  map = document.createElement('canvas')
  positions = new Map<number, Point>()
  jumps = new Map<number, { from: Point; end: number; height: number }>()
  private afterWin = 0
  onResult?: () => void

  endMatch(s: Snapshot, show: () => void) {
    this.afterWin = 0
    this.onResult = show
    const site = s.fiendBody ?? s.bodies.find((body) => body.t === s.t)
    if (site) this.focus(site)
  }
  last = 0
  frame = 0
  names: string[] = []
  state?: Snapshot
  numbers = new Numbers()
  private raycaster = new T.Raycaster()
  statusStarts = new Map<string, { end: number; start: number }>()
  sightTiles = new Map<string, Point[]>()
  constructor(w: World) {
    this.w = w
    this.ground = new Terrain(w)
    this.circles = new Circles(this.ground)
    this.cam = mid(w.pit)
    const canvas3d = canvas('terrain')
    if (canvas3d.getContext('webgl2', { antialias: true, stencil: true })) {
      this.renderer = new T.WebGLRenderer({ canvas: canvas3d, antialias: true, stencil: true })
      this.renderer.setClearColor(NIGHT.clear)
      // LandBake draws the shadow map, and only when the land changes.
      this.renderer.shadowMap.enabled = true
      this.renderer.shadowMap.type = T.PCFShadowMap
      this.renderer.shadowMap.autoUpdate = false
      this.pending.push(
        loadFiend()
          .then((actor) => {
            if (this.disposed) return actor.dispose()
            this.fiend = actor
            this.scene.add(actor.model)
          })
          .catch((error) => console.warn('Using fallback Fiend', error)),
      )
      for (const name of [...UNIT_MODELS, 'stealth-smoke', 'tower-spells', 'gold-pickup', 'hunter-cache'])
        this.pending.push(this.models.load(name))
    }
    const sun = new T.DirectionalLight(NIGHT.unit.sun, NIGHT.unit.sunIntensity)
    sun.position.set(-5, 9, 5)
    const sky = new T.HemisphereLight(NIGHT.unit.sky, NIGHT.unit.ground, NIGHT.unit.skyIntensity)
    this.scene.add(sun, sky, this.actors.group)
    this.plane = buildLand(this)
    // The moon comes from the back left. Its shadow camera covers the whole map.
    const moon = new T.DirectionalLight(NIGHT.moon.color, NIGHT.moon.intensity),
      [dx, dy, dz] = NIGHT.moon.dir,
      mx = w.w / 2,
      mz = w.h / 2
    moon.position.set(mx + dx * NIGHT.moon.distance, dy * NIGHT.moon.distance, mz + dz * NIGHT.moon.distance)
    moon.target.position.set(mx, 0, mz)
    moon.castShadow = true
    moon.shadow.bias = NIGHT.moon.bias
    moon.shadow.normalBias = NIGHT.moon.normalBias
    const reach = Math.hypot(w.w, w.h) / 2
    Object.assign(moon.shadow.camera, {
      left: -reach,
      right: reach,
      top: reach,
      bottom: -reach,
      near: 1,
      far: moon.position.distanceTo(moon.target.position) * 2,
    })
    moon.shadow.camera.updateProjectionMatrix()
    if (this.renderer)
      moon.shadow.mapSize.setScalar(Math.min(NIGHT.moon.shadowSize, this.renderer.capabilities.maxTextureSize))
    this.moon = moon
    this.land.add(
      moon,
      moon.target,
      new T.HemisphereLight(NIGHT.hemi.sky, NIGHT.hemi.ground, NIGHT.hemi.intensity),
      this.plane,
    )
    this.bake = this.renderer ? new LandBake(this, this.renderer) : undefined
    this.pit = this.renderer ? new PitGlow(this) : undefined
    this.hitFx = this.renderer ? new HitFx(this) : undefined
    this.unitLight = this.renderer ? new UnitLight() : undefined
    if (this.unitLight) this.scene.add(this.unitLight.group)
    this.resize()
    this.draw(performance.now())
  }
  resize() {
    overlay.width = innerWidth
    overlay.height = innerHeight
    this.fog.resize()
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
  private ray(a: Point) {
    this.raycaster.setFromCamera(new T.Vector2((a.x / innerWidth) * 2 - 1, 1 - (a.y / innerHeight) * 2), this.camera)
    return this.raycaster
  }
  // Everything under the cursor, or inside the box between two screen points, nearest to the camera first.
  under(a: Point, b = a) {
    const left = Math.min(a.x, b.x),
      right = Math.max(a.x, b.x)
    const top = Math.min(a.y, b.y),
      bottom = Math.max(a.y, b.y)
    return (this.state?.units ?? [])
      .filter((u) => {
        const pos = this.screen(this.positions.get(u.id) ?? mid(u))
        const r = (this.zoom * u.size) / 2
        // A building's height must not cover the ground behind it: above its footprint only the drawn model counts.
        const rise = isBuilding(u.kind) ? 0 : this.zoom * Math.max(MIN_PICK_RISE, 0.57 * this.models.top(u.id))
        if (left === right && top === bottom && isBuilding(u.kind) && this.models.hit(u.id, this.ray(a))) return true
        return (
          left <= pos.x + r + 3 &&
          right >= pos.x - r - 3 &&
          top <= pos.y + r * tilt &&
          bottom >= pos.y - r * tilt - rise
        )
      })
      .sort((a, b) => b.y + b.size - a.y - a.size)
  }
  // Whether the screen point is on the Imp Bazaar: its stall, or without 3D the ground it stands on.
  overShop(a: Point) {
    const { x, y, width, depth } = den.props['imp-bazaar'],
      pit = mid(this.w.pit),
      left = pit.x + x - width / 2,
      top = pit.y + y - depth / 2
    const at = this.point(a.x, a.y)
    if (!this.renderer) return at.x >= left && at.x <= left + width && at.y >= top && at.y <= top + depth
    const stall = new T.Box3(new T.Vector3(left, 0, top), new T.Vector3(left + width, DEN_ART.shopHeight, top + depth))
    return this.ray(a).ray.intersectsBox(stall)
  }
  // The unit or building an aimed spell takes at the cursor, or just beside it when none is right under.
  aimed() {
    const { x, y } = this.pointer
    const find = (slack: number) =>
      spellTarget(
        this.under({ x: x - slack, y: y - slack }, { x: x + slack, y: y + slack }),
        this.preview!.target,
        this.state!.me,
      )
    return find(0) ?? find(AIM_SLACK)
  }
  ghost() {
    const size = tiersOf(this.build)?.[this.tier - 1]?.size ?? 2
    const b = this.tile(this.pointer.x, this.pointer.y, size)
    if (this.build === 'Wall') for (const p of this.w.plots) if (distance(b, p.gate) <= 1.1) Object.assign(b, p.gate)
    return b
  }
  impacts(s: Snapshot) {
    const previous = this.state
    this.numbers.impacts(previous, s)
    this.hitFx?.impacts(previous, s)
  }
  dispose() {
    cancelAnimationFrame(this.frame)
    this.disposed = true
    this.towerSpells.dispose()
    this.pit?.dispose()
    this.hitFx?.dispose()
    this.unitLight?.dispose()
    this.stealth.dispose()
    this.snare.dispose()
    this.recall.dispose()
    this.ram?.dispose()
    this.fiend?.dispose()
    for (const mesh of this.land.children.flatMap((g) => g.children))
      if (mesh instanceof T.InstancedMesh) mesh.dispose()
    this.models.dispose()
    this.actors.dispose()
    // Puts the ground's own material back, for the lines below.
    this.bake?.dispose()
    this.plane.geometry.dispose()
    this.plane.material.map?.dispose()
    this.plane.material.dispose()
    this.moon?.shadow.dispose()
    this.fog.dispose()
    this.circles.dispose()
    this.renderer?.dispose()
  }
  // Eases each unit's drawn position toward where it is going, and arcs a cart that jumps.
  private smoothPositions(s: Snapshot, delta: number, units: Snapshot['units']) {
    for (const a of units) {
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
      // Even a one-tile Blink must arrive before drawing the landing burst.
      const landed = a.arrival && this.landings.get(a.id) !== a.arrival.t
      if (a.arrival) this.landings.set(a.id, a.arrival.t)
      const v = landed || distance(p, dst) > 3 || !s.speed ? 1 : 1 - Math.exp(-delta * 15 * s.speed)
      p.x += (dst.x - p.x) * v
      p.y += (dst.y - p.y) * v
      this.positions.set(a.id, p)
    }
  }
  // Puts each unit into the 3D scene, or draws its flat stand-in when there is no WebGL.
  private drawUnitModels(s: Snapshot, delta: number, units: Snapshot['units']) {
    const z = this.zoom
    let drewRam = false
    let drewFiend = false
    // The final kill stops the match clock. Finish the visible fall on the draw clock.
    const duration = s.fiendBody ? FIEND_FALL.duration : GNOME_FALL.duration
    this.afterWin = s.winner ? Math.min(duration, this.afterWin + delta) : 0
    if (s.winner && this.afterWin >= duration && this.onResult) {
      const show = this.onResult
      this.onResult = undefined
      show()
    }
    if (s.fiendBody && this.fiend) {
      const { x, y } = s.fiendBody
      this.fiend.die(this.afterWin, x, this.ground.at(x, y), y)
      drewFiend = true
    }
    if (!this.renderer) {
      for (const body of s.bodies) {
        const { x, y } = this.screen(body)
        const f = GNOME_FALL
        const progress = Math.min(1, (s.t + this.afterWin - body.t) / f.impact)
        ctx.save()
        ctx.translate(x, y)
        ctx.rotate(progress * f.angle)
        ctx.fillStyle = GNOME_COLORS[body.owner - 1]
        ctx.fillRect(-z * f.halfWidth, -z * f.halfLength, z * f.halfWidth * 2, z * f.halfLength * 2)
        ctx.restore()
      }
    }
    const modelled = new Set<number>()
    for (const a of units) {
      const masked = s.silhouettes?.some((v) => v.id === a.id)
      const pos = this.positions.get(a.id)!
      const working = !a.ghost && (a.demolishAt || a.finish > s.t) && isBuilding(a.kind)
      if (this.renderer) {
        if (a.kind === 'Fiend' && (a.hex ?? 0) > s.t) {
          if (!this.ram) {
            this.ram = new WindupRam()
            this.scene.add(this.ram.root)
          }
          this.ram.update(a, s, pos, this.ground.at(pos.x, pos.y), delta)
          drewRam = true
          continue
        }
        if (a.kind === 'Barrier') {
          this.actors.add(barricade(a, pos, this.ground.at(pos.x, pos.y), s.t))
          continue
        }
        if (a.kind === 'Fiend' && this.fiend) {
          this.fiend.update(s, pos, this.ground.at(pos.x, pos.y), delta, a, a.id === s.me ? s.items : s.fiendItems)
          drewFiend = true
          continue
        }
        const height = this.ground.at(pos.x, pos.y) + (this.jumps.get(a.id)?.height ?? 0)
        // The cart's Jump clip lifts it, so it only gets the ground height.
        const jumping = this.jumps.has(a.id)
        const base = a.kind === 'Cart' ? this.ground.at(pos.x, pos.y) : height
        // Only the drawn model shakes: its bar, label and click box stay still.
        const shake = isBuilding(a.kind) ? this.hitFx?.shake(a.id, this.last) : undefined
        const drawn = shake ? { x: pos.x + shake.x, y: pos.y + shake.y } : pos
        if (this.models.update(a, s, drawn, base, delta, this.w, jumping)) {
          if (working) buildingFx(a, pos, base, s.t, this.models, this.actors)
          modelled.add(a.id)
          continue
        }
        if (masked) continue
        const model = parts(a, pos, s.t, s.me)
        if (working) buildingFx(a, pos, base, s.t, this.models, this.actors, model)
        if (height) for (const part of model) part[3] += height
        this.actors.add(model)
      } else {
        const p = this.screen(pos)
        ctx.globalAlpha = masked ? STEALTH.fallbackAlpha : a.hidden > s.t || (a.stealthUntil ?? 0) > s.t ? 0.38 : 1
        ctx.fillStyle = masked ? 'black' : a.ghost ? rock : color[a.kind] || (hunter(a) ? red : green)
        if (working) flatWork(a, p, z, s.t)
        else ctx.fillRect(p.x - z * a.size * 0.44, p.y - z * a.size * 0.4, z * a.size * 0.88, z * a.size * 0.8)
        ctx.globalAlpha = 1
      }
    }
    if (!drewRam && this.ram) this.ram.root.visible = false
    if (!drewFiend && this.fiend) this.fiend.model.visible = false
    this.snare.draw(this, s, delta, drewFiend ? this.fiend?.model : undefined)
    this.recall.draw(this, s, delta, (a) =>
      a.kind === 'Fiend' ? (drewRam ? this.ram?.root : this.fiend?.model) : this.models.actorRoot(a.id),
    )
    this.unitLight?.update(this, s, drewFiend ? this.fiend?.model : undefined)
    this.actors.finish()
    if (this.renderer) this.models.finish(s, modelled, (i, j) => this.ground.at(i, j), this.afterWin)
  }
  draw = (now: number) => {
    this.frame = requestAnimationFrame(this.draw)
    const s = this.state
    if (!s) return
    const delta = Math.min(0.1, (now - this.last) / 1000)
    this.last = now
    const mine = s.units.find((a) => a.id === (s.riding ?? s.me))
    if (s.t < this.lastGameTime) {
      this.landings.clear()
      this.spells = new SpellFx()
    }
    this.lastGameTime = s.t
    const drawn = renderUnits(s)
    this.smoothPositions(s, delta, drawn)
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
    const { renderer } = this
    const paint = new Paint((p) => this.screen(p), z)
    const autoClear = renderer?.autoClear
    try {
      // Keep terrain depth through fog and actors so rocks still occlude units.
      if (renderer) {
        this.models.animateScenery(s.t)
        this.bake?.update(performance.now())
        renderer.render(this.land, camera)
        renderer.autoClear = false
      }
      this.fog.draw(this, s)
      drawCircles(this, s, renderer ? this.circles : paint, mine)
      if (renderer) this.circles.render(renderer, camera)
      this.drawUnitModels(s, delta, drawn)
      if (renderer) {
        this.towerSpells.draw(this, s, delta)
        this.stealth.draw(this, s, drawn, delta)
        for (const a of s.silhouettes ?? [])
          this.stealth.mask(a.kind === 'Fiend' ? this.fiend?.model : this.models.actorRoot(a.id))
        this.pit?.update(s.t)
        this.hitFx?.draw(this, now)
        renderer.render(this.scene, camera)
      }
    } finally {
      if (renderer) renderer.autoClear = autoClear!
      this.stealth.restore()
      this.recall.restore()
      this.snare.restore()
    }
    const pit = this.screen(mid(this.w.pit))
    if (s.t < start || distance(this.cam, mid(this.w.pit)) > 6)
      paint.text(pit.x, pit.y + DEN_ART.labelOffset * z, TEXT.board.pit, gold)
    for (const drop of s.drops) {
      const pt = mid({ ...drop, size: 1 }),
        p = this.screen(pt)
      if (this.models.assets.has(drop.cache ? 'hunter-cache' : 'gold-pickup')) continue
      ctx.fillStyle = gold
      ctx.fillRect(p.x - 3, p.y - 4, 6, 8)
    }
    drawAim(this, s, paint, mine)
    if (this.click && now >= this.click.time && now - this.click.time < 500)
      paint.cross(this.click, MARK_SIZE, this.click.attack ? red : green)
    const route = (from: Point, stops: Point[]) => {
      const p = this.screen(from)
      ctx.strokeStyle = '#fffffc77'
      ctx.lineWidth = 1.5
      ctx.setLineDash([4, 6])
      ctx.beginPath()
      ctx.moveTo(p.x, p.y)
      for (const stop of stops) {
        const pt = this.screen(stop)
        ctx.lineTo(pt.x, pt.y)
      }
      ctx.stroke()
      ctx.setLineDash([])
    }
    if (s.goal && mine) {
      const stops = [s.goal, ...s.queue]
      route(mid(mine), stops)
      for (const stop of stops) paint.cross(stop, MARK_SIZE, gold)
    }
    for (const a of s.units) {
      if (!a.waypoint || !this.group.includes(a.id)) continue
      const end = mid({ ...a.waypoint, size: 1 })
      route(mid(a), [end])
      flag(this.screen(end), z)
    }
    this.spells.draw(this, s, paint)
    drawShots(this, s)
    drawUnits(this, s, paint)
    if (this.drag && this.boxing()) {
      const x0 = Math.min(this.drag.x, this.pointer.x),
        y0 = Math.min(this.drag.y, this.pointer.y)
      const x1 = Math.max(this.drag.x, this.pointer.x),
        y1 = Math.max(this.drag.y, this.pointer.y)
      ctx.fillStyle = '#83ffd21f'
      ctx.fillRect(x0, y0, x1 - x0, y1 - y0)
      ctx.strokeStyle = green
      ctx.lineWidth = 1.5
      ctx.strokeRect(x0, y0, x1 - x0, y1 - y0)
    }
    this.numbers.draw(this, now)
    drawMinimap(this, s, mine)
  }
}

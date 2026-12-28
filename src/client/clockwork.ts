import * as T from 'three'
import { durations } from '../shared/balance.ts'
import type { Entity, Point, Snapshot } from '../shared/model.ts'
import { FX } from './consts.ts'
import { clamp } from './paint.ts'
import type { Part } from './shapes.ts'
import { turn, turnEase } from './turn.ts'

const BRASS = '#f3a322',
  DARK = '#35202c',
  CREAM = '#fff1d2',
  RUBY = '#bd253b',
  HORN = '#492131'

// A temporary costume for the one Fiend. Reuse geometry across casts and animate
// the key, head, body and opposing pairs of feet independently.
export class WindupRam {
  root = new T.Group()
  private body = new T.Group()
  private head = new T.Group()
  private key = new T.Group()
  private legs: T.Object3D[] = []
  private wool = new T.IcosahedronGeometry(1, 1)
  private hoop = new T.TorusGeometry(1, 0.28, 5, 12)
  private tip = new T.ConeGeometry(1, 1, 7)
  private paints = new Map<string, T.MeshStandardMaterial>()
  private hit = -Infinity
  private stride = 0
  private part(
    parent: T.Object3D,
    color: string,
    x: number,
    y: number,
    z: number,
    w: number,
    h = w,
    d = w,
    geometry: T.BufferGeometry = this.wool,
  ) {
    let paint = this.paints.get(color)
    if (!paint) {
      paint = new T.MeshStandardMaterial({ color, flatShading: true, roughness: 0.68 })
      this.paints.set(color, paint)
    }
    const mesh = new T.Mesh(geometry, paint)
    mesh.position.set(x, y, z)
    mesh.scale.set(w, h, d)
    parent.add(mesh)
    return mesh
  }
  constructor() {
    this.root.add(this.body)
    this.body.add(this.head, this.key)
    this.head.position.set(0, 0.98, 0.78)
    this.key.position.set(0, 1.47, -0.3)
    this.part(this.body, CREAM, 0, 0.82, 0, 0.63, 0.61, 0.79)
    this.part(this.head, '#96544a', 0, 0, 0.19, 0.41, 0.38, 0.37)
    this.part(this.head, DARK, 0, -0.11, 0.52, 0.14, 0.09, 0.07)
    this.part(this.head, BRASS, 0, -0.31, 0, 0.4, 0.39, 0.3, this.hoop).rotation.x = Math.PI / 2
    this.part(this.head, BRASS, 0, -0.45, 0.32, 0.13)
    this.part(this.key, BRASS, 0, 0.09, 0, 0.06, 0.32, 0.06)
    this.part(this.body, RUBY, 0, 1, -0.83, 0.075, 0.1, 0.37).rotation.x = 0.6
    this.part(this.body, BRASS, 0, 1.22, -1.16, 0.11, 0.28, 0.1, this.tip).rotation.x = -0.9
    for (const side of [-1, 1]) {
      for (const end of [-1, 1]) {
        const leg = this.part(this.root, DARK, side * 0.31, 0.31, end * 0.37, 0.13, 0.32, 0.13)
        this.legs.push(leg)
        for (const y of [0.71, 1.03]) this.part(this.body, CREAM, side * 0.38, y, end * 0.29, 0.32)
      }
      this.part(this.key, BRASS, side * 0.17, 0.38, 0, 0.17, 0.17, 0.17, this.hoop).rotation.x = FX.keyTilt
      this.part(this.head, CREAM, side * 0.18, 0.32, 0.26, 0.25)
      this.part(this.head, '#ffcb13', side * 0.18, 0.08, 0.51, 0.102, 0.07, 0.045)
      this.part(this.head, DARK, side * 0.19, 0.16, 0.52, 0.16, 0.045, 0.045).rotation.z = side * 0.42
      this.part(this.head, '#e99888', side * 0.44, 0.08, 0.1, 0.22, 0.1, 0.1)
      // Swept horns with the same gold tips as the Fiend.
      this.part(this.head, HORN, side * 0.42, 0.39, 0.08, 0.15, 0.38, 0.16).rotation.z = -side * 0.54
      this.part(this.head, DARK, side * 0.56, 0.69, 0, 0.107, 0.26, 0.11).rotation.x = -0.4
      this.part(this.head, BRASS, side * 0.53, 0.98, -0.11, 0.082, 0.27, 0.08, this.tip).rotation.z = side * 0.32
    }
    this.root.visible = false
  }
  update(a: Entity, s: Snapshot, pos: Point, height: number, dt: number) {
    const reset = !this.root.visible
    const moving = !reset && Math.hypot(pos.x - this.root.position.x, pos.y - this.root.position.z) > FX.floor * dt
    const swing = s.shots.findLast((v) => v.fiend)
    if (reset) this.hit = -Infinity
    if (swing) this.hit = swing.t
    const age = s.t - this.hit
    const jab = age < FX.swing ? Math.sin((Math.PI * age) / FX.swing) : 0
    const interval = a.attackRate ? 1 / a.attackRate : Infinity
    const wind = Number.isFinite(age) && age <= interval ? clamp(1 - (interval - age) / FX.windup, 0, 1) : 0
    this.root.visible = true
    this.root.position.set(pos.x, height, pos.y)
    turn(this.root, a.facing, reset ? 1 : turnEase(dt * s.speed))
    const life = Math.min(a.hex! - s.t, durations.Hex - a.hex! + s.t)
    this.root.scale.setScalar(FX.ramScale * (1 + FX.gait * Math.sin(Math.PI * clamp(life / FX.burst, 0, 1))))
    this.stride = moving ? this.stride + dt * s.speed * FX.step : 0
    this.body.position.set(0, Math.abs(Math.sin(this.stride)) * FX.gait, jab * FX.ramLunge)
    this.head.rotation.x = FX.ramTilt - wind * FX.ramWind + jab * FX.ramDip
    this.key.rotation.y = Math.sin(s.t * FX.keyRate)
    this.legs.forEach((leg, i) => {
      leg.rotation.x = Math.sin(this.stride) * (i === 0 || i === 3 ? FX.legSwing : -FX.legSwing)
    })
    const faded = a.hidden > s.t
    for (const m of this.paints.values()) {
      if (m.transparent !== faded) {
        m.transparent = faded
        m.depthWrite = !faded
        m.needsUpdate = true
      }
      m.opacity = faded ? FX.fade : 1
    }
  }
  dispose() {
    this.root.removeFromParent()
    for (const g of [this.tip, this.hoop, this.wool]) g.dispose()
    for (const m of this.paints.values()) m.dispose()
  }
}

// Four telescoping posts followed by the steel plates and warning bands.
export function barricade(a: Entity, p: Point, height: number, t: number) {
  const parts: Part[] = []
  const life = a.ghost ? FX.portal : Math.min(a.ward - t, durations.Barrier - a.ward + t)
  const rise = clamp(life / FX.build, FX.floor, 1)
  const panel = clamp((life - FX.build / 2) / FX.build, FX.floor, 1)
  const brass = a.ghost ? '#999999' : BRASS
  for (const i of [-1, 1])
    for (const j of [-1, 1]) {
      const x = p.x + i * FX.edge,
        y = p.y + j * FX.edge
      parts.push(
        ['pillar', x, y, height + rise / 2, 0.24, rise, 0.24, brass],
        ['pillar', x, y, height + rise, 0.3, 0.1, 0.3, brass],
        ['pillar', x, y, height + rise + 0.07, 0.13, 0.08, 0.13, DARK],
      )
    }
  for (const i of [-1, 1])
    for (const vertical of [false, true]) {
      const edge = (offset: number, lift: number, width: number, h: number, color: string, depth = 0.14) => {
        const x = vertical ? i * FX.edge : offset,
          y = vertical ? offset : i * FX.edge
        parts.push([
          'box',
          p.x + x,
          p.y + y,
          height + panel * lift,
          width,
          h * panel,
          depth,
          color,
          vertical ? Math.PI / 2 : 0,
        ])
      }
      edge(0, 0.42, 1.7, 0.84, '#647186')
      for (const lift of [0.12, 0.81]) edge(0, lift, 1.7, 0.09, brass, 0.18)
      for (const k of [-1, 0, 1]) edge(k * 0.48, 0.58, 0.23, 0.27, brass, 0.16)
    }
  return parts
}

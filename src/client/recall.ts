import { hz, start } from '../shared/balance.ts'
import * as T from 'three'
import { distance, hunter, type Entity, type Point, type Snapshot } from '../shared/model.ts'
import type { Board } from './board.ts'
import { DIG } from './consts.ts'
import { ctx, tilt } from './paint.ts'

const smooth = T.MathUtils.smoothstep
const circle = Math.PI * 2
// A stable scatter pattern. Dirt never jumps between samples, even while paused.
function grain(i: number) {
  const n = Math.sin(i * DIG.seed[0] + DIG.seed[1]) * DIG.seed[2]
  return n - Math.floor(n)
}

type Profile = typeof DIG.fiend
type Opening = {
  point: Point
  yaw: number
  profile: Profile
  time: number
  arrival: boolean
  entrance?: boolean
  closed?: number
}
type Joint = { object: T.Object3D; rotation: T.Euler; position: T.Vector3 }

// A layer over the idle pose. Restore every changed joint after the render,
// before Three's mixer or the next frame's movement detection reads the rig.
class DigPose {
  private saved: Joint[] = []
  private keep(object: T.Object3D) {
    this.saved.push({ object, rotation: object.rotation.clone(), position: object.position.clone() })
  }
  restore() {
    for (const { object, rotation, position } of this.saved) {
      // As Euler angles, for the reason in Snare.restore.
      object.rotation.copy(rotation)
      object.position.copy(position)
    }
    this.saved.length = 0
  }
  apply(root: T.Object3D, hole: Opening) {
    const { profile: d, time: t, arrival } = hole
    const { surface, settle, contacts } = hole.entrance ? DIG.entrance : DIG
    const dive = arrival ? 0 : smooth(t, DIG.plunge, DIG.gone)
    const emerge = arrival ? smooth(t, 0, surface) : 1
    const fold = arrival ? 1 - smooth(t, 0, settle) : smooth(t, 0, DIG.brace)
    const depth = arrival ? (1 - emerge) ** 2 : dive ** 2
    const hop = arrival ? Math.sin(Math.PI * smooth(t, surface / 2, settle)) * DIG.rise : 0
    const pull = [0, 0],
      lift = [0, 0]
    if (!arrival || hole.entrance)
      for (const [i, contact] of contacts.entries()) {
        const age = t - contact,
          hand = i % 2
        lift[hand] += smooth(age, -DIG.reach, -DIG.reach / 2) * (1 - smooth(age, -DIG.reach / 2, 0))
        pull[hand] += Math.sin(Math.PI * smooth(age, 0, DIG.pull))
      }
    const scoop = pull[0] + pull[1],
      balance = lift[0] - lift[1] - pull[0] + pull[1]
    this.keep(root)
    root.position.y += hop - d.depth * depth - d.crouch * fold
    root.translateZ(d.offset * dive)
    // Rotate around the pelvis so the rear feet brace as the claws swing.
    const facing = root.getWorldQuaternion(new T.Quaternion())
    const joint = (name: string, x: number, y = 0, z = 0) => {
      const bone = root.getObjectByName(name)
      if (!bone?.parent) return
      this.keep(bone)
      const frame = bone.parent.getWorldQuaternion(new T.Quaternion()).invert().multiply(facing)
      const delta = new T.Quaternion().setFromEuler(new T.Euler(x, y, z, 'YXZ'))
      bone.quaternion.premultiply(frame.clone().multiply(delta).multiply(frame.invert()))
    }
    const bow = fold * d.stoop - DIG.nod * (lift[0] + lift[1]) + DIG.nod * scoop
    joint('Pelvis', DIG.divePitch * dive)
    joint('Spine', bow, DIG.twist * balance)
    for (const head of ['Head', 'HeadL', 'HeadR']) joint(head, -bow * DIG.lean + DIG.nod * scoop)
    for (const [i, side] of ['L', 'R'].entries()) {
      const sign = i === 0 ? 1 : -1
      // Negative pitch reaches forward, then the paw rakes down and back.
      joint(
        'Shoulder' + side,
        -bow - DIG.nod * fold - d.swing * lift[i] + DIG.rake * pull[i],
        sign * (DIG.spread * pull[i] - DIG.gather * fold),
        -sign * DIG.gather * fold,
      )
      joint('Elbow' + side, DIG.elbow * lift[i] - DIG.toss * pull[i])
      joint('Grip' + side, DIG.kick * lift[i] + DIG.toss * fold)
      joint('Thigh' + side, -DIG.toss * fold)
      joint('Shin' + side, DIG.kick * fold)
    }
    for (const tail of ['Tail1', 'Tail']) joint(tail, DIG.kick * fold, -balance * DIG.lean)
  }
}

// A ragged, layered cut in the ground. Sample the terrain at every vertex so
// the rim stays on a ramp. The terrain itself clips the sinking character.
class Shaft {
  mesh: T.Mesh<T.BufferGeometry, T.MeshBasicMaterial>
  private vertices = new T.BufferAttribute(new Float32Array(DIG.segments * DIG.strata.length * 3), 3)
  constructor() {
    const geo = new T.BufferGeometry(),
      indices: number[] = [],
      colors: number[] = []
    for (const [ring, [, tone]] of DIG.strata.entries())
      for (let i = 0; i < DIG.segments; i++) {
        const c = new T.Color(tone).multiplyScalar(DIG.release + grain(i) * DIG.lean)
        colors.push(c.r, c.g, c.b)
        if (!ring) continue
        const a = ring * DIG.segments + i,
          b = ring * DIG.segments + ((i + 1) % DIG.segments)
        indices.push(a, b, a - DIG.segments, b, b - DIG.segments, a - DIG.segments)
      }
    geo.setIndex(indices)
    geo.setAttribute('position', this.vertices)
    geo.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
    this.mesh = new T.Mesh(geo, new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide }))
    this.mesh.frustumCulled = false
  }
  place(board: Board, p: Point, r: number) {
    for (const [j, [size]] of DIG.strata.entries())
      for (let i = 0; i < DIG.segments; i++) {
        const angle = (circle * i) / DIG.segments,
          dist = r * size * (1 + (grain(i) - 0.5) * DIG.rim)
        const x = p.x + Math.cos(angle) * dist,
          z = p.y + Math.sin(angle) * dist
        this.vertices.setXYZ(j * DIG.segments + i, x, board.ground.at(x, z) + DIG.lift, z)
      }
    this.vertices.needsUpdate = true
  }
  dispose() {
    this.mesh.removeFromParent()
    this.mesh.geometry.dispose()
    this.mesh.material.dispose()
  }
}

function openingSize(h: Opening) {
  const { time: t, arrival, closed } = h
  // Each contact removes another slice of earth.
  const dug = arrival
    ? 1
    : DIG.contacts.reduce((r, at) => r + smooth(t, at - DIG.lift, at + DIG.pull), 0) / DIG.contacts.length
  const timing = h.entrance ? DIG.entrance : DIG
  const close =
    closed !== undefined ? smooth(closed, 0, DIG.collapse) : arrival ? smooth(t, timing.surface, timing.close) : 0
  return h.profile.radius * Math.sqrt(dug) * (1 - close)
}
function offset(p: Point, yaw: number, side: number, forward: number) {
  return {
    x: p.x + side * Math.cos(yaw) + forward * Math.sin(yaw),
    y: p.y - side * Math.sin(yaw) + forward * Math.cos(yaw),
  }
}

export class Recall {
  private holes = new Map<number, Opening>()
  private shafts: Shaft[] = []
  private pose = new DigPose()
  private last = -Infinity
  private between = 0
  private closing: Opening[] = []
  private count = 0
  private clouds: T.Sprite[] = []
  private cloudTexture?: T.CanvasTexture
  private cloudCount = 0
  private puff(board: Board, p: Point, height: number, r: number, opacity: number) {
    if (!this.cloudTexture) {
      const canvas = document.createElement('canvas')
      canvas.width = canvas.height = DIG.dustSize
      const c = canvas.getContext('2d')!,
        mid = DIG.dustSize / 2
      const g = c.createRadialGradient(mid, mid, 0, mid, mid, mid)
      g.addColorStop(0, '#e1ae78')
      g.addColorStop(DIG.lean, '#bc7c4c88')
      g.addColorStop(1, '#97563400')
      c.fillStyle = g
      c.fillRect(0, 0, canvas.width, canvas.height)
      this.cloudTexture = new T.CanvasTexture(canvas)
      this.cloudTexture.colorSpace = T.SRGBColorSpace
    }
    let cloud = this.clouds[this.cloudCount++]
    if (!cloud) {
      cloud = new T.Sprite(new T.SpriteMaterial({ map: this.cloudTexture, transparent: true, depthWrite: false }))
      this.clouds.push(cloud)
      board.scene.add(cloud)
    }
    cloud.visible = true
    cloud.position.set(p.x, board.ground.at(p.x, p.y) + height, p.y)
    cloud.material.opacity = opacity
    cloud.scale.set(r, r, 1)
  }
  private drawHole(board: Board, h: Opening) {
    const r = openingSize(h)
    if (r <= 0) return
    const p = h.point
    if (!board.renderer) {
      const q = board.screen(p)
      ctx.save()
      if (h.entrance) ctx.globalAlpha = 1 - smooth(h.time, 0, DIG.entrance.surface)
      ctx.fillStyle = '#160f16'
      ctx.strokeStyle = '#99542f'
      ctx.lineWidth = r * board.zoom * DIG.rim
      ctx.beginPath()
      ctx.ellipse(q.x, q.y, r * board.zoom, r * board.zoom * tilt, 0, 0, circle)
      ctx.fill()
      ctx.stroke()
      ctx.restore()
      return
    }
    let shaft = this.shafts[this.count++]
    if (!shaft) {
      shaft = new Shaft()
      board.scene.add(shaft.mesh)
      this.shafts.push(shaft)
    }
    shaft.mesh.visible = true
    shaft.place(board, p, r)
    const soil = (v: Point, y: number, size: number, i: number, spin: number) => {
      board.actors.add([
        [
          'ball',
          v.x,
          v.y,
          board.ground.at(v.x, v.y) + y,
          size,
          size * DIG.soilLift,
          size * (1 + DIG.split),
          DIG.ochre[i % DIG.ochre.length],
          spin,
        ],
      ])
    }
    for (let i = 0; i < DIG.segments; i++) {
      const angle = (circle * i) / DIG.segments
      const size = r * DIG.rim * (DIG.granule + grain(i) ** 2 * 2)
      const v = offset(p, angle, 0, r * (1 + grain(i) * DIG.mound))
      soil(v, size * DIG.rim, size, Math.floor(grain(i + 1) * DIG.ochre.length), angle)
      const pebble = offset(p, angle, 0, r * (1 + DIG.rim + grain(i) * DIG.scatter))
      soil(pebble, 0, size * DIG.gravel, i + 1, -angle)
    }
    // Clods shoot out on alternating sides and land under gravity. At the Pit
    // the same material is pushed radially outward by the surfacing hunter.
    if (h.closed !== undefined) return
    const burst = h.arrival && !h.entrance
    const hits = burst ? [0] : (h.entrance ? DIG.entrance : DIG).contacts
    for (const [stroke, contact] of (h.arrival ? hits : [...hits, DIG.plunge + DIG.pull]).entries()) {
      const life = (h.time - contact) / DIG.dustLife
      if (life <= 0 || life >= 1) continue
      const radial = burst || stroke === DIG.contacts.length
      for (let i = 0; i < DIG.dust; i++) {
        const angle = radial
          ? (circle * i) / DIG.dust
          : h.yaw + (stroke % 2 ? -1 : 1) * (DIG.lean + grain(i) * DIG.divePitch)
        const v = offset(p, angle, 0, h.profile.radius * (DIG.gather + life + grain(i) * DIG.scatter))
        this.puff(
          board,
          v,
          DIG.rim + life * DIG.lean,
          h.profile.radius * (DIG.scatter + life) * (DIG.release + grain(i) * DIG.lean),
          DIG.dustOpacity * Math.sin(life * Math.PI),
        )
      }
    }
    for (const [stroke, contact] of hits.entries()) {
      const age = h.time - contact
      if (age < 0 || age > DIG.flight) continue
      for (let i = 0; i < DIG.clods; i++) {
        const seed = i + stroke * DIG.clods
        const u = age / (DIG.flight * (DIG.release + grain(seed) * (1 - DIG.release)))
        if (u >= 1) continue
        const angle = burst
          ? (circle * i) / DIG.clods
          : h.yaw + (stroke % 2 ? -1 : 1) * (1 + DIG.toss + grain(seed + 1) * DIG.divePitch)
        const dist = h.profile.radius * (DIG.shard + u * (DIG.spread + grain(seed + 2)))
        const v = offset(p, angle, 0, dist)
        const height = DIG.gravity * u * (1 - u) * (DIG.shard + grain(seed + 3))
        soil(v, height, DIG.rim * (0.5 + grain(seed + 4)) * (1 - u * u), seed, angle + circle * u)
      }
    }
  }
  draw(board: Board, s: Snapshot, delta: number, model: (a: Entity) => T.Object3D | undefined) {
    if (s.t < this.last) {
      this.holes.clear()
      this.closing = []
    }
    // Ease between ticks, never predict the teleport. A paused match freezes.
    const previous = this.last + this.between
    this.between = s.t === this.last ? Math.min(1 / hz, this.between + delta * s.speed) : 0
    const now = s.t + this.between
    const elapsed = Math.max(0, now - previous)
    this.last = s.t
    this.count = this.cloudCount = 0
    const visible = new Set<number>()
    for (const a of s.units) {
      if (!hunter(a) || a.ghost) continue
      const d = a.kind === 'Fiend' ? DIG.fiend : DIG.hound
      const cast = a.cast?.key === 'Recall' ? a.cast : undefined
      const entrance = a.kind === 'Fiend' && now >= start && now < start + DIG.entrance.close
      const timing = entrance ? DIG.entrance : DIG
      const landed = entrance ? now - start : a.arrival?.key === 'Recall' ? now - a.arrival.t : Infinity
      if (!cast && landed >= timing.close && !this.holes.has(a.id)) continue
      const root = model(a)
      const pos = board.positions.get(a.id)!
      const yaw = root?.rotation.y ?? Math.atan2(a.facing?.x ?? 0, a.facing?.y ?? 1)
      let h = this.holes.get(a.id)
      visible.add(a.id)
      if (cast) {
        const time = Math.min(1, (now - cast.start) / (cast.end - cast.start))
        h = { point: offset(pos, yaw, 0, d.offset), time, profile: d, yaw, arrival: false }
      } else if (landed < timing.close) {
        if (h && !h.arrival) this.closing.push({ ...h, closed: 0 })
        if (!h?.arrival || landed < h.time)
          h = { point: { ...pos }, time: landed, profile: d, yaw, arrival: true, entrance }
        h.time = landed
      } else if (h && !h.arrival) {
        h.closed = (h.closed ?? 0) + elapsed
        if (h.closed >= DIG.collapse) h = undefined
      } else h = undefined
      if (!h) {
        this.holes.delete(a.id)
        continue
      }
      this.holes.set(a.id, h)
      // Walking away leaves the dirt behind. Finish the rise sooner so the feet clear the rim.
      if (root && h.closed === undefined && (!h.arrival || h.time < timing.settle)) {
        if (h.entrance) {
          const walked = smooth(distance(pos, h.point), 0, d.radius)
          this.pose.apply(root, { ...h, time: T.MathUtils.lerp(h.time, timing.settle, walked) })
        } else this.pose.apply(root, h)
      }
      this.drawHole(board, h)
    }
    this.closing = this.closing.filter((h) => {
      h.closed = (h.closed ?? 0) + elapsed
      if (h.closed >= DIG.collapse) return false
      this.drawHole(board, h)
      return true
    })
    for (const id of this.holes.keys()) if (!visible.has(id)) this.holes.delete(id)
    for (let i = this.cloudCount; i < this.clouds.length; i++) this.clouds[i].visible = false
    for (let i = this.count; i < this.shafts.length; i++) this.shafts[i].mesh.visible = false
  }
  restore() {
    this.pose.restore()
  }
  dispose() {
    for (const shaft of this.shafts) shaft.dispose()
    for (const cloud of this.clouds) {
      cloud.removeFromParent()
      cloud.material.dispose()
    }
    this.cloudTexture?.dispose()
  }
}

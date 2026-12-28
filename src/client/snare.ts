import * as T from 'three'
import { durations, hz, snareSpeed, spells } from '../shared/balance.ts'
import { distance, hunter, mid, type Entity, type Point, type Shot, type Snapshot } from '../shared/model.ts'
import type { Board } from './board.ts'
import { BOLA as B } from './consts.ts'

const tau = Math.PI * 2
const { smoothstep: smooth, lerp, clamp } = T.MathUtils
// Match the angular speed just before release to the free spin.
const windAngle = (f: number) => tau * B.spins * (lerp(f, f * f, B.acceleration) - 1)
const up = new T.Vector3(0, 1, 0)
const local = (yaw: number, x: number, y: number, z: number) => new T.Vector3(x, y, z).applyAxisAngle(up, yaw)
const angle = (a: Point, b: Point) => Math.atan2(b.x - a.x, b.y - a.y)
const ground = (board: Board, p: Point) => new T.Vector3(p.x, board.ground.at(p.x, p.y), p.y)
type Throw = { end: number; yaw: number; hand: T.Vector3; origin: Point }
type Knot = { start: number; ends: T.Vector3[] }

// One instanced draw per material, including the cable's luminous outer layer.
// Batches grow only when several hunters are caught at once.
class Pieces {
  private batches: T.InstancedMesh<T.CylinderGeometry, T.MeshBasicMaterial | T.MeshStandardMaterial>[] = []
  private index = 0
  private transform = new T.Object3D()
  private geometry = new T.CylinderGeometry(1, 1, 1, B.sides)
  private material: T.MeshBasicMaterial | T.MeshStandardMaterial
  constructor(color: string, opacity?: number) {
    this.material =
      opacity === undefined
        ? new T.MeshStandardMaterial({ color, flatShading: true, roughness: B.roughness })
        : new T.MeshBasicMaterial({
            color,
            opacity,
            transparent: opacity < 1,
            depthWrite: opacity === 1,
            blending: opacity < 1 ? T.AdditiveBlending : T.NormalBlending,
          })
  }
  begin() {
    this.index = 0
    for (const m of this.batches) m.count = 0
  }
  add(scene: T.Scene, p: T.Vector3, r: number, height: number, axis = up) {
    let m = this.batches[this.index]
    if (!m) {
      m = new T.InstancedMesh(this.geometry, this.material, B.cylinders)
      m.count = 0
      m.frustumCulled = false
      scene.add(m)
      this.batches.push(m)
    }
    const obj = this.transform
    obj.position.copy(p)
    obj.quaternion.setFromUnitVectors(up, axis)
    obj.scale.set(r, height, r)
    obj.updateMatrix()
    m.setMatrixAt(m.count++, obj.matrix)
    if (m.count === B.cylinders) this.index++
  }
  finish() {
    for (const m of this.batches) {
      m.visible = !!m.count
      if (m.visible) m.instanceMatrix.needsUpdate = true
    }
  }
  dispose() {
    for (const m of this.batches) m.removeFromParent().dispose()
    this.geometry.dispose()
    this.material.dispose()
  }
}

export class Snare {
  private gold = new Pieces(B.brass)
  private rim = new Pieces(B.iron)
  private pin = new Pieces(B.cap)
  private wire = new Pieces(B.cable, 1)
  private light = new Pieces(B.light, B.sheen)
  private pieces = [this.gold, this.rim, this.pin, this.wire, this.light]
  private saved = new Map<T.Object3D, T.Euler>()
  private throws = new Map<number, Throw>()
  private knots = new Map<number, Knot>()
  private last = -Infinity
  private between = 0

  private link(scene: T.Scene, a: T.Vector3, b: T.Vector3, width = 1, trail = false) {
    const axis = b.clone().sub(a),
      length = axis.length()
    if (!length) return
    axis.normalize()
    const center = a.clone().lerp(b, 0.5)
    if (!trail) this.wire.add(scene, center, B.width * width, length + B.width * width, axis)
    this.light.add(scene, center, B.halo * width, length + B.width * width, axis)
  }
  private weight(scene: T.Scene, p: T.Vector3, size = 1, roll = 0) {
    const r = B.weight * size
    const axis = new T.Vector3(Math.sin(roll) * B.tilt, 1, Math.cos(roll) * B.tilt).normalize()
    this.gold.add(scene, p, r, r, axis)
    this.rim.add(scene, p, r * B.rimSize, r * B.rimHeight, axis)
    this.pin.add(scene, p, r * B.pinSize, r * B.pinHeight, axis)
  }
  // Aim the free glove, leaving the wrench in the other hand. Restore all
  // overrides after rendering, so no accumulated rotation reaches the mixer.
  private pose(root: T.Object3D, yaw: number, f: number, after: number) {
    const lift = smooth(f, 0, B.raise) * (1 - smooth(after, 0, B.recovery))
    const pitch = smooth(f, B.pitch, B.release)
    const phase = windAngle(f)
    this.saved.set(root, root.rotation.clone())
    const delta = yaw - root.rotation.y
    root.rotation.y += Math.atan2(Math.sin(delta), Math.cos(delta)) * lift
    const facing = root.getWorldQuaternion(new T.Quaternion())
    const rotate = (name: string, x: number, y = 0, z = 0) => {
      const bone = root.getObjectByName(name)
      if (!bone?.parent) return
      this.saved.set(bone, bone.rotation.clone())
      const frame = bone.parent.getWorldQuaternion(new T.Quaternion()).invert().multiply(facing)
      const q = new T.Quaternion().setFromEuler(new T.Euler(x * lift, y * lift, z * lift, 'YXZ'))
      bone.quaternion.premultiply(frame.clone().multiply(q).multiply(frame.invert()))
    }
    rotate('Spine', B.lean * (pitch - B.tilt), B.wind * (1 - 2 * pitch))
    rotate('Head', -B.lean * pitch, -B.wind * (1 - 2 * pitch))
    rotate(
      'ShoulderR',
      -lerp(B.arm, B.reach, pitch) + B.wrist * Math.cos(phase) * (1 - pitch),
      B.twist * pitch,
      B.wrist * Math.sin(phase) * (1 - pitch) - B.lean,
    )
    rotate('ElbowR', -B.lean * (1 - pitch), B.wrist * Math.cos(phase) * (1 - pitch))
    rotate('ShoulderL', B.lean * (2 * pitch - 1), 0, B.lean)
    return root.getObjectByName('ElbowR')?.localToWorld(new T.Vector3(...B.palm))
  }
  private orbit(hand: T.Vector3, yaw: number, f: number) {
    const phase = windAngle(f)
    const radius = B.radius * smooth(f, 0, B.raise)
    const extra = B.overhead * (1 - smooth(f, B.pitch, 1))
    const points = [hand]
    for (const direction of [-1, 1]) {
      const a = phase + (direction * Math.PI) / 6
      points.push(
        hand
          .clone()
          .add(
            local(yaw, Math.sin(a), extra + B.tilt * Math.cos(a), Math.cos(a)).multiplyScalar(Math.sqrt(3) * radius),
          ),
      )
    }
    return points
  }
  private flight(board: Board, shot: Shot, elapsed: number, hand: T.Vector3) {
    const yaw = angle(shot.a, shot.b)
    const duration = distance(shot.a, shot.b) / (shot.speed ?? snareSpeed)
    const f = duration ? clamp(elapsed / duration, 0, 1) : 1
    const center = hand.clone().add(local(yaw, 0, B.tilt * B.radius, B.radius))
    const target = ground(board, shot.b)
    target.y += B.landing
    center.lerp(target, f)
    center.y += 4 * f * (1 - f) * Math.min(B.rise, distance(shot.a, shot.b) * B.tilt)
    const phase = Math.min(duration, elapsed) * tau * B.spinRate
    return [Math.PI, -Math.PI / 3, Math.PI / 3].map((offset) => {
      const a = phase + offset
      return center.clone().add(local(yaw, Math.sin(a), B.tilt * Math.cos(a), Math.cos(a)).multiplyScalar(B.radius))
    })
  }
  private spinning(scene: T.Scene, sample: (back: number) => T.Vector3[], size: number, roll: number) {
    const pts = sample(0)
    for (const [i, p] of pts.entries()) {
      this.weight(scene, p, size, roll + i)
      this.link(scene, p, pts[(i + 1) % pts.length], size)
    }
    let previous = pts
    for (let j = 1; j <= B.samples; j++) {
      const u = j / B.samples,
        next = sample(B.trail * u)
      for (const [i, p] of next.entries()) this.link(scene, p, previous[i], (1 - u) * size, true)
      previous = next
    }
  }
  // Progressively lay a helix down each shin. The unwrapped end keeps orbiting
  // until the weight drops outside the foot and pulls the cable taut.
  private bind(board: Board, a: Entity, root: T.Object3D, knot: Knot, t: number) {
    const age = t - knot.start
    // The lines jerk the Fiend back before settling into a strained stance.
    if (a.kind === 'Fiend') {
      const hit = smooth(age, 0, B.catch) * (1 - smooth(age, B.catch, B.windTime))
      const pull = smooth(age, 0, B.flash) * smooth(a.stun - t, 0, B.tighten)
      const facing = root.getWorldQuaternion(new T.Quaternion())
      const bend = (name: string, x: number, z: number) => {
        const bone = root.getObjectByName(name)
        if (!bone?.parent) return
        this.saved.set(bone, bone.rotation.clone())
        const frame = bone.parent.getWorldQuaternion(new T.Quaternion()).invert().multiply(facing)
        const q = new T.Quaternion().setFromEuler(new T.Euler(x, 0, z))
        bone.quaternion.premultiply(frame.clone().multiply(q).multiply(frame.invert()))
      }
      bend('Spine', -B.recoil * hit - B.strain * pull, 0)
      bend('Head', B.strain * pull, 0)
      for (const side of ['L', 'R']) bend('Shoulder' + side, -B.tilt * hit, (side === 'L' ? 1 : -1) * B.spread * pull)
    }
    const f = smooth(age, 0, B.windTime),
      close = smooth(age, B.windTime, B.windTime + B.tighten)
    const size = clamp((a.stun - t) / B.vanish, 0, 1)
    const base = ground(board, board.positions.get(a.id)!)
    const yaw = root.rotation.y
    const anchor = knot.ends[0]
      .clone()
      .lerp(base.clone().add(local(yaw, 0, B.weight, B.anchor)), smooth(age, 0, B.tighten))
    this.weight(board.scene, anchor, size)
    for (const [i, side] of ['L', 'R'].entries()) {
      const sign = i === 0 ? 1 : -1
      const foot = root.getObjectByName((a.kind === 'Fiend' ? 'Boot' : 'Foot') + side)
      const shin = root.getObjectByName((a.kind === 'Fiend' ? 'Shin' : 'Knee') + side)
      const joint =
        foot?.getWorldPosition(new T.Vector3()) ?? base.clone().add(local(yaw, sign * B.offset, B.height, 0))
      const knee = shin?.getWorldPosition(new T.Vector3()) ?? joint.clone().addScaledVector(up, B.height)
      const coil = (u: number) => {
        const angle = tau * u * B.turns
        const axis = joint.clone().lerp(knee, B.grip * (1 - u))
        return axis.add(local(yaw, sign * Math.cos(angle) * B.ankle, B.height * (1 - u), Math.sin(angle) * B.ankle))
      }
      const gather = smooth(age, 0, B.tighten)
      let prev = knot.ends[i + 1].clone().lerp(coil(0), gather)
      this.link(board.scene, anchor, prev, size)
      for (let j = 1; j <= Math.ceil(f * B.steps); j++) {
        const point = coil(Math.min(f, j / B.steps))
        point.lerp(knot.ends[i + 1], 1 - gather)
        this.link(board.scene, prev, point, size * B.coilWidth)
        prev = point
      }
      const orbit = local(yaw, sign * Math.cos(f * tau * B.turns), B.bounce, Math.sin(f * tau * B.turns))
      const weight = prev.clone().addScaledVector(orbit, B.outer * (1 - f) * gather)
      const end = joint.clone().add(local(yaw, sign * B.sweep, 0, B.anchor))
      end.y = board.ground.at(end.x, end.z) + B.weight
      weight.lerp(end, close)
      weight.y += B.bounce * Math.sin(Math.PI * close)
      this.link(board.scene, prev, weight, size)
      this.weight(board.scene, weight, size, age * tau)
    }
  }

  draw(board: Board, s: Snapshot, delta: number, fiend?: T.Object3D) {
    if (!board.renderer) return
    if (s.t < this.last) {
      this.throws.clear()
      this.knots.clear()
    }
    this.between = s.t === this.last ? Math.min(1 / hz, this.between + delta * s.speed) : 0
    this.last = s.t
    const t = s.t + this.between
    for (const batch of this.pieces) batch.begin()
    const shots = s.shots.filter((v) => v.spell === 'Snare')
    const visible = new Set<number>()
    for (const a of s.units) {
      if (a.kind !== 'Gnome') continue
      visible.add(a.id)
      const cast = a.cast
      if (cast?.key !== 'Snare' && !this.throws.has(a.id)) continue
      const root = board.models.actorRoot(a.id)
      if (cast?.key === 'Snare') {
        const f = clamp((t - cast.start) / (cast.end - cast.start), 0, 1)
        const origin = mid(a)
        const yaw =
          cast.x !== undefined && cast.y !== undefined
            ? angle(origin, { x: cast.x, y: cast.y })
            : (root?.rotation.y ?? 0)
        const hand = root ? this.pose(root, yaw, f, 0) : undefined
        const grip = hand ?? ground(board, origin).add(local(yaw, -B.offset, B.lift, 0))
        this.throws.set(a.id, { end: cast.end, yaw, hand: grip, origin })
        this.spinning(
          board.scene,
          (back) => this.orbit(grip, yaw, Math.max(0, f - back)),
          smooth(f, 0, B.raise),
          t * tau,
        )
      } else {
        const prior = this.throws.get(a.id)
        if (!prior) continue
        const shot = shots.find((v) => Math.abs(v.t - prior.end) <= 1 / hz && distance(v.a, prior.origin) < B.start)
        if (!shot) this.throws.delete(a.id)
        else if (root && t - shot.t < B.recovery) this.pose(root, prior.yaw, 1, t - shot.t)
      }
    }
    for (const id of this.throws.keys()) if (!visible.has(id)) this.throws.delete(id)
    for (const shot of shots) {
      const yaw = angle(shot.a, shot.b)
      const prior = Array.from(this.throws.values()).find(
        (v) => Math.abs(v.end - shot.t) <= 1 / hz && distance(v.origin, shot.a) < B.start,
      )
      const hand = prior?.hand ?? ground(board, shot.a).add(local(yaw, -B.offset, B.rise, B.forward))
      const sample = (back: number) => this.flight(board, shot, Math.max(0, t - shot.t - back), hand)
      if (shot.impactAt === undefined) this.spinning(board.scene, sample, 1, t * tau)
      else {
        const ends = sample(0)
        let caught = false
        for (const a of s.units) {
          if (
            !hunter(a) ||
            Math.abs(a.stun - durations.Snare - shot.impactAt) > 1 / hz / 2 ||
            distance(mid(a), shot.b) > spells.Snare.radius!
          )
            continue
          caught = true
          this.knots.set(a.id, { start: shot.impactAt, ends })
        }
        if (!caught) {
          const f = smooth(t - shot.impactAt, 0, B.vanish)
          for (const p of ends) {
            p.y = lerp(p.y, board.ground.at(p.x, p.z) + B.weight, f)
            this.weight(board.scene, p, 1 - f)
          }
        }
      }
    }
    for (const a of s.units) {
      if (!hunter(a) || a.stun <= t) continue
      const root = a.kind === 'Fiend' ? fiend : board.models.actorRoot(a.id)
      if (!root) continue
      const start = a.stun - durations.Snare
      const knot = this.knots.get(a.id)
      const fallback = () =>
        [0, -1, 1].map((side) => ground(board, mid(a)).add(local(root.rotation.y, side * B.radius, B.landing, 0)))
      this.bind(
        board,
        a,
        root,
        knot && Math.abs(knot.start - start) < 1 / hz / 2 ? knot : { start, ends: fallback() },
        t,
      )
    }
    for (const [id, knot] of this.knots) if (t >= knot.start + durations.Snare) this.knots.delete(id)
    for (const batch of this.pieces) batch.finish()
  }
  restore() {
    // As Euler angles: a quaternion comes back as x = z = PI past a quarter turn, and the next frame's z = 0 flips the body.
    for (const [bone, rotation] of this.saved) bone.rotation.copy(rotation)
    this.saved.clear()
  }
  dispose() {
    for (const batch of this.pieces) batch.dispose()
  }
}

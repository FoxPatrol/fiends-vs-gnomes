import * as T from 'three'
import type { GLTF } from 'three/addons/loaders/GLTFLoader.js'
import { hz, shotSpeed } from '../shared/balance.ts'
import { distance, type Shot, type Snapshot } from '../shared/model.ts'
import type { Board } from './board.ts'
import { FORK, LEVELS_PER_MODEL, TOWER_FX as FX } from './consts.ts'
import { firingTower } from './shot-cue.ts'

const elements = ['Gale', 'Fork', 'Ice']

// The parent aims the effect. The child keeps its authored spin and scale.
function makePiece(asset: GLTF, name: string) {
  const mesh = (asset.scene.getObjectByName(name) as T.Mesh).clone()
  mesh.position.setScalar(0)
  const material = new T.MeshBasicMaterial({
    vertexColors: true,
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
  })
  mesh.material = material
  // A translucent sheath around the white core keeps short links legible at board zoom.
  const halo =
    name === 'ForkFlight'
      ? new T.MeshBasicMaterial({
          color: FORK.haloColor,
          transparent: true,
          depthWrite: false,
          side: T.DoubleSide,
        })
      : undefined
  if (halo) {
    const glow = new T.Mesh(mesh.geometry, halo)
    glow.scale.set(1, FORK.haloWidth, FORK.haloWidth)
    glow.renderOrder = -1
    mesh.add(glow)
  }
  const root = new T.Group()
  root.add(mesh)
  const mixer = new T.AnimationMixer(mesh)
  const clip = T.AnimationClip.findByName(asset.animations, name + 'Motion')
  const action = mixer.clipAction(clip!)
  action.setLoop(T.LoopOnce, 1)
  action.clampWhenFinished = true
  action.play()
  return { root, material, halo, mixer, action }
}

// Sample by shot and joint index, so a pause or skipped frame never rerolls the path.
function lightning(
  start: T.Vector3,
  end: T.Vector3,
  shot: Shot,
  id: number,
  age: number,
  travel: number,
  pose: (name: string, at: T.Vector3, phase: number, opacity: number) => T.Group,
) {
  const count = Math.ceil(distance(shot.a, shot.b) / FORK.step)
  const step = travel / count
  const head = age / step
  const first = Math.max(0, Math.floor((age - FORK.tail) / step))
  const side = new T.Vector3(start.z - end.z, 0, end.x - start.x).normalize()
  const seed = Math.round(shot.t * FORK.seedRate) + id * FORK.seedStride
  const joint = (i: number) => {
    const point = start.clone().lerp(end, i / count)
    if (i === 0 || i === count) return point
    const noise = Math.abs(Math.sin(seed + i * FORK.seedStride))
    const sign = (i + seed) % FORK.parity ? 1 : -1
    point.y += Math.sin(seed + i) * FORK.lift
    return point.addScaledVector(side, sign * T.MathUtils.lerp(FORK.minBend, FORK.maxBend, noise))
  }
  let a = joint(first)
  for (let i = first; i < head && i < count; i++) {
    const b = joint(i + 1)
    const axis = b.clone().sub(a)
    const length = axis.length() * Math.min(1, head - i)
    axis.normalize()
    const phase = Math.max(0, (age - (i + 1) * step) / FORK.tail)
    const root = pose('ForkFlight', a, phase, 1 - phase)
    root.quaternion.setFromUnitVectors(forward, axis)
    root.position.addScaledVector(axis, -FORK.overlap)
    root.scale.x = length + FORK.overlap + FORK.overlap
    a = b
  }
}

const forward = new T.Vector3(1, 0, 0)

export class TowerSpells {
  private pools = new Map<string, ReturnType<typeof makePiece>[]>()
  private last = -1
  private between = 0
  drawn = new Set<Shot>()

  dispose() {
    for (const pool of this.pools.values())
      for (const piece of pool) {
        piece.root.removeFromParent()
        piece.material.dispose()
        piece.halo?.dispose()
      }
    this.pools.clear()
  }

  draw(board: Board, s: Snapshot, delta: number) {
    this.drawn.clear()
    const asset = board.models.assets.get('tower-spells')
    if (!asset) return
    this.between = s.t === this.last ? Math.min(1 / hz, this.between + delta * s.speed) : 0
    this.last = s.t
    for (const pool of this.pools.values()) for (const p of pool) p.root.visible = false

    const pose = (name: string, at: T.Vector3, phase: number, opacity: number) => {
      let pool = this.pools.get(name)
      if (!pool) this.pools.set(name, (pool = []))
      let p = pool.find((piece) => !piece.root.visible)
      if (!p) {
        p = makePiece(asset, name)
        pool.push(p)
        board.scene.add(p.root)
      }
      p.root.visible = true
      p.root.position.copy(at)
      p.material.opacity = opacity
      if (p.halo) p.halo.opacity = opacity * FORK.haloOpacity
      p.action.reset()
      p.mixer.setTime(phase * p.action.getClip().duration)
      return p.root
    }

    for (const shot of s.shots) {
      if (shot.hunt || shot.spell) continue
      const tower = firingTower(shot.a, s.units)
      if (!tower) continue
      const socket = board.models.actorRoot(tower.id)?.getObjectByName('SpinSocket')
      if (!socket) continue
      const element = elements[Math.floor((tower.level - 1) / LEVELS_PER_MODEL.Tower)]
      if (!element) continue
      this.drawn.add(shot)
      const age = Math.max(0, s.t + this.between - shot.t)
      const travel = distance(shot.a, shot.b) / (shot.speed ?? shotSpeed)
      const start = socket.getWorldPosition(new T.Vector3())
      const end = new T.Vector3(shot.b.x, board.ground.at(shot.b.x, shot.b.y) + FX.hitHeight, shot.b.y)
      const cast = age / FX.cast
      if (cast < 1) pose(element + 'Cast', start, cast, 1 - cast * cast)
      if (age < travel) {
        const f = age / travel
        if (element === 'Fork') {
          lightning(start, end, shot, tower.id, age, travel, pose)
          continue
        }
        const root = pose(element + 'Flight', start.clone().lerp(end, f), f, 1)
        const axis = end.clone().sub(start)
        // Yaw before pitching so a westbound crescent stays broadside.
        root.rotation.set(0, -Math.atan2(axis.z, axis.x), Math.atan2(axis.y, Math.hypot(axis.x, axis.z)), 'YXZ')
      } else {
        const hit = (age - travel) / FX.impact
        if (hit < 1) pose(element + 'Hit', end, hit, 1 - hit * hit)
      }
    }
  }
}

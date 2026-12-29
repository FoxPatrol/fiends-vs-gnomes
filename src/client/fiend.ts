import * as T from 'three'
import { GLTFLoader, type GLTF } from 'three/addons/loaders/GLTFLoader.js'
import { fiendSpeed, type Item } from '../shared/balance.ts'
import type { Entity, Point, Snapshot } from '../shared/model.ts'
import { FIEND_FALL, FIEND_GEAR, FIEND_SCALE, FIEND_STRIDE, STRIKE_RATE } from './consts.ts'
import { equip, wear } from './gear.ts'
import { turn, turnEase } from './turn.ts'

export class Fiend {
  readonly model: T.Group
  private mixer: T.AnimationMixer
  private idle: T.AnimationAction
  private walk: T.AnimationAction
  private hit: T.AnimationAction
  private hitRight: T.AnimationAction
  private cast: T.AnimationAction
  // The strike of the last swing, and how many swings have passed while the hands alternate.
  private strike: T.AnimationAction
  private swings = 0
  private castAt = -1
  private items: Item[] = []
  private current?: T.AnimationAction
  private dying = false
  private mouth = new T.Mesh(
    new T.SphereGeometry(1, FIEND_FALL.mouth.segments),
    new T.MeshBasicMaterial({ color: FIEND_FALL.mouth.color }),
  )
  private lastHit = -1
  private lastTime = -1
  private movingUntil = -1
  private materials = new Map<T.Mesh, { source: T.Material; faded: T.Material }>()

  constructor(asset: GLTF) {
    this.model = asset.scene
    this.model.visible = false
    this.model.scale.setScalar(FIEND_SCALE)
    this.mixer = new T.AnimationMixer(this.model)
    const clip = (name: string) => {
      const animation = T.AnimationClip.findByName(asset.animations, name)
      if (!animation) throw new Error('Missing Fiend animation ' + name)
      return this.mixer.clipAction(animation)
    }
    this.idle = clip('Idle')
    this.walk = clip('Walk')
    this.hit = clip('Hit').setLoop(T.LoopOnce, 1)
    this.hit.clampWhenFinished = true
    this.hit.timeScale = STRIKE_RATE
    this.hitRight = clip('HitRight').setLoop(T.LoopOnce, 1)
    this.hitRight.clampWhenFinished = true
    this.hitRight.timeScale = STRIKE_RATE
    this.cast = clip('Cast').setLoop(T.LoopOnce, 1)
    this.cast.clampWhenFinished = true
    this.strike = this.hit
    equip(this.model, [])
    // The exported jaw is rigid. Open the dark space between the fangs as the chin lifts.
    this.mouth.visible = false
    this.mouth.position.set(0, FIEND_FALL.mouth.forward, FIEND_FALL.mouth.down)
    this.model.getObjectByName('Head')!.add(this.mouth)
    // Include the full strike arc in the bounds of this single skinned mesh.
    this.model.traverse((node) => {
      if (node instanceof T.SkinnedMesh) node.frustumCulled = false
      if (node instanceof T.Mesh) {
        const source = node.material as T.Material
        if (!this.materials.has(node)) {
          const faded = source.clone()
          faded.transparent = true
          faded.depthWrite = false
          this.materials.set(node, { source, faded })
        }
      }
    })
  }

  // Undefined items mean the viewer can't see his gear, so he keeps what he last wore.
  update(s: Snapshot, pos: Point, height: number, dt: number, entity?: Entity, items?: Item[]) {
    const model = this.model
    const reset = this.dying || !model.visible || s.t < this.lastTime
    const dx = pos.x - model.position.x,
      dz = pos.y - model.position.z
    if (reset) {
      this.dying = false
      this.mouth.visible = false
      model.rotation.set(0, 0, 0)
      this.mixer.stopAllAction()
      this.current = undefined
      this.lastHit = this.movingUntil = -1
      this.swings = 0
      this.castAt = -1
      this.strike = this.hit
      model.rotation.y = model.userData.yaw = 0
    }
    if (items) {
      this.items = items
      equip(model, items)
    }
    model.position.set(pos.x, height, pos.y)
    model.visible = true
    const stealth = !!entity && (entity.hidden > s.t || (entity.stealthUntil ?? 0) > s.t)
    model.traverse((node) => {
      if (!(node instanceof T.Mesh)) return
      const mats = this.materials.get(node)
      if (!mats) return
      node.material = stealth ? mats.faded : mats.source
      if (stealth) mats.faded.opacity = 0.34 + 0.08 * Math.sin(s.t * 8)
    })
    model.rotation.z = entity?.stun && entity.stun > s.t ? Math.sin(s.t * 25) * 0.07 : 0
    this.lastTime = s.t
    const swing = s.shots.findLast((shot) => shot.fiend && shot.t > this.lastHit)
    if (swing) {
      this.lastHit = swing.t
      // One Claw is worn on the right hand only, so every swing uses that hand.
      const claws = this.items.filter((item) => item.name === 'Claw').length
      this.strike = claws === 1 || this.swings++ % 2 ? this.hitRight : this.hit
      this.strike.reset()
    }
    const striking = swing || (this.current === this.strike && this.strike.isRunning())
    const moving = !reset && Math.hypot(dx, dz) > 0.006 && !!s.speed
    if (moving) this.movingUntil = s.t + 0.14
    let turnTo: Point | undefined
    if (swing) turnTo = { x: swing.b.x - swing.a.x, y: swing.b.y - swing.a.y }
    if (moving) turnTo = { x: dx, y: dz }
    turn(model, entity?.facing ?? turnTo, reset ? 1 : turnEase(dt * s.speed))
    const cast = entity?.cast && entity.cast.end > s.t ? entity.cast : undefined
    if (cast && cast.key !== 'Recall') {
      // A second cast right after the first has no other clip in between to restart it.
      if (cast.start !== this.castAt) this.cast.reset()
      this.castAt = cast.start
      // The cast clip plays out over the whole cast.
      this.cast.setEffectiveTimeScale(this.cast.getClip().duration / (cast.end - cast.start))
    }
    this.walk.setEffectiveTimeScale((entity?.moveSpeed ?? fiendSpeed.base) / FIEND_STRIDE)
    const action =
      cast?.key === 'Recall'
        ? this.idle
        : striking
          ? this.strike
          : cast
            ? this.cast
            : s.t < this.movingUntil
              ? this.walk
              : this.idle
    if (action !== this.current) {
      this.current?.fadeOut(0.07)
      action
        .reset()
        .fadeIn(reset ? 0.001 : 0.07)
        .play()
      this.current = action
    }
    this.mixer.update(dt * s.speed)
  }

  die(age: number, x: number, ground: number, z: number) {
    if (!this.dying) {
      this.dying = true
      this.mixer.stopAllAction()
      for (const [mesh, { source }] of this.materials) mesh.material = source
      this.model.visible = true
    }
    const opening = fallFiend(this.model, age, x, ground, z)
    const { width, depth, height } = FIEND_FALL.mouth
    this.mouth.visible = opening > 0
    this.mouth.scale.set(width * opening, depth, height * opening)
  }

  dispose() {
    this.mixer.stopAllAction()
    this.mixer.uncacheRoot(this.model)
    this.model.removeFromParent()
    this.model.traverse((node) => {
      if (node instanceof T.SkinnedMesh) node.skeleton.dispose()
      if (node instanceof T.Mesh) {
        node.geometry.dispose()
      }
    })
    for (const { source, faded } of this.materials.values()) {
      source.dispose()
      faded.dispose()
    }
  }
}

export async function loadFiend() {
  const urls = import.meta.glob<string>('./models/fiend*.glb', { query: '?url', import: 'default', eager: true })
  const get = (file: string) => new GLTFLoader().loadAsync(urls['./models/' + file + '.glb'])
  const [body, ...gear] = await Promise.all(['fiend', ...FIEND_GEAR.map((part) => 'fiend-' + part)].map(get))
  // Gear goes on before the Fiend's fade materials are copied, so stealth fades every piece.
  for (const part of gear) wear(body.scene, part.scene)
  return new Fiend(body)
}

// Bones use Blender axes (Z up, -Y forward). Pitch the whole rig about its feet in world space.
export function fallFiend(root: T.Object3D, age: number, x: number, ground: number, z: number) {
  const f = FIEND_FALL
  const rise = T.MathUtils.smoothstep(age, 0, f.rise)
  const release = T.MathUtils.smoothstep(age, f.hold, f.impact)
  const cry = rise * (1 - release)
  const drop = T.MathUtils.clamp((age - f.hold) / (f.impact - f.hold), 0, 1)
  const settle = T.MathUtils.clamp((age - f.impact) / (f.duration - f.impact), 0, 1)
  const bounce = Math.sin(Math.PI * settle) * (1 - settle)
  const pitch = f.pitch * drop ** f.acceleration - f.rebound * bounce
  const yaw = root.rotation.y
  const scale = root.scale.x
  const slide = f.slide * release * scale
  root.rotation.set(pitch, yaw, 0, 'YXZ')
  root.position.set(
    x + Math.sin(yaw) * slide,
    ground + scale * (f.belly * Math.sin(pitch) + f.lift * bounce),
    z + Math.cos(yaw) * slide,
  )
  const bone = (name: string) => root.getObjectByName(name)!.rotation
  bone('Spine').set(f.hunch * (1 - rise) - f.arch * cry - f.neckLift * release, 0, 0)
  bone('Head').set(-f.tuck * (1 - rise) - cry * (f.cry + f.tremor * Math.sin(age * f.rate)), 0, f.cheek * release)
  bone('Tail1').set(f.tail * release, 0, 0)
  bone('Tail2').set(-f.tail * release, 0, 0)
  for (const side of ['L', 'R']) {
    const sign = side === 'L' ? 1 : -1
    bone('Shoulder' + side).set(-f.arch * (1 - rise), -sign * (f.open * cry + f.reach * release), 0)
    bone('Elbow' + side).set(-f.elbow * (1 - release), 0, 0)
    bone('Grip' + side).set(0, 0, 0)
    bone('Thigh' + side).set(f.thigh * release, -sign * f.spread * release, 0)
    bone('Shin' + side).set(f.shin * release, 0, 0)
    bone('Boot' + side).set(f.ankle * release, 0, 0)
  }
  return cry
}

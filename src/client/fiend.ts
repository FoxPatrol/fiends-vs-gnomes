import * as T from 'three'
import { GLTFLoader, type GLTF } from 'three/addons/loaders/GLTFLoader.js'
import type { Entity, Point, Snapshot } from '../shared/model.ts'

export class Fiend {
  readonly model: T.Group
  private mixer: T.AnimationMixer
  private idle: T.AnimationAction
  private walk: T.AnimationAction
  private hit: T.AnimationAction
  private current?: T.AnimationAction
  private lastHit = -1
  private lastTime = -1
  private movingUntil = -1
  private materials = new Map<T.Mesh, { source: T.Material; faded: T.Material }>()

  constructor(asset: GLTF) {
    this.model = asset.scene
    this.model.visible = false
    this.model.scale.setScalar(0.9)
    this.mixer = new T.AnimationMixer(this.model)
    const clip = (name: string) => {
      const animation = T.AnimationClip.findByName(asset.animations, name)
      if (!animation) throw new Error('Missing Fiend animation ' + name)
      return this.mixer.clipAction(animation)
    }
    this.idle = clip('Idle')
    this.walk = clip('Walk').setEffectiveTimeScale(1.7)
    this.hit = clip('Hit').setLoop(T.LoopOnce, 1)
    this.hit.clampWhenFinished = true
    this.hit.timeScale = 1.55
    // Include the full hammer arc in the bounds of this single skinned mesh.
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

  update(s: Snapshot, pos: Point, height: number, dt: number, entity?: Entity) {
    const model = this.model
    const reset = !model.visible || s.t < this.lastTime
    const dx = pos.x - model.position.x,
      dz = pos.y - model.position.z
    if (reset) {
      this.mixer.stopAllAction()
      this.current = undefined
      this.lastHit = this.movingUntil = -1
      model.rotation.y = 0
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
    if (entity?.cast && entity.cast.end > s.t) {
      const progress = (s.t - entity.cast.start) / Math.max(0.01, entity.cast.end - entity.cast.start)
      model.scale.setScalar(0.9 + Math.sin(progress * Math.PI * 4) * 0.025)
    } else model.scale.setScalar(0.9)
    this.lastTime = s.t
    const swing = s.shots.findLast((shot) => shot.fiend && shot.t > this.lastHit)
    if (swing) {
      this.lastHit = swing.t
      model.rotation.y = Math.atan2(swing.b.x - swing.a.x, swing.b.y - swing.a.y)
      this.hit.reset()
    }
    const striking = swing || (this.current === this.hit && this.hit.isRunning())
    const moving = !reset && Math.hypot(dx, dz) > 0.006 && !!s.speed
    if (moving) this.movingUntil = s.t + 0.14
    if (entity?.facing) model.rotation.y = Math.atan2(entity.facing.x, entity.facing.y)
    else if (moving) {
      model.rotation.y = Math.atan2(dx, dz)
    }
    const action = striking ? this.hit : s.t < this.movingUntil ? this.walk : this.idle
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
  // Vite needs this literal path, so the file keeps its old name until the art is done.
  const url = new URL('./models/ravager.glb', import.meta.url)
  return new Fiend(await new GLTFLoader().loadAsync(url.href))
}

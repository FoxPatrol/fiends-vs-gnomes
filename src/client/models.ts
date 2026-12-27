// Puts the Blender exports on the board. The Fiend has its own player in fiend.ts.
import * as T from 'three'
import { GLTFLoader, type GLTF } from 'three/addons/loaders/GLTFLoader.js'
import { clone } from 'three/addons/utils/SkeletonUtils.js'
import { buildings, type Item } from '../shared/balance.ts'
import { mid, distance, type Entity, type Point, type Snapshot, type World } from '../shared/model.ts'
import { HOUND_MODELS, LEVELS_PER_FORM, MODEL_FILES } from './consts.ts'

export type Place = { x: number; y: number; z: number; turn: number }
type Actor = {
  name: string
  root: T.Object3D
  mixer: T.AnimationMixer
  clips: Map<string, T.AnimationAction>
  current?: T.AnimationAction
  rest: Map<T.Object3D, number>
  top: number
  lastShot: number
  movingUntil: number
  lastLevel: number
  levelAt?: number
}

const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(v, max))
const shaftSize: Record<number, [number, number]> = { 1: [1, 1], 2: [2, 1.6], 4: [4, 2.5] }

export class Models {
  assets = new Map<string, GLTF>()
  private actors = new Map<number, Actor>()
  private tints = new Map<string, T.Material>()
  private fades = new Map<string, T.Material>()
  private scenery: T.InstancedMesh[] = []
  private drops: T.Object3D[] = []
  private lastTime = -1
  private disposed = false
  private scene: T.Scene

  constructor(scene: T.Scene) {
    this.scene = scene
  }

  load(name: string, ready?: () => void) {
    const urls = import.meta.glob<string>('./models/*.glb', { query: '?url', import: 'default', eager: true })
    const get = (file: string) => new GLTFLoader().loadAsync(urls['./models/' + file + '.glb'])
    Promise.all([get(MODEL_FILES[name] ?? name), HOUND_MODELS.includes(name) ? get(name + '-claws') : undefined])
      .then(([asset, gear]) => {
        if (gear) wear(asset.scene, gear.scene)
        if (this.disposed) return release(asset.scene)
        this.assets.set(name, asset)
        ready?.()
      })
      .catch((error) => console.warn('Using fallback ' + name, error))
  }

  // Static map pieces: one instanced draw per mesh, however many cells use it.
  place(name: string, places: Place[]) {
    const source = this.assets.get(name)!.scene
    source.updateMatrixWorld(true)
    const at = new T.Object3D(),
      matrix = new T.Matrix4()
    source.traverse((node) => {
      if (!(node instanceof T.Mesh)) return
      const mesh = new T.InstancedMesh(node.geometry, node.material, places.length)
      places.forEach((p, i) => {
        at.position.set(p.x, p.z, p.y)
        at.rotation.y = p.turn
        at.updateMatrix()
        mesh.setMatrixAt(i, matrix.multiplyMatrices(at.matrix, node.matrixWorld))
      })
      mesh.frustumCulled = false
      this.scenery.push(mesh)
      this.scene.add(mesh)
    })
  }

  // False while the asset is missing, so the caller draws its placeholder.
  update(a: Entity, s: Snapshot, pos: Point, height: number, dt: number, w: World, jumping: boolean) {
    const name = a.kind === 'Hound' ? HOUND_MODELS[a.look ?? 0] : a.kind.toLowerCase(),
      asset = this.assets.get(name)
    if (!asset) return false
    let actor = this.actors.get(a.id)
    if (actor && actor.name !== name) actor = this.remove(a.id)
    const fresh = !actor
    if (!actor) this.actors.set(a.id, (actor = this.spawn(name, asset, s, a.level)))
    const { root, mixer } = actor
    const dx = pos.x - root.position.x,
      dz = pos.y - root.position.z
    const moving = !fresh && s.speed > 0 && Math.hypot(dx, dz) > 0.006
    if (moving) actor.movingUntil = s.t + 0.14
    const walking = s.t < actor.movingUntil
    root.position.set(pos.x, height, pos.y)
    root.visible = true
    const [wide, tall] = a.kind === 'Shaft' ? shaftSize[a.size] : [1, 1]
    root.scale.set(wide, tall, wide)
    if (a.finish > s.t) root.scale.y *= 1 + Math.sin(s.t * 19) * 0.025
    this.paint(actor, a, s)
    if (a.kind === 'Hound') this.equip(actor, a.items ?? [])
    const stealth = a.hidden > s.t || (a.stealthUntil ?? 0) > s.t
    if (stealth) this.fade(actor, 0.34 + 0.08 * Math.sin(s.t * 8))
    if (actor.lastLevel !== a.level) {
      actor.lastLevel = a.level
      actor.levelAt = s.t
    }
    const levelPulse = Math.max(0, 1 - (s.t - (actor.levelAt ?? -10)) / 0.42)
    if (levelPulse) root.scale.multiplyScalar(1 + Math.sin((s.t - actor.levelAt!) * 24) * 0.07 * levelPulse)
    root.rotation.z = a.stun > s.t ? Math.sin(s.t * 25) * 0.065 : 0

    // Construction squashes the upper part and leaves the base at full height.
    const built = a.ready > s.t ? 0.38 : 1
    for (const part of ['Upper', 'Granary_Upper', 'WallBody', 'Frame']) {
      const node = root.getObjectByName(part)
      if (node) node.scale.y = built
    }

    const shot = s.shots.findLast(
      (v) => !v.fiend && v.t > actor.lastShot && distance(v.a, mid(a)) < 0.05,
    )
    if (shot) actor.lastShot = shot.t
    let turnTo: Point | undefined
    if (moving) turnTo = { x: dx, y: dz }
    if (shot) turnTo = { x: shot.b.x - shot.a.x, y: shot.b.y - shot.a.y }

    if (name === 'tower') {
      root.getObjectByName('SpinSocket')!.rotation.y = s.t
      const fire = actor.clips.get('Fire')!
      // Level 13 fires every 0.2 s, faster than the authored recoil.
      if (shot) fire.reset().setEffectiveTimeScale(a.level >= 13 ? 2.1 : 1).play()
    } else if (name === 'lantern') {
      root.getObjectByName('Lens')!.rotation.y = s.t
    } else if (name === 'barrier') {
      const age = 6 - (a.ward - s.t)
      for (const [part, delay] of [['Center', 0], ['Inner', 0], ['Outer', 2 / 24]] as const)
        root.getObjectByName(part)!.scale.y = clamp(Math.min(age - delay, a.ward - s.t) * 4, 0.05, 1)
    } else if (name === 'shaft') {
      this.hoist(actor, a.ready > s.t ? 0 : s.t)
    } else if (buildings[a.kind]) {
      // Other buildings stay still.
    } else {
      if (a.facing) root.rotation.y = Math.atan2(a.facing.x, a.facing.y)
      else if (turnTo) root.rotation.y = Math.atan2(turnTo.x, turnTo.y)
      let clip = a.repairing && actor.clips.has('Build') ? 'Build' : walking ? (actor.clips.has('Walk') ? 'Walk' : 'Glide') : 'Idle'
      if (a.cast && a.cast.end > s.t) {
        const castClip = [...actor.clips.keys()].find((key) => /cast|spell|channel/i.test(key))
        if (castClip) clip = castClip
      }
      let rate = clip === 'Walk' ? 1.7 : 1
      if (name === 'mole' && !walking) {
        const seam = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]].find(([i, j]) =>
          '*$'.includes(w.rows[a.y + j]?.[a.x + i] ?? '!'),
        )
        if (seam) {
          clip = 'Mine'
          root.rotation.y = Math.atan2(seam[0], seam[1])
        }
      }
      if (name === 'cart') {
        // One Roll loop is one turn of a wheel with radius 0.21.
        clip = jumping ? 'Jump' : walking ? 'Roll' : 'Idle'
        rate = clip === 'Roll' && dt ? Math.min(4, Math.hypot(dx, dz) / dt / (s.speed || 1) / 1.32) || 1 : 1
      }
      const oneShot = actor.clips.get('Fire') ?? actor.clips.get('Hit')
      if (shot && oneShot) oneShot.reset()
      const striking = oneShot && (shot || (actor.current === oneShot && oneShot.isRunning()))
      const action = striking ? oneShot : actor.clips.get(clip)
      if (action && action !== actor.current) {
        actor.current?.fadeOut(0.07)
        action.reset().fadeIn(fresh ? 0.001 : 0.07).play()
        actor.current = action
      }
      action?.setEffectiveTimeScale(striking ? 1.55 : rate)
    }
    mixer.update(dt * s.speed)
    return true
  }

  // Height of the drawn model in tiles, for health bars and picking.
  top(id: number) {
    const actor = this.actors.get(id)
    return actor ? actor.top * actor.root.scale.y : 0
  }

  // Call once per frame after the updates: drops units that left the view and places loot.
  finish(s: Snapshot, seen: Set<number>, heightAt: (x: number, y: number) => number) {
    for (const id of this.actors.keys()) if (!seen.has(id)) this.remove(id)
    for (const drop of this.drops) drop.removeFromParent()
    this.drops = s.drops.flatMap((d) => {
      const asset = this.assets.get(d.cache ? 'hunter-cache' : 'gold-pickup')
      if (!asset) return []
      const model = asset.scene.clone()
      const p = mid({ ...d, size: 1 })
      model.position.set(p.x, heightAt(p.x, p.y), p.y)
      this.scene.add(model)
      return [model]
    })
    if (s.t < this.lastTime) for (const id of this.actors.keys()) this.remove(id)
    this.lastTime = s.t
  }

  dispose() {
    this.disposed = true
    for (const id of this.actors.keys()) this.remove(id)
    for (const drop of this.drops) drop.removeFromParent()
    for (const mesh of this.scenery) mesh.removeFromParent().dispose()
    for (const asset of this.assets.values()) release(asset.scene)
    for (const material of this.tints.values()) material.dispose()
    for (const material of this.fades.values()) material.dispose()
  }

  // shortcut: every unit is its own draw calls, instance the static buildings if big bases drop frames.
  private spawn(name: string, asset: GLTF, s: Snapshot, level: number): Actor {
    const root = clone(asset.scene)
    const mixer = new T.AnimationMixer(root)
    const clips = new Map(asset.animations.map((c) => [c.name, mixer.clipAction(c)]))
    if (name === 'gnome' && !clips.has('Cast')) {
      // Raise the staff and the free hand into a distinct casting pose through the wind-up.
      const times = [0, 0.25, 0.8, 1]
      const poses: Record<string, number[]> = {
        ShoulderR: [0, -0.75, -1.05, 0.2],
        ElbowR: [0, -0.45, -0.55, -0.2],
        ShoulderL: [0, -0.35, -0.7, 0.15],
        ElbowL: [0, -0.5, -0.55, -0.1],
        Spine: [0, 0.08, 0.12, -0.15],
        Head: [0, -0.1, -0.15, 0.05],
      }
      const tracks = Object.entries(poses).map(([joint, angles]) => new T.QuaternionKeyframeTrack(
        joint + '.quaternion', times, angles.flatMap((angle) => new T.Quaternion().setFromEuler(new T.Euler(angle, 0, 0)).toArray()),
      ))
      const casting = mixer.clipAction(new T.AnimationClip('Cast', 1, tracks))
      casting.setLoop(T.LoopOnce, 1).clampWhenFinished = true
      clips.set('Cast', casting)
    }
    for (const once of ['Fire', 'Hit', 'Jump']) {
      const action = clips.get(once)
      if (!action) continue
      action.setLoop(T.LoopOnce, 1)
      action.clampWhenFinished = once === 'Jump'
    }
    const rest = new Map<T.Object3D, number>()
    root.traverse((node) => {
      // Animated limbs can leave the rest pose bounds.
      if (node instanceof T.SkinnedMesh) node.frustumCulled = false
      if (node instanceof T.Mesh) node.userData.base = node.material
      rest.set(node, node.position.y)
    })
    const top = new T.Box3().setFromObject(asset.scene).max.y
    this.scene.add(root)
    // Old shots from before this unit was seen must not replay.
    return { name, root, mixer, clips, rest, top, lastShot: s.t - 0.1, movingUntil: -1, lastLevel: level }
  }

  private paint(actor: Actor, a: Entity, s: Snapshot) {
    const mine = a.owner === s.me
    const unit = a.kind === 'Gnome'
    const team = a.ghost ? '#899399' : mine ? (unit ? '#4bddab' : '#116c67') : unit ? '#90aaff' : '#4657a3'
    const levels = buildings[a.kind]?.length ?? 3
    const rank = Math.min(2, Math.floor(((a.level - 1) * 3) / levels))
    const slots: Record<string, string> = {
      Team: a.stun > s.t
        ? (Math.sin(s.t * 21) > 0 ? '#fff1aa' : '#ff766b')
        : a.cast && a.cast.end > s.t
          ? (Math.sin(s.t * 12) > 0 ? '#d7c2ff' : '#7b65bb')
          : (a.hex ?? 0) > s.t
            ? (Math.sin(s.t * 16) > 0 ? '#d39cff' : '#7148a8')
            : team,
      Passenger: a.passengers?.length ? '#ffcf6a' : '#b48955',
      Tier: (a.surge > s.t || a.ward > s.t) ? (Math.sin(s.t * 9) > 0 ? '#fff1aa' : '#5ef2f2') : (a.kind === 'Cart' ? ['#b48852', '#a6bbc5', '#ffcf6a'][a.level - 1] : ['#b8c5c6', '#dbb58a', '#e6a649'][rank]),
    }
    actor.root.traverse((node) => {
      if (!(node instanceof T.Mesh)) return
      const base = node.userData.base as T.MeshStandardMaterial
      const color = slots[base.name] ?? (a.ghost ? '#abb9bd' : '')
      if (!color) return void (node.material = base)
      const key = base.uuid + color
      let tint = this.tints.get(key)
      if (!tint) {
        const copy = base.clone()
        copy.color.set(color)
        this.tints.set(key, (tint = copy))
      }
      node.material = tint
    })
  }

  private fade(actor: Actor, opacity: number) {
    actor.root.traverse((node) => {
      if (!(node instanceof T.Mesh)) return
      const current = node.material as T.Material
      const key = current.uuid + ':' + opacity.toFixed(2)
      let faded = this.fades.get(key)
      if (!faded) {
        faded = current.clone()
        faded.transparent = true
        faded.depthWrite = false
        faded.opacity = opacity
        this.fades.set(key, faded)
      }
      node.material = faded
    })
  }

  // Bucket up over 28 frames, hold to 36, down by 64, rest to 72, at 24 fps.
  private hoist(actor: Actor, t: number) {
    const frame = (t * 24) % 72
    const lift = 0.22 * (frame < 36 ? Math.min(1, frame / 28) : clamp((64 - frame) / 28, 0, 1))
    const bucket = actor.root.getObjectByName('Bucket')!
    bucket.position.y = actor.rest.get(bucket)! + lift
    actor.root.getObjectByName('Rope')!.scale.y = 1 - lift / 0.446
    actor.root.getObjectByName('Spool')!.rotation.x = -lift / 0.095
  }

  // One Claw shows on the right hand, two or more on both, the best first. Only the best Bracers count.
  private equip(actor: Actor, items: Item[]) {
    const form = (name: string, nth = 0) => {
      const levels = items.filter((i) => i.name === name).map((i) => i.level).sort((a, b) => b - a)
      return levels[nth] ? Math.ceil(levels[nth] / LEVELS_PER_FORM) : 0
    }
    const worn = new Set([
      'Claw' + form('Claw') + 'R',
      'Claw' + form('Claw', 1) + 'L',
      'Bracer' + form('Bracers') + 'R',
      'Bracer' + form('Bracers') + 'L',
    ])
    actor.root.traverse((node) => {
      if (/^(Claw|Bracer)\d[LR]$/.test(node.name)) node.visible = worn.has(node.name)
    })
  }

  private remove(id: number) {
    const actor = this.actors.get(id)
    if (actor) {
      actor.mixer.stopAllAction()
      actor.mixer.uncacheRoot(actor.root)
      actor.root.removeFromParent()
      actor.root.traverse((node) => {
        if (node instanceof T.SkinnedMesh) node.skeleton.dispose()
      })
    }
    this.actors.delete(id)
    return undefined
  }
}

// Hangs the Hound's Claw and Bracers on his hands and forearms. Both models are in the rest pose here,
// and `attach` keeps each part's place although the bones are turned.
export function wear(body: T.Object3D, gear: T.Object3D) {
  body.updateWorldMatrix(true, true)
  gear.updateWorldMatrix(true, true)
  for (const part of [...gear.children]) {
    const bone = body.getObjectByName((part.name.startsWith('Claw') ? 'Grip' : 'Elbow') + part.name.slice(-1))!
    bone.attach(part)
    part.visible = false
  }
}

function release(root: T.Object3D) {
  root.traverse((node) => {
    if (!(node instanceof T.Mesh)) return
    node.geometry.dispose()
    for (const material of [node.material].flat()) material.dispose()
  })
}

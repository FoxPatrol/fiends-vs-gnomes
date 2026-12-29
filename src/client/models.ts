// Puts the Blender exports on the board. The Fiend has its own player in fiend.ts.
import * as T from 'three'
import { GLTFLoader, type GLTF } from 'three/addons/loaders/GLTFLoader.js'
import { clone } from 'three/addons/utils/SkeletonUtils.js'
import { carts, isBuilding, swords, tiersOf } from '../shared/balance.ts'
import { mid, distance, type Entity, type Point, type Snapshot, type World } from '../shared/model.ts'
import {
  GNOME_COLORS,
  GNOME_FALL,
  HOUND_MODELS,
  LEVELS_PER_FORM,
  LEVELS_PER_MODEL,
  MODEL_FILES,
  RECOIL_LIFTS,
  RECOIL_TIMES,
  SCENERY_ORDER,
  SHAFT_LIFT,
  STRIKE_RATE,
} from './consts.ts'
import { equip, wear } from './gear.ts'
import { turn, turnEase } from './turn.ts'

export type Place = { x: number; y: number; z: number; turn: number; scaleY?: number }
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
  firedAt?: number
  castAt?: number
}

const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(v, max))
const shaftSize: Record<number, [number, number]> = { 1: [1, 1], 2: [2, 1.6], 4: [1, 1] }
const RECOIL = new T.LinearInterpolant(new Float64Array(RECOIL_TIMES), new Float64Array(RECOIL_LIFTS), 1)

// The model file for a unit. A form is a run of levels that share one file.
export function modelName(a: Pick<Entity, 'kind' | 'level' | 'look'>) {
  if (a.kind === 'Hound') return HOUND_MODELS[a.look ?? 0]
  if (a.kind === 'Builder') return 'armadillo'
  const per = LEVELS_PER_MODEL[a.kind]
  return per ? a.kind.toLowerCase() + '-' + Math.ceil(a.level / per) : a.kind.toLowerCase()
}

// Every model name the board loads, so a new level can't be missing its file.
export const UNIT_MODELS = [
  ...HOUND_MODELS,
  'gnome',
  'spirit',
  'mole',
  'armadillo',
  'lantern',
  'burrow',
  'library',
  'hall',
  'granary',
  ...Object.entries(LEVELS_PER_MODEL).flatMap(([kind, per]) => {
    const levels = kind === 'Sellsword' ? swords.length : kind === 'Cart' ? carts.length : tiersOf(kind)!.length
    return Array.from({ length: Math.ceil(levels / per) }, (_, i) => kind.toLowerCase() + '-' + (i + 1))
  }),
]

export class Models {
  assets = new Map<string, GLTF>()
  private bodies = new Map<number, { actor: Actor; age: number }>()
  private actors = new Map<number, Actor>()
  private tints = new Map<string, T.Material>()
  private fades = new Map<string, T.Material>()
  private idles: T.AnimationMixer[] = []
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
    const gear = name === 'mole' ? 'mole-helmets' : HOUND_MODELS.includes(name) ? name + '-claws' : undefined
    return Promise.all([get(MODEL_FILES[name] ?? name), gear ? get(gear) : undefined])
      .then(([asset, worn]) => {
        if (worn) wear(asset.scene, worn.scene)
        if (this.disposed) return release(asset.scene)
        this.assets.set(name, asset)
        ready?.()
      })
      .catch((error) => console.warn('Using fallback ' + name, error))
  }

  // Sample the game clock so a late load, pause or rematch keeps the same pose.
  animateScenery(time: number) {
    for (const mixer of this.idles) mixer.setTime(time)
  }

  // Static map pieces share instances. Keep the node hierarchy for animated props.
  place(land: T.Scene, name: string, places: Place[], shadow = true) {
    const { scene: source, animations } = this.assets.get(name)!
    const idle = animations.find((clip) => clip.name === 'Idle')
    if (idle) {
      for (const p of places) {
        const root = source.clone()
        root.position.set(p.x, p.z, p.y)
        root.rotation.y = p.turn
        root.traverse((node) => {
          if (node instanceof T.Mesh) {
            sceneryMaterial(node)
            node.castShadow = shadow
          }
        })
        land.add(root)
        const mixer = new T.AnimationMixer(root)
        mixer.clipAction(idle).play()
        this.idles.push(mixer)
      }
      return
    }
    source.updateMatrixWorld(true)
    const at = new T.Object3D(),
      matrix = new T.Matrix4()
    source.traverse((node) => {
      if (!(node instanceof T.Mesh)) return
      const mesh = new T.InstancedMesh(node.geometry, node.material, places.length)
      places.forEach((p, i) => {
        at.position.set(p.x, p.z, p.y)
        at.rotation.y = p.turn
        at.scale.y = p.scaleY ?? 1
        at.updateMatrix()
        mesh.setMatrixAt(i, matrix.multiplyMatrices(at.matrix, node.matrixWorld))
      })
      mesh.frustumCulled = false
      mesh.castShadow = shadow
      sceneryMaterial(mesh)
      this.scenery.push(mesh)
      land.add(mesh)
    })
  }

  // False while the asset is missing, so the caller draws its placeholder.
  update(a: Entity, s: Snapshot, pos: Point, height: number, dt: number, w: World, jumping: boolean) {
    const name = modelName(a),
      asset = this.assets.get(name)
    if (!asset) return false
    const old = this.actors.get(a.id)
    let actor = old
    if (actor && actor.name !== name) actor = this.remove(a.id)
    const fresh = !actor
    if (!actor) {
      this.actors.set(a.id, (actor = this.spawn(name, asset, s, old?.lastLevel ?? a.level)))
      // A new form keeps the way its unit faced.
      if (old) actor.root.rotation.y = old.root.rotation.y
    }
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
    if (a.kind === 'Hound') equip(root, a.items ?? [])
    const stealth = a.hidden > s.t || (a.stealthUntil ?? 0) > s.t
    if (stealth) this.fade(actor, 0.34 + 0.08 * Math.sin(s.t * 8))
    if (fresh || actor.lastLevel !== a.level) badges(root, a.level)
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

    const shot = s.shots.findLast((v) => !v.fiend && v.t > actor.lastShot && distance(v.a, mid(a)) < 0.05)
    if (shot) actor.lastShot = shot.t
    let turnTo: Point | undefined
    if (moving) turnTo = { x: dx, y: dz }
    if (shot) turnTo = { x: shot.b.x - shot.a.x, y: shot.b.y - shot.a.y }

    if (a.kind === 'Tower') {
      const socket = root.getObjectByName('SpinSocket')!
      socket.rotation.y = s.t
      if (shot) actor.firedAt = shot.t
      // Level 13 fires every 0.2 s, faster than the authored recoil.
      const since = actor.firedAt === undefined ? 0 : (s.t - actor.firedAt) * (a.level >= 13 ? 2.1 : 1)
      socket.position.y = actor.rest.get(socket)! + RECOIL.evaluate(since)[0]
    } else if (name === 'lantern') {
      root.getObjectByName('Lens')!.rotation.y = s.t
    } else if (a.kind === 'Shaft') {
      this.hoist(actor, a.ready > s.t ? 0 : s.t, a.size === 4 ? SHAFT_LIFT : 1)
    } else if (isBuilding(a.kind)) {
      // Other buildings stay still.
    } else {
      if (a.facing) turnTo = a.facing
      if (a.cast?.key === 'Snare' && a.cast.x !== undefined && a.cast.y !== undefined)
        turnTo = { x: a.cast.x - pos.x, y: a.cast.y - pos.y }
      let clip =
        a.repairing && actor.clips.has('Build')
          ? 'Build'
          : walking
            ? actor.clips.has('Walk')
              ? 'Walk'
              : 'Glide'
            : 'Idle'
      if (a.cast && a.cast.end > s.t) {
        const castClip = [...actor.clips.keys()].find((key) => /cast|spell|channel/i.test(key))
        if (castClip) clip = castClip
      }
      let rate = clip === 'Walk' ? 1.7 : 1
      if (clip === 'Cast' && a.cast) {
        const casting = actor.clips.get('Cast')!
        // A second cast right after the first has no other clip in between to restart it.
        if (a.cast.start !== actor.castAt) casting.reset()
        actor.castAt = a.cast.start
        // The cast clip plays out over the whole cast.
        rate = casting.getClip().duration / (a.cast.end - a.cast.start)
      }
      if (name === 'mole' && !walking) {
        const seam = [
          [1, 0],
          [-1, 0],
          [0, 1],
          [0, -1],
          [1, 1],
          [-1, -1],
          [1, -1],
          [-1, 1],
        ].find(([i, j]) => '*$'.includes(w.rows[a.y + j]?.[a.x + i] ?? '!'))
        if (seam) {
          clip = 'Mine'
          turnTo = { x: seam[0], y: seam[1] }
        }
      }
      turn(root, turnTo, old ? turnEase(dt * s.speed) : 1)
      if (a.kind === 'Cart') {
        // One Roll loop is one turn of a wheel with radius 0.21.
        clip = jumping ? 'Jump' : walking ? 'Roll' : 'Idle'
        rate = clip === 'Roll' && dt ? Math.min(4, Math.hypot(dx, dz) / dt / (s.speed || 1) / 1.32) || 1 : 1
      }
      const oneShot = actor.clips.get('Fire') ?? actor.clips.get('Hit')
      if (shot && oneShot) oneShot.reset()
      const striking = oneShot && (shot || (actor.current === oneShot && oneShot.isRunning()))
      const action =
        a.cast?.key === 'Recall' || a.cast?.key === 'Snare'
          ? actor.clips.get('Idle')
          : striking
            ? oneShot
            : actor.clips.get(clip)
      if (action && action !== actor.current) {
        actor.current?.fadeOut(0.07)
        action
          .reset()
          .fadeIn(fresh ? 0.001 : 0.07)
          .play()
        actor.current = action
      }
      action?.setEffectiveTimeScale(striking ? STRIKE_RATE : rate)
    }
    mixer.update(dt * s.speed)
    return true
  }

  actorRoot(id: number) {
    const actor = this.actors.get(id)
    return actor?.current?.getClip().name === 'Dig' ? undefined : actor?.root
  }

  // Height of the drawn model in tiles, for health bars and picking units.
  top(id: number) {
    const actor = this.actors.get(id)
    return actor && this.actorRoot(id) ? actor.top * actor.root.scale.y : 0
  }

  // Whether the ray meets the drawn model.
  hit(id: number, ray: T.Raycaster) {
    const root = this.actorRoot(id)
    return !!root && ray.intersectObject(root).length > 0
  }

  // Call once per frame after the updates: drops units that left the view and places loot.
  finish(s: Snapshot, seen: Set<number>, heightAt: (x: number, y: number) => number, afterWin = 0) {
    // A revived player reuses the seat ID, so the body needs its own skeleton.
    const asset = this.assets.get('gnome')
    for (const { actor } of this.bodies.values()) actor.root.visible = false
    if (asset)
      for (const { owner, t, x, y } of s.bodies) {
        let body = this.bodies.get(owner)
        if (!body) {
          const actor = this.spawn('gnome', asset, s, 1)
          this.tint(actor, { Team: GNOME_COLORS[owner - 1] })
          const last = this.actors.get(owner)
          if (last?.name === 'gnome') actor.root.rotation.y = last.root.rotation.y
          body = { actor, age: -1 }
          this.bodies.set(owner, body)
        }
        const root = body.actor.root
        root.visible = true
        const age = Math.min(GNOME_FALL.duration, s.t + afterWin - t)
        if (age === body.age) continue
        body.age = age
        fall(root, age, x, heightAt(x, y), y)
      }
    // Only keep an existing, visible model for a confirmed dig. No replay on entering sight.
    for (const [id, actor] of this.actors) {
      if (seen.has(id)) continue
      const dig = actor.clips.get('Dig')
      const cue = dig && s.digs.find((d) => d.id === id)
      if (!dig || !cue || s.t - cue.t >= dig.getClip().duration) {
        this.remove(id)
        continue
      }
      if (actor.current !== dig) {
        actor.mixer.stopAllAction()
        actor.current = dig.reset().play()
        dig.paused = true
      }
      dig.time = s.t - cue.t
      actor.mixer.update(0)
    }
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
    for (const { actor } of this.bodies.values()) this.releaseActor(actor)
    this.bodies.clear()
    for (const id of this.actors.keys()) this.remove(id)
    for (const drop of this.drops) drop.removeFromParent()
    for (const mixer of this.idles) {
      mixer.stopAllAction()
      const root = mixer.getRoot() as T.Object3D
      root.removeFromParent()
      mixer.uncacheRoot(root)
    }
    this.idles = []
    for (const mesh of this.scenery) mesh.removeFromParent().dispose()
    for (const asset of this.assets.values()) release(asset.scene)
    for (const material of this.tints.values()) material.dispose()
    for (const material of this.fades.values()) material.dispose()
  }

  // shortcut: every unit is its own draw calls, instance the static buildings if big bases drop frames.
  private spawn(name: string, asset: GLTF, s: Snapshot, lastLevel: number): Actor {
    const root = clone(asset.scene)
    const mixer = new T.AnimationMixer(root)
    const clips = new Map(asset.animations.map((c) => [c.name, mixer.clipAction(c)]))
    for (const once of ['Fire', 'Hit', 'Jump', 'Cast']) {
      const action = clips.get(once)
      if (!action) continue
      action.setLoop(T.LoopOnce, 1)
      action.clampWhenFinished = once === 'Jump' || once === 'Cast'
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
    return { name, root, mixer, clips, rest, top, lastShot: s.t - 0.1, movingUntil: -1, lastLevel }
  }

  private paint(actor: Actor, a: Entity, s: Snapshot) {
    const mine = a.owner === s.me
    const unit = a.kind === 'Gnome' || a.kind === 'Spirit' || a.kind === 'Builder'
    const team = unit ? GNOME_COLORS[a.owner - 1] : mine ? '#116c67' : '#4657a3'
    const levels = tiersOf(a.kind)?.length ?? 3
    const rank = Math.min(2, Math.floor(((a.level - 1) * 3) / levels))
    const slots: Record<string, string> = {
      Team:
        a.stun > s.t
          ? Math.sin(s.t * 21) > 0
            ? '#fff1aa'
            : '#ff766b'
          : a.cast && a.cast.key !== 'Snare' && a.cast.end > s.t
            ? Math.sin(s.t * 12) > 0
              ? '#d7c2ff'
              : '#7b65bb'
            : (a.hex ?? 0) > s.t
              ? Math.sin(s.t * 16) > 0
                ? '#d39cff'
                : '#7148a8'
              : team,
      Passenger: a.passengers?.length ? '#ffcf6a' : '#b48955',
      Tier:
        a.surge > s.t || a.ward > s.t
          ? Math.sin(s.t * 9) > 0
            ? '#fff1aa'
            : '#5ef2f2'
          : a.kind === 'Cart'
            ? ['#b48852', '#a6bbc5', '#ffcf6a'][a.level - 1]
            : ['#b8c5c6', '#dbb58a', '#e6a649'][rank],
    }
    this.tint(actor, slots, a.ghost)
  }

  private tint(actor: Actor, slots: Record<string, string>, ghost = false) {
    actor.root.traverse((node) => {
      if (!(node instanceof T.Mesh)) return
      const base = node.userData.base as T.MeshStandardMaterial
      const color = ghost ? (base.name === 'Team' ? '#354050' : '#556070') : (slots[base.name] ?? '')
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
  private hoist(actor: Actor, t: number, reach: number) {
    const frame = (t * 24) % 72
    const lift = 0.22 * (frame < 36 ? Math.min(1, frame / 28) : clamp((64 - frame) / 28, 0, 1))
    const bucket = actor.root.getObjectByName('Bucket')!
    bucket.position.y = actor.rest.get(bucket)! + lift * reach
    actor.root.getObjectByName('Rope')!.scale.y = 1 - lift / 0.446
    actor.root.getObjectByName('Spool')!.rotation.x = -lift / 0.095
  }

  private remove(id: number) {
    const actor = this.actors.get(id)
    if (actor) this.releaseActor(actor)
    this.actors.delete(id)
    return undefined
  }

  private releaseActor(actor: Actor) {
    actor.mixer.stopAllAction()
    actor.mixer.uncacheRoot(actor.root)
    actor.root.removeFromParent()
    actor.root.traverse((node) => {
      if (node instanceof T.SkinnedMesh) node.skeleton.dispose()
    })
  }
}

// Fall backward around the boots. The arms fly out, then settle as the shoulders land.
export function fall(root: T.Object3D, age: number, x: number, ground: number, z: number) {
  const f = GNOME_FALL
  const progress = Math.min(1, age / f.impact)
  const recoil = Math.sin(Math.PI * progress)
  const settle = (age - f.impact) / (f.duration - f.impact)
  const bounce = settle > 0 ? Math.sin(Math.PI * settle) * (1 - settle) : 0
  const pitch = f.angle * progress ** f.acceleration - bounce * f.rebound
  const yaw = root.rotation.y
  root.rotation.set(-pitch, yaw, 0, 'YXZ')
  const shift = f.slide * progress
  root.position.set(
    x + Math.sin(yaw) * shift,
    ground + f.back * Math.sin(pitch) + f.lift * bounce,
    z + Math.cos(yaw) * shift,
  )
  root.getObjectByName('Head')!.rotation.set(f.nod * (recoil + bounce), 0, f.turn * progress)
  for (const side of ['L', 'R']) {
    const sign = side === 'L' ? 1 : -1
    root.getObjectByName('Shoulder' + side)!.rotation.y = -sign * (f.spread * progress + f.flail * recoil)
    root.getObjectByName('Elbow' + side)!.rotation.x = f.elbow * progress
    root.getObjectByName('Hip' + side)!.rotation.y = -sign * f.splay * progress
  }
}

// The Rank part of a form for this level, and the Helmet for the mole's level.
function badges(root: T.Object3D, level: number) {
  root.traverse((node) => {
    const part = /^(Rank|Helmet)(\d)$/.exec(node.name)
    if (part)
      node.visible =
        part[1] === 'Helmet' ? Number(part[2]) === level : Number(part[2]) === ((level - 1) % LEVELS_PER_FORM) + 1
  })
}

function release(root: T.Object3D) {
  root.traverse((node) => {
    if (!(node instanceof T.Mesh)) return
    node.geometry.dispose()
    for (const material of [node.material].flat()) material.dispose()
  })
}

function sceneryMaterial(mesh: T.Mesh) {
  mesh.renderOrder = SCENERY_ORDER
  for (const material of [mesh.material].flat()) {
    if (material.transparent) {
      material.depthWrite = false
      continue
    }
    material.stencilWrite = true
    material.stencilRef = 1
    material.stencilZPass = T.ReplaceStencilOp
  }
}

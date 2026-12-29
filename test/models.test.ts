import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import * as T from 'three'
import { Models, UNIT_MODELS, modelName } from '../src/client/models.ts'
import { wear } from '../src/client/gear.ts'
import {
  FIEND_GEAR,
  GNOME_COLORS,
  HOUND_MODELS,
  LEVELS_PER_FORM,
  LEVELS_PER_MODEL,
  MODEL_FILES,
  SHAFT_LIFT,
} from '../src/client/consts.ts'
import { buildings, carts, gear, isBuilding, moles, spirits, swords, type ItemName } from '../src/shared/balance.ts'
import { mid, type Entity, type Kind, type Shot, type Snapshot, type World } from '../src/shared/model.ts'
import { Game } from '../src/sim/game.ts'
import { loadModel } from './glb.ts'
import { config, worlds } from './setup.ts'

const WEAR_TOLERANCE = 1e-4
const HOUND_ID = 1
const UNIT_ID = 1
const FRAME = 0.1
const SEED = 49
// Seconds after a level change, while the level pulse is still up.
const PULSE_PROBE = 0.05
// Seconds after a shot, when the tower's crystal is kicked back.
const KICK_PROBE = 0.083
// Seconds after a shot, when the crystal is back at rest.
const SETTLED = 1
// Seconds at which a shaft bucket is mid-lift.
const LIFT_AT = 1
const LIFT_TOLERANCE = 1e-9
const PLAIN_SCALE = 1

const newGame = () => new Game(worlds[0], config, SEED)
const levelCount = (kind: Kind) =>
  kind === 'Sellsword' ? swords.length : kind === 'Cart' ? carts.length : isBuilding(kind) ? buildings[kind].length : 0
// A unit of this kind and level, placed where the sample Gnome stands.
function unitAt(s: Snapshot, kind: Kind, level: number, id = UNIT_ID): Entity {
  const size = kind === 'Shaft' ? buildings.Shaft[level - 1].size : 1
  return { ...s.units[0], id, kind, level, size, ready: 0 }
}
function snap(s: Snapshot, t: number, shots: Shot[] = []): Snapshot {
  return { ...s, t, speed: 1, shots }
}
function draw(models: Models, a: Entity, s: Snapshot, w: World) {
  return models.update(a, s, { x: a.x, y: a.y }, 0, FRAME, w, false)
}
// Loads a model the way Models.load does, with the mole's helmets worn.
async function loadUnit(name: string) {
  const asset = await loadModel(name)
  if (name === 'mole') wear(asset.scene, (await loadModel('mole-helmets')).scene)
  return asset
}
async function ensure(models: Models, a: Entity) {
  const name = modelName(a)
  if (!models.assets.has(name)) models.assets.set(name, await loadUnit(name))
}
// The visible nodes whose names match, sorted.
function visibleNames(scene: T.Scene, pattern: RegExp) {
  const names: string[] = []
  scene.traverse((node) => {
    if (node.visible && pattern.test(node.name)) names.push(node.name)
  })
  return names.sort()
}

// Catches a re-export that renames a node or clip the client drives.
test('every unit and building model draws, animates and is removed again', async () => {
  const scene = new T.Scene(),
    models = new Models(scene)
  // A Hound's look picks his body, so each look gets a Hound here.
  assert.equal(HOUND_MODELS.length, spirits.maxHounds)
  const kinds: Kind[] = [
    'Gnome',
    'Spirit',
    'Sellsword',
    'Mole',
    'Cart',
    'Mint',
    'Wall',
    'Tower',
    'Lantern',
    'Market',
    'Burrow',
    'Library',
    'Hall',
    'Granary',
    'Shaft',
    'Barrier',
  ]
  const game = new Game(worlds[0], config, SEED)
  const s = game.view()
  const hounds = HOUND_MODELS.map((_, look): { kind: Kind; look: number } => ({ kind: 'Hound', look }))
  const units = [...kinds.map((kind) => ({ kind, look: undefined })), ...hounds].map(({ kind, look }, id) => {
    return { ...s.units[0], id, kind, look, size: kind === 'Shaft' ? 2 : 1, level: 1, ready: 0, ward: s.t + 6 }
  })
  for (const unit of units) {
    const name = modelName(unit)
    models.assets.set(name, await loadModel(name))
  }
  for (const t of [1, 1.1]) {
    const now = {
      ...s,
      t,
      speed: 1,
      shots: units.map((u) => ({ a: { x: u.x + u.size / 2, y: u.y + u.size / 2 }, b: { x: 0, y: 0 }, t, hunt: false })),
    }
    for (const u of units) assert.ok(models.update(u, now, { x: u.x + t, y: u.y }, 0, 0.1, game.w, false), u.kind)
    models.finish(now, new Set(units.map((u) => u.id)), () => 0)
  }
  assert.equal(scene.children.length, units.length)
  models.finish(s, new Set(), () => 0)
  assert.equal(scene.children.length, 0)
  models.dispose()
})

function teamColors(scene: T.Scene) {
  const colors: string[] = []
  scene.traverse((node) => {
    if (node instanceof T.Mesh && node.material.name === 'Team') colors.push('#' + node.material.color.getHexString())
  })
  return colors
}

test('Armadillo wears its seat color and plants its feet again after walking', async () => {
  const scene = new T.Scene()
  const models = new Models(scene)
  const game = newGame()
  const s = game.view()
  const unit = { ...unitAt(s, 'Builder', 1), owner: 2 }
  await ensure(models, unit)
  draw(models, unit, snap(s, 1), game.w)
  assert.deepEqual(teamColors(scene), [GNOME_COLORS[unit.owner - 1]])
  const foot = scene.getObjectByName('ForeL')!
  const rest = foot.position.clone()
  unit.x++
  draw(models, unit, snap(s, 1 + FRAME), game.w)
  assert.ok(foot.position.distanceTo(rest) > WEAR_TOLERANCE)
  draw(models, unit, snap(s, 1 + SETTLED), game.w)
  assert.ok(foot.position.distanceTo(rest) < WEAR_TOLERANCE)
  models.dispose()
})

test('Only a confirmed dig keeps the unselectable Armadillo until it sinks', async () => {
  const scene = new T.Scene()
  const models = new Models(scene)
  const game = newGame()
  const s = game.view()
  const unit = { ...unitAt(s, 'Builder', 1), owner: 1 }
  await ensure(models, unit)
  const duration = models.assets.get('armadillo')!.animations.find((clip) => clip.name === 'Dig')!.duration
  const digs = [{ id: unit.id, t: s.t }]
  const finish = (age: number, cues = digs) => models.finish({ ...s, t: s.t + age, digs: cues }, new Set(), () => 0)
  draw(models, unit, s, game.w)
  finish(0, [])
  assert.equal(scene.children.length, 0)
  finish(0)
  assert.equal(scene.children.length, 0)
  draw(models, unit, s, game.w)
  const root = models.actorRoot(unit.id)!
  const top = () => {
    root.updateMatrixWorld(true)
    return new T.Box3().setFromObject(root, true).max.y
  }
  const standing = top()
  finish(duration / 2)
  assert.equal(models.actorRoot(unit.id), undefined)
  assert.equal(root.parent, scene)
  const halfway = top()
  assert.ok(halfway < standing)
  finish(duration / 2)
  assert.equal(top(), halfway)
  finish(duration - FRAME / 2)
  assert.ok(top() < 0)
  finish(duration)
  assert.equal(root.parent, null)
  models.dispose()
})

test('Lantern Keeper wears the seat color, glides, raises the lantern and returns to idle', async () => {
  const scene = new T.Scene(),
    models = new Models(scene)
  const game = newGame(),
    s = game.view()
  const spirit = { ...unitAt(s, 'Spirit', 1), owner: 2 }
  await ensure(models, spirit)
  draw(models, spirit, snap(s, 1), game.w)
  assert.deepEqual(teamColors(scene), [GNOME_COLORS[spirit.owner - 1]])
  const body = scene.getObjectByName('Float')!,
    handle = scene.getObjectByName('Handle')!
  const height = (node: T.Object3D) => node.getWorldPosition(new T.Vector3()).y
  const rest = height(handle)
  const hover = height(body)
  const upright = body.quaternion.clone()
  draw(models, spirit, snap(s, 1.1), game.w)
  assert.notEqual(height(body), hover)
  spirit.x++
  draw(models, spirit, snap(s, 1.2), game.w)
  assert.ok(body.quaternion.angleTo(upright) > 0.2)
  spirit.cast = { key: 'Hex', start: 1.3, end: 2.3 }
  for (let frame = 0; frame < 10; frame++) draw(models, spirit, snap(s, 1.3 + frame * FRAME), game.w)
  assert.ok(height(handle) > rest + 0.4)
  spirit.cast = undefined
  draw(models, spirit, snap(s, 2.4), game.w)
  assert.ok(Math.abs(height(handle) - rest) < 0.05)
  models.dispose()
})

test('Quills stay above ground through every Fiend and Hound animation', async () => {
  for (const body of ['fiend', ...HOUND_MODELS]) {
    const { scene, animations } = await loadModel(body)
    wear(scene, (await loadModel(body + '-claws')).scene)
    const mixer = new T.AnimationMixer(scene)
    const parts = [1, 2, 3].flatMap((form) => ['L', 'R'].map((side) => scene.getObjectByName('Claw' + form + side)!))
    const bounds = new T.Box3()
    for (const clip of animations) {
      mixer.clipAction(clip).play()
      // Sample each 24 fps key and the interpolation halfway to the next one.
      for (let frame = 0; frame < clip.duration * 48; frame++) {
        mixer.setTime(frame / 48)
        scene.updateMatrixWorld(true)
        for (const part of parts) {
          const low = bounds.setFromObject(part, true).min.y
          assert.ok(low >= 0, `${body} ${clip.name} ${part.name} at ${frame / 48}s reaches ${low}`)
        }
      }
      mixer.stopAllAction()
    }
  }
})

test('The Hound wears the forms of his items', async () => {
  const scene = new T.Scene(),
    models = new Models(scene)
  const game = new Game(worlds[0], config, SEED)
  const s = game.view()
  const shown = () => {
    const names: string[] = []
    scene.traverse((node) => {
      if (node.visible && /^(Claw|Bracer)\d[LR]$/.test(node.name)) names.push(node.name)
    })
    return names.sort()
  }
  const cases: { id: string; items: [ItemName, number][]; worn: string[] }[] = [
    { id: 'no items', items: [], worn: [] },
    { id: 'Claw 1', items: [['Claw', 1]], worn: ['Claw1R'] },
    { id: 'Claw 6', items: [['Claw', 6]], worn: ['Claw1R'] },
    {
      id: 'Claw 7, Claw 1',
      items: [
        ['Claw', 7],
        ['Claw', 1],
      ],
      worn: ['Claw1L', 'Claw2R'],
    },
    {
      id: 'Claw 1, Claw 7',
      items: [
        ['Claw', 1],
        ['Claw', 7],
      ],
      worn: ['Claw1L', 'Claw2R'],
    },
    {
      id: 'Claw 14, Claw 13, Claw 1',
      items: [
        ['Claw', 14],
        ['Claw', 13],
        ['Claw', 1],
      ],
      worn: ['Claw3L', 'Claw3R'],
    },
    { id: 'Bracers 6', items: [['Bracers', 6]], worn: ['Bracer1L', 'Bracer1R'] },
    {
      id: 'Bracers 7, Bracers 2',
      items: [
        ['Bracers', 7],
        ['Bracers', 2],
      ],
      worn: ['Bracer2L', 'Bracer2R'],
    },
    { id: 'Pauldron 5', items: [['Pauldron', 5]], worn: [] },
  ]
  for (const [look, body] of HOUND_MODELS.entries()) {
    const bodyAsset = await loadModel(body),
      claws = await loadModel(body + '-claws')
    const before = ['Claw1R', 'Bracer1L'].map((name) => {
      const at = new T.Vector3()
      claws.scene.getObjectByName(name)!.getWorldPosition(at)
      return at
    })
    wear(bodyAsset.scene, claws.scene)
    for (const [i, [name, bone]] of [
      ['Claw1R', 'GripR'],
      ['Bracer1L', 'ElbowL'],
    ].entries()) {
      const part = bodyAsset.scene.getObjectByName(name)!,
        at = new T.Vector3()
      part.getWorldPosition(at)
      assert.ok(at.distanceTo(before[i]) <= WEAR_TOLERANCE, body + ' ' + name)
      assert.equal(part.parent?.name, bone, body + ' ' + name)
    }
    models.assets.set(body, bodyAsset)
    for (const { id, items, worn } of cases) {
      const owned = items.map(([name, level], slot) => ({ ...gear[name][level - 1], slot }))
      const hound: Entity = {
        ...s.units[0],
        id: HOUND_ID,
        kind: 'Hound',
        look,
        size: 1,
        level: 1,
        ready: 0,
        items: owned,
      }
      assert.ok(models.update(hound, s, { x: hound.x, y: hound.y }, 0, FRAME, game.w, false), body + ' ' + id)
      assert.deepEqual(shown(), [...worn].sort(), body + ' ' + id)
    }
  }
  models.dispose()
})

test('modelName picks the file of each form, look and kind', () => {
  const cases: { id: string; unit: Pick<Entity, 'kind' | 'level' | 'look'>; file: string }[] = [
    { id: 'Wall 1', unit: { kind: 'Wall', level: 1 }, file: 'wall-1' },
    { id: 'Wall 6', unit: { kind: 'Wall', level: LEVELS_PER_FORM }, file: 'wall-1' },
    { id: 'Wall 7', unit: { kind: 'Wall', level: LEVELS_PER_FORM + 1 }, file: 'wall-2' },
    { id: 'Wall 12', unit: { kind: 'Wall', level: 2 * LEVELS_PER_FORM }, file: 'wall-2' },
    { id: 'Wall 13', unit: { kind: 'Wall', level: 2 * LEVELS_PER_FORM + 1 }, file: 'wall-3' },
    { id: 'Wall 18', unit: { kind: 'Wall', level: 3 * LEVELS_PER_FORM }, file: 'wall-3' },
    { id: 'Tower 13', unit: { kind: 'Tower', level: 13 }, file: 'tower-3' },
    { id: 'Mint 6', unit: { kind: 'Mint', level: LEVELS_PER_FORM }, file: 'mint-1' },
    { id: 'Mint 7', unit: { kind: 'Mint', level: LEVELS_PER_FORM + 1 }, file: 'mint-2' },
    { id: 'Shaft 6', unit: { kind: 'Shaft', level: LEVELS_PER_FORM }, file: 'shaft-1' },
    { id: 'Shaft 7', unit: { kind: 'Shaft', level: LEVELS_PER_FORM + 1 }, file: 'shaft-2' },
    { id: 'Sellsword 11', unit: { kind: 'Sellsword', level: 11 }, file: 'sellsword-2' },
    { id: 'Market 3', unit: { kind: 'Market', level: 3 }, file: 'market-3' },
    { id: 'Cart 2', unit: { kind: 'Cart', level: 2 }, file: 'cart-2' },
    { id: 'Mole 8', unit: { kind: 'Mole', level: 8 }, file: 'mole' },
    { id: 'Armadillo', unit: { kind: 'Builder', level: 1 }, file: 'armadillo' },
    { id: 'Hound look 1', unit: { kind: 'Hound', level: 1, look: 1 }, file: 'mastiff' },
    { id: 'Hound without look', unit: { kind: 'Hound', level: 1 }, file: 'hellhound' },
  ]
  for (const { id, unit, file } of cases) assert.equal(modelName(unit), file, id)
})

test('every model in the list has a file on disk', () => {
  const files = [
    ...UNIT_MODELS.map((name) => MODEL_FILES[name] ?? name),
    'mole-helmets',
    'fiend',
    ...FIEND_GEAR.map((part) => 'fiend-' + part),
  ]
  for (const file of files)
    assert.ok(existsSync(new URL('../src/client/models/' + file + '.glb', import.meta.url)), file)
})

test('every level of a kind with its own model file names a model in the list', () => {
  for (const kind of Object.keys(LEVELS_PER_MODEL) as Kind[]) {
    for (let level = 1; level <= levelCount(kind); level++) {
      assert.ok(UNIT_MODELS.includes(modelName({ kind, level })), kind + ' ' + level)
    }
  }
})

for (const kind of ['Wall', 'Tower', 'Mint', 'Shaft', 'Sellsword'] as const) {
  test(`${kind} shows one Rank per level and swaps its model at each form`, async () => {
    const scene = new T.Scene(),
      models = new Models(scene),
      game = newGame(),
      s = game.view()
    for (let level = 1; level <= levelCount(kind); level++) {
      const a = unitAt(s, kind, level)
      await ensure(models, a)
      assert.ok(draw(models, a, snap(s, s.t), game.w), kind + ' ' + level)
      assert.equal(scene.children.length, 1, kind + ' ' + level)
      assert.deepEqual(
        visibleNames(scene, /^Rank\d$/),
        ['Rank' + (((level - 1) % LEVELS_PER_FORM) + 1)],
        kind + ' ' + level,
      )
    }
    models.dispose()
  })
}

test('The mole shows the Helmet of its level', async () => {
  const scene = new T.Scene(),
    models = new Models(scene),
    game = newGame(),
    s = game.view()
  for (let level = 1; level <= moles.length; level++) {
    const a = unitAt(s, 'Mole', level)
    await ensure(models, a)
    assert.ok(draw(models, a, snap(s, s.t), game.w), 'Mole ' + level)
    assert.equal(scene.children.length, 1, 'Mole ' + level)
    assert.deepEqual(visibleNames(scene, /^Helmet\d$/), ['Helmet' + level], 'Mole ' + level)
  }
  models.dispose()
})

test('A form change keeps the level pulse, and a unit first seen at a new level does not pulse', async () => {
  const scene = new T.Scene(),
    models = new Models(scene),
    game = newGame(),
    s = game.view()
  const before = unitAt(s, 'Wall', LEVELS_PER_FORM),
    after = unitAt(s, 'Wall', LEVELS_PER_FORM + 1)
  await ensure(models, before)
  await ensure(models, after)
  assert.ok(draw(models, before, snap(s, s.t), game.w))
  const changed = s.t + FRAME
  assert.ok(draw(models, after, snap(s, changed), game.w))
  assert.equal(scene.children.length, 1)
  assert.ok(draw(models, after, snap(s, changed + PULSE_PROBE), game.w))
  assert.notEqual(scene.children[0].scale.x, PLAIN_SCALE)
  // A unit first seen at level 7 has no pulse.
  models.finish(s, new Set(), () => 0)
  const fresh = unitAt(s, 'Wall', LEVELS_PER_FORM + 1, UNIT_ID + 1)
  assert.ok(draw(models, fresh, snap(s, changed), game.w))
  assert.equal(scene.children[0].scale.x, PLAIN_SCALE)
  models.dispose()
})

test("A Tower's crystal is kicked back by a shot and is at rest a second later", async () => {
  const scene = new T.Scene(),
    models = new Models(scene),
    game = newGame(),
    s = game.view()
  const tower = unitAt(s, 'Tower', 1)
  await ensure(models, tower)
  const socket = () => scene.children[0].getObjectByName('SpinSocket')!
  assert.ok(draw(models, tower, snap(s, s.t), game.w))
  const rest = socket().position.y
  const shotAt = s.t + FRAME
  const shot = { a: mid(tower), b: { x: tower.x + 1, y: tower.y }, t: shotAt, hunt: false }
  assert.ok(draw(models, tower, snap(s, shotAt, [shot]), game.w))
  assert.equal(socket().position.y, rest)
  assert.ok(draw(models, tower, snap(s, shotAt + KICK_PROBE), game.w))
  assert.notEqual(socket().position.y, rest)
  assert.ok(draw(models, tower, snap(s, shotAt + SETTLED), game.w))
  assert.equal(socket().position.y, rest)
  models.dispose()
})

// The bucket's lift at LIFT_AT above its rest height, and the root scale, for a shaft of this level.
async function shaftLift(level: number) {
  const scene = new T.Scene(),
    models = new Models(scene),
    game = newGame(),
    s = game.view()
  const shaft = unitAt(s, 'Shaft', level)
  await ensure(models, shaft)
  const bucket = () => scene.children[0].getObjectByName('Bucket')!
  draw(models, shaft, snap(s, 0), game.w)
  const rest = bucket().position.y
  draw(models, shaft, snap(s, LIFT_AT), game.w)
  const result = { lift: bucket().position.y - rest, scale: scene.children[0].scale.toArray() }
  models.dispose()
  return result
}

test('A size 4 shaft keeps its scale and lifts its bucket SHAFT_LIFT times as far as shaft-1', async () => {
  const small = await shaftLift(1),
    big = await shaftLift(LEVELS_PER_FORM + 1)
  assert.ok(small.lift > 0)
  assert.deepEqual(big.scale, [PLAIN_SCALE, PLAIN_SCALE, PLAIN_SCALE])
  assert.ok(Math.abs(big.lift - SHAFT_LIFT * small.lift) < LIFT_TOLERANCE)
})

test('Pit idles follow snapshot time without moving bases, drifting on pause or surviving teardown', async () => {
  const land = new T.Scene()
  const models = new Models(new T.Scene())
  for (const [name, node, at] of [
    ['imp-bazaar', 'Tongue', 2],
    ['heartwell', 'Bubble0', 1],
    ['heartwell', 'Steam0', 1],
    ['claw-rack', 'Left', 0.5],
    ['fang-vault', 'Lid', 3.3],
  ] as const) {
    if (!models.assets.has(name)) {
      models.assets.set(name, await loadModel(name))
      models.place(land, name, [{ x: 6, y: 5, z: 0, turn: 0 }])
    }
    const root = land.children.at(-1)!
    const moving = root.getObjectByName(node)!
    const base = root.getObjectByName('Base')!
    const sample = (t: number) => {
      models.animateScenery(t)
      land.updateMatrixWorld(true)
      return moving.matrixWorld.clone()
    }
    const start = sample(0)
    const ground = base.matrixWorld.clone()
    const pose = sample(at)
    assert.ok(!pose.equals(start), node)
    assert.ok(base.matrixWorld.equals(ground))
    assert.ok(sample(at).equals(pose))
    assert.ok(sample(0).equals(start))
  }
  models.dispose()
  assert.equal(land.children.length, 0)
})

test('A Gnome falls once, stays grounded and disappears from hunter sight in fog', async () => {
  const scene = new T.Scene()
  const models = new Models(scene)
  models.assets.set('gnome', await loadModel('gnome'))
  const s = newGame().view()
  const bodies = [{ x: 1, y: 1, owner: UNIT_ID, t: 0 }]
  const frame = (t: number, visible = true, afterWin = 0) =>
    models.finish({ ...s, t, bodies: visible ? bodies : [], drops: [] }, new Set(), () => 1, afterWin)
  frame(FRAME)
  const root = scene.children[0]
  assert.ok(root.rotation.x < 0 && root.rotation.x > -Math.PI / 2)
  const paused = root.rotation.x
  frame(FRAME)
  assert.equal(root.rotation.x, paused)
  frame(FRAME, true, SETTLED)
  assert.equal(root.rotation.x, -Math.PI / 2)
  root.updateMatrixWorld()
  assert.ok(Math.abs(new T.Box3().setFromObject(root, true).min.y - 1) < 0.05)
  frame(2, false)
  assert.ok(!root.visible)
  frame(90)
  assert.ok(root.visible)
  assert.equal(root.rotation.x, -Math.PI / 2)
  assert.equal(models.actorRoot(UNIT_ID), undefined)
  models.dispose()
  assert.equal(scene.children.length, 0)
})

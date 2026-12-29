import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { Fiend } from '../src/client/fiend.ts'
import { wear } from '../src/client/gear.ts'
import { FIEND_GEAR, FIEND_FALL } from '../src/client/consts.ts'
import { gear, hz, start, type Item, type ItemName } from '../src/shared/balance.ts'
import { mid, type Entity, type Snapshot } from '../src/shared/model.ts'
import { Game } from '../src/sim/game.ts'
import { loadModel } from './glb.ts'
import { config, worlds } from './setup.ts'

const FRAME = 1 / hz
const POSE_TOLERANCE = 1e-3
const SWING_SECONDS = 1
const SWING_FRAMES = Math.round(SWING_SECONDS * hz)
// Cast lengths in seconds: the short and the long cast.
const CAST_SHORT = 1
const CAST_LONG = 5
const HIDDEN_SECONDS = 3

// Read-only: the Fiend's entity and a snapshot the tests reuse.
const sample = new Game(worlds[0], { ...config, hunt: true }, 49)
const view = sample.view()
const pos = mid(sample.fiend.unit)
const item = (name: ItemName, level: number) => gear[name][level - 1]

// Builds the Fiend as loadFiend does: his gear is worn before the rig is made.
async function build() {
  const body = await loadModel('fiend')
  for (const part of FIEND_GEAR) wear(body.scene, (await loadModel('fiend-' + part)).scene)
  return new Fiend(body)
}
// The gear nodes showing on the Fiend, and his Spikes and Tail.
function worn(actor: Fiend) {
  const names: string[] = []
  actor.model.traverse((node) => {
    if (node.visible && /^(Claw|Bracer|Boots|Heart|Armour|Effigy|Salve|Ring)\d[LR]?$|^Spikes$|^Tail$/.test(node.name))
      names.push(node.name)
  })
  return names.sort()
}
// Radians each arm turns across one swing, summed over its frames.
function swing(actor: Fiend, s: Snapshot, t: number, items: Item[]) {
  const arms = ['ShoulderL', 'ShoulderR'].map((name) => actor.model.getObjectByName(name)!)
  const turned = [0, 0]
  const before = arms.map((arm) => arm.quaternion.clone())
  for (let i = 0; i < SWING_FRAMES; i++) {
    const shots = i ? [] : [{ fiend: true, a: pos, b: { x: pos.x + 1, y: pos.y }, hunt: true, t }]
    actor.update({ ...s, t: t + i * FRAME, shots }, pos, 0, FRAME, undefined, items)
    arms.forEach((arm, k) => {
      turned[k] += arm.quaternion.angleTo(before[k])
      before[k].copy(arm.quaternion)
    })
  }
  return { left: turned[0], right: turned[1] }
}

test('Fiend rig walks, swings at a real gate, pauses and returns to idle', async () => {
  const asset = await loadModel('fiend')
  assert.deepEqual(asset.animations.map((a) => a.name).sort(), ['Cast', 'Hit', 'HitRight', 'Idle', 'Walk'])
  const actor = new Fiend(asset)
  const thigh = actor.model.getObjectByName('ThighL')!
  const shoulder = actor.model.getObjectByName('ShoulderL')!
  const game = new Game(worlds[0], { ...config, hunt: true }, 49)
  for (const player of game.players) player.bot = false
  const p = game.players[1]
  Object.assign(p.unit, p.plot.stand)
  game.command(p, { action: 'build', key: 'Wall', ...p.plot.gate })
  for (let i = 0; i < start * hz; i++) game.step()
  const draw = () => actor.update(game.view(), mid(game.fiend.unit), 0, 1 / hz)
  draw()
  const rest = shoulder.quaternion.clone()
  game.command(game.fiend, { action: 'move', ...p.plot.stand })
  let walked = false
  for (let i = 0; i < 10 * hz && !game.shots.some((s) => s.fiend); i++) {
    game.step()
    draw()
    walked ||= Math.abs(thigh.rotation.x) > 0.1
  }
  assert.ok(walked)
  assert.ok(game.view().shots.some((s) => s.fiend))
  game.step()
  draw()
  assert.ok(rest.angleTo(shoulder.quaternion) > 1)
  const pose = shoulder.quaternion.clone()
  game.speed = 0
  draw()
  assert.ok(pose.angleTo(shoulder.quaternion) < 0.001)
  game.speed = 1
  for (let i = 0; i < hz; i++) {
    game.step()
    draw()
  }
  assert.ok(Math.abs(shoulder.rotation.x) < 0.1)
  actor.dispose()
})

test('Worn gear shows the parts its items earn, and only armour hides the back spikes', async () => {
  const actor = await build()
  assert.equal(actor.model.getObjectByName('Effigy1')?.parent?.name, 'Head')
  const cases: { id: string; items: Item[]; visible: string[] }[] = [
    { id: 'no items', items: [], visible: ['Spikes', 'Tail'] },
    { id: 'Claw 1', items: [item('Claw', 1)], visible: ['Claw1R', 'Spikes', 'Tail'] },
    {
      id: 'Claw 3 and Claw 14',
      items: [item('Claw', 3), item('Claw', 14)],
      visible: ['Claw1L', 'Claw3R', 'Spikes', 'Tail'],
    },
    { id: 'Pauldron 7', items: [item('Pauldron', 7)], visible: ['Heart2L', 'Spikes', 'Tail'] },
    {
      id: 'Pauldrons 1 and 12',
      items: [item('Pauldron', 1), item('Pauldron', 12)],
      visible: ['Heart1R', 'Heart2L', 'Spikes', 'Tail'],
    },
    { id: 'Boots 13', items: [item('Boots', 13)], visible: ['Boots3L', 'Boots3R', 'Spikes', 'Tail'] },
    { id: 'Armour 7', items: [item('Armour', 7)], visible: ['Armour2', 'Tail'] },
    { id: 'Helmet 1', items: [item('Helmet', 1)], visible: ['Salve1', 'Spikes', 'Tail'] },
    {
      id: 'Ring and Effigy',
      items: [item('Ring', 1), item('Cloak', 1)],
      visible: ['Effigy1', 'Ring1', 'Spikes', 'Tail'],
    },
  ]
  for (const { id, items, visible } of cases) {
    actor.update(view, pos, 0, FRAME, undefined, items)
    assert.deepEqual(worn(actor), [...visible].sort(), id)
  }
  actor.dispose()
})

test('Undefined items keep the gear worn, and an empty list takes it off', async () => {
  const actor = await build()
  actor.update(view, pos, 0, FRAME, undefined, [item('Claw', 1)])
  assert.ok(worn(actor).includes('Claw1R'))
  actor.update(view, pos, 0, FRAME, undefined, undefined)
  assert.ok(worn(actor).includes('Claw1R'))
  actor.update(view, pos, 0, FRAME, undefined, [])
  assert.ok(!worn(actor).includes('Claw1R'))
  actor.dispose()
})

test('A hidden Fiend fades every visible mesh, gear included, and stops when the hiding ends', async () => {
  const actor = await build()
  const transparent = () => {
    const flags: boolean[] = []
    actor.model.traverse((node) => {
      if (node.visible && node instanceof T.Mesh) flags.push((node.material as T.Material).transparent)
    })
    return flags
  }
  const claw = [item('Claw', 1)]
  actor.update(view, pos, 0, FRAME, { ...sample.fiend.unit, hidden: view.t + HIDDEN_SECONDS }, claw)
  assert.ok(transparent().length > 0 && transparent().every(Boolean))
  actor.update({ ...view, t: view.t + HIDDEN_SECONDS }, pos, 0, FRAME, sample.fiend.unit, claw)
  assert.ok(transparent().length > 0 && !transparent().some(Boolean))
  actor.dispose()
})

test('Swings with one Claw both use the right arm, and swings without one alternate arms', async () => {
  const oneClaw = await build()
  const first = swing(oneClaw, view, view.t, [item('Claw', 1)])
  const second = swing(oneClaw, view, view.t + SWING_SECONDS, [item('Claw', 1)])
  assert.ok(first.right > first.left)
  assert.ok(second.right > second.left)
  oneClaw.dispose()
  const bare = await build()
  const one = swing(bare, view, view.t, [])
  const two = swing(bare, view, view.t + SWING_SECONDS, [])
  assert.ok(one.right > one.left !== two.right > two.left)
  bare.dispose()
})

test('A cast clip is stretched over the whole cast, so the pose at half the cast matches for any length', async () => {
  // Pose of the left shoulder at the middle of a cast of this length.
  const halfway = async (seconds: number) => {
    const actor = await build()
    const shoulder = actor.model.getObjectByName('ShoulderL')!
    const cast: Entity = { ...sample.fiend.unit, cast: { key: 'Hex', start: view.t, end: view.t + seconds } }
    for (let i = 0; i < Math.round((seconds / 2) * hz); i++) {
      actor.update({ ...view, t: view.t + i * FRAME }, pos, 0, FRAME, cast, undefined)
    }
    const quaternion = shoulder.quaternion.clone()
    actor.dispose()
    return quaternion
  }
  const short = await halfway(CAST_SHORT)
  const long = await halfway(CAST_LONG)
  assert.ok(short.angleTo(long) < POSE_TOLERANCE)
})

test('The walk clip plays in step with his speed', async () => {
  const actor = await build()
  const thigh = actor.model.getObjectByName('ThighL')!
  // Thigh pose after the same distance walked at this speed.
  const pose = (speed: number, frames: number) => {
    actor.model.visible = false
    for (let i = 0; i <= frames; i++) {
      const at = { x: pos.x + (i * speed) / hz, y: pos.y }
      actor.update(
        { ...view, t: view.t + i * FRAME },
        at,
        0,
        FRAME,
        { ...sample.fiend.unit, moveSpeed: speed },
        undefined,
      )
    }
    return thigh.quaternion.clone()
  }
  const slow = pose(5, 20)
  assert.ok(slow.angleTo(pose(10, 10)) < POSE_TOLERANCE)
  assert.ok(slow.angleTo(pose(5, 10)) > POSE_TOLERANCE)
  actor.dispose()
})

test('A cast right after another starts the clip again', async () => {
  const actor = await build()
  const shoulder = actor.model.getObjectByName('ShoulderL')!
  const frames = CAST_SHORT * hz
  const poses: T.Quaternion[] = []
  for (let i = 0; i < 2 * frames; i++) {
    const t = view.t + i * FRAME
    const start = view.t + (i < frames ? 0 : CAST_SHORT)
    const cast: Entity = { ...sample.fiend.unit, cast: { key: 'Hex', start, end: start + CAST_SHORT } }
    actor.update({ ...view, t }, pos, 0, FRAME, cast, undefined)
    poses.push(shoulder.quaternion.clone())
  }
  actor.dispose()
  const half = frames / 2
  assert.ok(poses[half].angleTo(poses[frames + half]) < POSE_TOLERANCE)
  assert.ok(poses[frames - 1].angleTo(poses[frames + half]) > POSE_TOLERANCE)
})

test('Fiend looks up, lands face down with limbs extended and stands again on replay', async () => {
  const actor = await build()
  const root = actor.model
  const point = (name: string) => root.getObjectByName(name)!.getWorldPosition(new T.Vector3())
  const look = () =>
    new T.Vector3(0, -1, 0).applyQuaternion(root.getObjectByName('Head')!.getWorldQuaternion(new T.Quaternion()))
  actor.update(view, pos, 0, FRAME)
  actor.die(FIEND_FALL.rise, 0, 0, 0)
  assert.ok(look().y > 0.9)
  actor.die(FIEND_FALL.duration, 0, 0, 0)
  assert.ok(point('Head').z > point('Pelvis').z)
  assert.ok(point('GripL').distanceTo(point('GripR')) > 5)
  for (const side of ['L', 'R']) {
    assert.ok(point('Boot' + side).z < point('Shin' + side).z)
    assert.ok(point('Shin' + side).z < point('Thigh' + side).z)
  }
  const landed = point('Head')
  actor.die(FIEND_FALL.duration, 0, 0, 0)
  assert.ok(point('Head').distanceTo(landed) < POSE_TOLERANCE)
  actor.update(view, pos, 0, FRAME)
  assert.ok(point('Head').y > point('Pelvis').y)
  actor.dispose()
})

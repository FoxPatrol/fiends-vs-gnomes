import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import * as T from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { Models, wear } from '../src/client/models.ts'
import { HOUND_MODELS, MODEL_FILES } from '../src/client/consts.ts'
import { gear, spirits } from '../src/shared/balance.ts'
import { Game } from '../src/sim/game.ts'
import { loadMap } from '../src/sim/map.ts'

const WEAR_TOLERANCE = 1e-4
const HOUND_ID = 1
const FRAME = 0.1
const SEED = 49

// Catches a re-export that renames a node or clip the client drives.
test('every unit and building model draws, animates and is removed again', async () => {
  const scene = new T.Scene(),
    models = new Models(scene)
  // A Hound's look picks his body, so each look gets a Hound here.
  assert.equal(HOUND_MODELS.length, spirits.maxHounds)
  const kinds = 'Gnome Spirit Sellsword Mole Cart Mint Wall Tower Lantern Market Burrow Library Hall Granary Shaft Barrier'
  const game = new Game(
    loadMap(0),
    { map: 0, gnomes: 1, support: 'Snare', mobility: 'Blink', hunt: false },
    49,
  )
  const s = game.view()
  const hounds = HOUND_MODELS.map((_, look) => ({ kind: 'Hound', look }))
  const units = [...kinds.split(' ').map((kind) => ({ kind, look: undefined })), ...hounds].map(({ kind, look }, id) => {
    return { ...s.units[0], id, kind, look, size: kind === 'Shaft' ? 2 : 1, level: 1, ready: 0, ward: s.t + 6 }
  })
  for (const { kind, look } of units) {
    const name = kind === 'Hound' ? HOUND_MODELS[look!] : kind.toLowerCase()
    const file = await readFile(new URL('../src/client/models/' + (MODEL_FILES[name] ?? name) + '.glb', import.meta.url))
    models.assets.set(name, await new GLTFLoader().parseAsync(Uint8Array.from(file).buffer, ''))
  }
  for (const t of [1, 1.1]) {
    const now = { ...s, t, speed: 1, shots: units.map((u) => ({ a: { x: u.x + u.size / 2, y: u.y + u.size / 2 }, b: { x: 0, y: 0 }, t, hunt: false })) }
    for (const u of units) assert.ok(models.update(u, now, { x: u.x + t, y: u.y }, 0, 0.1, game.w, false), u.kind)
    models.finish(now, new Set(units.map((u) => u.id)), () => 0)
  }
  assert.equal(scene.children.length, units.length)
  models.finish(s, new Set(), () => 0)
  assert.equal(scene.children.length, 0)
  models.dispose()
})

test('The Hound wears the forms of his items', async () => {
  const load = async (name: string) => {
    const file = await readFile(new URL('../src/client/models/' + name + '.glb', import.meta.url))
    return new GLTFLoader().parseAsync(Uint8Array.from(file).buffer, '')
  }
  const scene = new T.Scene(),
    models = new Models(scene)
  const game = new Game(
    loadMap(0),
    { map: 0, gnomes: 1, support: 'Snare', mobility: 'Blink', hunt: false },
    SEED,
  )
  const s = game.view()
  const shown = () => {
    const names: string[] = []
    scene.traverse((node) => {
      if (node.visible && /^(Claw|Bracer)\d[LR]$/.test(node.name)) names.push(node.name)
    })
    return names.sort()
  }
  const cases: { id: string; items: [string, number][]; worn: string[] }[] = [
    { id: 'no items', items: [], worn: [] },
    { id: 'Claw 1', items: [['Claw', 1]], worn: ['Claw1R'] },
    { id: 'Claw 6', items: [['Claw', 6]], worn: ['Claw1R'] },
    { id: 'Claw 7, Claw 1', items: [['Claw', 7], ['Claw', 1]], worn: ['Claw1L', 'Claw2R'] },
    { id: 'Claw 1, Claw 7', items: [['Claw', 1], ['Claw', 7]], worn: ['Claw1L', 'Claw2R'] },
    {
      id: 'Claw 14, Claw 13, Claw 1',
      items: [['Claw', 14], ['Claw', 13], ['Claw', 1]],
      worn: ['Claw3L', 'Claw3R'],
    },
    { id: 'Bracers 6', items: [['Bracers', 6]], worn: ['Bracer1L', 'Bracer1R'] },
    { id: 'Bracers 7, Bracers 2', items: [['Bracers', 7], ['Bracers', 2]], worn: ['Bracer2L', 'Bracer2R'] },
    { id: 'Heart 5', items: [['Heart', 5]], worn: [] },
  ]
  for (const [look, body] of HOUND_MODELS.entries()) {
    const bodyAsset = await load(body),
      claws = await load(body + '-claws')
    const before = ['Claw1R', 'Bracer1L'].map((name) => {
      const at = new T.Vector3()
      claws.scene.getObjectByName(name)!.getWorldPosition(at)
      return at
    })
    wear(bodyAsset.scene, claws.scene)
    for (const [i, [name, bone]] of [['Claw1R', 'GripR'], ['Bracer1L', 'ElbowL']].entries()) {
      const part = bodyAsset.scene.getObjectByName(name)!,
        at = new T.Vector3()
      part.getWorldPosition(at)
      assert.ok(at.distanceTo(before[i]) <= WEAR_TOLERANCE, body + ' ' + name)
      assert.equal(part.parent?.name, bone, body + ' ' + name)
    }
    models.assets.set(body, bodyAsset)
    for (const { id, items, worn } of cases) {
      const owned = items.map(([name, level]) => gear[name][level - 1])
      const hound = { ...s.units[0], id: HOUND_ID, kind: 'Hound', look, size: 1, level: 1, ready: 0, items: owned }
      assert.ok(models.update(hound, s, { x: hound.x, y: hound.y }, 0, FRAME, game.w, false), body + ' ' + id)
      assert.deepEqual(shown(), [...worn].sort(), body + ' ' + id)
    }
  }
  models.dispose()
})

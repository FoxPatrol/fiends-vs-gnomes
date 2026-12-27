import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import * as T from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { Models } from '../src/client/models.ts'
import { MODEL_FILES } from '../src/client/consts.ts'
import { Game } from '../src/sim/game.ts'
import { loadMap } from '../src/sim/map.ts'

// Catches a re-export that renames a node or clip the client drives.
test('every unit and building model draws, animates and is removed again', async () => {
  const scene = new T.Scene(),
    models = new Models(scene)
  const kinds = 'Gnome Spirit Imp Sellsword Mole Cart Mint Wall Tower Lantern Market Burrow Library Hall Granary Shaft Barrier'
  const game = new Game(
    loadMap(0),
    { map: 0, gnomes: 1, support: 'Snare', mobility: 'Blink', hunt: false },
    49,
  )
  const s = game.view()
  const units = kinds.split(' ').map((kind, id) => {
    return { ...s.units[0], id, kind, size: kind === 'Shaft' ? 2 : 1, level: 1, ready: 0, ward: s.t + 6 }
  })
  for (const { kind } of units) {
    const file = await readFile(new URL('../src/client/models/' + (MODEL_FILES[kind.toLowerCase()] ?? kind.toLowerCase()) + '.glb', import.meta.url))
    models.assets.set(kind.toLowerCase(), await new GLTFLoader().parseAsync(Uint8Array.from(file).buffer, ''))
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

import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { Ravager } from '../src/client/ravager.ts'
import { Game } from '../src/sim/game.ts'
import { loadMap } from '../src/sim/map.ts'
import { hz, start } from '../src/shared/balance.ts'
import { mid } from '../src/shared/model.ts'

test('Ravager rig walks, swings at a real gate, pauses and returns to idle', async () => {
  const file = await readFile(new URL('../src/client/models/ravager.glb', import.meta.url))
  const asset = await new GLTFLoader().parseAsync(Uint8Array.from(file).buffer, '')
  assert.deepEqual(asset.animations.map((a) => a.name).sort(), ['Hit', 'Idle', 'Walk'])
  const actor = new Ravager(asset)
  const thigh = actor.model.getObjectByName('ThighL')!
  const shoulder = actor.model.getObjectByName('ShoulderL')!
  const game = new Game(
    loadMap(0),
    { map: 0, wardens: 1, support: 'Snare', mobility: 'Blink', hunt: true },
    49,
  )
  for (const player of game.players) player.bot = false
  const p = game.players[1]
  Object.assign(p.unit, p.plot.stand)
  game.command(p, { action: 'build', key: 'Wall', ...p.plot.gate })
  for (let i = 0; i < start * hz; i++) game.step()
  const draw = () => actor.update(game.view(), mid(game.rav.unit), 0, 1 / hz)
  draw()
  game.command(game.rav, { action: 'move', ...p.plot.stand })
  let walked = false
  for (let i = 0; i < 10 * hz && !game.shots.some((s) => s.ravager); i++) {
    game.step()
    draw()
    walked ||= Math.abs(thigh.rotation.x) > 0.1
  }
  assert.ok(walked)
  assert.ok(game.view().shots.some((s) => s.ravager))
  game.step()
  draw()
  assert.ok(Math.abs(shoulder.rotation.x) > 1)
  const pose = shoulder.quaternion.clone()
  game.speed = 0
  draw()
  assert.ok(pose.angleTo(shoulder.quaternion) < 0.0001)
  game.speed = 1
  for (let i = 0; i < hz; i++) {
    game.step()
    draw()
  }
  assert.ok(Math.abs(shoulder.rotation.x) < 0.1)
  actor.dispose()
})

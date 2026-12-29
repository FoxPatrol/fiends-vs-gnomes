import * as T from 'three'
import type { Board } from './board.ts'
import { HIT_FX } from './consts.ts'
import { contactDelay } from './struck.ts'
import { textureUrl } from './textures.ts'
import type { Point, Snapshot } from '../shared/model.ts'

const calm = matchMedia('(prefers-reduced-motion: reduce)')

type Hit = { id: number; x: number; y: number; lift: number; born: number }
type Puff = { dust: T.Sprite; tex: T.Texture; flash: T.Sprite }

// The flash and stone dust where a building is hit, and its shake. Only what the snapshot's hits show.
export class HitFx {
  // Added to the unit scene: the sprites draw over the units.
  group = new T.Group()
  private hits: Hit[] = []
  private puffs: Puff[] = []
  private dustTex: T.Texture
  private flashTex: T.Texture

  constructor(board: Board) {
    this.dustTex = new T.TextureLoader().load(textureUrl('fx-dust.png'))
    this.dustTex.colorSpace = T.SRGBColorSpace
    this.dustTex.repeat.set(1 / HIT_FX.dustFrames, 1)
    this.flashTex = new T.TextureLoader().load(textureUrl('fx-hit.png'))
    this.flashTex.colorSpace = T.SRGBColorSpace
    board.scene.add(this.group)
  }
  // Queues the hits that are new since the previous snapshot. Each is born when the claws land.
  impacts(previous: Snapshot | undefined, s: Snapshot) {
    if (!previous || s.t < previous.t) {
      this.hits = []
      return
    }
    const now = performance.now(),
      born = now + contactDelay(s) * 1000
    // A hidden tab draws nothing, so old hits are dropped here too.
    this.hits = this.hits.filter((h) => now - h.born < HIT_FX.dustMs)
    for (const hit of s.hits) {
      if (hit.t <= previous.t) continue
      this.hits.push({ id: hit.id, x: hit.x, y: hit.y, lift: hit.lift, born })
    }
  }
  // Places a flash and a puff of dust on each young hit. A picture that has not loaded draws nothing.
  draw(board: Board, now: number) {
    // A building hit again restarts its effect, once the new hit lands.
    this.hits = this.hits.filter(
      (h, i) => now - h.born < HIT_FX.dustMs && !this.hits.some((o, j) => j > i && o.id === h.id && o.born <= now),
    )
    const landed = this.hits.filter((h) => h.born <= now)
    for (let i = 0; i < landed.length; i++) {
      const h = landed[i],
        age = now - h.born
      if (!this.puffs[i]) this.puffs.push(this.newPuff())
      const puff = this.puffs[i],
        y = board.ground.at(h.x, h.y) + h.lift * HIT_FX.liftShare,
        frame = Math.min(HIT_FX.dustFrames - 1, Math.floor((age / HIT_FX.dustMs) * HIT_FX.dustFrames))
      puff.tex.offset.x = frame / HIT_FX.dustFrames
      puff.dust.visible = !!this.dustTex.image
      puff.dust.position.set(h.x, y, h.y + HIT_FX.nudgeTiles)
      puff.dust.scale.setScalar(HIT_FX.dustTiles)
      puff.flash.visible = !!this.flashTex.image && age < HIT_FX.flashMs
      puff.flash.position.set(h.x, y, h.y + HIT_FX.nudgeTiles)
      puff.flash.scale.setScalar(HIT_FX.flashTiles)
    }
    for (let i = landed.length; i < this.puffs.length; i++) {
      this.puffs[i].dust.visible = false
      this.puffs[i].flash.visible = false
    }
  }
  // The sideways wobble of a building hit at this moment, in tiles. Reduced motion keeps it still.
  shake(id: number, now: number): Point {
    const h = this.hits.findLast((v) => v.id === id && v.born <= now),
      age = h ? now - h.born : HIT_FX.shakeMs
    if (calm.matches || age >= HIT_FX.shakeMs) return { x: 0, y: 0 }
    const f = age / HIT_FX.shakeMs
    return { x: HIT_FX.shakeTiles * (1 - f) * Math.sin(f * HIT_FX.shakeWobbles * Math.PI * 2), y: 0 }
  }
  private newPuff(): Puff {
    // Each puff has its own texture clone, so it can show its own frame of the strip.
    const tex = this.dustTex.clone()
    const dust = new T.Sprite(
      new T.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, depthTest: false }),
    )
    const flash = new T.Sprite(
      new T.SpriteMaterial({
        map: this.flashTex,
        transparent: true,
        blending: T.AdditiveBlending,
        depthWrite: false,
        depthTest: false,
      }),
    )
    dust.renderOrder = HIT_FX.order
    flash.renderOrder = HIT_FX.order
    this.group.add(dust, flash)
    return { dust, tex, flash }
  }
  dispose() {
    this.group.removeFromParent()
    for (const puff of this.puffs) {
      puff.tex.dispose()
      puff.dust.material.dispose()
      puff.flash.material.dispose()
    }
    this.dustTex.dispose()
    this.flashTex.dispose()
  }
}

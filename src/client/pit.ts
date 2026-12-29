import * as T from 'three'
import type { Board } from './board.ts'
import { PIT_ART } from './consts.ts'
import { textureUrl } from './textures.ts'
import { mid } from '../shared/model.ts'

const calm = matchMedia('(prefers-reduced-motion: reduce)')

// The Pit's runes and orange light. Same for every player and the Pit never moves, so nothing here reads units.
export class PitGlow {
  // Added to the unit scene: the runes and the light for units.
  group = new T.Group()
  private runes: T.Mesh<T.PlaneGeometry, T.MeshBasicMaterial>
  private tex!: T.Texture

  constructor(board: Board) {
    const center = mid(board.w.pit)
    board.pending.push(
      new Promise<unknown>((done) => {
        this.tex = new T.TextureLoader().load(textureUrl('pit-runes.png'), done, undefined, done)
      }),
    )
    this.tex.colorSpace = T.SRGBColorSpace
    this.tex.anisotropy = PIT_ART.anisotropy
    const material = new T.MeshBasicMaterial({
      map: this.tex,
      transparent: true,
      blending: T.AdditiveBlending,
      depthWrite: false,
    })
    this.runes = new T.Mesh(new T.PlaneGeometry(PIT_ART.pictureTiles, PIT_ART.pictureTiles), material)
    this.runes.rotation.x = -Math.PI / 2
    this.runes.position.set(center.x, board.ground.at(center.x, center.y) + PIT_ART.lift, center.y)
    this.runes.renderOrder = PIT_ART.order
    this.group.add(this.runes)
    for (let i = 0; i < PIT_ART.count; i++) {
      const angle = (i / PIT_ART.count) * Math.PI * 2,
        x = center.x + Math.cos(angle) * PIT_ART.distance,
        y = center.y + Math.sin(angle) * PIT_ART.distance,
        z = board.ground.at(x, y) + PIT_ART.height
      const unit = new T.PointLight(PIT_ART.light, PIT_ART.unitPower, PIT_ART.range, PIT_ART.decay)
      unit.position.set(x, z, y)
      this.group.add(unit)
      const land = new T.PointLight(PIT_ART.light, PIT_ART.landPower, PIT_ART.range, PIT_ART.decay)
      land.position.set(x, z, y)
      board.bake?.lights.add(land)
    }
    board.scene.add(this.group)
  }
  // Dims the runes by the pulse share and back, once per period. Reduced motion keeps them full.
  update(time: number) {
    if (calm.matches) return
    const half = PIT_ART.pulse / 2
    this.runes.material.opacity = 1 - half + half * Math.sin((time * Math.PI * 2) / PIT_ART.period)
  }
  dispose() {
    this.group.removeFromParent()
    this.runes.geometry.dispose()
    this.runes.material.dispose()
    this.tex.dispose()
  }
}

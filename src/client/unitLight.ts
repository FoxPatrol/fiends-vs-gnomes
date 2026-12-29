import * as T from 'three'
import type { Board } from './board.ts'
import { NIGHT, PIT_ART, UNIT_LIGHT } from './consts.ts'
import { isBuilding } from '../shared/balance.ts'
import type { Snapshot } from '../shared/model.ts'

const calm = matchMedia('(prefers-reduced-motion: reduce)')

// Soft shadows under units, warm light around finished buildings and the Fiend's head glow.
// Kept out of the models: Models, Fiend and stealth.ts walk every child mesh, and picking raycasts them.
export class UnitLight {
  group = new T.Group()
  private geometry = new T.PlaneGeometry(1, 1)
  private dot: T.CanvasTexture
  private shadowMaterial: T.MeshBasicMaterial
  private lightMaterial: T.MeshBasicMaterial
  private glowMaterial: T.SpriteMaterial
  private glow: T.Sprite
  private shadows?: T.InstancedMesh
  private lights?: T.InstancedMesh
  private capacity = 0
  private matrix = new T.Matrix4()
  private position = new T.Vector3()
  private scale = new T.Vector3()
  private quaternion = new T.Quaternion()
  private normal = new T.Vector3()
  private up = new T.Vector3(0, 1, 0)
  private headOffset = new T.Vector3(0, UNIT_LIGHT.glow.headLift, UNIT_LIGHT.glow.headForward)

  constructor() {
    // Lies flat, so its local X and Z are the ground's X and Y.
    this.geometry.rotateX(-Math.PI / 2)
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = UNIT_LIGHT.texture
    const context = canvas.getContext('2d')!
    const r = UNIT_LIGHT.texture / 2
    const gradient = context.createRadialGradient(r, r, 0, r, r, r)
    for (const [offset, alpha] of UNIT_LIGHT.dot) gradient.addColorStop(offset, `rgba(255, 255, 255, ${alpha})`)
    context.fillStyle = gradient
    context.fillRect(0, 0, canvas.width, canvas.height)
    this.dot = new T.CanvasTexture(canvas)
    this.shadowMaterial = new T.MeshBasicMaterial({
      color: UNIT_LIGHT.shadow.color,
      map: this.dot,
      opacity: UNIT_LIGHT.shadow.opacity,
      transparent: true,
      depthWrite: false,
    })
    this.lightMaterial = new T.MeshBasicMaterial({
      color: NIGHT.lantern,
      map: this.dot,
      opacity: UNIT_LIGHT.light.opacity,
      transparent: true,
      blending: T.AdditiveBlending,
      depthWrite: false,
    })
    this.glowMaterial = new T.SpriteMaterial({
      color: UNIT_LIGHT.glow.color,
      map: this.dot,
      opacity: UNIT_LIGHT.glow.opacity,
      transparent: true,
      blending: T.AdditiveBlending,
      depthWrite: false,
    })
    this.glow = new T.Sprite(this.glowMaterial)
    this.glow.scale.setScalar(UNIT_LIGHT.glow.size)
    this.glow.visible = false
    this.group.add(this.glow)
    this.grow(UNIT_LIGHT.start)
  }

  // Poses the shadows and lights for this frame, then the glow. fiend is passed only when his model is drawn.
  update(board: Board, s: Snapshot, fiend?: T.Object3D) {
    this.grow(s.units.length)
    let shadows = 0,
      lights = 0
    for (const a of s.units) {
      const pos = board.positions.get(a.id)
      if (!pos || a.ghost) continue
      const building = isBuilding(a.kind)
      if (!(a.hidden > s.t || (a.stealthUntil ?? 0) > s.t)) {
        const grow = a.kind === 'Fiend' ? UNIT_LIGHT.shadow.fiend : 1
        const wide = building ? UNIT_LIGHT.shadow.building : UNIT_LIGHT.shadow.creatureWide
        const deep = building ? UNIT_LIGHT.shadow.building : UNIT_LIGHT.shadow.creatureDeep
        this.place(board, this.shadows!, shadows++, pos.x, pos.y, wide * grow * a.size, deep * grow * a.size)
      }
      if (building && a.kind !== 'Barrier' && a.ready <= s.t) {
        const size = Math.max(a.size * UNIT_LIGHT.light.scale, UNIT_LIGHT.light.min)
        this.place(board, this.lights!, lights++, pos.x, pos.y + a.size * UNIT_LIGHT.light.shift, size, size)
      }
    }
    this.shadows!.count = shadows
    this.shadows!.instanceMatrix.needsUpdate = true
    this.lights!.count = lights
    this.lights!.instanceMatrix.needsUpdate = true
    this.updateGlow(s, fiend)
  }

  dispose() {
    this.group.removeFromParent()
    this.geometry.dispose()
    this.shadows?.dispose()
    this.lights?.dispose()
    this.shadowMaterial.dispose()
    this.lightMaterial.dispose()
    this.glowMaterial.dispose()
    this.dot.dispose()
  }

  // The Fiend's head glow. Hidden with his model, when hexed, or when a silhouette stands in for him.
  private updateGlow(s: Snapshot, fiend?: T.Object3D) {
    const him = s.units.find((a) => a.kind === 'Fiend')
    const head = fiend?.getObjectByName('Head')
    const shown = !!head && !!him && (him.hex ?? 0) <= s.t && !s.silhouettes?.some((v) => v.id === him.id)
    this.glow.visible = shown
    if (!head || !him || !shown) return
    head.getWorldPosition(this.position).add(this.headOffset)
    this.glow.position.copy(this.position)
    const { stealth } = UNIT_LIGHT.glow
    const stealthed = him.hidden > s.t || (him.stealthUntil ?? 0) > s.t
    this.glowMaterial.opacity =
      UNIT_LIGHT.glow.opacity *
      (stealthed ? stealth.base + (calm.matches ? 0 : stealth.swing * Math.sin(s.t * stealth.rate)) : 1)
  }

  // Lays one flat square on the ground under (x, y), tilted to the slope so it does not cut into a ramp.
  private place(board: Board, mesh: T.InstancedMesh, i: number, x: number, y: number, wide: number, deep: number) {
    const { ground } = board
    const step = UNIT_LIGHT.slopeStep
    const slopeX = (ground.at(x + step, y) - ground.at(x - step, y)) / (2 * step)
    const slopeY = (ground.at(x, y + step) - ground.at(x, y - step)) / (2 * step)
    this.normal.set(-slopeX, 1, -slopeY).normalize()
    this.quaternion.setFromUnitVectors(this.up, this.normal)
    this.position.set(x, ground.at(x, y) + UNIT_LIGHT.lift, y)
    this.scale.set(wide, 1, deep)
    mesh.setMatrixAt(i, this.matrix.compose(this.position, this.quaternion, this.scale))
  }

  // Both meshes get more room together, when the units no longer fit. The old ones are freed.
  private grow(count: number) {
    if (count <= this.capacity) return
    this.capacity = Math.max(count, this.capacity * 2)
    for (const mesh of [this.shadows, this.lights]) {
      if (!mesh) continue
      mesh.dispose()
      this.group.remove(mesh)
    }
    this.shadows = this.mesh(this.shadowMaterial)
    this.shadows.renderOrder = PIT_ART.order + 1
    this.lights = this.mesh(this.lightMaterial)
    this.group.add(this.shadows, this.lights)
  }

  private mesh(material: T.Material) {
    const mesh = new T.InstancedMesh(this.geometry, material, this.capacity)
    mesh.frustumCulled = false
    return mesh
  }
}

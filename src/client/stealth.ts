import { hz } from '../shared/balance.ts'
import * as T from 'three'
import type { Entity, Snapshot } from '../shared/model.ts'
import type { Board } from './board.ts'
import { STEALTH as FX } from './consts.ts'

// Only the board's model pass gets these stand-ins. Never feed them to UI or picking.
export function renderUnits(s: Snapshot): Entity[] {
  if (!s.silhouettes?.length) return s.units
  return [
    ...s.units,
    ...s.silhouettes.map((a) => ({
      ...a,
      owner: a.id,
      level: 1,
      hp: 1,
      max: 1,
      ready: 0,
      finish: 0,
      hit: 0,
      ward: 0,
      surge: 0,
      hidden: 0,
      stun: 0,
    })),
  ]
}

export class Stealth {
  private background = new T.FramebufferTexture(1, 1)
  private last = -1
  private between = 0
  private captured = false
  private originals = new Map<T.Mesh, T.Material | T.Material[]>()
  // The basic vertex shader keeps skinning and morph targets. Sample the same
  // frozen background for every limb so overlapping parts never darken twice.
  private shimmer = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { background: { value: this.background } },
    vertexShader: T.ShaderLib.basic.vertexShader,
    fragmentShader: `
      uniform sampler2D background;
      void main() {
        vec2 size = vec2(textureSize(background, 0));
        vec2 pixel = gl_FragCoord.xy;
        vec2 offset = vec2(${FX.shiftPixels}.0, 1.0);
        vec3 base = texture2D(background, pixel / size).rgb;
        vec3 shifted = texture2D(background, (pixel + offset) / size).rgb;
        gl_FragColor = vec4(mix(base, shifted, ${FX.mix}) * ${FX.shade} + ${FX.light}, 1.0);
      }`,
  })
  private grain = new T.OctahedronGeometry()
  private clouds = new Map<number, { start: number; root: T.Group }>()

  constructor() {
    // Transparent queue, after opaque terrain. Copy once, only on frames with silhouettes.
    this.shimmer.onBeforeRender = (renderer) => {
      if (this.captured) return
      const { width, height } = renderer.domElement
      if (this.background.image.width !== width || this.background.image.height !== height) {
        this.background.dispose()
        this.background = new T.FramebufferTexture(width, height)
        this.shimmer.uniforms.background.value = this.background
      }
      renderer.copyFramebufferToTexture(this.background)
      this.captured = true
    }
  }

  mask(root?: T.Object3D) {
    root?.traverseVisible((node) => {
      if (!(node instanceof T.Mesh)) return
      this.originals.set(node, node.material)
      node.material = this.shimmer
    })
  }
  restore() {
    for (const [mesh, material] of this.originals) mesh.material = material
    this.originals.clear()
    this.captured = false
  }

  draw(board: Board, s: Snapshot, units: Entity[], delta: number) {
    this.between = this.last === s.t ? Math.min(1 / hz, this.between + delta * s.speed) : 0
    this.last = s.t
    const puff = board.models.assets.get('stealth-smoke')?.scene.getObjectByName('Billow')
    if (!(puff instanceof T.Mesh)) return
    for (const a of units) {
      const start = a.stealthStart
      if (
        start === undefined ||
        a.stealthKind === 'Spawn' ||
        s.t - start > FX.onset ||
        this.clouds.get(a.id)?.start === start
      )
        continue
      this.clear(a.id)
      const root = new T.Group()
      const pos = board.positions.get(a.id)!
      root.position.set(pos.x, board.ground.at(pos.x, pos.y), pos.y)
      root.scale.setScalar(a.kind === 'Fiend' ? FX.fiend : 1)
      for (let i = 0; i < FX.puffs + FX.dust; i++) {
        const dust = i >= FX.puffs
        const material = new T.MeshBasicMaterial({
          transparent: true,
          depthWrite: false,
          vertexColors: !dust,
          color: dust ? FX.dustColor : 'white',
        })
        const mesh = new T.Mesh(dust ? this.grain : puff.geometry, material)
        mesh.renderOrder = 1
        root.add(mesh)
      }
      board.scene.add(root)
      this.clouds.set(a.id, { start, root })
    }
    for (const [id, { start, root }] of this.clouds) {
      const age = (s.t + this.between - start) / FX.lifetime
      if (age >= 1 || age < 0) {
        this.clear(id)
        continue
      }
      root.children.forEach((child, i) => {
        const mesh = child as T.Mesh<T.BufferGeometry, T.MeshBasicMaterial>
        const dust = i >= FX.puffs
        const seed = i * FX.spiral
        const delay = FX.delay * Math.abs(Math.sin(seed))
        const f = Math.max(0, (age - delay) / (1 - delay))
        const rise = 1 + FX.variation * Math.sin(seed * FX.spiral)
        const angle = seed + f * FX.curl
        // Snap outward, then pull the billows into a rising, thinning column.
        const burst = 1 - (1 - Math.min(1, f / FX.burst)) ** 2
        const fade = T.MathUtils.smoothstep(f, FX.fadeStart, 1)
        const spread = FX.spread * burst * Math.abs(Math.cos(i)) * (1 - fade * FX.variation)
        const height = FX.base + FX.lift * f * rise
        mesh.position.set(Math.cos(angle) * spread, height, Math.sin(angle) * spread)
        mesh.rotation.set(seed, f + seed, angle)
        mesh.scale.setScalar((dust ? FX.grain : FX.radius) * rise * burst * (1 - fade * fade))
        mesh.material.opacity = (dust ? FX.dustOpacity : FX.opacity) * (1 - fade)
      })
    }
  }
  private clear(id: number) {
    const cloud = this.clouds.get(id)
    if (!cloud) return
    cloud.root.removeFromParent()
    for (const child of cloud.root.children) (child as T.Mesh<T.BufferGeometry, T.Material>).material.dispose()
    this.clouds.delete(id)
  }
  dispose() {
    for (const id of this.clouds.keys()) this.clear(id)
    this.grain.dispose()
    this.shimmer.dispose()
    this.background.dispose()
  }
}

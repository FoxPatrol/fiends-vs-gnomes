import * as T from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { clone } from 'three/addons/utils/SkeletonUtils.js'
import { FIEND_FALL, FIEND_SCALE, FINALE as f, GNOME_COLORS, GNOME_FALL, PORTRAIT, POSES } from './consts.ts'
import { fallFiend } from './fiend.ts'
import { resultRenderer } from './idle.ts'
import { fall } from './models.ts'

// The lineup uses seats alone. Never borrow a board skeleton, position or inventory.
function flex(root: T.Object3D, fiend: boolean, phase: number) {
  const pulse = Math.sin(phase)
  const bone = (name: string) => root.getObjectByName(name)!.rotation
  bone('Spine').set(-f.breath * (1 + pulse), 0, f.swagger * Math.cos(phase))
  bone('Head').x = -f.chin + f.breath * pulse
  for (const side of ['L', 'R']) {
    const sign = side === 'L' ? 1 : -1
    const lift = f.flex * Math.sin(phase + sign)
    bone('Shoulder' + side).set(fiend ? -f.brace : -f.fist + lift, -sign * (f.brace + lift), 0)
    bone('Elbow' + side).x = fiend ? -f.claws + lift : f.bend
    const seated = !fiend && root.position.y > 0
    bone((fiend ? 'Thigh' : 'Hip') + side).set(seated ? f.seated : 0, -sign * (seated ? f.straddle : f.swagger), 0)
  }
}

let assets: Promise<T.Group[]> | undefined
export async function finale(host: HTMLElement, fiendWon: boolean, count: number) {
  const renderer = resultRenderer()
  if (!renderer) return
  const loader = new GLTFLoader()
  assets ??= Promise.all(
    [new URL('./models/fiend.glb', import.meta.url), new URL('./models/gnome.glb', import.meta.url)].map(
      async (url) => (await loader.loadAsync(url.href)).scene,
    ),
  )
  const [monster, worker] = await assets
  if (!host.closest('dialog[open]')) return
  const scene = new T.Scene()
  const rim = new T.DirectionalLight(fiendWon ? POSES.fiend.rim : POSES.gnome.rim, PORTRAIT.rimPower)
  const sun = new T.DirectionalLight(PORTRAIT.sun, PORTRAIT.sunPower)
  sun.position.fromArray(PORTRAIT.sunAt)
  rim.position.fromArray(PORTRAIT.rimAt)
  scene.add(sun, rim, new T.HemisphereLight(PORTRAIT.sky, PORTRAIT.ground, PORTRAIT.skyPower))
  const half = f.span * f.half
  const camera = new T.OrthographicCamera(-half, half, half, -half, PORTRAIT.near, PORTRAIT.far)
  const layers = fiendWon ? [count] : f.pyramid[count]
  const pyramid = layers.length > 1
  const gnomeSize = pyramid
    ? layers.length > f.twoRows
      ? f.towerScale
      : f.twoRowScale
    : count >= f.crowded
      ? f.gnomeScale
      : f.soloScale
  const center = fiendWon ? f.center : f.partyCenter + (layers.length - 1) * f.tierCenter
  camera.position.set(0, center + f.cameraUp, f.cameraBack)
  camera.lookAt(0, center, 0)
  const winners: T.Object3D[] = []
  const shadow = new T.CircleGeometry(1, f.segments)
  const shade = new T.MeshBasicMaterial({ transparent: true, opacity: f.shadow, color: 0, depthWrite: false })
  const colors: T.Material[] = []
  for (let seat = 0; seat <= count; seat++) {
    const fiend = seat === 0
    const won = fiend === fiendWon
    const root = clone(fiend ? monster : worker)
    root.traverse((node) => {
      if (node instanceof T.SkinnedMesh) node.frustumCulled = false
      if (!fiend && node instanceof T.Mesh && node.material.name === 'Team') {
        node.material = node.material.clone()
        node.material.color.set(GNOME_COLORS[seat - 1])
        colors.push(node.material)
      }
    })
    let index = seat - 1
    let row = 0
    while (index >= layers[row]) {
      index -= layers[row]
      row++
    }
    const offset = fiend ? 0 : index - (layers[row] - 1) * f.half
    const x = offset * gnomeSize * (pyramid ? f.tierSpacing : f.spacing / f.gnomeScale)
    const z = won ? f.rankZ + Math.abs(offset) * f.arc : f.fallenZ - (seat % f.staggerPeriod) * f.stagger
    const size = fiend ? (won ? FIEND_SCALE : f.proneScale) : gnomeSize
    root.scale.setScalar(size)
    if (won) {
      root.position.set(x, row * f.tierHeight * size, z)
      root.rotation.y = fiend ? f.fiendYaw : -offset * f.arc
      winners.push(root)
    } else if (fiend) {
      root.rotation.y = f.proneYaw
      fallFiend(root, FIEND_FALL.duration, f.proneX, 0, f.proneZ)
    } else {
      root.rotation.y = offset * f.arc
      fall(root, GNOME_FALL.duration, x, 0, z)
    }
    scene.add(root)
    if (row) continue
    const pool = new T.Mesh(shadow, shade)
    pool.rotation.x = -FIEND_FALL.pitch
    pool.scale.set(fiend ? size : f.shadow * size, f.shadowDepth * size, 1)
    pool.position.set(x, 0, fiend && !won ? f.proneZ : z)
    scene.add(pool)
  }
  const canvas = renderer.domElement
  canvas.className = 'lineup'
  renderer.setSize(f.pixels, f.pixels, false)
  host.append(canvas)
  const start = performance.now()
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches
  let painted = false
  function draw() {
    if (!host.closest('dialog[open]') || canvas.parentElement !== host) {
      scene.traverse((node) => {
        if (node instanceof T.SkinnedMesh) node.skeleton.dispose()
      })
      for (const color of colors) color.dispose()
      shadow.dispose()
      shade.dispose()
      return
    }
    if (!still || !painted) {
      const phase = (performance.now() - start) * f.second * f.frequency
      for (const [i, root] of winners.entries()) flex(root, fiendWon, phase + i * f.stagger)
      renderer!.render(scene, camera)
      painted = true
    }
    requestAnimationFrame(draw)
  }
  draw()
}

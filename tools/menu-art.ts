// Draws the menu's still pictures into src/client/icons/: menu-gnome.png, menu-fiend.png, logo-fiend.png
// node tools/menu-art.ts   (run it again after changing the Gnome, the Fiend, GNOME_COLORS or the menu's look)
import { writeFile } from 'node:fs/promises'
import type { AnimationClip, Mesh, MeshStandardMaterial, Object3D } from 'three'
import { GNOME_COLORS } from '../src/client/consts.ts'
import { studio } from './studio.ts'

// Model, the picture's size in pixels, the team colour (Gnome only), the rim light's colour, the camera's yaw,
// how far the picture reaches from the middle as a share of the model's largest side, how far below the
// top the middle sits as a share of the model's height, and how far sideways it sits as a share of the largest side.
type Picture = {
  name: string
  file: string
  size: number
  team?: string
  rim: string
  yaw: number
  fit: number
  top: number
  across: number
}
const PICTURES: Picture[] = [
  {
    name: 'menu-gnome',
    file: 'art/gnome/model.glb',
    size: 640,
    team: GNOME_COLORS[0],
    rim: '#7fe8ff',
    yaw: 0.45,
    fit: 0.56,
    top: 0.5,
    across: 0,
  },
  {
    name: 'menu-fiend',
    file: 'art/fiend/model.glb',
    size: 640,
    rim: '#ff7a40',
    yaw: -0.45,
    fit: 0.56,
    top: 0.5,
    across: 0,
  },
  {
    name: 'logo-fiend',
    file: 'art/fiend/model.glb',
    size: 128,
    rim: '#ff7a40',
    yaw: -0.45,
    fit: 0.27,
    top: 0.19,
    across: 0.15,
  },
]
// Software drawing through studio.ts, as in player-logos.ts. Each picture is rendered at twice its size and drawn down.
let pictures: Record<string, string> = {}
await studio(
  async (page) => {
    pictures = await page.evaluate(
      async ({ list }) => {
        const T = await import('three')
        const loaderPath = '/examples/jsm/loaders/GLTFLoader.js'
        const { GLTFLoader } = await import(loaderPath)
        const renderer = new T.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true })
        const out: Record<string, string> = {}
        for (const { name, file, size, team, rim, yaw, fit, top, across } of list) {
          const { scene: model, animations } = await new GLTFLoader().loadAsync('/' + file)
          model.rotation.y = yaw
          const mixer = new T.AnimationMixer(model),
            idle = animations.find((clip: AnimationClip) => clip.name === 'Idle')
          if (idle) mixer.clipAction(idle).play()
          mixer.setTime(0.3)
          model.updateWorldMatrix(true, true)
          const box = new T.Box3().setFromObject(model, true),
            sides = box.getSize(new T.Vector3()),
            center = box.getCenter(new T.Vector3())
          if (team) {
            let painted = false
            model.traverse((node: Object3D) => {
              const material = (node as Mesh).material as MeshStandardMaterial | undefined
              if (material?.name !== 'Team') return
              material.color.set(team)
              painted = true
            })
            if (!painted) throw new Error(name + ' has no Team material')
          }
          const sun = new T.DirectionalLight('#fff0cb', 3.4),
            back = new T.DirectionalLight(rim, 3),
            scene = new T.Scene()
          sun.position.set(-5, 9, 7)
          back.position.set(6, 5, -6)
          scene.add(model, sun, back, new T.HemisphereLight('#e1faff', '#af9f85', 2))
          const side = Math.max(sides.x, sides.y),
            middle = new T.Vector3(center.x + across * side, box.max.y - sides.y * top, center.z),
            reach = fit * side
          const camera = new T.OrthographicCamera(-reach, reach, reach, -reach, 0.01, 100)
          camera.position.set(middle.x, middle.y + 3, middle.z + 14)
          camera.lookAt(middle)
          renderer.setSize(size * 2, size * 2)
          renderer.render(scene, camera)
          const small = Object.assign(document.createElement('canvas'), { width: size, height: size }),
            ctx = small.getContext('2d')!
          ctx.imageSmoothingQuality = 'high'
          ctx.drawImage(renderer.domElement, 0, 0, size, size)
          out[name] = small.toDataURL('image/png').split(',')[1]
        }
        return out
      },
      { list: PICTURES },
    )
  },
  (path) => (path.endsWith('.glb') ? '.' + path : undefined),
)
for (const [name, data] of Object.entries(pictures))
  await writeFile(`src/client/icons/${name}.png`, Buffer.from(data, 'base64'))
console.log(Object.keys(pictures).length + ' pictures')

// Draws the player logos of the top bar from the models: src/client/icons/logo-*.png
// node tools/player-logos.ts   (run it again after changing the Gnome, the Spirit, a Hound or GNOME_COLORS)
import { writeFile } from 'node:fs/promises'
import type { Bone, Mesh, MeshStandardMaterial, Object3D } from 'three'
import { GNOME_COLORS, HOUND_MODELS } from '../src/client/consts.ts'
import { studio } from './studio.ts'

// Model, half the picture's height as a part of the model's, how far the picture's middle sits
// below the top in halves, and the camera's sideways lean.
type Logo = { name: string; file: string; half: number; drop: number; lean: number }
const LOGOS: Logo[] = [
  { name: 'gnome', file: 'art/gnome/model.glb', half: 0.27, drop: 0.93, lean: 1.2 },
  { name: 'spirit', file: 'src/client/models/spirit.glb', half: 0.3, drop: 0.96, lean: 1.2 },
  { name: HOUND_MODELS[0], file: 'src/client/models/hellhound.glb', half: 0.4, drop: 0.98, lean: 0 },
  { name: HOUND_MODELS[1], file: 'src/client/models/mastiff.glb', half: 0.42, drop: 0.95, lean: 0 },
  { name: HOUND_MODELS[2], file: 'src/client/models/two-heads.glb', half: 0.47, drop: 0.92, lean: 0 },
]
// Software drawing through studio.ts, as in item-icons.ts.
let logos: Record<string, string> = {}
await studio(
  async (page) => {
    logos = await page.evaluate(
      async ({ list, colors }) => {
        const T = await import('three')
        const loaderPath = '/examples/jsm/loaders/GLTFLoader.js'
        const { GLTFLoader } = await import(loaderPath)
        const SIZE = 128
        const renderer = new T.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true })
        renderer.setSize(SIZE * 4, SIZE * 4)
        const small = Object.assign(document.createElement('canvas'), { width: SIZE, height: SIZE }),
          ctx = small.getContext('2d')!
        ctx.imageSmoothingQuality = 'high'
        const out: Record<string, string> = {}
        for (const { name, file, half, drop, lean } of list) {
          const { scene: model } = await new GLTFLoader().loadAsync('/' + file)
          model.updateWorldMatrix(true, true)
          const box = new T.Box3().setFromObject(model, true),
            reach = half * (box.max.y - box.min.y)
          const team: MeshStandardMaterial[] = []
          model.traverse((node: Object3D) => {
            const material = (node as Mesh).material as MeshStandardMaterial | undefined
            if (material?.name === 'Team') team.push(material)
            // Lowered arms keep the wrench out of the picture.
            if (name === 'gnome' && (node as Bone).isBone && /elbow|grip/i.test(node.name)) node.scale.setScalar(0.001)
          })
          const colored = name === 'gnome' || name === 'spirit'
          if (colored && !team.length) throw new Error(name + ' has no Team material')
          const sun = new T.DirectionalLight('#fff0cb', 3.4),
            scene = new T.Scene()
          sun.position.set(-5, 9, 7)
          scene.add(model, sun, new T.HemisphereLight('#e1faff', '#af9f85', 2.8))
          const middle = new T.Vector3(0, box.max.y - reach * drop, 0)
          const camera = new T.OrthographicCamera(-reach, reach, reach, -reach, 0.01, 50)
          camera.position.set(lean, middle.y + 1.2, 10)
          camera.lookAt(middle)
          for (const [i, color] of (colored ? colors : ['']).entries()) {
            const tone = new T.Color(color || undefined)
            for (const material of team) material.color.copy(tone)
            renderer.render(scene, camera)
            ctx.clearRect(0, 0, SIZE, SIZE)
            ctx.drawImage(renderer.domElement, 0, 0, SIZE, SIZE)
            out[name + (colored ? '-' + (i + 1) : '')] = small.toDataURL('image/png').split(',')[1]
          }
        }
        return out
      },
      { list: LOGOS, colors: GNOME_COLORS },
    )
  },
  (path) => (path.endsWith('.glb') ? '.' + path : undefined),
)
for (const [name, data] of Object.entries(logos))
  await writeFile(`src/client/icons/logo-${name}.png`, Buffer.from(data, 'base64'))
console.log(Object.keys(logos).length + ' logos')

// Draws the Fiend's items as icons from the models he wears, one for each form: src/client/icons/<item>-<form>.png
// Draws each unit's whole model as src/client/icons/unit-<model>.png, with its first level's marks shown.
// node tools/item-icons.ts   (run it again after changing a fiend-* or unit model)
import { writeFile } from 'node:fs/promises'
import type { Object3D } from 'three'
import { studio } from './studio.ts'

// Item, model file, nodes with # for the form, forms, then the camera's yaw and height and the picture's turn, in degrees.
type Item = [string, string, string[], number, number, number, number]
const ITEMS: Item[] = [
  ['claw', 'claws', ['Claw#R'], 3, -12, -32, 155],
  ['bracers', 'claws', ['Bracer#L'], 2, 50, 5, -35],
  ['armour', 'armour', ['Armour#'], 3, 15, -4, 0],
  ['pauldron', 'heart', ['Heart#L'], 2, 35, 20, 0],
  ['helmet', 'salve', ['Salve#'], 2, 25, 4, 0],
  ['boots', 'boots', ['Boots#L'], 3, 60, 15, 0],
  ['ring', 'ring', ['Ring#'], 1, 180, 55, 0],
  ['effigy', 'effigy', ['Effigy#'], 1, 0, -25, 0],
]
// Unit models from src/client/models/<model>.glb, drawn whole from the same camera.
const UNITS = [
  'mole',
  'armadillo',
  'lantern',
  'burrow',
  'library',
  'hall',
  'granary',
  'barrier',
  'tower-1',
  'tower-2',
  'tower-3',
  'wall-1',
  'wall-2',
  'wall-3',
  'mint-1',
  'mint-2',
  'shaft-1',
  'shaft-2',
  'sellsword-1',
  'sellsword-2',
  'market-1',
  'market-2',
  'market-3',
  'cart-1',
  'cart-2',
  'cart-3',
]
const UNIT_YAW = 30,
  UNIT_HEIGHT = 30
// Software drawing through studio.ts: a still picture has no clock to race.
let icons: Record<string, string> = {}
await studio(
  async (page) => {
    icons = await page.evaluate(
      async ({ items, units, yaw, height }) => {
        const T = await import('three')
        const loaderPath = '/examples/jsm/loaders/GLTFLoader.js'
        const { GLTFLoader } = await import(loaderPath)
        const SIZE = 128,
          DRAWN = 512,
          EDGE = 14,
          INK = '#0a1218'
        const renderer = new T.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true })
        renderer.setSize(DRAWN, DRAWN)
        // The board's lights, a little stronger so black steel reads on the dark panel.
        const sun = new T.DirectionalLight('#fff0cb', 3.2),
          sky = new T.HemisphereLight('#e1faff', '#af9f85', 2.6)
        const canvas = (size: number) => Object.assign(document.createElement('canvas'), { width: size, height: size })
        // Frames a rig from the camera's turn and draws it with a dark outline. Returns the PNG as base64.
        const picture = (rig: Object3D, turnYaw: number, turnHeight: number, roll: number) => {
          const scene = new T.Scene(),
            rad = T.MathUtils.degToRad
          rig.quaternion
            .setFromEuler(new T.Euler(rad(turnHeight), 0, rad(roll)))
            .multiply(new T.Quaternion().setFromEuler(new T.Euler(0, rad(-turnYaw), 0)))
          sun.position.set(-5, 9, 7)
          scene.add(rig, sun, sky)
          const box = new T.Box3().setFromObject(rig, true),
            mid = box.getCenter(new T.Vector3()),
            size = box.getSize(new T.Vector3())
          const half = ((Math.max(size.x, size.y) / 2) * DRAWN) / (DRAWN - 4 * EDGE)
          const camera = new T.OrthographicCamera(-half, half, half, -half, 0.1, 50)
          camera.position.set(mid.x, mid.y, mid.z + 20)
          renderer.render(scene, camera)
          const flat = canvas(DRAWN),
            ink = flat.getContext('2d')!
          ink.drawImage(renderer.domElement, 0, 0)
          ink.globalCompositeOperation = 'source-in'
          ink.fillStyle = INK
          ink.fillRect(0, 0, DRAWN, DRAWN)
          const icon = canvas(SIZE),
            ctx = icon.getContext('2d')!
          ctx.imageSmoothingQuality = 'high'
          ctx.scale(SIZE / DRAWN, SIZE / DRAWN)
          for (let a = 0; a < 24; a++)
            ctx.drawImage(flat, Math.cos((a * Math.PI) / 12) * EDGE, Math.sin((a * Math.PI) / 12) * EDGE)
          ctx.drawImage(renderer.domElement, 0, 0)
          return icon.toDataURL('image/png').split(',')[1]
        }
        const out: Record<string, string> = {}
        for (const [item, file, nodes, forms, turnYaw, turnHeight, roll] of items) {
          const { scene: model } = await new GLTFLoader().loadAsync('/fiend-' + file + '.glb')
          for (let form = 1; form <= forms; form++) {
            const rig = new T.Group(),
              shown = nodes.map((n: string) => n.replace('#', String(form)))
            model.updateWorldMatrix(true, true)
            for (const name of shown) {
              const node = model.getObjectByName(name),
                copy = node.clone()
              node.matrixWorld.decompose(copy.position, copy.quaternion, copy.scale)
              copy.visible = true
              rig.add(copy)
            }
            out[item + '-' + form] = picture(rig, turnYaw, turnHeight, roll)
          }
        }
        // A whole unit is added as loaded, not cloned, so a skeleton (mole, sellsword) keeps its bindings.
        // Only the first level's marks show, as on the board: Rank1 and Helmet1.
        for (const name of units) {
          const { scene: model } = await new GLTFLoader().loadAsync('/' + name + '.glb')
          model.traverse((node: Object3D) => {
            const part = /^(Rank|Helmet)(\d)$/.exec(node.name)
            if (part) node.visible = part[2] === '1'
          })
          const rig = new T.Group()
          rig.add(model)
          out['unit-' + name] = picture(rig, yaw, height, 0)
        }
        return out
      },
      { items: ITEMS, units: UNITS, yaw: UNIT_YAW, height: UNIT_HEIGHT },
    )
  },
  (path) => (path.endsWith('.glb') ? 'src/client/models' + path : undefined),
)
for (const [name, data] of Object.entries(icons))
  await writeFile(`src/client/icons/${name}.png`, Buffer.from(data, 'base64'))
console.log(Object.keys(icons).length + ' icons')

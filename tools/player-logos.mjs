// Draws the player logos of the top bar from the models: src/client/icons/logo-*.png
// node tools/player-logos.mjs   (run it again after changing the Gnome, the Spirit, a Hound or GNOME_COLORS)
import { resolve } from 'node:path'
import { writeFile } from 'node:fs/promises'
import { chromium } from 'playwright'
import { GNOME_COLORS, HOUND_MODELS } from '../src/client/consts.ts'

// Model, half the picture's height as a part of the model's, how far the picture's middle sits
// below the top in halves, and the camera's sideways lean.
const LOGOS = [
  { name: 'gnome', file: 'art/gnome/model.glb', half: 0.27, drop: 0.93, lean: 1.2 },
  { name: 'spirit', file: 'src/client/models/spirit.glb', half: 0.3, drop: 0.96, lean: 1.2 },
  { name: HOUND_MODELS[0], file: 'src/client/models/hellhound.glb', half: 0.4, drop: 0.98, lean: 0 },
  { name: HOUND_MODELS[1], file: 'src/client/models/mastiff.glb', half: 0.42, drop: 0.95, lean: 0 },
  { name: HOUND_MODELS[2], file: 'src/client/models/two-heads.glb', half: 0.47, drop: 0.92, lean: 0 },
]
// Software drawing, as in item-icons.mjs.
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] })
try {
  const page = await browser.newPage()
  await page.route('http://art.local/**', (route) => {
    const file = new URL(route.request().url()).pathname
    if (file === '/') return route.fulfill({ contentType: 'text/html', body: '<script type="importmap">{"imports":{"three":"/build/three.module.js"}}</script>' })
    return route.fulfill({ path: resolve((file.endsWith('.glb') ? '.' : 'node_modules/three') + file) })
  })
  await page.goto('http://art.local/')
  const logos = await page.evaluate(async ({ list, colors }) => {
    const T = await import('three')
    const { GLTFLoader } = await import('/examples/jsm/loaders/GLTFLoader.js')
    const SIZE = 128
    const renderer = new T.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true })
    renderer.setSize(SIZE * 4, SIZE * 4)
    const small = Object.assign(document.createElement('canvas'), { width: SIZE, height: SIZE }), ctx = small.getContext('2d')
    ctx.imageSmoothingQuality = 'high'
    const out = {}
    for (const { name, file, half, drop, lean } of list) {
      const { scene: model } = await new GLTFLoader().loadAsync('/' + file)
      model.updateWorldMatrix(true, true)
      const box = new T.Box3().setFromObject(model, true), reach = half * (box.max.y - box.min.y)
      const team = []
      model.traverse((node) => {
        if (node.material?.name === 'Team') team.push(node.material)
        // Lowered arms keep the wrench out of the picture.
        if (name === 'gnome' && node.isBone && /elbow|grip/i.test(node.name)) node.scale.setScalar(0.001)
      })
      const colored = name === 'gnome' || name === 'spirit'
      if (colored && !team.length) throw new Error(name + ' has no Team material')
      const sun = new T.DirectionalLight('#fff0cb', 3.4), scene = new T.Scene()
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
  }, { list: LOGOS, colors: GNOME_COLORS })
  for (const [name, data] of Object.entries(logos)) await writeFile(`src/client/icons/logo-${name}.png`, Buffer.from(data, 'base64'))
  console.log(Object.keys(logos).length + ' logos')
} finally {
  await browser.close()
}

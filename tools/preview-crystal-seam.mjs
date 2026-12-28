import { chromium } from 'playwright'
import { resolve } from 'node:path'
import { existsSync } from 'node:fs'
import { writeFile } from 'node:fs/promises'

const assets = Object.fromEntries(['crystal-seam', 'mole', 'barrier', 'gold-seam'].map((name) => {
  const finished = `src/client/models/${name}.glb`
  return [`/${name}.glb`, existsSync(finished) ? finished : `art/${name}/draft.glb`]
}))
const goldDraft = assets['/gold-seam.glb'].includes('draft')
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] })
try {
  const page = await browser.newPage()
  await page.route('http://art.local/**', (route) => {
    const file = new URL(route.request().url()).pathname
    return file === '/' ? route.fulfill({ contentType: 'text/html', body: '<script type="importmap">{"imports":{"three":"/build/three.module.js"}}</script>' })
      : route.fulfill({ path: resolve(assets[file] ?? 'node_modules/three' + file) })
  })
  await page.goto('http://art.local/')
  const result = await page.evaluate(async (goldDraft) => {
    const T = await import('three')
    const { GLTFLoader } = await import('/examples/jsm/loaders/GLTFLoader.js')
    const loader = new GLTFLoader()
    const { scene: crystal, animations } = await loader.loadAsync('/crystal-seam.glb')
    crystal.updateMatrixWorld(true)
    const meshes = []
    crystal.traverse((node) => { if (node.isMesh) meshes.push(node) })
    const bounds = new T.Box3().setFromObject(crystal, true)
    const size = bounds.getSize(new T.Vector3())
    if (animations.length || meshes.length !== 1 || !meshes[0].geometry.attributes.color || Math.abs(bounds.min.y) > 1e-5) throw Error('Expected grounded, painted static mesh')
    if (size.x < .90 || size.x > 1 || size.y < 1.75 || size.y > 2.5) throw Error('Crystal seam outside target dimensions')

    const renderer = new T.WebGLRenderer({ antialias: true, alpha: true })
    const scene = new T.Scene()
    const sun = new T.DirectionalLight('#fff0cb', 2.3)
    sun.position.set(-5, 9, 5)
    scene.add(crystal, sun, new T.HemisphereLight('#e1faff', '#af9f85', 1.72))
    const sheet = document.createElement('canvas')
    sheet.width = 1260; sheet.height = 950
    const ctx = sheet.getContext('2d')
    ctx.fillStyle = '#efeada'; ctx.fillRect(0, 0, sheet.width, sheet.height)
    ctx.fillStyle = '#173935'; ctx.fillRect(0, 0, 1260, 84)
    ctx.fillStyle = '#fff4d8'; ctx.font = 'bold 40px DejaVu Serif'; ctx.fillText('Crystal Seam', 30, 55)
    ctx.textAlign = 'right'; ctx.font = 'bold 20px DejaVu Sans Mono'; ctx.fillStyle = '#e6bc74'; ctx.fillText('THORNHOLD   /   TERRAIN STUDY', 1226, 52)
    const renderView = (width, height, span, yaw, tilt, target, x, y, dw = width, dh = height) => {
      renderer.setSize(width, height)
      const vertical = span * height / width
      const camera = new T.OrthographicCamera(-span/2, span/2, vertical/2, -vertical/2, .1, 150)
      camera.position.set(Math.sin(yaw) * 10, Math.tan(tilt) * 10, Math.cos(yaw) * 10).add(target)
      camera.lookAt(target)
      renderer.render(scene, camera)
      ctx.drawImage(renderer.domElement, x, y, dw, dh)
    }
    const label = (text, x, y, color = '#28524b') => {
      ctx.fillStyle = color; ctx.font = 'bold 18px DejaVu Sans Mono'; ctx.textAlign = 'center'; ctx.fillText(text, x, y)
    }
    for (const [i, [yaw, tilt, title]] of [[0, 4, 'FRONT'], [90, 4, 'SIDE'], [38, 24, 'DIAGONAL']].entries()) {
      renderView(840, 840, 2.85, yaw*Math.PI/180, tilt*Math.PI/180, new T.Vector3(0, 1.1, 0), i * 420, 84, 420, 420)
      label(title, i * 420 + 210, 496)
    }

    // Board scale views are rendered at their literal pixel density, with
    // variations in yaw so the three tip outline can be evaluated across instances.
    scene.background = new T.Color('#314b47')
    const cluster = new T.Group()
    const angles = [0, Math.PI/3, Math.PI*2/3, Math.PI]
    for (const [i, angle] of angles.entries()) {
      const instance = crystal.clone()
      instance.rotation.y = angle; instance.position.x = (i - 1.5) * 1.3
      cluster.add(instance)
    }
    scene.remove(crystal); scene.add(cluster)
    const boardTilt = Math.asin(.824)
    renderView(390, 145, 390/32, 0, boardTilt, new T.Vector3(0, .6, 0), 15, 520)
    label('32 PX/TILE · INSTANCE YAW', 210, 687)
    renderView(390, 145, 390/20, 0, boardTilt, new T.Vector3(0, .6, 0), 15, 707)
    label('20 PX/TILE', 210, 882)
    scene.remove(cluster)

    // The acceptance shot uses the exported neighboring assets where available.
    const [{ scene: mole }, { scene: barrier }, { scene: gold }] = await Promise.all(['mole', 'barrier', 'gold-seam'].map((name) => loader.loadAsync(`/${name}.glb`)))
    if (goldDraft) {
      gold.updateMatrixWorld(true)
      const box = new T.Box3().setFromObject(gold, true), dimensions = box.getSize(new T.Vector3()), center = box.getCenter(new T.Vector3())
      gold.scale.set(1/dimensions.x, 1.78/dimensions.y, .82/dimensions.z)
      gold.position.set(-center.x*gold.scale.x, -box.min.y*gold.scale.y, -center.z*gold.scale.z)
    }
    crystal.position.set(-.15, 0, .25); mole.position.set(-1.15, 0, .25); mole.rotation.y = Math.PI/2
    barrier.position.set(1.65, 0, -.45); gold.position.x -= 2.65; gold.position.z -= .65
    scene.add(crystal, mole, barrier, gold)
    scene.background = new T.Color('#3b524f'); scene.fog = new T.Fog('#3b524f', 15.8, 24)
    const tiles = new T.Group()
    for (let x = -6; x <= 6; x++) for (let y = -5; y <= 5; y++) {
      const tile = new T.Mesh(new T.PlaneGeometry(.985, .985), new T.MeshStandardMaterial({ color: (x+y)%2 ? '#526c63' : '#587368', roughness: 1 }))
      tile.rotation.x = -Math.PI/2; tile.position.set(x+.35, -.004, y+.15); tiles.add(tile)
    }
    scene.add(tiles)
    renderView(840, 360, 8.9, 0, boardTilt, new T.Vector3(-.2, 1.0, -.25), 420, 520)
    label('FOG · GOLD SEAM / MOLE / CRYSTAL SEAM / BARRIER', 840, 903)
    if (goldDraft) label('Gold seam study proxy', 840, 928)
    return { png: sheet.toDataURL(), stats: { size: size.toArray(), minimum: bounds.min.toArray(), mesh: meshes[0].name,
      triangles: (meshes[0].geometry.index?.count ?? meshes[0].geometry.attributes.position.count)/3,
      material: meshes[0].material.name, color: meshes[0].geometry.attributes.color.count, clips: animations.map((a) => [a.name, a.duration]) } }
  }, goldDraft)
  console.log(result.stats, { assets })
  await writeFile('art/crystal-seam/preview.png', Buffer.from(result.png.split(',')[1], 'base64'))
} finally {
  await browser.close()
}

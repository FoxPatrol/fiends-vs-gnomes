import { chromium } from 'playwright'
import { resolve } from 'node:path'
import { existsSync } from 'node:fs'
import { writeFile } from 'node:fs/promises'

const neighbors = ['crystal-seam', 'gold-pickup', 'mole']
const models = { 'gold-seam': 'src/client/models/gold-seam.glb' }
for (const name of neighbors) {
  const built = 'src/client/models/' + name + '.glb'
  models[name] = existsSync(built) ? built : 'art/' + name + '/draft.glb'
}
const drafts = neighbors.filter(name => models[name].endsWith('/draft.glb'))

const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] })
try {
  const page = await browser.newPage()
  await page.route('http://art.local/**', route => {
    const file = new URL(route.request().url()).pathname
    return file === '/' ? route.fulfill({
      contentType: 'text/html',
      body: '<script type="importmap">{"imports":{"three":"/build/three.module.js"}}</script>',
    }) : route.fulfill({ path: resolve(models[file.slice(1, -4)] ?? 'node_modules/three' + file) })
  })
  await page.goto('http://art.local/')
  const { png, report } = await page.evaluate(async drafts => {
    const T = await import('three')
    const { GLTFLoader } = await import('/examples/jsm/loaders/GLTFLoader.js')
    const loader = new GLTFLoader()
    const { scene: model, animations } = await loader.loadAsync('/gold-seam.glb')
    model.updateMatrixWorld(true)
    const bounds = new T.Box3().setFromObject(model, true)
    const size = bounds.getSize(new T.Vector3())
    const meshes = []
    const nodes = []
    model.traverse(o => {
      if (o.name) nodes.push(o.name)
      if (o.isMesh) meshes.push(o)
    })
    const triangles = meshes.reduce((sum, o) => sum + (o.geometry.index?.count ?? o.geometry.attributes.position.count)/3, 0)
    if (animations.length || meshes.length !== 1 || !meshes[0].geometry.attributes.color ||
        !meshes[0].material.vertexColors || Math.abs(bounds.min.y) > 1e-5 ||
        size.x > 1.01 || size.z > 1.01 || size.y < 1.75 || size.y > 2.2)
      throw new Error('Invalid exported terrain asset')

    const render = new T.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true })
    const key = new T.DirectionalLight('#fff0cb', 2.3)
    key.position.set(-5, 9, 5)
    const scene = new T.Scene()
    scene.add(model, key, new T.HemisphereLight('#e1faff', '#af9f85', 1.72))

    const sheet = document.createElement('canvas')
    sheet.width = 1260
    sheet.height = 1080
    const ctx = sheet.getContext('2d')
    ctx.fillStyle = '#efeada'
    ctx.fillRect(0, 0, sheet.width, sheet.height)
    ctx.fillStyle = '#173935'
    ctx.fillRect(0, 0, sheet.width, 84)
    ctx.fillStyle = '#fff4d8'
    ctx.font = 'bold 40px DejaVu Serif'
    ctx.fillText('Gold Seam', 30, 56)
    ctx.font = 'bold 20px DejaVu Sans Mono'
    ctx.fillStyle = '#e6bc74'
    ctx.textAlign = 'right'
    ctx.fillText('THORNHOLD   /   TERRAIN STUDY', 1226, 52)
    ctx.textAlign = 'center'
    ctx.fillStyle = '#28524b'

    function view(x, y, width, height, target, yaw, tilt, pixelsPerTile, grayscale = false) {
      render.setSize(width, height)
      const halfW = width / pixelsPerTile / 2
      const halfH = height / pixelsPerTile / 2
      const camera = new T.OrthographicCamera(-halfW, halfW, halfH, -halfH, .1, 100)
      const a = yaw * Math.PI / 180, b = tilt * Math.PI / 180
      camera.position.set(Math.sin(a) * Math.cos(b) * 10, Math.sin(b) * 10, Math.cos(a) * Math.cos(b) * 10).add(target)
      camera.lookAt(target)
      render.render(scene, camera)
      ctx.save()
      if (grayscale) ctx.filter = 'grayscale(100%)'
      ctx.drawImage(render.domElement, x, y)
      ctx.restore()
    }
    const target = new T.Vector3(0, size.y / 2, 0)
    for (const [i, yaw, tilt, label] of [[0, 0, 5, 'FRONT'], [1, 90, 5, 'SIDE'], [2, 35, 40, 'ELEVATED DIAGONAL']]) {
      view(i * 420, 88, 420, 375, target, yaw, tilt, 152)
      ctx.fillText(label, i * 420 + 210, 485)
    }
    ctx.strokeStyle = '#d7cfbb'
    ctx.beginPath()
    ctx.moveTo(32, 500)
    ctx.lineTo(1228, 500)
    ctx.stroke()

    // Show an alternate cell yaw, grayscale facets, and actual board-angle pixels.
    model.rotation.y = Math.PI / 2
    view(0, 505, 315, 260, target, 0, 55.5, 124, true)
    ctx.fillText('90° YAW / GRAYSCALE', 157, 782)
    const boardSize = 32
    model.rotation.y = 0
    const floor = new T.Group()
    const stone = new T.MeshLambertMaterial({ color: '#667663' })
    const stoneAlt = new T.MeshLambertMaterial({ color: '#707e68' })
    for (let x = -3; x <= 3; x++) for (let z = -2; z <= 2; z++) {
      const tile = new T.Mesh(new T.BoxGeometry(.98, .07, .98), (x + z) % 2 === 0 ? stone : stoneAlt)
      tile.position.set(x, -.035, z)
      floor.add(tile)
    }
    scene.add(floor)
    for (const [x, z, turn] of [[-1, 0, Math.PI/2], [1, 0, Math.PI], [0, -1, 3*Math.PI/2]]) {
      const copy = model.clone()
      copy.position.set(x, 0, z)
      copy.rotation.y = turn
      scene.add(copy)
      copy.userData.sample = true
    }
    view(340, 540, 240, 200, new T.Vector3(0, .45, 0), 0, 55.5, boardSize)
    ctx.fillText('32 PX / TILE', 460, 782)
    view(590, 540, 240, 200, new T.Vector3(0, .45, 0), 0, 55.5, 18)
    ctx.fillText('18 PX / TILE', 710, 782)
    scene.children.filter(o => o.userData.sample).forEach(o => o.visible = false)
    floor.visible = false
    model.rotation.y = Math.PI
    view(880, 505, 315, 260, target, 0, 55.5, 124)
    ctx.fillText('180° YAW', 1037, 782)
    floor.visible = true
    scene.children.filter(o => o.userData.sample).forEach(o => scene.remove(o))
    model.rotation.y = .32
    const acceptance = [
      ['crystal-seam', -1.05, 0, [.95, 2.25]],
      ['gold-pickup', 2, 0, [.6, .5]],
      ['mole', 1.05, .95, [.85, 1.5]],
    ]
    for (const [name, x, z, dimensions] of acceptance) {
      const { scene: neighbor } = await loader.loadAsync('/' + name + '.glb')
      if (drafts.includes(name)) {
        const box = new T.Box3().setFromObject(neighbor, true)
        const extent = box.getSize(new T.Vector3())
        const center = box.getCenter(new T.Vector3())
        const sx = dimensions[0] / Math.max(extent.x, extent.z)
        const sy = dimensions[1] / extent.y
        neighbor.scale.set(sx, sy, sx)
        neighbor.position.set(x - center.x * sx, -box.min.y * sy, z - center.z * sx)
      } else {
        neighbor.position.set(x, 0, z)
      }
      scene.add(neighbor)
    }

    // Acceptance scene uses an enlarged board crop, and a real-size companion.
    view(32, 810, 790, 222, new T.Vector3(.35, .9, .3), 0, 55.5, 88)
    view(866, 825, 338, 192, new T.Vector3(.35, .75, .3), 0, 55.5, 32)
    ctx.fillStyle = '#28524b'
    ctx.fillText('ACCEPTANCE  /  CRYSTAL, GOLD SEAM, PICKUP, MOLE', 427, 1054)
    ctx.fillText('BOARD SCALE', 1035, 1054)
    return {
      png: sheet.toDataURL(),
      report: { nodes, triangles, dimensions: size.toArray(), min: bounds.min.toArray(),
        max: bounds.max.toArray(), clips: animations.map(a => [a.name, a.duration]),
        attributes: Object.keys(meshes[0].geometry.attributes), material: meshes[0].material.name, drafts },
    }
  }, drafts)
  console.log(JSON.stringify(report, null, 2))
  await writeFile('art/gold-seam/preview.png', Buffer.from(png.split(',')[1], 'base64'))
} finally {
  await browser.close()
}


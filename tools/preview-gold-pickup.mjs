import { chromium } from 'playwright'
import { resolve } from 'node:path'
import { writeFile } from 'node:fs/promises'

const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] })
try {
  const page = await browser.newPage()
  await page.route('http://art.local/**', (route) => {
    const file = new URL(route.request().url()).pathname
    if (file === '/') return route.fulfill({ contentType: 'text/html', body: '<script type="importmap">{"imports":{"three":"/build/three.module.js"}}</script>' })
    const path = file.endsWith('.glb') ? 'src/client/models' + file : 'node_modules/three' + file
    return route.fulfill({ path: resolve(path) })
  })
  await page.goto('http://art.local/')
  const result = await page.evaluate(async () => {
    const T = await import('three')
    const { GLTFLoader } = await import('/examples/jsm/loaders/GLTFLoader.js')
    const loader = new GLTFLoader()
    const { scene: model, animations } = await loader.loadAsync('/gold-pickup.glb')
    const { scene: seam } = await loader.loadAsync('/gold-seam.glb')
    const { scene: warden, animations: wardenClips } = await loader.loadAsync('/warden.glb')
    const scene = new T.Scene()
    const renderer = new T.WebGLRenderer({ antialias: true, alpha: true })
    renderer.setPixelRatio(1)
    const light = new T.DirectionalLight('#fff0cb', 2.3)
    light.position.set(-5, 9, 5)
    scene.add(model, light, new T.HemisphereLight('#e1faff', '#af9f85', 1.72))
    model.updateMatrixWorld(true)
    const bounds = new T.Box3().setFromObject(model, true)
    const meshes = []
    model.traverse(o => { if (o.isMesh) meshes.push(o) })
    if (animations.length || meshes.length !== 1 || !meshes[0].geometry.attributes.color || meshes[0].isSkinnedMesh) throw new Error('Invalid static pickup mesh')
    const audit = { bounds: bounds.getSize(new T.Vector3()).toArray(), min: bounds.min.toArray(), triangles: meshes[0].geometry.index.count / 3, node: meshes[0].name, material: meshes[0].material.name, color: meshes[0].geometry.attributes.color.count, clips: animations.map(a => a.name) }
    const camera = new T.OrthographicCamera()
    const sheet = document.createElement('canvas')
    sheet.width = 1260
    sheet.height = 972
    const ctx = sheet.getContext('2d')
    ctx.fillStyle = '#efeada'
    ctx.fillRect(0, 0, sheet.width, sheet.height)
    ctx.fillStyle = '#173935'
    ctx.fillRect(0, 0, sheet.width, 84)
    ctx.font = 'bold 40px DejaVu Serif'
    ctx.fillStyle = '#fff4d8'
    ctx.fillText('Gold Pickup', 30, 56)
    ctx.font = 'bold 20px DejaVu Sans Mono'
    ctx.textAlign = 'right'
    ctx.fillStyle = '#e6bc74'
    ctx.fillText('THORNHOLD   /   STATIC DROP', 1226, 52)
    const tilt = Math.asin(.824)
    function drawModel(x, y, width, height, pxPerTile, yaw, elevation, target, clear = '#efeada') {
      renderer.setSize(width, height)
      renderer.setClearColor(clear, 1)
      camera.left = -width / pxPerTile / 2
      camera.right = width / pxPerTile / 2
      camera.top = height / pxPerTile / 2
      camera.bottom = -height / pxPerTile / 2
      camera.near = .1
      camera.far = 50
      camera.position.set(Math.sin(yaw) * Math.cos(elevation), Math.sin(elevation), Math.cos(yaw) * Math.cos(elevation)).multiplyScalar(15).add(target)
      camera.lookAt(target)
      camera.updateProjectionMatrix()
      renderer.render(scene, camera)
      ctx.drawImage(renderer.domElement, x, y)
    }
    function label(x, y, value) {
      ctx.font = 'bold 20px DejaVu Sans Mono'
      ctx.textAlign = 'center'
      ctx.fillStyle = '#28524b'
      ctx.fillText(value, x, y)
    }
    for (const [i, yaw, angle, name] of [[0, 0, 0, 'FRONT'], [1, Math.PI/2, 0, 'SIDE'], [2, .60, .52, 'DIAGONAL']]) {
      drawModel(i*420, 84, 420, 380, 510, yaw, angle, new T.Vector3(0, .235, 0))
      label(i*420+210, 505, name)
    }
    const board = new T.Group()
    const tile = new T.PlaneGeometry(1, 1)
    for (let x = -6; x <= 6; x++) for (let z = -6; z <= 6; z++) {
      const ground = new T.Mesh(tile, new T.MeshStandardMaterial({ color: (x+z)%2 === 0 ? '#637350' : '#596a4c' }))
      ground.rotation.x = -Math.PI/2
      ground.position.set(x, -.005, z)
      board.add(ground)
    }
    scene.add(board)
    const ring = new T.Mesh(new T.RingGeometry(.278,.29,40), new T.MeshBasicMaterial({ color: '#ffcb60', side: T.DoubleSide }))
    ring.position.y = .002
    ring.rotation.x = -Math.PI/2
    scene.add(ring)
    const cameraTarget = new T.Vector3(0, .12, 0)
    drawModel(20, 545, 380, 350, 425, 0, tilt, cameraTarget, '#102029')
    label(210, 928, 'BOARD ANGLE / RING')
    scene.add(seam, warden)
    seam.position.set(-1.3, 0, -.2)
    warden.position.set(.9, 0, -.25)
    warden.rotation.y = Math.PI / 2
    const mixer = new T.AnimationMixer(warden)
    const walk = wardenClips.find(a => a.name === 'Walk')
    if (walk) { mixer.clipAction(walk).play(); mixer.setTime(.25) }
    const contextTarget = new T.Vector3(-.2,.92,0)
    function acceptance(x, text) {
      drawModel(x+15, 550, 390, 212, 78, 0, tilt, contextTarget, '#102029')
      drawModel(x+15, 778, 190, 100, 32, 0, tilt, contextTarget, '#102029')
      drawModel(x+215, 778, 190, 100, 24, 0, tilt, contextTarget, '#102029')
      label(x+110, 904, '32 PX/TILE')
      label(x+310, 904, '24 PX/TILE')
      label(x+210, 946, text)
    }
    acceptance(420, 'DROP PRESENT')
    warden.position.x = 1.35
    if (walk) mixer.setTime(.66)
    model.removeFromParent()
    ring.removeFromParent()
    acceptance(840, 'DROP COLLECTED')
    // Compare the post-removal framebuffer to the same scene with a hidden pickup.
    const after = renderer.domElement.toDataURL()
    scene.add(model, ring)
    model.visible = ring.visible = false
    renderer.render(scene, camera)
    if (after !== renderer.domElement.toDataURL()) throw new Error('Removal left visible artifacts')
    audit.removal = 'Identical framebuffer after removal and hidden instance'
    return { png: sheet.toDataURL(), audit }
  })
  await writeFile('art/gold-pickup/preview.png', Buffer.from(result.png.split(',')[1], 'base64'))
  console.log(result.audit)
} finally {
  await browser.close()
}

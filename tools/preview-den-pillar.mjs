import { chromium } from 'playwright'
import { resolve } from 'node:path'
import { writeFile } from 'node:fs/promises'

const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] })
try {
  const page = await browser.newPage()
  await page.route('http://art.local/**', (route) => {
    const file = new URL(route.request().url()).pathname
    const files = {
      '/den-pillar.glb': 'src/client/models/den-pillar.glb',
      '/ravager.glb': 'src/client/models/ravager.glb',
      '/ramp-beacon.glb': 'art/ramp-beacon/draft.glb',
    }
    return file === '/'
      ? route.fulfill({
          contentType: 'text/html',
          body: '<script type="importmap">{"imports":{"three":"/build/three.module.js"}}</script>',
        })
      : route.fulfill({ path: resolve(files[file] ?? 'node_modules/three' + file) })
  })
  await page.goto('http://art.local/')
  const result = await page.evaluate(async () => {
    const T = await import('three')
    const { GLTFLoader } = await import('/examples/jsm/loaders/GLTFLoader.js')
    const loader = new GLTFLoader()
    const { scene: pillar, animations } = await loader.loadAsync('/den-pillar.glb')
    const { scene: ravager, animations: actorClips } = await loader.loadAsync('/ravager.glb')
    const { scene: beacon } = await loader.loadAsync('/ramp-beacon.glb')
    pillar.updateMatrixWorld(true)
    const bounds = new T.Box3().setFromObject(pillar, true)
    const size = bounds.getSize(new T.Vector3()).toArray()
    const nodes = [], materials = new Set()
    let triangles = 0
    pillar.traverse((object) => {
      if (!object.isMesh) return
      nodes.push(object.name)
      if (!object.geometry.hasAttribute('color') || object.isSkinnedMesh) throw Error('Expected static vertex paint')
      triangles += (object.geometry.index?.count ?? object.geometry.attributes.position.count) / 3
      materials.add(object.material.name)
    })
    if (nodes.length !== 1 || materials.size !== 1 || animations.length || Math.abs(bounds.min.y) > 1e-5 ||
        size.some((value, i) => Math.abs(value - [1.2, 3.2, 1.2][i]) > 0.01)) throw Error('Pillar export mismatch')

    const scene = new T.Scene()
    const renderer = new T.WebGLRenderer({ antialias: true, alpha: true })
    const light = new T.DirectionalLight('#fff0cb', 2.3)
    light.position.set(-5, 9, 5)
    scene.add(light, new T.HemisphereLight('#e1faff', '#af9f85', 1.72))
    const camera = new T.OrthographicCamera()
    camera.near = 0.1
    camera.far = 100

    const sheet = document.createElement('canvas')
    sheet.width = 1260
    sheet.height = 954
    const ctx = sheet.getContext('2d')
    ctx.fillStyle = '#efeada'
    ctx.fillRect(0, 0, sheet.width, sheet.height)
    ctx.fillStyle = '#173935'
    ctx.fillRect(0, 0, sheet.width, 84)
    ctx.fillStyle = '#fff4d8'
    ctx.font = 'bold 40px DejaVu Serif'
    ctx.fillText('Den pillar', 30, 56)
    ctx.textAlign = 'right'
    ctx.font = 'bold 20px DejaVu Sans Mono'
    ctx.fillStyle = '#e6bc74'
    ctx.fillText('THORNHOLD   /   TERRAIN STUDY', 1226, 52)

    function render(x, y, w, h, pixelsPerTile, yaw, tilt, target, label, background) {
      renderer.setSize(w * 2, h * 2)
      camera.left = -w / (2 * pixelsPerTile)
      camera.right = -camera.left
      camera.bottom = -h / (2 * pixelsPerTile)
      camera.top = -camera.bottom
      const a = yaw * Math.PI / 180, b = tilt * Math.PI / 180
      camera.position.set(20 * Math.sin(a) * Math.cos(b), 20 * Math.sin(b), 20 * Math.cos(a) * Math.cos(b)).add(target)
      camera.lookAt(target)
      camera.updateProjectionMatrix()
      scene.background = background ? new T.Color(background) : null
      renderer.render(scene, camera)
      ctx.drawImage(renderer.domElement, x, y, w, h)
      ctx.fillStyle = '#28524b'
      ctx.textAlign = 'center'
      ctx.fillText(label, x + w / 2, y + h + 24)
    }

    scene.add(pillar)
    for (const [i, yaw, tilt, label] of [[0, 0, 4, 'FRONT'], [1, 90, 4, 'SIDE'], [2, 38, 25, 'DIAGONAL']]) {
      render(i * 420, 84, 420, 360, 96, yaw, tilt, new T.Vector3(0, 1.6, 0), label)
    }
    scene.remove(pillar)
    const den = new T.Group()
    for (const x of [-5, 5]) for (const z of [-5, 5]) {
      const marker = pillar.clone()
      marker.position.set(x, 0, z)
      den.add(marker)
    }
    const ground = new T.Mesh(new T.PlaneGeometry(26, 26), new T.MeshBasicMaterial({ color: '#33443d' }))
    ground.rotation.x = -Math.PI / 2
    ground.position.y = -0.02
    den.add(ground)
    for (const radius of [2.4, 4.6, 5]) {
      const ring = new T.Mesh(new T.RingGeometry(radius - 0.026, radius + 0.026, 96), new T.MeshBasicMaterial({ color: '#ed955e' }))
      ring.rotation.x = -Math.PI / 2
      den.add(ring)
    }
    ravager.scale.setScalar(0.9)
    const mixer = new T.AnimationMixer(ravager)
    mixer.clipAction(actorClips.find((clip) => clip.name === 'Idle')).play()
    mixer.setTime(0)
    den.add(ravager)
    scene.add(den)
    const gameTilt = Math.asin(0.824) * 180 / Math.PI
    render(20, 514, 540, 384, 32, 0, gameTilt, new T.Vector3(0, 0.9, 0), 'DEN  /  32 PX PER TILE', '#33443d')
    render(585, 514, 300, 225, 20, 0, gameTilt, new T.Vector3(0, 0.9, 0), 'DEN  /  20 PX PER TILE', '#33443d')
    scene.remove(den)

    pillar.position.x = -1.5
    beacon.position.x = 1.5
    scene.add(pillar, beacon)
    render(905, 514, 320, 225, 32, 0, gameTilt, new T.Vector3(0, 1.1, 0), 'PILLAR / GOLD BEACON', '#33443d')
    ctx.fillStyle = '#28524b'
    ctx.textAlign = 'left'
    ctx.font = '18px DejaVu Sans Mono'
    ctx.fillText('1.2 × 1.2 × 3.2 tiles', 600, 830)
    ctx.fillText(`${triangles} triangles  /  static instance`, 600, 860)
    ctx.fillText('Corner offsets (±5, ±5)', 600, 890)
    return { png: sheet.toDataURL(), size, bounds: { min: bounds.min.toArray(), max: bounds.max.toArray() }, triangles, nodes, materials: [...materials], clips: animations.map((clip) => clip.name) }
  })
  await writeFile('art/den-pillar/preview.png', Buffer.from(result.png.split(',')[1], 'base64'))
  delete result.png
  console.log(result)
} finally {
  await browser.close()
}

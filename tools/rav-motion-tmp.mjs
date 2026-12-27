import { chromium } from 'playwright'
import { resolve } from 'node:path'
import { writeFile } from 'node:fs/promises'
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] })
try {
  const p = await browser.newPage()
  await p.route('http://art.local/**', (route) => {
    const file = new URL(route.request().url()).pathname
    return file === '/'
      ? route.fulfill({
          contentType: 'text/html',
          body: '<script type="importmap">{"imports":{"three":"/build/three.module.js"}}</script>',
        })
      : route.fulfill({
          path: resolve(
            file === '/ravager.glb' ? 'src/client/models/ravager.glb' : 'node_modules/three' + file,
          ),
        })
  })
  await p.goto('http://art.local/')
  await p.exposeFunction('save', async (i,url)=>writeFile('/tmp/thorn-ravager-motion/'+i+'.png', Buffer.from(url.split(',')[1],'base64')))
  await p.evaluate(async () => {
    const T = await import('three')
    const { GLTFLoader } = await import('/examples/jsm/loaders/GLTFLoader.js')
    const { scene: model, animations } = await new GLTFLoader().loadAsync('/ravager.glb')
    const scene = new T.Scene(),
      render = new T.WebGLRenderer({ antialias: true, alpha: true })
    render.setSize(840, 840)
    const light = new T.DirectionalLight('#fff0cb', 2.3)
    light.position.set(-5, 9, 5)
    scene.add(model, light, new T.HemisphereLight('#e1faff', '#af9f85', 1.72))
    const camera = new T.OrthographicCamera(-2.2, 2.2, 2.2, -2.2, 0.1, 100)
    const sheet = document.createElement('canvas')
    sheet.width = 1260
    sheet.height = 540
    const ctx = sheet.getContext('2d')
    ctx.fillStyle = '#efeada'
    ctx.fillRect(0, 0, 1260, 540)
    ctx.fillStyle = '#173935'
    ctx.fillRect(0, 0, 1260, 84)
    ctx.fillStyle = '#fff4d8'
    ctx.font = 'bold 40px DejaVu Serif'
    ctx.fillText('Ravager', 30, 56)
    ctx.font = 'bold 20px DejaVu Sans Mono'
    ctx.textAlign = 'right'
    ctx.fillStyle = '#e6bc74'
    ctx.fillText('THORNHOLD   /   MOTION STUDY', 1226, 52)
    for(let frame=0;frame<48;frame++){
    ctx.fillStyle='#efeada'
    ctx.fillRect(0,84,1260,456)
    const views=[['Idle',frame,12,10,'IDLE'],['Walk',frame,53,16,'WALK'],['Hit',Math.min(frame%24,15.95),65,14,'HIT']]
    for (const [i, [name, f, yaw, tilt, label]] of views.entries()) {
      const mixer = new T.AnimationMixer(model)
      mixer.clipAction(animations.find((a) => a.name === name)).play()
      mixer.setTime(f / 24)
      const a = (yaw * Math.PI) / 180,
        b = (tilt * Math.PI) / 180
      camera.zoom = i === 2 ? .72 : .96
      camera.updateProjectionMatrix()
      const target = new T.Vector3(i === 2 ? .45 : 0, i === 2 ? 1.95 : 1.56, i === 2 ? .53 : 0)
      camera.position.set(Math.sin(a) * 10, Math.tan(b) * 10, Math.cos(a) * 10).add(target)
      camera.lookAt(target)
      render.render(scene, camera)
      const x = (i % 3) * 420,
        y = 84 + Math.floor(i / 3) * 440
      ctx.drawImage(render.domElement, x, y, 420, 420)
      ctx.textAlign = 'center'
      ctx.fillStyle = '#28524b'
      ctx.fillText(label, x + 210, y + 414)
      mixer.stopAllAction()
    }
    await window.save(frame,sheet.toDataURL())
    }
  })
} finally {await browser.close()}

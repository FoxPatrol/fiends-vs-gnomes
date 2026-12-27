import { chromium } from 'playwright'
import { resolve, join } from 'node:path'
import { writeFile, mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { execFileSync } from 'node:child_process'

const frames = await mkdtemp(join(tmpdir(), 'mote-motion-'))
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] })
try {
  const page = await browser.newPage()
  await page.route('http://art.local/**', route => {
    const file = new URL(route.request().url()).pathname
    const models = {
      '/mote.glb': 'src/client/models/mote.glb',
      '/crystal.glb': 'art/crystal-seam/draft.glb',
      '/gold.glb': 'art/gold-seam/draft.glb',
    }
    return file === '/' ? route.fulfill({
      contentType: 'text/html',
      body: '<script type="importmap">{"imports":{"three":"/build/three.module.js"}}</script>',
    }) : route.fulfill({ path: resolve(models[file] ?? 'node_modules/three' + file) })
  })
  await page.goto('http://art.local/')
  await page.exposeFunction('save', async (name, url) => {
    await writeFile(name === 'sheet' ? 'art/mote/preview.png' : join(frames, name + '.png'),
      Buffer.from(url.split(',')[1], 'base64'))
  })
  const info = await page.evaluate(async () => {
    const T = await import('three')
    const { GLTFLoader } = await import('/examples/jsm/loaders/GLTFLoader.js')
    const loader = new GLTFLoader()
    const { scene: model, animations } = await loader.loadAsync('/mote.glb')
    const clips = Object.fromEntries(animations.map(a => [a.name, a]))
    const scene = new T.Scene()
    const render = new T.WebGLRenderer({ antialias: true, alpha: true })
    render.setSize(400, 400)
    const light = new T.DirectionalLight('#fff0cb', 2.3)
    light.position.set(-5, 9, 5)
    scene.add(light, new T.HemisphereLight('#e1faff', '#af9f85', 1.72))
    const camera = new T.OrthographicCamera(-1, 1, 1, -1, .1, 100)
    const mixer = new T.AnimationMixer(model)

    function sample(m, name, frame) {
      m.stopAllAction()
      const action = m.clipAction(clips[name]).reset()
      action.setLoop(T.LoopOnce, 1)
      action.clampWhenFinished = true
      action.play()
      m.setTime(frame / 24)
    }
    const bounds = {}
    const finish = box => ({ min: box.min.toArray(), max: box.max.toArray(),
      size: box.getSize(new T.Vector3()).toArray() })
    for (const clip of animations) {
      const combined = new T.Box3()
      for (let frame = 0; frame <= Math.round(clip.duration * 24); frame++) {
        sample(mixer, clip.name, frame)
        model.updateMatrixWorld(true)
        combined.union(new T.Box3().setFromObject(model, true))
      }
      bounds[clip.name] = finish(combined)
    }
    sample(mixer, 'Idle', 0)
    model.updateMatrixWorld(true)
    const base = finish(new T.Box3().setFromObject(model, true))
    const meshes = []
    const nodes = []
    model.traverse(n => {
      nodes.push([n.name, n.parent?.name])
      if (n.isMesh) meshes.push({ name: n.name, material: n.material.name,
        triangles: (n.geometry.index?.count ?? n.geometry.attributes.position.count)/3,
        attributes: Object.keys(n.geometry.attributes) })
    })

    const workers = new T.Group()
    const board = new T.Group()
    const floor = new T.Mesh(new T.PlaneGeometry(6, 6), new T.MeshBasicMaterial({ color: '#b3bbaa' }))
    floor.rotation.x = -Math.PI / 2
    floor.position.y = -.012
    board.add(floor)
    const grid = new T.GridHelper(6, 6, '#758979', '#839888')
    grid.position.y = -.008
    board.add(grid)
    const [crystal, gold] = await Promise.all(['crystal', 'gold'].map(n => loader.loadAsync('/'+n+'.glb')))
    const oreCells = [[crystal.scene, -1.5, .5], [gold.scene, 1.5, .5]]
    for (const [ore, x, z] of oreCells) {
      ore.position.set(x, 0, z)
      board.add(ore)
    }
    const miners = [
      [-.5, .5, -Math.PI/2, 0],
      [-1.5, -.5, 0, 8],
      [.5, .5, Math.PI/2, 12],
      [1.5, 1.5, Math.PI, 16],
    ].map(([x,z,yaw,phase]) => {
      const copy = model.clone()
      copy.position.set(x,0,z)
      copy.rotation.y = yaw
      workers.add(copy)
      return { mixer: new T.AnimationMixer(copy), phase }
    })
    const transition = model.clone()
    const tm = new T.AnimationMixer(transition)
    const idle = tm.clipAction(clips.Idle)
    const glide = tm.clipAction(clips.Glide)
    const mine = tm.clipAction(clips.Mine)
    idle.play()

    function view(target, yaw, tilt, span) {
      const a = yaw*Math.PI/180, b = tilt*Math.PI/180
      camera.left = camera.bottom = -span/2
      camera.right = camera.top = span/2
      camera.updateProjectionMatrix()
      camera.position.set(Math.sin(a)*10, Math.tan(b)*10, Math.cos(a)*10).add(target)
      camera.lookAt(target)
      render.render(scene,camera)
    }
    function solo(name, frame, yaw, tilt) {
      scene.remove(board, workers, transition)
      scene.add(model)
      sample(mixer, name, frame)
      view(new T.Vector3(0,.88,0),yaw,tilt,1.9)
    }
    function group(frame) {
      scene.remove(model, transition)
      scene.add(board, workers)
      for (const miner of miners) sample(miner.mixer, 'Mine', (frame+miner.phase)%24)
      view(new T.Vector3(0,.18,.2), 20,55.5,6)
    }
    const sheet = document.createElement('canvas'), ctx = sheet.getContext('2d')
    function header(width, height) {
      sheet.width = width
      sheet.height = height
      ctx.fillStyle = '#efeada'
      ctx.fillRect(0,0,width,height)
      ctx.fillStyle = '#173935'
      ctx.fillRect(0,0,width,84)
      ctx.fillStyle = '#fff4d8'
      ctx.textAlign = 'left'
      ctx.font = 'bold 40px DejaVu Serif'
      ctx.fillText('Mote',30,56)
      ctx.fillStyle = '#e6bc74'
      ctx.textAlign = 'right'
      ctx.font = 'bold 20px DejaVu Sans Mono'
      ctx.fillText('THORNHOLD   /   MOTION STUDY',width-40,52)
      ctx.textAlign = 'center'
    }
    function label(text,x,y) {
      ctx.fillStyle = '#28524b'
      ctx.font = 'bold 18px DejaVu Sans Mono'
      ctx.fillText(text,x,y)
    }
    header(1200,1310)
    const views = [
      ['Idle',0,0,4,'FRONT'],['Idle',0,90,4,'SIDE'],['Idle',0,35,28,'DIAGONAL'],
      ['Glide',6,90,4,'GLIDE / BANK'],['Mine',6,0,15,'MINE / OPEN'],
      ['Mine',12,40,20,'MINE / DIP'],
    ]
    for (const [i,[name,f,yaw,tilt,text]] of views.entries()) {
      solo(name,f,yaw,tilt)
      const x=(i%3)*400,y=84+Math.floor(i/3)*415
      ctx.drawImage(render.domElement,x,y,400,400)
      label(text,x+200,y+400)
    }
    group(11)
    ctx.drawImage(render.domElement,18,914,360,360)
    label('STAGGERED / * AND $',198,1295)
    ctx.imageSmoothingEnabled=false
    ctx.drawImage(render.domElement,510,960,192,192)
    ctx.drawImage(render.domElement,932,1008,96,96)
    ctx.imageSmoothingEnabled=true
    label('32 PX / TILE',606,1180)
    label('16 PX / TILE',980,1180)
    label('GAMEPLAY / 55.5°',795,1260)
    await window.save('sheet',sheet.toDataURL())

    // Parallel motion studies show two complete loops, plus a two-frame crossfade
    // from Idle through Glide to Mine and back to Idle.
    header(1200,510)
    for (let frame=0;frame<156;frame++) {
      if (frame===48) { glide.reset().play(); idle.crossFadeTo(glide,2/24,false) }
      if (frame===96) { mine.reset().play(); glide.crossFadeTo(mine,2/24,false) }
      if (frame===144) { idle.reset().play(); mine.crossFadeTo(idle,2/24,false) }
      if (frame) tm.update(1/24)
      ctx.fillStyle='#efeada'
      ctx.fillRect(0,84,1200,426)
      solo('Idle',frame%30,0,4)
      ctx.drawImage(render.domElement,0,84)
      scene.remove(model,board,workers)
      scene.add(transition)
      view(new T.Vector3(0,.88,0),65,12,1.9)
      ctx.drawImage(render.domElement,400,84)
      group(frame)
      ctx.drawImage(render.domElement,800,84)
      label('IDLE',200,500)
      label(frame<48?'IDLE':frame<96?'GLIDE':frame<144?'MINE':'RETURN TO IDLE',600,500)
      label('STAGGERED MINING',1000,500)
      await window.save(String(frame).padStart(4,'0'),sheet.toDataURL())
    }
    return { clips: animations.map(a=>[a.name,a.duration,a.tracks.map(t=>t.name)]),
      nodes, base, bounds, meshes }
  })
  console.log(JSON.stringify(info,null,2))
  execFileSync('ffmpeg',['-hide_banner','-loglevel','error','-y','-framerate','24',
    '-i',join(frames,'%04d.png'),'-c:v','libx264','-pix_fmt','yuv420p','-threads','2',
    '-movflags','+faststart','art/mote/motion.mp4'])
} finally {
  await browser.close()
  await rm(frames,{recursive:true,force:true})
}

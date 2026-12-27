import { chromium } from 'playwright'
import { resolve } from 'node:path'
import { writeFile } from 'node:fs/promises'
import { spawn } from 'node:child_process'
import { once } from 'node:events'

const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] })
try {
  const page = await browser.newPage()
  await page.route('http://art.local/**', route => {
    const file = new URL(route.request().url()).pathname
    const paths = {
      '/tower.glb': 'src/client/models/tower.glb',
      '/wall.glb': 'art/wall/draft.glb',
      '/lantern.glb': 'art/lantern/draft.glb',
    }
    return file === '/' ? route.fulfill({
      contentType: 'text/html',
      body: '<script type="importmap">{"imports":{"three":"/build/three.module.js"}}</script>',
    }) : route.fulfill({ path: resolve(paths[file] ?? 'node_modules/three' + file) })
  })
  await page.goto('http://art.local/')
  await page.evaluate(async () => {
    const T = await import('three')
    const { GLTFLoader } = await import('/examples/jsm/loaders/GLTFLoader.js')
    const loader = new GLTFLoader()
    const { scene: model, animations } = await loader.loadAsync('/tower.glb')
    const wall = (await loader.loadAsync('/wall.glb')).scene
    const lantern = (await loader.loadAsync('/lantern.glb')).scene
    const scene = new T.Scene()
    const render = new T.WebGLRenderer({ antialias: true, alpha: true })
    const light = new T.DirectionalLight('#fff0cb', 2.3)
    light.position.set(-5, 9, 5)
    scene.add(light, new T.HemisphereLight('#e1faff', '#af9f85', 1.72))
    const camera = new T.OrthographicCamera(-1, 1, 1, -1, .1, 100)
    const owner = '#175c59', ally = '#4657a3', ghost = '#899399'
    function tower(team=owner, tier='#b6ae90', construction=1) {
      const m = model.clone()
      m.traverse(o => {
        if (!o.isMesh) return
        if (o.material.name === 'Team' || o.material.name === 'Tier') {
          o.material = o.material.clone()
          o.material.color.set(o.material.name === 'Team' ? team : tier)
        }
      })
      const upper = m.getObjectByName('Upper')
      upper.scale.y = construction
      return m
    }
    function pose(m, angle, time, interval) {
      const mixer = new T.AnimationMixer(m)
      const clip = animations[0]
      const action = mixer.clipAction(clip).setLoop(T.LoopOnce, 1)
      action.clampWhenFinished = true
      action.play()
      // Short bursts compress the recoil phase to the actual fire interval.
      mixer.setTime((time % interval) * Math.max(1, clip.duration/interval))
      m.getObjectByName('SpinSocket').rotation.y = angle
      m.updateMatrixWorld(true)
    }
    function view(m, yaw, tilt, w, h, tilePixels, target) {
      scene.add(m)
      render.setSize(w, h)
      const x = w/tilePixels/2, y = h/tilePixels/2
      Object.assign(camera, { left: -x, right: x, top: y, bottom: -y })
      camera.updateProjectionMatrix()
      const a = yaw*Math.PI/180, b = tilt*Math.PI/180
      camera.position.set(Math.sin(a)*10, Math.tan(b)*10, Math.cos(a)*10)
      camera.position.add(target)
      camera.lookAt(target)
      render.render(scene, camera)
      scene.remove(m)
      return render.domElement
    }
    function row() {
      const group = new T.Group()
      for (let i=-1; i<=1; i++) {
        const w = wall.clone(), l = lantern.clone()
        const m = tower(i===1 ? ally : owner)
        w.position.set(i*2, 0, 2.05)
        m.position.set(i*2, 0, 0)
        l.position.set(i*2, 0, -2.05)
        group.add(w, m, l)
      }
      return group
    }
    function canvas(w, h) {
      const c = document.createElement('canvas')
      c.width=w; c.height=h
      const ctx=c.getContext('2d')
      ctx.fillStyle='#efeada'; ctx.fillRect(0,0,w,h)
      return [c,ctx]
    }
    function header(ctx,w,title,subtitle) {
      ctx.fillStyle='#173935'; ctx.fillRect(0,0,w,70)
      ctx.font='bold 34px DejaVu Serif'; ctx.fillStyle='#fff4d8'
      ctx.textAlign='left'; ctx.fillText(title,24,46)
      ctx.fillStyle='#e6bc74'; ctx.font='bold 16px DejaVu Sans Mono'
      ctx.textAlign='right'; ctx.fillText(subtitle,w-24,42)
    }
    function label(ctx, x, y, text) {
      ctx.fillStyle='#28524b'; ctx.font='bold 18px DejaVu Sans Mono'
      ctx.textAlign='center'; ctx.fillText(text,x,y)
    }
    const center = new T.Vector3(0,1.85,0)
    const [sheet,ctx] = canvas(1350,990)
    header(ctx,1350,'Tower','THORNHOLD   /   MOTION STUDY')
    for (const [i, yaw, tilt, name] of [[0,0,3,'FRONT'],[1,90,3,'SIDE'],[2,35,25,'DIAGONAL']]) {
      ctx.drawImage(view(tower(),yaw,tilt,450,420,93,center),i*450,75)
      label(ctx,i*450+225,508,name)
    }
    ctx.drawImage(view(row(),28,55.5,650,360,42, new T.Vector3(0,1.15,0)),0,539)
    label(ctx,325,920,'CROWDED LINE / WALL + LANTERN')
    const positions = [[735,32,'32 PX/TILE'],[915,20,'20 PX/TILE']]
    for (const [x,scale,name] of positions) {
      ctx.drawImage(view(tower(),28,55.5,180,180,scale,new T.Vector3(0,1.15,0)),x-90,527)
      label(ctx,x,718,name)
    }
    ctx.drawImage(view(tower(ally,'#ffb958'),30,55.5,160,185,45,center),965,527)
    label(ctx,1045,718,'ALLY / TIER')
    ctx.drawImage(view(tower(ghost,'#899399'),30,55.5,160,185,45,center),1145,527)
    label(ctx,1225,718,'GHOST')
    for (const [i, m, text] of [[0,tower(owner,'#b6ae90',.38),'38% BUILD'],[1,tower(),'REST'],[2,tower(),'RECOIL']]) {
      if(i===2) pose(m,.85,4/24,1)
      ctx.drawImage(view(m,30,12,200,215,48,new T.Vector3(0,1.85,0)),650+i*220,748)
      label(ctx,750+i*220,977,text)
    }
    // Sample all Fire frames and a complete revolution including accelerated shots.
    const test=tower()
    const bounds=[]
    for(let i=0;i<=151;i++) {
      pose(test,i/24,i/24,.2)
      const b=new T.Box3().setFromObject(test,true)
      bounds.push([b.min.toArray(),b.max.toArray()])
    }
    const mats={}, colorAttributes=[]
    model.traverse(o=>{if(o.isMesh){mats[o.material.name]=true; if(o.geometry.attributes.color)colorAttributes.push(o.name)}})
    const staticBounds=new T.Box3().setFromObject(model,true)
    window.towerResult = {
      sheet:sheet.toDataURL(), dimensions:staticBounds.getSize(new T.Vector3()).toArray(),
      clips:animations.map(a=>[a.name,a.duration,a.tracks.map(t=>t.name)]),
      materials:Object.keys(mats),colorAttributes, bounds
    }
    const [motion, mc] = canvas(960,510)
    window.renderMotion = (frame) => {
      const seconds=frame/24
      const interval=seconds<6.4 ? .8 : .2
      mc.fillStyle='#efeada'; mc.fillRect(0,0,960,510)
      header(mc,960,'Tower', 'SPIN 1 RAD/S   /   FIRE + RECOIL')
      for(const [x, yaw, tilt, text] of [[0,0,6,'FRONT'],[320,42,21,'DIAGONAL'],[640,28,55.5,'GAMEPLAY']]) {
        const m=tower()
        pose(m,seconds,seconds,interval)
        mc.drawImage(view(m,yaw,tilt,320,380,78,center),x,77)
        label(mc,x+160,467,text)
      }
      label(mc,480,500,seconds<6.4?'NORMAL / 0.8 S':'COMPRESSED / 0.2 S')
      return motion.toDataURL('image/jpeg',.88)
    }
  })
  const result = await page.evaluate(()=>window.towerResult)
  await writeFile('art/tower/preview.png',Buffer.from(result.sheet.split(',')[1],'base64'))
  const { sheet, bounds, ...stats }=result
  console.log(stats)
  console.log('motion height range',Math.min(...bounds.map(b=>b[1][1])),Math.max(...bounds.map(b=>b[1][1])))
  const ffmpeg=spawn('ffmpeg',['-hide_banner','-loglevel','warning','-y','-f','image2pipe',
    '-vcodec','mjpeg','-framerate','24','-i','-','-c:v','libx264','-pix_fmt','yuv420p',
    '-threads','4','-movflags','+faststart','art/tower/motion.mp4'],{stdio:['pipe','inherit','inherit']})
  const closed=once(ffmpeg,'close')
  for(let f=0;f<304;f++) {
    const url=await page.evaluate(f=>window.renderMotion(f),f)
    if(!ffmpeg.stdin.write(Buffer.from(url.split(',')[1],'base64'))) await once(ffmpeg.stdin,'drain')
  }
  ffmpeg.stdin.end()
  if((await closed)[0]!==0) throw Error('ffmpeg failed')
} finally {
  await browser.close()
}

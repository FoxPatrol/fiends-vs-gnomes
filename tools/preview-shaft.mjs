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
    const paths = { '/shaft.glb': 'src/client/models/shaft.glb', '/warden.glb': 'src/client/models/warden.glb' }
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
    const { scene: model, animations } = await loader.loadAsync('/shaft.glb')
    const warden = (await loader.loadAsync('/warden.glb')).scene
    const scene = new T.Scene()
    const render = new T.WebGLRenderer({ antialias: true, alpha: true })
    const light = new T.DirectionalLight('#fff0cb', 2.3)
    light.position.set(-5, 9, 5)
    scene.add(light, new T.HemisphereLight('#e1faff', '#af9f85', 1.72))
    const camera = new T.OrthographicCamera(-1, 1, 1, -1, .1, 100)
    const center = new T.Vector3(0, .60, 0)
    const ropeLength = .446, radius = .095, travel = .22

    function distance(frame) {
      const f = frame % 72
      const smooth = x => x*x*(3-2*x)
      return travel * (f <= 28 ? smooth(f/28) : f <= 36 ? 1 : f <= 64 ? 1-smooth((f-36)/28) : 0)
    }

    function make(frame=0, size=1, height=1, color='#175c59', tier='#c9a15f', build=1) {
      const m = model.clone()
      const frameNode = m.getObjectByName('Frame')
      const rope = m.getObjectByName('Rope')
      const bucket = m.getObjectByName('Bucket')
      const spool = m.getObjectByName('Spool')
      const d = distance(frame)
      bucket.position.y += d
      rope.scale.y = 1-d/ropeLength
      spool.rotation.x = -d/radius
      frameNode.scale.y = build
      m.scale.set(size,height,size)
      m.traverse(o => {
        if (o.isMesh && ['Team','Tier'].includes(o.material.name)) {
          o.material=o.material.clone()
          o.material.color.set(o.material.name==='Team' ? color : tier)
        }
      })
      m.updateMatrixWorld(true)
      return m
    }

    function acceptance(f) {
      const group = new T.Group()
      const a = make(f,1,1), b = make(f,2,1.6,'#175c59','#94c4d2')
      const c = make(f,4,2.5,'#175c59','#ffe082')
      a.position.x=-3.6
      b.position.x=-1.9
      c.position.x=1.5
      warden.position.set(-5.0,0,.2)
      group.add(a,b,c,warden)
      return group
    }

    function view(m,yaw,tilt,w,h,scale,target=center) {
      scene.add(m)
      render.setSize(w,h)
      const x=w/scale/2,y=h/scale/2
      Object.assign(camera,{left:-x,right:x,top:y,bottom:-y})
      camera.updateProjectionMatrix()
      const a=yaw*Math.PI/180,b=tilt*Math.PI/180
      camera.position.set(Math.sin(a)*10,Math.tan(b)*10,Math.cos(a)*10).add(target)
      camera.lookAt(target)
      render.render(scene,camera)
      scene.remove(m)
      return render.domElement
    }
    function canvas(w,h) {
      const c=document.createElement('canvas')
      c.width=w;c.height=h
      const ctx=c.getContext('2d')
      ctx.fillStyle='#efeada';ctx.fillRect(0,0,w,h)
      return [c,ctx]
    }
    function header(ctx,w,title,subtitle) {
      ctx.fillStyle='#173935';ctx.fillRect(0,0,w,70)
      ctx.font='bold 34px DejaVu Serif';ctx.fillStyle='#fff4d8'
      ctx.textAlign='left';ctx.fillText(title,24,46)
      ctx.fillStyle='#e6bc74';ctx.font='bold 16px DejaVu Sans Mono'
      ctx.textAlign='right';ctx.fillText(subtitle,w-24,42)
    }
    function label(ctx,x,y,text,small=false) {
      ctx.fillStyle='#28524b';ctx.font=(small?'bold 14px':'bold 17px')+' DejaVu Sans Mono'
      ctx.textAlign='center';ctx.fillText(text,x,y)
    }

    const [sheet,ctx]=canvas(1440,1120)
    header(ctx,1440,'Shaft','THORNHOLD   /   MOTION STUDY')
    for (const [i,yaw,tilt,name,f] of [
      [0,0,3,'FRONT / REST',0],[1,90,3,'SIDE / REST',0],
      [2,35,27,'DIAGONAL / REST',0],[3,35,27,'DIAGONAL / RAISED',28],
    ]) {
      ctx.drawImage(view(make(f),yaw,tilt,360,330,210),i*360,75)
      label(ctx,i*360+180,420,name)
    }
    for (const [i,f,title] of [[0,0,'REST / FRAME 0'],[1,28,'LIFT / FRAME 28']]) {
      const x=720*i
      ctx.drawImage(view(acceptance(f),23,55.5,720,380,62,new T.Vector3(-.72,.57,0)),x,440)
      label(ctx,x+360,823,title)
      label(ctx,x+360,846,'WARDEN   /   L1  •  L2–6  •  L7–8',true)
    }
    const samples=[
      [make(),32,'32 PX/TILE'],[make(),20,'20 PX/TILE'],
      [make(0,1,1,'#4657a3'),112,'ALLY'],
      [make(0,1,1,'#899399'),112,'GHOST'],
      [make(0,1,1,'#175c59','#c9a15f',.38),112,'38% BUILD'],
    ]
    for (const [i,[m,s,title]] of samples.entries()) {
      ctx.drawImage(view(m,28,55.5,288,210,s,new T.Vector3(0,.35,0)),i*288,865)
      label(ctx,i*288+144,1092,title)
    }

    const materials=new Set(), nodes=[]
    let triangles=0
    model.traverse(o=>{
      nodes.push([o.name,o.parent?.name,o.position.toArray()])
      if (o.isMesh) {
        materials.add(o.material.name)
        if (!o.geometry.attributes.color) throw Error('Missing COLOR_0 on '+o.name)
        triangles += (o.geometry.index?.count ?? o.geometry.attributes.position.count)/3
      }
    })
    if (animations.length) throw Error('Procedural shaft exported clips')
    let clearance={curb:Infinity,spool:Infinity}, bounds=[]
    for (let f=0;f<=72;f++) {
      const m=make(f)
      const rope=m.getObjectByName('Rope'), bucket=m.getObjectByName('Bucket')
      const spool=m.getObjectByName('Spool')
      if ([rope,bucket,spool].some(o=>o.parent.name!=='Frame')) throw Error('Frame hierarchy')
      const b=new T.Box3().setFromObject(m,true)
      const bb=new T.Box3().setFromObject(bucket,true)
      const sb=new T.Box3().setFromObject(spool,true)
      const ropeEnd=rope.localToWorld(new T.Vector3(0,-ropeLength,0))
      const handle=bucket.getWorldPosition(new T.Vector3())
      if (ropeEnd.distanceTo(handle)>1e-5) throw Error('Rope detaches at '+f)
      if (Math.max(Math.abs(b.min.x),Math.abs(b.max.x),Math.abs(b.min.z),Math.abs(b.max.z))>.50001)
        throw Error('Footprint fails at '+f)
      clearance.curb=Math.min(clearance.curb,bb.min.y-.14)
      clearance.spool=Math.min(clearance.spool,sb.min.y-bb.max.y)
      bounds.push([b.min.toArray(),b.max.toArray()])
    }
    if (Math.min(clearance.curb,clearance.spool)<=0) throw Error('Bucket obstruction')
    const staticBounds=new T.Box3().setFromObject(model,true)
    window.stats={triangles,nodes,materials:[...materials],animations,
      dimensions:staticBounds.getSize(new T.Vector3()).toArray(),bounds,clearance,ropeLength,radius,
      sheet:sheet.toDataURL()}

    const [motion,mc]=canvas(960,540)
    window.renderMotion=f=>{
      mc.fillStyle='#efeada';mc.fillRect(0,0,960,540)
      header(mc,960,'Shaft','72 FRAMES   /   PROCEDURAL LIFT')
      mc.drawImage(view(make(f),0,3,300,390,220),0,78)
      mc.drawImage(view(make(f),90,3,300,390,220),300,78)
      mc.drawImage(view(make(f),35,27,360,390,220),600,78)
      label(mc,150,487,'FRONT')
      label(mc,450,487,'SIDE')
      label(mc,780,487,'DIAGONAL')
      label(mc,480,521,'FRAME '+String(f%72).padStart(2,'0')+'   /   TRAVEL '+distance(f).toFixed(3))
      return motion.toDataURL('image/jpeg',.92)
    }
  })
  const { sheet, bounds, ...stats }=await page.evaluate(()=>window.stats)
  await writeFile('art/shaft/preview.png',Buffer.from(sheet.split(',')[1],'base64'))
  console.log(JSON.stringify(stats,null,2))
  console.log('Bounds, frame 0 / 28 / 72:',bounds[0],bounds[28],bounds[72])
  const ffmpeg=spawn('ffmpeg',['-hide_banner','-loglevel','warning','-y','-f','image2pipe',
    '-vcodec','mjpeg','-framerate','24','-i','-','-c:v','libx264','-pix_fmt','yuv420p',
    '-threads','2','-movflags','+faststart','art/shaft/motion.mp4'],{stdio:['pipe','inherit','inherit']})
  const done=once(ffmpeg,'close')
  for(let f=0;f<144;f++) {
    const url=await page.evaluate(f=>window.renderMotion(f),f)
    if(!ffmpeg.stdin.write(Buffer.from(url.split(',')[1],'base64'))) await once(ffmpeg.stdin,'drain')
  }
  ffmpeg.stdin.end()
  if((await done)[0]!==0) throw Error('ffmpeg failed')
} finally {
  await browser.close()
}

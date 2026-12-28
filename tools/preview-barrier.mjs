import { chromium } from 'playwright'
import { resolve } from 'node:path'
import { writeFile } from 'node:fs/promises'
import { spawn } from 'node:child_process'
import { once } from 'node:events'

const paths = {'/barrier.glb':'src/client/models/barrier.glb'}
paths['/wall.glb'] = 'src/client/models/wall-1.glb'
paths['/crystal-seam.glb'] = 'src/client/models/crystal-seam.glb'
const browser = await chromium.launch({args:['--enable-unsafe-swiftshader']})
try {
  const page = await browser.newPage()
  await page.route('http://art.local/**', route=>{
    const f = new URL(route.request().url()).pathname
    return f==='/' ? route.fulfill({contentType:'text/html',
      body:'<script type="importmap">{"imports":{"three":"/build/three.module.js"}}</script>'})
      : route.fulfill({path:resolve(paths[f] || 'node_modules/three'+f)})
  })
  await page.goto('http://art.local/')
  const result = await page.evaluate(async () => {
    const T = await import('three')
    const { GLTFLoader } = await import('/examples/jsm/loaders/GLTFLoader.js')
    const loader = new GLTFLoader()
    const {scene:model,animations} = await loader.loadAsync('/barrier.glb')
    const wall = (await loader.loadAsync('/wall.glb')).scene
    // Each level's badge is its own node, and the game shows one at a time.
    wall.traverse((node) => { if (/^Rank[2-6]$/.test(node.name)) node.visible = false })
    const seam = (await loader.loadAsync('/crystal-seam.glb')).scene
    const scene = new T.Scene()
    const renderer = new T.WebGLRenderer({antialias:true,alpha:true})
    renderer.setSize(840,640)
    const light=new T.DirectionalLight('#fff0cb',2.3)
    light.position.set(-5,9,5)
    scene.add(light,new T.HemisphereLight('#e1faff','#af9f85',1.72))
    let models=new T.Group()
    scene.add(models)
    const camera=new T.OrthographicCamera(-1,1,1,-1,.1,100)
    const names=['Center','Inner','Outer']
    const nodes=names.map(n=>model.getObjectByName(n))
    if (nodes.some(n=>!n)) throw new Error('Rigid group missing')
    function height(f, delay) {
      const t=T.MathUtils.clamp((f-delay)/(6-delay),0,1)
      return .05+.95*t*t*(3-2*t)
    }
    function pose(obj,f) {
      const rising = f<=138 ? Math.min(f,6) : 144-f
      for (let i=0;i<names.length;i++) obj.getObjectByName(names[i]).scale.y=height(rising,i)
      obj.updateMatrixWorld(true)
    }
    function ground(size) {
      const plane=new T.Mesh(new T.PlaneGeometry(size,size),new T.MeshBasicMaterial({color:'#adb6ab'}))
      plane.rotation.x=-Math.PI/2; plane.position.y=-.015
      const grid=new T.GridHelper(size,size,'#6d857e','#889e91')
      grid.position.y=-.01
      models.add(plane,grid)
    }
    function addBarrier(f) {
      const barrier=model.clone(true); models.add(barrier); pose(barrier,f); return barrier
    }
    function neighbors() {
      const w=wall.clone(true), s=seam.clone(true)
      w.position.x=-2.2; s.position.x=2.2; models.add(w,s)
    }
    function setCamera(yaw,tilt,span,target,w,h) {
      const a=yaw*Math.PI/180,b=tilt*Math.PI/180
      camera.left=-span/2; camera.right=span/2
      camera.top=span*h/w/2; camera.bottom=-camera.top
      camera.updateProjectionMatrix()
      camera.position.set(Math.sin(a)*10,Math.tan(b)*10,Math.cos(a)*10).add(target)
      camera.lookAt(target)
    }
    const sheet=document.createElement('canvas')
    Object.assign(sheet,{width:1260,height:1134})
    const ctx=sheet.getContext('2d')
    ctx.fillStyle='#efeada'; ctx.fillRect(0,0,sheet.width,sheet.height)
    ctx.fillStyle='#173935'; ctx.fillRect(0,0,sheet.width,84)
    ctx.fillStyle='#fff4d8'; ctx.font='bold 40px DejaVu Serif'; ctx.fillText('Barrier',30,56)
    ctx.textAlign='right'; ctx.fillStyle='#e6bc74'; ctx.font='bold 20px DejaVu Sans Mono'
    ctx.fillText('THORNHOLD   /   PROCEDURAL STUDY',1226,52)
    function frame(i,label,yaw,tilt,span,target,pixels) {
      const w=420,h=320,x=(i%3)*w,y=84+Math.floor(i/3)*350
      setCamera(yaw,tilt,span,target,w,h)
      if (pixels) {
        const pw=Math.round(span*pixels),ph=Math.round(pw*h/w)
        renderer.setSize(pw,ph)
        renderer.render(scene,camera)
        ctx.drawImage(renderer.domElement,x+(w-pw)/2,y+(h-ph)/2,pw,ph)
        renderer.setSize(840,640)
      } else {
        renderer.render(scene,camera); ctx.drawImage(renderer.domElement,x,y,w,h)
      }
      ctx.fillStyle='#28524b'; ctx.textAlign='center'; ctx.font='bold 17px DejaVu Sans Mono'
      ctx.fillText(label,x+w/2,y+340)
      models.clear()
    }
    const target=new T.Vector3(0,1.25,0)
    addBarrier(6); frame(0,'FRONT',0,4,3.8,target)
    addBarrier(6); frame(1,'SIDE',90,4,3.8,target)
    addBarrier(6); frame(2,'DIAGONAL',38,35,4.8,new T.Vector3(0,1.1,0))
    ground(8); neighbors(); addBarrier(2); frame(3,'RISE / FRAME 2',15,55.5,8,new T.Vector3(0,.7,0))
    ground(8); neighbors(); addBarrier(6); frame(4,'FULL HEIGHT / FRAME 6',15,55.5,8,new T.Vector3(0,.7,0))
    ground(8); neighbors(); addBarrier(142); frame(5,'EXPIRE / FRAME 142',15,55.5,8,new T.Vector3(0,.7,0))
    ground(6); addBarrier(0); frame(6,'SEAL / FRAME 0',25,55.5,5,new T.Vector3(0,.6,0))
    ground(6); addBarrier(6); frame(7,'PLAY / 32 PX PER TILE',25,55.5,6,new T.Vector3(0,.6,0),32)
    ground(6); addBarrier(6); frame(8,'PLAY / 24 PX PER TILE',25,55.5,6,new T.Vector3(0,.6,0),24)

    pose(model,6)
    const box=new T.Box3().setFromObject(model,true)
    const primitives=[]
    model.traverse(o=>{if(o.isMesh)primitives.push({node:o.name,material:o.material.name,
      triangles:o.geometry.index.count/3,color:!!o.geometry.attributes.color})})
    
    const meshBox=(o)=>new T.Box3().setFromBufferAttribute(o.geometry.attributes.position).applyMatrix4(o.matrixWorld)
    const sealBox=meshBox(model.getObjectByName('Seal'))
    const rest=nodes.map(meshBox)
    for(let f=0;f<=144;f++) {
      pose(model,f)
      const now=nodes.map(meshBox)
      for(let i=0;i<now.length;i++) {
        for(const axis of ['x','z']) {
          if(Math.abs(now[i].min[axis]-rest[i].min[axis])>1e-5 ||
             Math.abs(now[i].max[axis]-rest[i].max[axis])>1e-5) throw Error('Horizontal slide')
          if(now[i].min[axis]<-1.00001 || now[i].max[axis]>1.00001) throw Error(JSON.stringify({footprint:now[i],axis,i})) 
        }
        if(Math.abs(now[i].min.y-.17)>1e-5) throw Error('Shard base shifted')
      }
    }
    const motion=document.createElement('canvas')
    Object.assign(motion,{width:960,height:540})
    const mc=motion.getContext('2d')
    renderer.setSize(960,476)
    ground(8); neighbors(); const b=addBarrier(0)
    setCamera(15,55.5,8,new T.Vector3(0,.72,0),960,476)
    function motionFrame(frame,removed=false) {
      b.visible=!removed; pose(b,frame)
      mc.fillStyle='#efeada'; mc.fillRect(0,0,960,540)
      renderer.render(scene,camera); mc.drawImage(renderer.domElement,0,64)
      mc.fillStyle='#173935'; mc.fillRect(0,0,960,64)
      mc.fillStyle='#fff4d8'; mc.font='bold 28px DejaVu Serif'; mc.fillText('Barrier',24,39)
      mc.font='bold 14px DejaVu Sans Mono'; mc.textAlign='right'; mc.fillStyle='#e6bc74'
      const label=removed?'IMMEDIATE REMOVAL':frame<6?'RISE':frame>138?'EXPIRE':'HOLD'
      mc.fillText(label,936,39); mc.textAlign='left'
      return motion.toDataURL('image/jpeg',.91)
    }
    const cached={}
    for(const f of [0,1,2,3,4,5,6,139,140,141,142,143,144]) cached[f]=motionFrame(f)
    cached.removed=motionFrame(3,true)
    return {png:sheet.toDataURL(),dimensions:box.getSize(new T.Vector3()).toArray(),
      min:box.min.toArray(),max:box.max.toArray(),sealDimensions:sealBox.getSize(new T.Vector3()).toArray(),
      clips:animations.map(c=>[c.name,c.duration]),primitives,
      pivots:nodes.map(n=>[n.name,n.position.toArray()]),checkedFrames:145,cached}
  })
  const data=url=>Buffer.from(url.split(',')[1],'base64')
  await writeFile('art/barrier/preview.png',data(result.png))
  const ff=spawn('ffmpeg',['-hide_banner','-loglevel','error','-y','-f','image2pipe',
    '-framerate','24','-vcodec','mjpeg','-i','pipe:0','-an','-c:v','libx264','-pix_fmt','yuv420p',
    '-movflags','+faststart','art/barrier/motion.mp4'],{stdio:['pipe','inherit','inherit']})
  const done=once(ff,'close')
  async function send(key) {
    if(!ff.stdin.write(data(result.cached[key]))) await once(ff.stdin,'drain')
  }
  for(let cycle=0;cycle<2;cycle++) {
    for(let f=0;f<144;f++) await send(f>=6&&f<=138?6:f)
    await send(144)
  }
  for (let f=0;f<=3;f++) for(let hold=0;hold<3;hold++) await send(f)
  for(let f=0;f<24;f++) await send('removed')
  ff.stdin.end()
  const [code]=await done
  if(code) throw new Error('ffmpeg failed')
  delete result.cached; delete result.png
  console.log(JSON.stringify(result,null,2))
} finally { await browser.close() }

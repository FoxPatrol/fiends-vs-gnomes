import { chromium } from 'playwright'
import { resolve } from 'node:path'
import { writeFile } from 'node:fs/promises'
import { spawn } from 'node:child_process'
import { once } from 'node:events'

const browser=await chromium.launch({args:['--enable-unsafe-swiftshader']})
try {
  const page=await browser.newPage()
  await page.route('http://art.local/**',route=>{
    const file=new URL(route.request().url()).pathname
    const paths={'/lantern.glb':'src/client/models/lantern.glb','/tower.glb':'src/client/models/tower.glb'}
    return file==='/' ? route.fulfill({contentType:'text/html',body:'<script type="importmap">{"imports":{"three":"/build/three.module.js"}}</script>'}) :
      route.fulfill({path:resolve(paths[file]??'node_modules/three'+file)})
  })
  await page.goto('http://art.local/')
  await page.evaluate(async()=>{
    const T=await import('three')
    const {GLTFLoader}=await import('/examples/jsm/loaders/GLTFLoader.js')
    const loader=new GLTFLoader()
    const {scene:model,animations}=await loader.loadAsync('/lantern.glb')
    const tower=(await loader.loadAsync('/tower.glb')).scene
    const scene=new T.Scene(),render=new T.WebGLRenderer({antialias:true,alpha:true})
    const light=new T.DirectionalLight('#fff0cb',2.3)
    light.position.set(-5,9,5)
    scene.add(light,new T.HemisphereLight('#e1faff','#af9f85',1.72))
    const camera=new T.OrthographicCamera(-1,1,1,-1,.1,100)
    const center=new T.Vector3(0,2,0)
    function lantern(team='#175c59',construction=1,angle=0) {
      const m=model.clone()
      m.traverse(o=>{
        if(o.isMesh && o.material.name==='Team'){
          o.material=o.material.clone()
          o.material.color.set(team)
        }
      })
      m.getObjectByName('Upper').scale.y=construction
      m.getObjectByName('Lens').rotation.y=angle
      m.updateMatrixWorld(true)
      return m
    }
    function pair() {
      const group=new T.Group()
      const a=lantern(),b=tower.clone()
      a.position.x=-1.05
      b.position.x=1.05
      group.add(a,b)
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
    function canvas(w,h){
      const c=document.createElement('canvas')
      c.width=w;c.height=h
      const ctx=c.getContext('2d')
      ctx.fillStyle='#efeada';ctx.fillRect(0,0,w,h)
      return [c,ctx]
    }
    function header(ctx,w,title,subtitle){
      ctx.fillStyle='#173935';ctx.fillRect(0,0,w,70)
      ctx.font='bold 34px DejaVu Serif';ctx.fillStyle='#fff4d8'
      ctx.textAlign='left';ctx.fillText(title,24,46)
      ctx.fillStyle='#e6bc74';ctx.font='bold 16px DejaVu Sans Mono'
      ctx.textAlign='right';ctx.fillText(subtitle,w-24,42)
    }
    function label(ctx,x,y,text){
      ctx.fillStyle='#28524b';ctx.font='bold 18px DejaVu Sans Mono'
      ctx.textAlign='center';ctx.fillText(text,x,y)
    }
    const [sheet,ctx]=canvas(1350,970)
    header(ctx,1350,'Lantern','THORNHOLD   /   MOTION STUDY')
    for(const [i,yaw,tilt,name] of [[0,0,3,'FRONT'],[1,90,3,'SIDE'],[2,35,25,'DIAGONAL']]){
      ctx.drawImage(view(lantern(),yaw,tilt,450,420,93),i*450,73)
      label(ctx,i*450+225,508,name)
    }
    const boardCenter=new T.Vector3(0,1.3,0)
    ctx.drawImage(view(pair(),28,55.5,340,270,59,boardCenter),5,535)
    label(ctx,175,813,'BOARD / TOWER')
    ctx.filter='grayscale(1)'
    ctx.drawImage(view(pair(),28,55.5,340,270,59,boardCenter),345,535)
    ctx.filter='none'
    label(ctx,515,813,'GRAYSCALE')
    const variants=[
      [765,32,lantern(),'32 PX/TILE'],[930,20,lantern(),'20 PX/TILE'],
      [1090,48,lantern('#4657a3'),'ALLY'],[1245,48,lantern('#899399'),'GHOST'],
    ]
    for(const [x,scale,m,name] of variants){
      ctx.drawImage(view(m,28,55.5,145,215,scale,boardCenter),x-72,540)
      label(ctx,x,770,name)
    }
    ctx.drawImage(view(lantern('#175c59',.38),28,22,150,155,78,new T.Vector3(0,.95,0)),700,785)
    label(ctx,775,958,'38% BUILD')
    ctx.drawImage(view(lantern('#175c59',1,1.57),28,55.5,150,155,45,center),915,785)
    label(ctx,990,958,'QUARTER TURN')
    ctx.drawImage(view(lantern('#175c59',1,3.14),28,55.5,150,155,45,center),1130,785)
    label(ctx,1205,958,'HALF TURN')
    const clipNames=animations.map(a=>[a.name,a.duration])
    if(clipNames.length) throw Error('Procedural lens must export no clips')
    const m=lantern()
    const lens=m.getObjectByName('Lens')
    const radius=Math.max(...Array.from({length:lens.geometry.attributes.position.count},
      (_,i)=>Math.hypot(lens.geometry.attributes.position.getX(i),lens.geometry.attributes.position.getZ(i))))
    if(radius>.441)throw Error('Lens outside verified clearance')
    const bounds=[]
    for(let i=0;i<=302;i++){
      lens.rotation.y=i/24
      m.updateMatrixWorld(true)
      const b=new T.Box3().setFromObject(m,true)
      bounds.push([b.min.toArray(),b.max.toArray()])
    }
    const materials={},colorAttributes=[]
    model.traverse(o=>{if(o.isMesh){materials[o.material.name]=true;if(o.geometry.attributes.color)colorAttributes.push(o.name)}})
    const staticBounds=new T.Box3().setFromObject(model,true)
    window.result={
      sheet:sheet.toDataURL(),dimensions:staticBounds.getSize(new T.Vector3()).toArray(),
      nodes:model.getObjectByName('Lens').parent.name, lensPosition:model.getObjectByName('Lens').position.toArray(),
      radius,clearance:.65-.092-radius,animations:clipNames,materials:Object.keys(materials),colorAttributes,bounds
    }
    const [motion,mc]=canvas(768,440)
    window.renderMotion=frame=>{
      const t=frame/24
      mc.fillStyle='#efeada';mc.fillRect(0,0,768,440)
      header(mc,768,'Lantern','LENS SPIN / 1 RAD/S')
      for(const [x,yaw,tilt,text] of [[0,0,6,'FRONT'],[256,42,21,'DIAGONAL'],[512,28,55.5,'BOARD']]){
        mc.drawImage(view(lantern('#175c59',1,t),yaw,tilt,256,320,66,center),x,76)
        label(mc,x+128,417,text)
      }
      return motion.toDataURL('image/jpeg',.9)
    }
  })
  const {sheet,bounds,...stats}=await page.evaluate(()=>window.result)
  await writeFile('art/lantern/preview.png',Buffer.from(sheet.split(',')[1],'base64'))
  console.log(stats)
  console.log('Motion bound sample',bounds[0],bounds.at(-1))
  const ffmpeg=spawn('ffmpeg',['-hide_banner','-loglevel','warning','-y','-f','image2pipe','-vcodec','mjpeg','-framerate','24','-i','-','-c:v','libx264','-pix_fmt','yuv420p','-threads','2','-movflags','+faststart','art/lantern/motion.mp4'],{stdio:['pipe','inherit','inherit']})
  const done=once(ffmpeg,'close')
  for(let f=0;f<=302;f++){
    const url=await page.evaluate(f=>window.renderMotion(f),f)
    if(!ffmpeg.stdin.write(Buffer.from(url.split(',')[1],'base64')))await once(ffmpeg.stdin,'drain')
  }
  ffmpeg.stdin.end()
  if((await done)[0]!==0)throw Error('ffmpeg failed')
}finally{
  await browser.close()
}
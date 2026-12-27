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
    return file === '/' ? route.fulfill({
      contentType: 'text/html',
      body: '<script type="importmap">{"imports":{"three":"/build/three.module.js"}}</script>'
    }) : route.fulfill({
      path: resolve(file.endsWith('.glb') ? 'src/client/models/' + file.slice(1) : 'node_modules/three' + file)
    })
  })
  await page.goto('http://art.local/')
  const result = await page.evaluate(async () => {
    const T = await import('three')
    const { GLTFLoader } = await import('/examples/jsm/loaders/GLTFLoader.js')
    const { scene: model, animations } = await new GLTFLoader().loadAsync('/thrall.glb')
    const { scene: ravager } = await new GLTFLoader().loadAsync('/ravager.glb')
    const wall = new T.Group()
    const base=new T.Mesh(new T.BoxGeometry(1.7,.35,.9),new T.MeshStandardMaterial({color:'#53616a'}))
    base.position.y=.175
    wall.add(base)
    for (let i=0;i<3;i++){
      const stone=new T.Mesh(new T.BoxGeometry(.535,1.15,.82),new T.MeshStandardMaterial({color:i%2?'#89969c':'#79858c'}))
      stone.position.set((i-1)*.55,.91,0);wall.add(stone)
    }
    const cap=new T.Mesh(new T.BoxGeometry(1.78,.19,.95),new T.MeshStandardMaterial({color:'#53616a'}))
    cap.position.y=1.58;wall.add(cap)
    const scene = new T.Scene()
    const render=new T.WebGLRenderer({antialias:true,alpha:true,preserveDrawingBuffer:true})
    render.setSize(840,840)
    const light=new T.DirectionalLight('#fff0cb',2.3)
    light.position.set(-5,9,5)
    ravager.scale.setScalar(.9)
    ravager.position.x=2.3
    wall.position.set(-.6,0,2.0)
    const grid=new T.GridHelper(8,24,"#b8b2a1","#d5cfbf")
    grid.position.y=-.024
    grid.visible=false
    scene.add(model,ravager,wall,grid,light,new T.HemisphereLight('#e1faff','#af9f85',1.72))
    const camera=new T.OrthographicCamera(-1.9,1.9,1.9,-1.9,.1,100)
    const sheet=document.createElement('canvas')
    sheet.width=1260;sheet.height=972
    const ctx=sheet.getContext('2d')
    ctx.fillStyle='#efeada';ctx.fillRect(0,0,1260,972)
    ctx.fillStyle='#173935';ctx.fillRect(0,0,1260,84)
    ctx.fillStyle='#fff4d8';ctx.font='bold 40px DejaVu Serif';ctx.fillText('Thrall',30,56)
    ctx.font='bold 20px DejaVu Sans Mono';ctx.textAlign='right';ctx.fillStyle='#e6bc74'
    ctx.fillText('THORNHOLD   /   MOTION STUDY',1226,52)
    const mixer = new T.AnimationMixer(model)
    let active
    const pose=(name,frame)=>{
      if(active?.getClip().name!==name){
        mixer.stopAllAction()
        active=mixer.clipAction(animations.find(a=>a.name===name)).reset()
        active.setLoop(T.LoopOnce,1);active.clampWhenFinished=true;active.play()
      }
      active.paused=false;mixer.setTime(frame/24);model.updateMatrixWorld(true)
    }
    const view=(name,frame,yaw,tilt,target,half,compare=false,contact=false,blend=null)=>{
      if(blend){
        mixer.stopAllAction()
        active=undefined
        for(const [clipName,clipFrame,weight] of [[blend.from,blend.frame,1-blend.weight],[name,frame,blend.weight]]){
          const action=mixer.clipAction(animations.find(a=>a.name===clipName)).reset()
          action.play()
          action.time=clipFrame/24
          action.setEffectiveWeight(weight)
        }
        mixer.update(0)
        model.updateMatrixWorld(true)
      } else pose(name,frame)
      grid.visible=name==="Walk"
      grid.position.z=-.64*frame/24
      ravager.visible=compare
      wall.visible=contact
      camera.left=camera.bottom=-half;camera.right=camera.top=half;camera.updateProjectionMatrix()
      const a=yaw*Math.PI/180,b=tilt*Math.PI/180
      camera.position.set(Math.sin(a)*10,Math.tan(b)*10,Math.cos(a)*10).add(target)
      camera.lookAt(target)
      render.render(scene,camera)
    }
    const samples={}
    let rightFistContact
    let skinned
    model.traverse(o=>{if(o.isSkinnedMesh){skinned=o;o.frustumCulled=false}})
    for(const clip of animations){
      const size=new T.Box3()
      let minFoot=Infinity,maxReach=-Infinity,contactFrame=0
      for(let f=0;f<=Math.round(clip.duration*24);f++){
        pose(clip.name,f)
        const box=new T.Box3().setFromObject(model,true)
        size.union(box)
        minFoot=Math.min(minFoot,box.min.y)
        if(box.max.z>maxReach){maxReach=box.max.z;contactFrame=f}
      }
      samples[clip.name]={min:size.min.toArray(),max:size.max.toArray(),minFoot,maxReach,contactFrame}
      if(clip.name==="Hit"){
        pose(clip.name,8)
        const grip=skinned.skeleton.bones.findIndex(b=>b.name==="GripR")
        const indices=skinned.geometry.attributes.skinIndex
        const point=new T.Vector3(), best=new T.Vector3(0,0,-Infinity)
        for(let i=0;i<indices.count;i++){
          if(indices.getX(i)!==grip)continue
          skinned.getVertexPosition(i,point).applyMatrix4(skinned.matrixWorld)
          if(point.z>best.z)best.copy(point)
        }
        rightFistContact=best.toArray()
      }
    }
    console.log(samples)
    const hitReach=samples.Hit.maxReach
    wall.position.z=hitReach+.475
    wall.position.x=rightFistContact[0]
    if(Math.abs(rightFistContact[2]-hitReach)>.002)throw new Error("Strike must be from the right fist")
    const views=[
      ['Idle',0,0,4,[0,1.41,0],1.80,'FRONT'],
      ['Idle',0,90,4,[0,1.41,.2],1.80,'SIDE'],
      ['Idle',0,40,25,[0,1.41,.1],1.80,'DIAGONAL'],
      ['Walk',4,35,55.5,[0,1.2,0],1.82,'WALK / GAMEPLAY'],
      ['Hit',4,45,20,[0,1.4,.15],1.82,'WINDUP'],
      ['Hit',8,-72,24,[.95,1.25,.7],2.65,'STRIKE / WALL & RAVAGER',true,true],
    ]
    for(const [i,[name,f,yaw,tilt,target,half,label,compare,contact]] of views.entries()){
      view(name,f,yaw,tilt,new T.Vector3(...target),half,compare,contact)
      const x=(i%3)*420,y=84+Math.floor(i/3)*440
      ctx.drawImage(render.domElement,x,y,420,420)
      if(i===3){
        // Native raster gameplay samples, orthographic width calibrated in tiles.
        for(const [index,px] of [32,20].entries()){
          const sample=px*4
          view('Walk',4,35,55.5,new T.Vector3(0,1.2,0),2)
          ctx.drawImage(render.domElement,x+12+index*135,y+285,sample,sample)
          ctx.fillStyle='#28524b';ctx.textAlign='left';ctx.font='bold 12px DejaVu Sans Mono';ctx.fillText(px+' px/tile',x+12+index*135,y+410)
        }
      }
      ctx.textAlign='center';ctx.fillStyle='#28524b';ctx.font='bold 17px DejaVu Sans Mono'
      ctx.fillText(label,x+210,y+430)
    }
    const info={clips:animations.map(c=>[c.name,c.duration]),nodes:[],samples,rightFistContact,wallNearFace:wall.position.z-.475,geometry:{vertices:skinned.geometry.attributes.position.count,color:!!skinned.geometry.attributes.color,skins:!!skinned.geometry.attributes.skinWeight,triangles:skinned.geometry.index.count/3,bones:skinned.skeleton.bones.length,materials:skinned.material.name}}
    model.traverse(o=>info.nodes.push(o.name))
    const movie=document.createElement('canvas');movie.width=768;movie.height=512
    const mc=movie.getContext('2d')
    render.setSize(512,512)
    window.movieFrame=(f)=>{
      let name='Idle',frame=f%48,compare=false,contact=false
      if(f>=96&&f<144){name='Walk';frame=(f-96)%24}
      if(f>=144&&f<160){name='Hit';frame=f-144;compare=true;contact=true}
      if(f>=160){frame=(f-160)%48}
      mc.fillStyle='#efeada';mc.fillRect(0,0,768,512)
      let blend=null
      if(f>=96&&f<99)blend={from:"Idle",frame:0,weight:(f-96)/2}
      if(f>=144&&f<147)blend={from:"Walk",frame:0,weight:(f-144)/2}
      if(f>=160&&f<163)blend={from:"Hit",frame:16,weight:(f-160)/2}
      view(name,frame,35,24,new T.Vector3(0,1.4,.25),1.85,false,false,blend)
      mc.drawImage(render.domElement,-30,0,512,512)
      view(name,frame,-72,45,new T.Vector3(contact?.65:0,1.25,.45),contact?2.45:1.75,compare,contact,blend)
      mc.drawImage(render.domElement,390,110,365,365)
      mc.fillStyle='#173935';mc.fillRect(0,0,768,54)
      mc.fillStyle='#fff4d8';mc.font='bold 26px DejaVu Serif';mc.fillText('Thrall',22,37)
      mc.fillStyle='#e6bc74';mc.font='bold 18px DejaVu Sans Mono';mc.fillText(name+'  ·  '+frame+' / 24 fps',390,34)
      return movie.toDataURL('image/png').split(',')[1]
    }
    return {image:sheet.toDataURL().split(',')[1],info}
  })
  await writeFile('art/thrall/preview.png',Buffer.from(result.image,'base64'))
  console.log(JSON.stringify(result.info,null,2))
  if(process.argv.includes('--motion')){
    const ffmpeg=spawn('ffmpeg',['-y','-loglevel','warning','-f','image2pipe','-framerate','24','-i','-','-c:v','libx264','-pix_fmt','yuv420p','-preset','fast','-threads','2','art/thrall/motion.mp4'],{stdio:['pipe','inherit','inherit']})
    for(let f=0;f<184;f++){
      const png=await page.evaluate(f=>window.movieFrame(f),f)
      if(!ffmpeg.stdin.write(Buffer.from(png,'base64')))await once(ffmpeg.stdin,'drain')
    }
    ffmpeg.stdin.end()
    const [exit]=await once(ffmpeg,'exit')
    if(exit!==0)throw new Error('ffmpeg exit '+exit)
  }
} finally { await browser.close() }




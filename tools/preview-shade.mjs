import { chromium } from 'playwright'
import { resolve, join } from 'node:path'
import { writeFile, mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { execFileSync } from 'node:child_process'
const frames = await mkdtemp(join(tmpdir(), 'shade-motion-'))
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] })
try {
  const page = await browser.newPage()
  await page.route('http://art.local/**', route => {
    const file = new URL(route.request().url()).pathname
    return file === '/' ? route.fulfill({
      contentType: 'text/html',
      body:'<script type="importmap">{"imports":{"three":"/build/three.module.js"}}</script>'
    }) : route.fulfill({
      path:resolve(file==='/shade.glb'?'src/client/models/shade.glb':'node_modules/three'+file)
    })
  })
  await page.goto('http://art.local/')
  await page.exposeFunction('save', async (name,url) => {
    const path = name === 'sheet' ? 'art/shade/preview.png' : join(frames, name+'.png')
    await writeFile(path,Buffer.from(url.split(',')[1],'base64'))
  })
  const info=await page.evaluate(async () => {
    const T=await import('three')
    const { GLTFLoader }=await import('/examples/jsm/loaders/GLTFLoader.js')
    const { clone }=await import('/examples/jsm/utils/SkeletonUtils.js')
    const { scene:model,animations }=await new GLTFLoader().loadAsync('/shade.glb')
    const transition=clone(model)
    const scene=new T.Scene()
    const render=new T.WebGLRenderer({antialias:true,alpha:true})
    render.setSize(400,400)
    const light=new T.DirectionalLight('#fff0cb',2.3)
    light.position.set(-5,9,5)
    scene.add(light,new T.HemisphereLight('#e1faff','#af9f85',1.72))
    const camera=new T.OrthographicCamera(-1.5,1.5,1.5,-1.5,.1,100)
    const mixer=new T.AnimationMixer(model), transitionMixer=new T.AnimationMixer(transition)
    const clips=Object.fromEntries(animations.map(a=>[a.name,a]))
    function sample(name,f){
      mixer.stopAllAction()
      const a=mixer.clipAction(clips[name]).reset()
      a.setLoop(T.LoopOnce,1)
      a.clampWhenFinished=true
      a.play()
      mixer.setTime(f/24)
    }
    const bounds={}
    for(const animation of animations){
      const combined=new T.Box3()
      for(let f=0;f<=Math.round(animation.duration*24);f++){
        sample(animation.name,f)
        model.updateMatrixWorld(true)
        combined.union(new T.Box3().setFromObject(model,true))
      }
      bounds[animation.name]={min:combined.min.toArray(),max:combined.max.toArray()}
    }
    sample('Idle',0)
    model.updateMatrixWorld(true)
    const base=new T.Box3().setFromObject(model,true)
    const meshes=[]
    model.traverse(n=>{
      if(n.isMesh)meshes.push({name:n.name,material:n.material.name,triangles:(n.geometry.index?.count??n.geometry.attributes.position.count)/3,attributes:Object.keys(n.geometry.attributes),bones:n.skeleton?.bones.map(b=>b.name),weights:n.geometry.attributes.skinWeight.count})
    })
    const grid=new T.GridHelper(6,6,'#a5a99c','#c9c4af')
    grid.position.y=-.006
    function setup(name,f,yaw,tilt,span=2.95,context=''){
      scene.remove(model,transition,grid)
      scene.background=null
      scene.fog=null
      if(context==='fog'){
        scene.background=new T.Color('#556479')
        scene.fog=new T.Fog('#556479',7,25)
      }
      if(context==='board')scene.add(grid)
      if(context==='transition')scene.add(transition)
      else {scene.add(model);sample(name,f)}
      const target=new T.Vector3(0,1.14,0)
      const a=yaw*Math.PI/180,b=tilt*Math.PI/180
      camera.left=-span/2;camera.right=span/2;camera.top=span/2;camera.bottom=-span/2
      camera.updateProjectionMatrix()
      camera.position.set(Math.sin(a)*10,Math.tan(b)*10,Math.cos(a)*10).add(target)
      camera.lookAt(target)
      render.render(scene,camera)
    }
    const sheet=document.createElement('canvas'),ctx=sheet.getContext('2d')
    const header=(width,height)=>{
      sheet.width=width;sheet.height=height
      ctx.fillStyle='#efeada';ctx.fillRect(0,0,width,height)
      ctx.fillStyle='#173935';ctx.fillRect(0,0,width,84)
      ctx.fillStyle='#fff4d8';ctx.textAlign='left';ctx.font='bold 40px DejaVu Serif';ctx.fillText('Shade',30,56)
      ctx.textAlign='right';ctx.fillStyle='#e6bc74';ctx.font='bold 20px DejaVu Sans Mono'
      ctx.fillText('THORNHOLD   /   MOTION STUDY',width-40,52)
      ctx.textAlign='center'
    }
    header(1200,1350)
    const views=[
      ['Idle',0,0,4,2.95,'','FRONT'],['Idle',0,90,4,2.95,'','SIDE'],
      ['Idle',0,38,19,2.95,'','DIAGONAL'],
      ['Idle',7,0,4,2.95,'fog','BOB HIGH / FOG'],
      ['Idle',22,0,4,2.95,'fog','BOB LOW / FOG'],
      ['Glide',6,90,4,2.95,'','GLIDE / SIDE'],
      ['Cast',4,0,15,2.95,'','CAST / GATHER'],
      ['Cast',8,0,15,2.95,'','CAST / FAN'],
    ]
    ctx.font='bold 17px DejaVu Sans Mono'
    for(const [i,[name,f,yaw,tilt,span,context,label]] of views.entries()){
      setup(name,f,yaw,tilt,span,context)
      const x=(i%3)*400,y=84+Math.floor(i/3)*415
      ctx.drawImage(render.domElement,x+12,y,376,376)
      ctx.fillStyle='#28524b';ctx.fillText(label,x+200,y+397)
    }
    setup('Idle',0,35,55.5,4,'board')
    ctx.imageSmoothingEnabled=false
    ctx.drawImage(render.domElement,820,1025,128,128)
    ctx.drawImage(render.domElement,1050,1057,64,64)
    ctx.imageSmoothingEnabled=true
    ctx.fillText('32 PX / TILE',884,1174);ctx.fillText('16 PX / TILE',1082,1145)
    ctx.fillText('GAMEPLAY',1000,1270)
    await window.save('sheet',sheet.toDataURL())
    header(1200,510)
    const move=transitionMixer.clipAction(clips.Glide).play()
    const cast=transitionMixer.clipAction(clips.Cast)
    cast.setLoop(T.LoopOnce,1)
    cast.clampWhenFinished=true
    const idle=transitionMixer.clipAction(clips.Idle)
    // Show two Glide loops before a two-frame crossfade into Cast and back to Idle.
    for(let frame=0;frame<84;frame++){
      if(frame===48){cast.reset().play();move.crossFadeTo(cast,2/24,false)}
      if(frame===67){idle.reset().play();cast.crossFadeTo(idle,2/24,false)}
      if(frame>0)transitionMixer.update(1/24)
      ctx.fillStyle='#efeada';ctx.fillRect(0,84,1200,426)
      ctx.font='bold 18px DejaVu Sans Mono'
      setup('Idle',frame%30,0,4,2.95,'fog')
      ctx.drawImage(render.domElement,10,84)
      setup('Glide',frame%24,90,4)
      ctx.drawImage(render.domElement,400,84)
      setup('Cast',0,90,12,2.95,'transition')
      ctx.drawImage(render.domElement,800,84)
      ctx.fillStyle='#28524b';ctx.fillText('IDLE / BOB',200,500)
      ctx.fillText('GLIDE / SIDE',600,500)
      ctx.fillText(frame<48?'GLIDE / 2 LOOPS':frame<67?'CAST / TRANSITION':'RETURN TO IDLE',1000,500)
      await window.save(String(frame).padStart(4,'0'),sheet.toDataURL())
    }
    return {clips:animations.map(a=>[a.name,a.duration]),base:{min:base.min.toArray(),max:base.max.toArray()},bounds,meshes}
  })
  console.log(JSON.stringify(info,null,2))
  execFileSync('ffmpeg',['-hide_banner','-loglevel','error','-y','-framerate','24','-i',join(frames,'%04d.png'),'-c:v','libx264','-pix_fmt','yuv420p','-threads','2','-movflags','+faststart','art/shade/motion.mp4'])
} finally {
  await browser.close()
  await rm(frames,{recursive:true,force:true})
}

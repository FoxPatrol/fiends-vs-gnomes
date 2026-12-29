import { studio, savePng } from './studio.ts'

// Run after capturing the board at release and after the smoke clears.
await studio(async page => {
  const sheet = await page.evaluate(async () => {
    const T = await import('three')
    const { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js')
    const { scene, animations } = await new GLTFLoader().loadAsync('/smoke.glb')
    const puff = scene.getObjectByName('Billow')
    if (!puff.geometry.attributes.color || animations.length) throw Error('Expected static painted Billow')
    puff.material = new T.MeshBasicMaterial({ vertexColors:true })
    const renderer = new T.WebGLRenderer({antialias:true, alpha:true})
    renderer.setSize(192,180)
    const sheet = document.createElement('canvas')
    sheet.width = 960
    sheet.height = 600
    const ctx = sheet.getContext('2d')
    ctx.fillStyle = '#16262b'
    ctx.fillRect(0,0,sheet.width,sheet.height)
    ctx.fillStyle = '#c9ded9'
    ctx.font = 'bold 15px sans-serif'
    const views = [
      ['Front',0,0,1,80], ['Side',1,0,0,80], ['Three-quarter',1,1,1,80],
      ['Board  /  32 px',0,.824,.567,32], ['Board  /  20 px',0,.824,.567,20],
    ]
    for (const [i,[name,x,y,z,scale]] of views.entries()){
      const camera = new T.OrthographicCamera(-96/scale,96/scale,90/scale,-90/scale,.1,100)
      camera.position.set(x,y,z).multiplyScalar(5)
      camera.lookAt(0,0,0)
      renderer.render(scene,camera)
      ctx.drawImage(renderer.domElement,i*192,0)
      ctx.fillText(name,i*192+24,201)
    }
    for (const [i,label] of ['Prowl   /   release','Prowl   /   enemy view'].entries()){
      const frame = new Image()
      frame.src = '/frame'+i+'.png'
      await frame.decode()
      ctx.drawImage(frame,i*480,228)
      ctx.fillText(label,i*480+24,580)
    }
    return sheet.toDataURL()
  })
  await savePng('art/stealth-smoke/preview.png',sheet)
}, path => ({
  '/smoke.glb':'src/client/models/stealth-smoke.glb',
  '/frame0.png':'art/stealth-smoke/release.png',
  '/frame1.png':'art/stealth-smoke/shimmer.png',
})[path])

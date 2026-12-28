// node tools/preview-spirits.mjs workshop-spirit [--stills]
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { chromium } from 'playwright'

const slug = process.argv[2]
if (!/^[a-z]+-spirit$/.test(slug ?? '')) throw Error('Expected a Spirit asset slug')
const folder = 'art/' + slug
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] })
try {
  const page = await browser.newPage()
  await page.route('http://art.local/**', route => {
    const file = new URL(route.request().url()).pathname
    if (file === '/') return route.fulfill({ contentType: 'text/html', body: '<script type="importmap">{"imports":{"three":"/build/three.module.js"}}</script>' })
    return route.fulfill({ path: resolve(file === '/model.glb' ? folder + file : 'node_modules/three' + file) })
  })
  await page.goto('http://art.local/')
  const result = await page.evaluate(async slug => {
    const T = await import('three')
    const { GLTFLoader } = await import('/examples/jsm/loaders/GLTFLoader.js')
    const { scene: model, animations } = await new GLTFLoader().loadAsync('/model.glb')
    const mixer = new T.AnimationMixer(model)
    const scene = new T.Scene(), sun = new T.DirectionalLight('#fff0cb', 2.3)
    const bg = '#efeada'
    scene.background = new T.Color(bg)
    sun.position.set(-5, 9, 5)
    scene.add(model, sun, new T.HemisphereLight('#e1faff', '#af9f85', 1.72))
    const materials = new Set()
    model.traverse(node => {
      if (!node.isMesh) return
      if (!node.isSkinnedMesh || !node.geometry.attributes.skinWeight) throw Error('Missing skin')
      if (node.material.name === 'Flat paint' && !node.geometry.attributes.color) throw Error('Missing paint')
      materials.add(node.material.name)
      node.frustumCulled = false
    })
    for (const name of ['Team', 'Soul', 'Flat paint']) if (!materials.has(name)) throw Error('Missing ' + name)
    const frames = { Idle: 144, Glide: 32, Cast: 24 }
    const actions = {}
    for (const clip of animations) {
      if (frames[clip.name] !== Math.round(clip.duration * 24)) throw Error(clip.name)
      const action = actions[clip.name] = mixer.clipAction(clip)
      action.setLoop(T.LoopOnce, 1)
      action.clampWhenFinished = action.paused = true
      action.play()
    }
    function pose(name, frame, weight = 1) {
      for (const [key, a] of Object.entries(actions)) {
        a.time = key === name ? frame / 24 : 0
        a.weight = key === name ? weight : key === 'Idle' ? 1 - weight : 0
      }
      mixer.update(0)
      model.updateMatrixWorld(true)
    }
    const bounds = new T.Box3()
    for (const [name, count] of Object.entries(frames)) {
      if (!actions[name]) throw Error('Missing ' + name)
      for (let i = 0; i <= count; i++) {
        pose(name, i)
        bounds.expandByObject(model, true)
      }
      if (name !== 'Cast') for (const track of actions[name].getClip().tracks) {
        const n = track.getValueSize(), v = track.values
        for (let i = 0; i < n; i++) if (Math.abs(v[i] - v[v.length - n + i]) > 1e-4) throw Error('Loop seam ' + track.name)
      }
    }
    if (!(bounds.min.y > 0)) throw Error('Ground contact ' + bounds.min.y)
    const r = new T.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true })
    const canvas = document.createElement('canvas'), ctx = canvas.getContext('2d')
    const tilt = Math.asin(.824), y = 1.25, span = 3.08
    function begin(w, h) {
      canvas.width = w
      canvas.height = h
      ctx.fillStyle = bg
      ctx.fillRect(0, 0, w, h)
      ctx.fillStyle = '#392744'
      ctx.font = 'bold 18px sans-serif'
    }
    function view(x, top, size, angle, elevation, scale = size / span) {
      const h = size / scale / 2
      const cam = new T.OrthographicCamera(-h, h, h, -h, .01, 50)
      cam.position.set(8 * Math.sin(angle) * Math.cos(elevation), y + 8 * Math.sin(elevation), 8 * Math.cos(angle) * Math.cos(elevation))
      cam.lookAt(0, y, 0)
      if (r.domElement.width !== size) r.setSize(size, size)
      r.render(scene, cam)
      ctx.drawImage(r.domElement, x, top)
    }
    begin(1280, 1000)
    for (const [row, name] of Object.keys(frames).entries()) {
      pose(name, name === 'Cast' ? 23 : 5)
      for (const [i, angle] of [0, Math.PI/2, -.7, 0].entries()) {
        view(320*i, 40+320*row, 320, angle, [.03,.03,.35,tilt][i])
        if (!row) ctx.fillText(['Front','Side','Diagonal','Game camera'][i], 320*i+20, 32)
      }
      ctx.fillText(name, 18, 345+320*row)
    }
    const still = canvas.toDataURL()
    begin(960, 540)
    const title = slug.replace('-', ' ').toUpperCase()
    window.frame = f => {
      const name = f < 288 ? 'Idle' : f < 368 ? 'Glide' : 'Cast'
      const t = (f - 368) % 36
      if (name === 'Idle') pose(name, f % 144)
      if (name === 'Glide') pose(name, (f-288) % 32, Math.min(1, (f-288)/8, (368-f)/8))
      if (name === 'Cast') pose(name, Math.min(t,24), Math.min(1,(36-t)/12))
      view(0, 10, 520, f < 288 ? 2*Math.PI*f/288-.56 : f < 368 ? -1.32 : -.55, .17)
      view(540, 40, 360, 0, tilt)
      view(590, 405, 104, 0, tilt, 32)
      view(748, 405, 104, 0, tilt, 20)
      ctx.fillText(title, 24, 35)
      ctx.fillText(name, 24, 506)
      ctx.fillText('Game camera', 660, 32)
      ctx.fillText('32 px/tile', 601, 528)
      ctx.fillText('20 px/tile', 759, 528)
      return canvas.toDataURL('image/jpeg', .95)
    }
    return { still, bounds: [bounds.min.toArray(), bounds.max.toArray()] }
  }, slug)
  console.log(slug, result.bounds)
  const bytes = url => Buffer.from(url.split(',')[1], 'base64')
  await writeFile(folder + '/views.png', bytes(result.still))
  if (!process.argv.includes('--stills')) {
    const video = spawn('ffmpeg', ['-loglevel','error','-framerate','24','-f','image2pipe','-i','-',
      '-c:v','libx264','-pix_fmt','yuv420p','-crf','16','-movflags','+faststart','-y',folder+'/motion.mp4'],
      { stdio: ['pipe','ignore','inherit'] })
    const done = once(video, 'close')
    for (let i = 0; i < 440; i++)
      if (!video.stdin.write(bytes(await page.evaluate(i => window.frame(i), i)))) await once(video.stdin, 'drain')
    video.stdin.end()
    if ((await done)[0]) throw Error('Video export failed')
  }
} finally {
  await browser.close()
}

// The one character that moves in the menu: the chosen role, or your own seat in the lobby.
// It covers a still picture, which stays when there is no WebGL or the player asked for less motion.
import * as T from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { GNOME_COLORS, PORTRAIT, POSES } from './consts.ts'

type Pose = keyof typeof POSES
type Actor = { model: T.Object3D; mixer: T.AnimationMixer; box: T.Box3; team?: T.MeshStandardMaterial }
type Shown = { still: HTMLElement; pose: Pose; seat: number }

const calm = matchMedia('(prefers-reduced-motion: reduce)')
const actors = new Map<string, Promise<Actor>>()
const ready = new Map<string, Actor>()
const scene = new T.Scene()
const camera = new T.OrthographicCamera()
const sun = new T.DirectionalLight(PORTRAIT.sun, PORTRAIT.sunPower)
const back = new T.DirectionalLight('#fff', PORTRAIT.rimPower)
sun.position.fromArray(PORTRAIT.sunAt)
back.position.fromArray(PORTRAIT.rimAt)
scene.add(sun, back, new T.HemisphereLight(PORTRAIT.sky, PORTRAIT.ground, PORTRAIT.skyPower))
let renderer: T.WebGLRenderer | undefined
let broken = false
let shown: Shown | undefined
let actor: Actor | undefined
let frame = 0
let last = 0

const urls = import.meta.glob<string>('./models/{gnome,fiend}.glb', { query: '?url', import: 'default', eager: true })
const urlOf = (pose: Pose) => urls['./models/' + (pose.startsWith('gnome') ? 'gnome' : 'fiend') + '.glb']

async function load(url: string): Promise<Actor> {
  const { scene: model, animations } = await new GLTFLoader().loadAsync(url)
  const mixer = new T.AnimationMixer(model)
  mixer.clipAction(T.AnimationClip.findByName(animations, 'Idle')!).play()
  let team: T.MeshStandardMaterial | undefined
  model.traverse((node) => {
    // A skinned part's bounds don't follow the clip, so culling could drop it.
    if (node instanceof T.SkinnedMesh) node.frustumCulled = false
    if (node instanceof T.Mesh && node.material.name === 'Team') team = node.material
  })
  return { model, mixer, box: new T.Box3(), team }
}

// Moves the animation onto this still picture. null stops it.
export function idle(still: HTMLElement | null, pose: Pose, seat = 1) {
  shown = still && !broken && !calm.matches ? { still, pose, seat } : undefined
  if (!shown) return renderer?.domElement.remove()
  const url = urlOf(pose)
  const now = ready.get(url)
  if (now) return stage(now, shown)
  renderer?.domElement.remove()
  if (!actors.has(url)) actors.set(url, load(url))
  actors
    .get(url)!
    .then((loaded) => {
      ready.set(url, loaded)
      if (shown && urlOf(shown.pose) === url) stage(loaded, shown)
    })
    .catch((error) => {
      actors.delete(url)
      console.warn('The menu character stays still', error)
    })
}

function create() {
  const made = new T.WebGLRenderer({ antialias: true, alpha: true })
  made.domElement.ariaHidden = 'true'
  // Without its canvas the still picture shows again.
  made.domElement.addEventListener('webglcontextlost', () => {
    broken = true
    made.domElement.remove()
  })
  return made
}

function stage(next: Actor, { still, pose, seat }: Shown) {
  try {
    renderer ??= create()
  } catch {
    broken = true
    return
  }
  const { rim, yaw, fit, top, across } = POSES[pose]
  const { model, mixer, box, team } = next
  if (actor !== next) {
    if (actor) scene.remove(actor.model)
    scene.add(model)
    actor = next
  }
  // Framed on the still picture's own moment, so the swap doesn't jump. A new lobby message keeps the clip running.
  if (model.rotation.y !== yaw || box.isEmpty()) {
    model.rotation.y = yaw
    mixer.setTime(PORTRAIT.stillAt)
    model.updateWorldMatrix(true, true)
    box.setFromObject(model, true)
  }
  team?.color.set(GNOME_COLORS[seat - 1])
  back.color.set(rim)
  const size = box.getSize(new T.Vector3()),
    middle = box.getCenter(new T.Vector3()),
    side = Math.max(size.x, size.y),
    reach = fit * side
  middle.x += across * side
  middle.y = box.max.y - size.y * top
  const { near, far } = PORTRAIT
  Object.assign(camera, { left: -reach, right: reach, top: reach, bottom: -reach, near, far })
  camera.position.set(middle.x, middle.y + PORTRAIT.cameraUp, middle.z + PORTRAIT.cameraBack)
  camera.lookAt(middle)
  camera.updateProjectionMatrix()
  const canvas = renderer.domElement
  canvas.className = still.className + ' idle'
  still.after(canvas)
  draw()
  if (!frame) {
    last = performance.now()
    frame = requestAnimationFrame(tick)
  }
}

// Stops by itself once the canvas is out of sight, as in a match. The next idle() starts it again.
function tick(now: number) {
  const canvas = renderer!.domElement
  if (!canvas.offsetParent) {
    frame = 0
    return
  }
  actor!.mixer.update(Math.min((now - last) / 1000, PORTRAIT.maxStep))
  last = now
  draw()
  frame = requestAnimationFrame(tick)
}

function draw() {
  const canvas = renderer!.domElement
  const side = Math.round(Math.min(canvas.clientWidth, canvas.clientHeight) * devicePixelRatio)
  if (side && canvas.width !== side) renderer!.setSize(side, side, false)
  renderer!.render(scene, camera)
}

// The lobby and the results are never on screen together.
export function resultRenderer() {
  if (broken) return
  shown = undefined
  cancelAnimationFrame(frame)
  frame = 0
  renderer ??= create()
  return renderer
}

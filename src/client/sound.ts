import { start } from '../shared/balance.ts'
import { distance, type Snapshot, type Point } from '../shared/model.ts'

const urls = import.meta.glob(['./sounds/*.mp3', '!./sounds/strike.mp3'], {
  eager: true,
  query: '?url',
  import: 'default',
}) as Record<string, string>
const gains = {
  gate: 0.92,
  build: 0.62,
  bolt: 0.45,
  horn: 0.78,
  spirit: 1,
  magic: 0.7,
  gold: 0.6,
  cart: 0.7,
}
type Cue = keyof typeof gains
const decoded = new Map<Cue, AudioBuffer>()
const played = new Map<Cue, number>()
let context: AudioContext | undefined, master: GainNode
let level = Number(localStorage.getItem('thornhold-volume') ?? 55)
export const volume = () => level
export function setVolume(value: number) {
  level = Math.max(0, Math.min(100, value))
  localStorage.setItem('thornhold-volume', String(level))
  if (master) master.gain.value = level / 100
}
let music: GainNode | undefined
let ambience = Number(localStorage.getItem('thornhold-music') ?? 18)
export const musicVolume = () => ambience
function updateMusic() {
  if (music && context)
    music.gain.setTargetAtTime(document.hidden ? 0 : ambience / 100, context.currentTime, 0.12)
}
export function setMusic(value: number) {
  ambience = Math.max(0, Math.min(100, value))
  localStorage.setItem('thornhold-music', String(ambience))
  updateMusic()
}
document.addEventListener('visibilitychange', updateMusic)
export function activate() {
  if (!window.AudioContext) return
  if (context) {
    void context.resume()
    return
  }
  const ctx = (context = new AudioContext())
  master = ctx.createGain()
  master.gain.value = level / 100
  const limiter = ctx.createDynamicsCompressor()
  master.connect(limiter)
  limiter.connect(ctx.destination)
  music = ctx.createGain()
  music.gain.value = 0
  music.connect(limiter)
  fetch(urls['./sounds/glade.mp3'])
    .then((res) => res.arrayBuffer())
    .then((buf) => ctx.decodeAudioData(buf))
    .then((buffer) => {
      const loop = ctx.createBufferSource()
      loop.buffer = buffer
      loop.loop = true
      loop.connect(music!)
      loop.start()
      updateMusic()
    })
    .catch(() => console.warn('Missing audio loop'))
  void ctx.resume()
  for (const name of Object.keys(gains) as Cue[]) {
    fetch(urls['./sounds/' + name + '.mp3'])
      .then((res) => res.arrayBuffer())
      .then((buf) => ctx.decodeAudioData(buf))
      .then((buffer) => decoded.set(name, buffer))
      .catch(() => console.warn('Missing audio cue', name))
  }
}
export function play(name: Cue, delay = 0.16, pitch = 1) {
  const ctx = context,
    buffer = decoded.get(name)
  if (!ctx || !buffer || !level || document.hidden || ctx.currentTime - (played.get(name) ?? -60) < delay)
    return
  played.set(name, ctx.currentTime)
  const source = ctx.createBufferSource(),
    gain = ctx.createGain()
  gain.gain.value = gains[name]
  source.buffer = buffer
  source.playbackRate.value = pitch * (0.97 + Math.random() * 0.06)
  source.connect(gain)
  gain.connect(master)
  source.start()
}
export function listen(s: Snapshot, last: Snapshot | undefined, cam: Point) {
  if (!last || last.t > s.t) return
  if (s.winner && !last.winner) {
    play('horn', 0, 0.78)
    return
  }
  if (s.role !== last.role || s.respawn !== last.respawn || s.stats[s.me].death !== last.stats[s.me].death)
    play('spirit')
  if (last.t < start && s.t >= start) play('horn')
  if (s.riding !== last.riding) play('cart', 0.6)
  if (s.hits.some((hit) => hit.t > last.t && distance(hit, cam) < 21)) play('gate', 0.28)
  for (const shot of s.shots)
    if (shot.t > last.t && distance(shot.b, cam) < 21)
      play(shot.hunt ? 'gate' : 'bolt', shot.hunt ? 0.28 : 0.19)
  if (s.units.some((a) => a.owner === s.me && a.hit > last.t)) play('horn', 8, 1.15)
  if (
    s.items.length !== last.items.length ||
    s.price !== last.price ||
    (s.gold - last.gold > Math.max(8, s.income + 1) && s.me && !s.hunter)
  )
    play('gold', 0.45)
  if (s.spells.some((k) => (s.cooldown[k] ?? 0) > (last.cooldown[k] ?? 0))) play('magic')
  for (const a of s.units) {
    if (a.owner !== s.me || a.id < 10) continue
    const prev = last.units.find((b) => b.id === a.id)
    if (a.kind === 'Cart') {
      if (!prev || prev.jumpAt !== a.jumpAt || a.passengers?.length !== prev.passengers?.length)
        play('cart', 0.6)
    } else if (!prev || a.level > prev.level) play('build', 0.32)
  }
}

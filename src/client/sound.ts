import { start } from '../shared/balance.ts'
import { distance, mid, type Snapshot, type Point } from '../shared/model.ts'
import { deal, trained } from './deal.ts'
import {
  BREAK_GAP,
  CLAW_GAP,
  DIG_FADE,
  ERROR_GAP,
  FIEND_HIT_DELAY,
  HEARING_RANGE,
  ICE_SHOT_GAP,
  PACK_GAIN,
  SHOT_GAP,
  STUN_GAP,
  UPGRADE_GAP,
} from './consts.ts'
import { shotCue } from './shot-cue.ts'
import { struckFlesh } from './struck.ts'

// Files are named cue.ext or cue_NN.ext; the _NN suffix makes a variant of the same cue
const urls = import.meta.glob('./sounds/*.{mp3,wav}', {
  eager: true,
  query: '?url',
  import: 'default',
}) as Record<string, string>
const gains = {
  build: 0.62,
  bolt: 0.45,
  spirit: 1,
  magic: 0.7,
  gold: 0.6,
  cart: 0.7,
  hunt_start: PACK_GAIN,
  win: PACK_GAIN,
  lose: PACK_GAIN,
  claw_hit: PACK_GAIN,
  claw_flesh: PACK_GAIN,
  building_break: PACK_GAIN,
  tower_wind: PACK_GAIN,
  tower_lightning: PACK_GAIN,
  tower_ice: PACK_GAIN,
  upgrade_done: PACK_GAIN,
  stun: PACK_GAIN,
  error: PACK_GAIN,
  recall_dig: PACK_GAIN,
  recall_rise: PACK_GAIN,
  ui_open: PACK_GAIN,
  ui_select: PACK_GAIN,
  buy: PACK_GAIN,
  sell: PACK_GAIN,
}
type Cue = keyof typeof gains
const cueOf = (file: string) =>
  file
    .split('/')
    .pop()!
    .replace(/(_\d+)?\.\w+$/, '')
const decoded = new Map<Cue, AudioBuffer[]>()
const played = new Map<Cue, number>()
// Silences the dig of each hunter that is casting Recall, by unit
const digs = new Map<number, () => void>()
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
  if (music && context) music.gain.setTargetAtTime(document.hidden ? 0 : ambience / 100, context.currentTime, 0.12)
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
    const files = Object.keys(urls).filter((file) => cueOf(file) === name)
    if (!files.length) console.warn('Missing audio cue', name)
    const buffers: AudioBuffer[] = []
    decoded.set(name, buffers)
    for (const file of files)
      fetch(urls[file])
        .then((res) => res.arrayBuffer())
        .then((buf) => ctx.decodeAudioData(buf))
        .then((buffer) => buffers.push(buffer))
        .catch(() => console.warn('Missing audio cue', name))
  }
}
// `wait` is the seconds before it sounds. Returns a function that fades the sound out early
export function play(name: Cue, delay = 0.16, pitch = 1, wait = 0) {
  const ctx = context,
    buffers = decoded.get(name)
  if (!ctx || !buffers?.length || !level || document.hidden || ctx.currentTime - (played.get(name) ?? -60) < delay)
    return
  played.set(name, ctx.currentTime)
  const source = ctx.createBufferSource(),
    gain = ctx.createGain()
  gain.gain.value = gains[name]
  source.buffer = buffers[Math.floor(Math.random() * buffers.length)]
  source.playbackRate.value = pitch * (0.97 + Math.random() * 0.06)
  source.connect(gain)
  gain.connect(master)
  source.start(ctx.currentTime + wait)
  return () => {
    gain.gain.setTargetAtTime(0, ctx.currentTime, DIG_FADE / 4)
    source.stop(ctx.currentTime + DIG_FADE)
  }
}
export function listen(s: Snapshot, last: Snapshot | undefined, cam: Point) {
  if (!last || last.t > s.t) return
  if (s.winner && !last.winner) {
    play(s.winner === (s.hunter ? 'Fiend' : 'Gnomes') ? 'win' : 'lose', 0)
    return
  }
  if (s.role !== last.role || s.respawn !== last.respawn || s.stats[s.me].death !== last.stats[s.me].death)
    play('spirit')
  if (last.t < start && s.t >= start) play('hunt_start')
  if (s.riding !== last.riding) play('cart', 0.6)
  const near = s.hits.filter((hit) => hit.t > last.t && distance(hit, cam) < HEARING_RANGE)
  // Hounds share the cue, but only the Fiend's swing needs the wait. His shot lands at the point and time of its hit.
  const swung = near.every((hit) => s.shots.some((o) => o.fiend && o.t === hit.t && distance(o.b, hit) === 0))
  if (near.length) play('claw_hit', CLAW_GAP, 1, swung ? FIEND_HIT_DELAY : 0)
  // A hit building that left the snapshot was destroyed; demolition makes no hit
  if (near.some((hit) => last.units.some((b) => b.id === hit.id) && !s.units.some((b) => b.id === hit.id)))
    play('building_break', BREAK_GAP)
  for (const shot of s.shots)
    if (shot.t > last.t && distance(shot.b, cam) < HEARING_RANGE) {
      // A killed Gnome is only in the last snapshot
      if (shot.hunt) {
        const cue = struckFlesh(shot.b, [...last.units, ...s.units]) ? 'claw_flesh' : 'claw_hit'
        play(cue, CLAW_GAP, 1, shot.fiend ? FIEND_HIT_DELAY : 0)
      } else {
        const cue = shot.spell ? 'bolt' : shotCue(shot.a, s.units)
        play(cue, cue === 'tower_ice' ? ICE_SHOT_GAP : SHOT_GAP)
      }
    }
  if (
    s.units.some((a) => {
      const prev = last.units.find((b) => b.id === a.id)
      return a.stun > s.t && !!prev && prev.stun < a.stun && (distance(mid(a), cam) < HEARING_RANGE || a.owner === s.me)
    })
  )
    play('stun', STUN_GAP)
  for (const a of s.units) {
    const prev = last.units.find((b) => b.id === a.id)?.cast
    const digging = prev?.key === 'Recall'
    const heard = distance(mid(a), cam) < HEARING_RANGE || a.owner === s.me
    const arrived = (a.arrival?.t ?? 0) > last.t
    if (arrived && a.arrival?.key === 'Recall' && heard) play('recall_rise', 0)
    if (a.cast?.key === 'Recall') {
      // Already heard, or it began before the hunter came into view
      if (last.t > a.cast.start || (digging && prev.start === a.cast.start)) continue
      const stop = heard ? play('recall_dig', 0) : undefined
      if (stop) digs.set(a.id, stop)
    } else if (digging) {
      // Without a fresh arrival the cast was interrupted
      if (!arrived) digs.get(a.id)?.()
      digs.delete(a.id)
    }
  }
  if (s.refused > last.refused) play('error', ERROR_GAP)
  const dealt = deal(s, last)
  if (dealt) play(dealt)
  else if (s.price !== last.price || (s.gold - last.gold > Math.max(8, s.income + 1) && s.me && !s.hunter))
    play('gold', 0.45)
  if (s.spells.some((k) => k !== 'Recall' && (s.cooldown[k] ?? 0) > (last.cooldown[k] ?? 0))) play('magic')
  for (const a of s.units) {
    if (a.owner !== s.me || a.id < 10) continue
    const prev = last.units.find((b) => b.id === a.id)
    if (a.kind === 'Cart') {
      if (!prev || prev.jumpAt !== a.jumpAt || a.passengers?.length !== prev.passengers?.length) play('cart', 0.6)
    } else if (!prev) {
      if (!trained(a)) play('build', 0.32)
    } else if (a.level > prev.level) play('upgrade_done', UPGRADE_GAP)
  }
}

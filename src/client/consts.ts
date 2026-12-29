// Sound pack: one gain for all cues, since the pack is balanced within itself
export const PACK_GAIN = 0.8
// Tiles from the camera within which a sound is heard
export const HEARING_RANGE = 21
// Minimum seconds between plays of the same cue
export const CLAW_GAP = 0.28
// Seconds from the Fiend's blow in the simulation to the contact in his swing animation
export const FIEND_HIT_DELAY = 0.2
export const BREAK_GAP = 0.2
export const SHOT_GAP = 0.19
// A level 13 Tower fires every 0.2 s. Half of that leaves room for snapshots that arrive late or early.
export const ICE_SHOT_GAP = 0.1
export const STUN_GAP = 0.3
export const ERROR_GAP = 0.3
export const UPGRADE_GAP = 0.32
export const SELECT_GAP = 0.05
// Seconds in which the dig of an interrupted Recall falls silent
export const DIG_FADE = 0.06
// A Sellsword shot starts within this many tiles of its shooter
export const SELLSWORD_SHOT_RANGE = 1
// A Tower shot starts within this many tiles of its Tower's centre
export const TOWER_SHOT_RANGE = 0.05
// Model whose file kept its old name.
export const MODEL_FILES: Record<string, string> = { 'pit-pillar': 'den-pillar' }
// A Hound's look is an index into this list. Each body has a <name>-claws file with his worn items.
export const HOUND_MODELS = ['hellhound', 'mastiff', 'two-heads']
// Each Gnome's own color, by seat from 1. The logos in the top bar are drawn with these: tools/player-logos.ts.
export const GNOME_COLORS = ['#4bddab', '#5b8def', '#f2c83f', '#a873e8', '#f08a3c', '#f07fb4', '#e8ecec']
// Levels before a worn item changes its look.
export const LEVELS_PER_FORM = 6
// Levels that share one model file. Kinds not listed have one file.
export const LEVELS_PER_MODEL: Record<string, number> = {
  Wall: LEVELS_PER_FORM,
  Tower: LEVELS_PER_FORM,
  Mint: LEVELS_PER_FORM,
  Shaft: LEVELS_PER_FORM,
  Sellsword: LEVELS_PER_FORM,
  Market: 1,
  Cart: 1,
}
// The Fiend's gear files, one per body part group.
export const FIEND_GEAR = ['claws', 'boots', 'heart', 'armour', 'effigy', 'salve', 'ring']
export const FIEND_SCALE = 1.8
// Tiles one loop of his one-second Walk clip covers. His speed divided by this keeps his feet planted.
export const FIEND_STRIDE = 4.8
// Tiles his health bar sits above him on screen, clear of his helm when he faces away.
export const FIEND_BAR_LIFT = 1.9
export const FIEND_MODEL_BAR_LIFT = 3.8
// Circles on the ground: fewest segments, tiles between points, height over the floor, line width in tiles and fill
// opacity in hex.
export const CIRCLE = { segments: 64, step: 0.4, lift: 0.03, line: 0.07, alpha: '25' }
// Half the size in tiles of the cross that marks where a unit goes.
export const MARK_SIZE = 0.25
// Fill opacity, in hex, of the small attack-move circle under the hunter. Fainter ones vanish on grass.
export const REACH_ALPHA = '66'
// How fast bodies turn, per second. At 8 a turn is about 90% done after 0.3 s.
export const TURN_RATE = 8
// A size 4 shaft is drawn at true size, so its bucket lifts this many times the authored distance.
export const SHAFT_LIFT = 2.5
// The tower's crystal after a shot: seconds, and tiles from rest at each.
export const RECOIL_TIMES = [0, 0.083, 0.167, 0.292, 0.417]
export const RECOIL_LIFTS = [0, 0.08, -0.05, 0.015, 0]
// Head start seconds left at which the top bar clock turns orange
export const URGENT_SECONDS = 10
// Floating text color of each kind: gold is yellow. Damage and other events use the default, red.
export const EVENT_COLORS: Record<string, string> = {
  heal: '#9affbf',
  buy: '#ffe18a',
  sell: '#ffe18a',
  bounty: '#ffe18a',
  gold: '#ffe18a',
  goldIncome: '#ffe18a',
  crystalIncome: '#8fd3ff',
}
export const EVENT_COLOR = '#ff5a4d'
// The first moment of a building's damage number
export const HIT_FLASH_COLOR = '#ffc9c2'
// From this value on, the top bar shortens numbers so they fit their box
export const SHORT_FROM = 10_000
// The same for per-second rates
export const SHORT_RATE_FROM = 1_000
// Digits a shortened number keeps, and a shortened rate
export const SHORT_DIGITS = 3
export const RATE_DIGITS = 2
// Unread team chat messages above this show as 9+ on the top bar
export const UNREAD_MAX = 9
// Screen pixels a press must move before it counts as a box, and a click as a double-click's second
export const DRAG_PIXELS = 6
// Milliseconds between two clicks that make a double-click
export const DOUBLE_CLICK_MS = 300
// Screen pixels around the cursor in which an aimed spell still finds its target, for tiny units when zoomed out
export const AIM_SLACK = 12
// A click finds a unit at least this many tiles above its footprint, before its model is loaded too
export const MIN_PICK_RISE = 0.85
// The tray shows at most this many stats, in the four keys of the top row
export const STAT_SLOTS = 4
// Armour and bonuses are shown as whole percent
export const PERCENT = 100
// Move speed shows this many decimals
export const SPEED_DIGITS = 1
// Attacks per second show at most this many
export const RATE_DECIMALS = 2
// Tray icon boxes: glyph and stat bodies are drawn on 24 units, the close arrow on 20x14, the lock and tick on 13
export const GLYPH_VIEW = '0 0 24 24'
export const ARROW_VIEW = '0 0 20 14'
export const MARK_VIEW = '0 0 13 13'
// Shift held: buy, sell and give ten times, sent as this tier
export const BULK_TIER = 2
// Sell mode: the six bag slots sit under these keys, in order
export const BAG_KEYS = 'QWEASD'

// Clockwork effects. Times in game seconds, distances in tiles.
export const FX = {
  burst: 0.46,
  portal: 0.58,
  swing: 0.38,
  build: 0.32,
  windup: 0.36,
  step: 16,
  turn: 3,
  teeth: 10,
  sparks: 14,
  wisps: 3,
  radius: 0.78,
  lift: 0.64,
  trail: 1.25,
  bolt: 0.35,
  arc: 0.85,
  pad: 5,
  margin: 5,
  line: 2,
  ramScale: 1.13,
  fade: 0.36,
  gait: 0.13,
  keyRate: 4,
  floor: 0.04,
  smoke: 9,
  sweep: 1.8,
  moveEpsilon: 0.001,
  ramTilt: -0.62,
  ramWind: 0.28,
  ramLunge: 0.35,
  ramDip: 0.9,
  keyTilt: -0.68,
  legSwing: 0.65,
  anchorRadius: 0.45,
  coilWidth: 0.21,
  coilHeight: 0.08,
  coilStep: 0.1,
  badgeSlope: 0.75,
  castOffset: 1.26,
  castHeight: 0.48,
  flightTrail: 0.18,
  starLift: 1.64,

  edge: 0.88,
  pulse: 8,
}
export const SPELL_COLOR = {
  Snare: '#30ecff',
  Surge: '#ff991c',
  Ward: '#ffd34e',
  Barrier: '#58eeff',
  Blink: '#18ddff',
  'Long Blink': '#778aff',
  Rally: '#ff5545',
  Fleet: '#ffcd51',
  Veil: '#72ffc9',
  Hex: '#cf70ff',
  Haste: '#52fff6',
  Recall: '#ff750e',
  Prowl: '#b76aff',
  'Silent Claws': '#ff3547',
  Scan: '#ff4536',
}

// Recall choreography in normalized cast time, followed by game seconds at the Pit.
export const DIG = {
  contacts: [0.19, 0.39, 0.59],
  reach: 0.16,
  pull: 0.14,
  brace: 0.22,
  plunge: 0.66,
  gone: 1,
  surface: 0.25,
  settle: 0.5,
  close: 0.75,
  collapse: 0.32,
  fiend: { radius: 2.46, offset: 1.24, depth: 5.6, stoop: 0.98, crouch: 0.5, swing: 1.15 },
  hound: { radius: 0.99, offset: 0.52, depth: 2.6, stoop: 0.45, crouch: 0.08, swing: 1.02 },
  lean: 0.55,
  twist: 0.28,
  nod: 0.18,
  toss: 0.29,
  elbow: 0.64,
  kick: 0.52,
  rise: 0.28,
  divePitch: 1.19,
  rake: 0.54,
  gather: 0.43,
  spread: 0.87,
  dustSize: 64,
  dustOpacity: 0.37,
  dustLife: 0.37,
  scatter: 0.34,
  granule: 0.38,
  mound: 0.15,
  gravel: 0.45,
  split: 0.11,
  shard: 0.35,
  release: 0.7,
  soilLift: 0.84,
  seed: [127.1, 311.7, 43758.5453],
  segments: 32,
  lift: 0.034,
  rim: 0.16,
  clods: 12,
  dust: 5,
  flight: 0.42,
  gravity: 5.2,
  ochre: ['#633827', '#844427', '#472b25', '#aa6838', '#cc8a50', '#342021'],
  strata: [
    [0, 0x0c070c],
    [0.57, 0x130c12],
    [0.77, 0x291a1c],
    [0.9, 0x754028],
    [1, 0x251517],
    [1.23, 0x33231d],
  ] as const,
}

// Snare distances in tiles. The throw occupies the final part of the cast.
// Flight and the beginning of the stun come from the authoritative shot.
export const BOLA = {
  palm: [-0.008, -0.223, -0.079] as const,
  raise: 0.24,
  pitch: 0.79,
  release: 0.98,
  recovery: 0.24,
  spins: 1.85,
  spinRate: 2.55,
  wind: 0.58,
  sweep: 1.07,
  arm: 2.44,
  reach: 1.49,
  wrist: 0.33,
  pinSize: 0.36,
  rimSize: 0.69,
  rimHeight: 1.18,
  pinHeight: 1.33,
  lean: 0.31,
  lift: 1.62,
  offset: 0.37,
  forward: 0.56,
  radius: 0.55,
  width: 0.026,
  halo: 0.048,
  rise: 1.02,
  tilt: 0.37,
  landing: 0.37,
  overhead: 0.88,
  barLift: 1.04,
  recoil: 0.48,
  catch: 0.16,
  strain: 0.32,
  spread: 0.52,
  flash: 0.26,
  twist: 0.71,
  coilWidth: 0.72,
  acceleration: 0.38,
  roughness: 0.48,
  trail: 0.093,
  samples: 14,
  weight: 0.148,
  brass: '#ffb229',
  iron: '#423844',
  cap: '#ffe59e',
  cable: '#59f0ff',
  light: '#00bbff',
  sheen: 0.32,
  sides: 10,
  cylinders: 256,
  windTime: 0.54,
  tighten: 0.14,
  turns: 2.07,
  steps: 36,
  ankle: 0.24,
  start: 0.18,
  outer: 0.74,
  anchor: 0.95,
  height: 0.24,
  grip: 0.68,
  bounce: 0.16,
  vanish: 0.12,
}

// Seconds and tiles. Each lightning link lasts only a fraction of a shot.
export const TOWER_FX = { cast: 0.16, impact: 0.15, hitHeight: 0.9 }
export const FORK = {
  step: 0.46,
  tail: 0.13,
  minBend: 0.08,
  maxBend: 0.38,
  lift: 0.14,
  overlap: 0.046,
  haloWidth: 2.45,
  haloOpacity: 0.32,
  haloColor: 0x9835ff,
  seedRate: 1000,
  seedStride: 7919,
  parity: 2,
}
// Most players in a room, the Fiend included.
export const MAX_SEATS = 8
// Characters in a room code.
export const CODE_LENGTH = 6
// Milliseconds: how often the list of open rooms is asked for, how long a wrong code stays red before it clears,
// and how long a right one stays green before the lobby opens.
export const LIST_MS = 2000
export const WRONG_MS = 900
export const RIGHT_MS = 350
// How long a copy button says so.
export const COPIED_MS = 1600
// How the menu shows a character, in the pictures of tools/menu-art.ts and moving in idle.ts: the rim light's colour,
// the model's yaw, how far the picture reaches from its middle as a share of the model's largest side, how far below
// the top the middle sits as a share of the height, and how far sideways as a share of the largest side.
export const POSES = {
  gnome: { rim: '#7fe8ff', yaw: 0.45, fit: 0.56, top: 0.5, across: 0 },
  fiend: { rim: '#ff7a40', yaw: -0.45, fit: 0.56, top: 0.5, across: 0 },
  gnomeHead: { rim: '#7fe8ff', yaw: 0.12, fit: 0.28, top: 0.25, across: 0 },
  fiendHead: { rim: '#ff7a40', yaw: -0.45, fit: 0.27, top: 0.19, across: 0.15 },
}
// Lights and camera of those pictures. The still pictures show the Idle clip at stillAt seconds.
export const PORTRAIT = {
  sun: '#fff0cb',
  sunPower: 3.4,
  sunAt: [-5, 9, 7],
  rimPower: 3,
  rimAt: [6, 5, -6],
  sky: '#e1faff',
  ground: '#af9f85',
  skyPower: 2,
  cameraUp: 3,
  cameraBack: 14,
  near: 0.01,
  far: 100,
  stillAt: 0.3,
  maxStep: 0.1,
}

export const STEALTH = {
  shiftPixels: 2,
  shade: 0.9,
  mix: 0.55,
  light: 0.008,
  fallbackAlpha: 0.07,
  lifetime: 0.6,
  onset: 0.2,
  puffs: 16,
  dust: 12,
  spiral: 2.4,
  delay: 0.055,
  burst: 0.16,
  fadeStart: 0.22,
  spread: 0.91,
  curl: 0.93,
  lift: 3.65,
  variation: 0.29,
  base: 0.32,
  radius: 0.57,
  grain: 0.032,
  opacity: 0.8,
  dustOpacity: 0.86,
  dustColor: '#f1e2ca',
  fiend: FIEND_SCALE * 1.72,
}

// Highland Road artwork in floor texels, downhill along X.
export const RAMP = {
  scale: 16,
  length: 48,
  width: 64,
  course: 8,
  curb: 6,
  chip: 1.5,
  seam: 0.6,
  joints: [
    [24, 44],
    [17, 39],
    [28, 47],
    [19, 41],
    [24, 46],
    [16, 38],
  ],
  slabs: ['#bba891', '#aa9784', '#c7b59d', '#b3a18f', '#bcad9c'],
  border: ['#716b69', '#827b77', '#645f61'],
  moss: [
    [7, 6],
    [24, 55],
    [39, 6],
    [31, 28],
    [16, 42],
  ],
  mossSize: 3,
  arrow: 'M 9 19 L 1 32 L 9 45 L 13 45 L 6 32 L 13 19 Z',
  marks: [7, 26],
  outline: 2.8,
  bevel: 1,
}

// Draw scenery after the floor so only their exposed surfaces mark the stencil.
export const SCENERY_ORDER = 10
export const SCENERY_FOG_DIVISOR = 4
export const FOG_QUAD_SIZE = 2

export const DEN_ART = {
  props: {
    heartwell: { turn: 0, color: '#52ffc2' },
    'imp-bazaar': { turn: 0, color: '#ffb038' },
    'claw-rack': { turn: -0.16, color: '#ed9526' },
    'fang-vault': { turn: -0.34, color: '#ae2545' },
  },
  shadow: { width: 1.53, depth: 0.94, feather: 1.38 },
  cross: { period: 1.1, count: 3, size: 0.34, stroke: 0.09, lift: 0.78, blur: 6 },
  fallbackWidth: 0.85,
  labelOffset: 2,
}

// Basalt on the rock belt around raised plots.
export const BASALT = { belt: 3, minHeight: 0.55, heightSpread: 0.66, setback: 0.39, shoulderHeight: 0.73 }

// Milliseconds the curtain takes to close over the lobby, and to open on the match
export const CURTAIN_MS = 450
// Sound pack: one gain for all cues, since the pack is balanced within itself
export const PACK_GAIN = 0.8
// Tiles from the camera within which a sound is heard
export const HEARING_RANGE = 21
// Minimum seconds between plays of the same cue
export const CLAW_GAP = 0.28
// How fast the strike clips of all units play
export const STRIKE_RATE = 1.55
// Seconds from a hunter's blow in the simulation to the contact in his strike clip, at STRIKE_RATE
export const HUNTER_HIT_DELAY = 0.2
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
// Fill opacity, in hex, of the small claw reach circle under a hunter. Fainter ones vanish on grass.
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
// Name tags on the board. Canvas text never loads a font, but the HUD uses this weight too, so it is there.
export const TEXT_FONT = '700 14px "Alegreya Sans", system-ui, sans-serif'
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
  // The Fiend hauls himself out with two strokes on first release.
  entrance: { contacts: [0.36, 0.59], surface: 0.62, settle: 0.82, close: 1.05 },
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
  shopHeight: 3.5, // tiles: how tall the Imp Bazaar is for a click
}

// The Pit's cut-stone floor and runes (pictures cover pictureTiles square around the Pit's center). Light in tiles.
export const PIT_ART = {
  pictureTiles: 17,
  lift: 0.05,
  pulse: 0.1, // runes dim by this share and back
  period: 4, // seconds for one pulse
  light: '#ff6a24',
  count: 4,
  distance: 5,
  height: 0.9,
  range: 13,
  decay: 1.6,
  landPower: 26,
  unitPower: 14,
  anisotropy: 8,
  order: -1, // render order of the runes, below the units
}

// The hit effect on buildings (hitFx.ts). Times in ms, sizes in tiles.
export const HIT_FX = {
  flashMs: 80,
  flashTiles: 2.6,
  dustMs: 400,
  dustTiles: 4,
  dustFrames: 6, // frames in a row in fx-dust.png
  liftShare: 0.5, // the effect sits at this share of the hit's lift
  nudgeTiles: 0.6, // pulled toward the camera so the building does not hide it
  shakeMs: 150,
  shakeTiles: 0.05,
  shakeWobbles: 2, // sways in one shake
  order: 5, // render order, above the units
}

// Unit light (unitLight.ts). Sizes are in tiles, shadows are multiples of a unit's size.
export const UNIT_LIGHT = {
  start: 64, // instances the first meshes have room for, then double
  texture: 128, // canvas pixels per side of the soft dot
  dot: [
    [0, 1],
    [0.3, 0.53],
    [0.65, 0.13],
    [1, 0],
  ], // radial alpha: [offset from the center, alpha]
  lift: 0.04, // above the ground, so the flat squares do not sink into it
  slopeStep: 0.5, // tiles either side used to measure the ground slope
  // Shares of a unit's size. The Fiend is drawn larger than his size, so his grows by `fiend`.
  shadow: { color: '#000000', opacity: 0.9, creatureWide: 1.35, creatureDeep: 1.05, building: 1.25, fiend: 1.4 },
  light: { opacity: 0.55, scale: 2.6, min: 2.6, shift: 0.2 }, // shift: share of a.size toward the camera
  glow: {
    color: '#ff4a1a',
    opacity: 0.5,
    size: 3.4,
    headLift: 0.5, // moves the glow toward the camera, so the head does not cut it
    headForward: 0.5,
    stealth: { base: 0.34, swing: 0.08, rate: 8 }, // same fade as his body when stealthed
  },
}

// Basalt on the rock belt around raised plots.
// Rocks on the '#' tiles, placed by rocks.ts. Heights are scaleY. Noise scales are per tile.
export const BASALT = {
  belt: 3, // a '#' this close to a high tile is cliff
  minHeight: 0.62,
  heightSpread: 0.62,
  heightJitter: 0.16,
  heightScale: 0.45,
  setback: 0.39, // a rock beside a ramp moves this far off it
  shoulderHeight: 0.73, // ...and is no taller than this
  mossScale: 0.3,
  mossThreshold: 0.6,
  bigNoiseX: 3.1,
  bigNoiseY: 2.7,
  bigThreshold: 0.52,
  bigClear: 2, // no ramp this close to a big rock
  bigJitter: 0.15,
  lowOpen: 2, // open sides a low stump needs
  lowClear: 1, // no ramp this close to a low stump
  lowMin: 0.9,
  lowSpread: 0.2,
  quarters: 4, // a big rock turns in steps of a quarter turn
  spin: 5, // radians a rock can turn
}
// Small dressing on free ground, placed by rocks.ts. Each piece stays inside its tile.
export const DRESSING = {
  pitClear: 9, // no dressing this close to the Pit's center, in tiles
  inset: 0.2,
  span: 0.6, // where a piece's center can fall in its tile
  minScale: 0.8,
  scaleSpread: 0.4,
  spin: 5, // radians a piece can turn
  patch: 0.25, // noise scale of grass patches
  grassPlot: 0.77, // noise above this puts grass on a plot tile
  grassLane: 0.8, // ...and on a lane tile
  laneGrass: 0.1, // share of lane tiles in a patch that take grass
  tufts: 3, // a grass tile holds 1 to this many tufts
  flowerPatch: 0.7,
  flowerScale: 0.9,
  flowers: 0.2, // share of plot tiles in a flower patch that take flowers
  pebblesPlot: 0.01,
  pebblesLane: 0.02,
}
// The per-tile hash behind rocks.ts scatter(). Changing it moves every rock.
export const SCATTER = { x: 17, y: 161, scale: 418.39 }

// Night light and the painted ground. Colors are hex; distances are tiles unless marked px.
export const NIGHT = {
  clear: '#070d1c', // board background
  fog: '#050a1dbc', // fill over unseen tiles
  lantern: '#ff9d3c', // warm pools at ramp beacons, ramp minimap tiles
  crystal: '#5cc8ff', // pools by crystal seams
  moon: {
    color: '#cfdcff',
    intensity: 2.3,
    dir: [-7, 9, -3], // from the map center toward the moon
    distance: 12, // multiplies dir, whose units are tiles
    shadowSize: 4096, // shadow map pixels per side, capped by the GPU
    bias: -0.002,
    normalBias: 0.06,
  },
  // The ground's light is drawn into a picture from this many tiles up, once no model has landed for waitMs.
  bake: { height: 50, waitMs: 250 },
  hemi: { sky: '#93a9dc', ground: '#2a2b4a', intensity: 1.3 },
  unit: { sun: '#ffe7c0', sunIntensity: 3, sky: '#a9c0ff', ground: '#4d4a78', skyIntensity: 1.7 },
  pool: {
    crystalRadius: 2.2, // tiles
    crystalAlpha: 0.16,
    lanternRadius: 5.5, // tiles
    lanternAlpha: 0.62,
    falloff: [
      [0, 1],
      [0.35, 0.5],
      [0.7, 0.14],
      [1, 0],
    ], // [position, strength] of a pool's light
  },
  noise: { size: 256, hashX: 127.1, hashY: 311.7, hashScale: 43758.5453 },
  paint: {
    floorPx: 24, // floor canvas pixels per tile
    pxPerTile: 8, // painter resolution, scaled up to the floor
    anisotropy: 8,
    broad: 0.35, // noise frequency per tile
    mid: 1.7,
    fine: 7,
    wear: 0.22,
    seedMid: [40, 0], // noise offsets, so the layers differ
    seedFine: [0, 9],
    seedWarp: [0, 80],
    seedWear: [7, 3],
    weights: [0.62, 0.28, 0.1], // broad, mid, fine share of the tone
    shade: [0.93, 0.14], // base brightness and fine-noise range
    split: 0.5, // tone where the two palette colors swap
    width: 0.3,
    warp: 0.35, // tiles of edge wobble
    wornSpan: 3,
    wornMid: 0.9,
    rockWear: 2,
    dirtMax: 0.75,
    dirtGain: 1.4,
    cliffMax: 0.85,
    cliffGain: 1.25,
    highCliff: 0.7,
    lipBand: [0.12, 0.3], // rock closeness where the pale lip shows
    lipMix: 0.35,
    seamEdge: 0.1,
    seamMax: 0.85,
    seamGain: 0.95,
    pitRadius: 7.6, // tiles
    pitEdge: 0.9, // tiles of soft edge
    pitJitter: 0.9, // tiles of wobble on the rim
    pitHigh: 0.55, // tone limits picking the Pit's light and dark color
    pitLow: 0.4,
  },
  ground: {
    grass: ['#5c8a5c', '#719c62', '#4a7756'], // high ground, dark to light
    lane: ['#44606a', '#527274', '#384f60'],
    dirt: '#77726f', // worn lane dirt
    lip: '#a9cf8a',
    seam: '#2e6fa0',
    goldSeam: '#8a4a10',
    cliff: '#2b3350',
    pit: ['#4a2338', '#5e2a3e', '#38182c'],
  },
}

// Seconds, radians and tile distances for the Gnome's backward fall.
export const GNOME_FALL = {
  impact: 0.53,
  duration: 0.82,
  angle: Math.PI / 2,
  acceleration: 1.65,
  rebound: 0.19,
  lift: 0.09,
  back: 0.34,
  slide: 0.48,
  nod: 0.26,
  turn: 0.38,
  spread: 0.95,
  flail: 0.72,
  splay: 0.25,
  elbow: 0.96,
  halfWidth: 0.24,
  halfLength: 0.55,
}

// Seconds, local rig angles and unscaled distances. The torso leads the fall.
export const FIEND_FALL = {
  rise: 0.38,
  hold: 0.78,
  impact: 1.38,
  duration: 1.73,
  pitch: Math.PI / 2,
  acceleration: 2.15,
  rebound: 0.09,
  lift: 0.11,
  belly: 0.32,
  slide: 0.35,
  arch: 0.31,
  hunch: 0.2,
  cry: 1.04,
  mouth: { color: 0x280b14, width: 0.123, depth: 0.043, height: 0.063, forward: -0.367, down: -0.079, segments: 8 },
  tremor: 0.04,
  rate: 38,
  cheek: -1.32,
  tuck: 0.26,
  neckLift: 0.21,
  reach: 1.31,
  open: 0.59,
  elbow: 0.44,
  thigh: 0.43,
  shin: -1.17,
  ankle: 1.35,
  spread: 0.15,
  tail: 1.12,
}

export const FINALE = {
  span: 9.5,
  cameraUp: 9,
  cameraBack: 17,
  center: 1.95,
  partyCenter: 0.83,
  pyramid: [[], [1], [2], [3], [3, 1], [3, 2], [3, 2, 1], [4, 2, 1]],
  tierHeight: 1.08,
  tierSpacing: 1.25,
  tierCenter: 0.66,
  seated: -0.93,
  straddle: 0.68,
  towerScale: 1.55,
  twoRowScale: 1.8,
  pixels: 800,
  fiendYaw: -0.35,
  proneYaw: 1.38,
  proneX: -2.13,
  proneZ: 1.45,
  proneScale: 1.43,
  rankZ: -1.35,
  spacing: 1.19,
  fallenZ: 3.12,
  gnomeScale: 1.5,
  soloScale: 1.95,
  crowded: 5,
  twoRows: 2,
  staggerPeriod: 2,
  second: 0.001,
  stagger: 0.46,
  arc: 0.08,
  frequency: 2.15,
  breath: 0.06,
  flex: 0.18,
  swagger: 0.16,
  chin: 0.28,
  fist: 2.45,
  brace: 0.56,
  bend: 0.82,
  claws: 0.96,
  shadow: 0.46,
  shadowDepth: 0.63,
  segments: 48,
  half: 0.5,
}

// Building work, in tiles and fractions of the action duration.
export const WORK = {
  markerWidth: 0.88,
  markerHeight: 0.8,
  half: 0.5,
  circle: Math.PI * 2,
  radius: 0.46,
  beam: 0.1,
  overhang: 0.22,
  rail: 0.24,
  plank: '#efa852',
  post: '#a65b30',
  minHeight: 1.15,
  startHeight: 0.44,
  retract: 0.12,
  deckDepth: 0.26,
  sparkCount: 6,
  strikes: 3,
  spread: 0.56,
  arc: 0.46,
  sparkSize: 0.13,
  stages: 3,
  crush: 0.48,
  shake: 0.04,
  frequency: 39,
  lean: 0.09,
  chips: 15,
  chipSize: 0.24,
  dustSize: 0.65,
  reach: 0.36,
  lift: 0.78,
  rubble: ['#aa7854', '#e0ba8a', '#726359'],
  dust: '#baab98',
  signSize: 32,
  signPop: 15,
  popSpeed: 6,
  signRise: 30,
  signOffset: 9,
  outline: 5,
}

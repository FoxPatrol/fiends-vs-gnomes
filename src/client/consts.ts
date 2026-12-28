// Sound pack: one gain for all cues, since the pack is balanced within itself
export const PACK_GAIN = 0.8
// Tiles from the camera within which a sound is heard
export const HEARING_RANGE = 21
// Minimum seconds between plays of the same cue
export const CLAW_GAP = 0.28
export const BREAK_GAP = 0.2
export const SHOT_GAP = 0.19
export const STUN_GAP = 0.3
export const ERROR_GAP = 0.3
export const UPGRADE_GAP = 0.32
// A Sellsword shot starts within this many tiles of its shooter
export const SELLSWORD_SHOT_RANGE = 1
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
export const FIEND_SCALE = 0.9
// Tiles one loop of his one-second Walk clip covers. His speed divided by this keeps his feet planted.
export const FIEND_STRIDE = 2.4
// Tiles his health bar sits above him on screen, clear of his helm when he faces away.
export const FIEND_BAR_LIFT = 1.9
// How fast bodies turn, per second. At 8 a turn is about 90% done after 0.3 s.
export const TURN_RATE = 8
// A size 4 shaft is drawn at true size, so its bucket lifts this many times the authored distance.
export const SHAFT_LIFT = 2.5
// The tower's crystal after a shot: seconds, and tiles from rest at each.
export const RECOIL_TIMES = [0, 0.083, 0.167, 0.292, 0.417]
export const RECOIL_LIFTS = [0, 0.08, -0.05, 0.015, 0]
// Head start seconds left at which the top bar clock turns orange
export const URGENT_SECONDS = 10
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

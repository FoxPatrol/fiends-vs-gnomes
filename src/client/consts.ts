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
// Levels before a worn item changes its look.
export const LEVELS_PER_FORM = 6
// Levels that share one model file. Kinds not listed have one file.
export const LEVELS_PER_MODEL: Record<string, number> = { Wall: LEVELS_PER_FORM, Tower: LEVELS_PER_FORM, Mint: LEVELS_PER_FORM, Shaft: LEVELS_PER_FORM, Sellsword: LEVELS_PER_FORM, Market: 1, Cart: 1 }
// The Fiend's gear files, one per body part group.
export const FIEND_GEAR = ['claws', 'boots', 'heart', 'armour', 'cloak', 'salve', 'ring']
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

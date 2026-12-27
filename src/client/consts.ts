// Sound pack: one gain for all cues, since the pack is balanced within itself
export const PACK_GAIN = 0.8
// Tiles from the camera within which a sound is heard
export const HEARING_RANGE = 21
// Minimum seconds between plays of the same cue
export const ALARM_GAP = 8
export const CLAW_GAP = 0.28
export const BREAK_GAP = 0.2
export const SHOT_GAP = 0.19
export const STUN_GAP = 0.3
export const ERROR_GAP = 0.3
export const UPGRADE_GAP = 0.32
// A Sellsword shot starts within this many tiles of its shooter
export const SELLSWORD_SHOT_RANGE = 1
// Models that still have their old file name until the art in art/rebrand.md is done.
export const MODEL_FILES: Record<string, string> = { gnome: 'warden', spirit: 'shade', mole: 'mote', mint: 'hearth', burrow: 'depot', 'pit-pillar': 'den-pillar' }
// A Hound's look is an index into this list. Each body has a <name>-claws file with his worn items.
export const HOUND_MODELS = ['hellhound', 'mastiff', 'two-heads']
// Levels before a worn item changes its look.
export const LEVELS_PER_FORM = 6

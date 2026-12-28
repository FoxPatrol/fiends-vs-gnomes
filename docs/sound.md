---
title: Sound
summary: "How sound cues and music are loaded, triggered and mixed"
covers:
  - src/client/sound.ts
  - src/client/struck.ts
  - src/client/sounds/*
  - audio-source/*
---

# Sound

> How sound cues and music are loaded, triggered and mixed

## Purpose

`src/client/sound.ts` plays every cue by comparing the last two snapshots, so a sound never reveals more than the player may see.

## Invariants and contracts

- `thornhold-volume` and `thornhold-music` in `localStorage` hold the volumes. Renaming them drops saved settings.

## Gotchas

- **Trap:** `tools/roles.ts` asserts the exact number of sound files, see [testing.md](testing.md).

## How it works

- Cues are the `gains` keys: build, bolt, spirit, magic, gold, cart, and the pack cues hunt_start, win, lose, claw_hit, claw_flesh, building_break, tower_shot, upgrade_done, stun and error, and recall_dig and recall_rise. Files are loaded by `import.meta.glob` from `src/client/sounds/`, as mp3 or wav. A file's cue is its name without extension and without a trailing `_NN`, so `claw_hit_03.wav` is a variant of `claw_hit`. `activate()` loads every variant and `play()` picks one at random. `audio-source/sfx/build.py` still makes an `alarm` sound (the removed attack warning) and an older `claw_hit`: don't copy them in. `glade.mp3` is the looping music bed, not a cue.
- The other pack WAVs are generated from `audio-source/sfx/build.py`. Change the script, not the WAV files.
- `claw_hit` (buildings and carts) and `claw_flesh` (Gnomes, Moles and Sellswords) come from `audio-source/sfx/fiend_claw.py`: a fist and claws on a wooden door or in a body, with the same beast grunt behind, all from CC0 recordings. The script calls them `claw_i_grunt` and `flesh_c_wet`, because the names seed the variation: rename the files when you copy them, not the sounds.
- A `Shot` names no target, so `struckFlesh()` in `src/client/struck.ts` takes the unit nearest to where the blow lands, in the last two snapshots, since a killed Gnome is only in the older one.
- `recall_dig` and `recall_rise` come from `audio-source/sfx/fiend_recall.py`. The three swipes of the dig land on `DIG.contacts` in `src/client/consts.ts`. In the rise, the burst comes just before `DIG.surface` and the landing on `DIG.settle`. Change sound and animation together. Rendering it again needs the raw ElevenLabs takes, which exist only on the user's computer in `~/.sfx-skill/elevenlabs`.
- `AudioContext` is created only inside `activate()`. It runs on a user gesture: Start match, Create or Join, Reconnect, or the first pointerdown when resuming. Until then no sound plays.
- The graph is: cue gain, master gain (effects volume), a `DynamicsCompressor`, then the output. Music has its own gain and is muted when `document.hidden` becomes true.
- `play(name, delay, pitch)` returns early when muted, when the tab is hidden, or when the same cue played less than `delay` seconds ago. Each play gets a small random pitch change.
- Volume is stored in `localStorage` as `thornhold-volume` (default 55) and music as `thornhold-music` (default 18). The sliders live in `soundSlider()`. Moving the effects slider previews a gold cue on release.
- `listen(s, last, cam)` runs once per snapshot. It compares the two snapshots. It plays win or lose at the end of the match (same winner rule as `result()` in `dialogs.ts`), hunt_start when the hunt begins, and a spirit cue on role changes. Building hits within `HEARING_RANGE` of the camera play claw_hit. A hit building that vanishes plays building_break; demolition makes no hit, so it stays silent. There is no warning cue or text when the player is attacked. Shots in range play claw_flesh or claw_hit (a hunter's blow), bolt (spells or Sellsword shots) or tower_shot. A new stun plays stun when near or own, a higher `refused` plays error, and a cart cue marks boarding. A build cue marks a new own building and upgrade_done a rising level. A hunter near the camera, or your own, that starts to cast Recall plays recall_dig. If the cast ends without a fresh `arrival`, it was interrupted and the sound fades out within `DIG_FADE`. A fresh Recall `arrival` in hearing range, or your own, plays recall_rise. Recall is left out of the magic cue. Gold and magic cues otherwise stay as before. A snapshot whose `t` is lower than the last one is ignored, which covers a new match. Gaps and gains for these cues are in `src/client/consts.ts`.


To make a new sound, follow `.claude/skills/game-sfx/SKILL.md`: taste, sources, licenses and wiring.

To add a cue: a file in `src/client/sounds/` named `cue.mp3` or `cue_NN.wav` (the variants share the cue), a name and gain in `gains`, and a `play()` call in `listen()` or the code that owns the event.

## Key files

| Path / symbol | Role |
|---|---|
| `src/client/sound.ts::activate`, `play`, `listen` | Audio context, cue playback and snapshot-driven cues |

## Decisions

- 2026-12-28: Sounds come from CC0 field recordings, Surge XT, ElevenLabs and synthesis, chosen by the user. ElevenLabs output is only ever one layer of a sound, and its raw files stay outside the repository, because its terms forbid offering output as isolated files and this repository is public. Rejected: shipping generated files as they are. Its free-tier terms apply, so the game must stay non-commercial and credit ElevenLabs: the credit is `TEXT.help.credits` in the help window. Keep it while any ElevenLabs layer ships.

## Related

- [Client UI](client-ui.md): where the sliders live
- [Rendering](rendering.md): the visual side of the same events

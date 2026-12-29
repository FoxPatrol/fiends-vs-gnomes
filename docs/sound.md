---
title: Sound
summary: "How sound cues and music are loaded, triggered and mixed"
covers:
  - src/client/sound.ts
  - src/client/deal.ts
  - src/client/struck.ts
  - src/client/shot-cue.ts
  - src/client/sounds/*
  - audio-source/*
---

# Sound

> How sound cues and music are loaded, triggered and mixed

## Purpose

`src/client/sound.ts` plays cues by comparing the last two snapshots, so a sound never reveals more than the player may see. Only ui_open and ui_select answer the player's own press.

## Invariants and contracts

- `thornhold-volume` and `thornhold-music` in `localStorage` hold the volumes. Renaming them drops saved settings.

## Gotchas

- **Trap:** `tools/roles.ts` asserts the exact number of sound files, see [testing.md](testing.md).
- **Limitation:** the setup screen is silent until the first Start, Create, Join or Reconnect, because no `AudioContext` exists before it. A new cart keeps its cart cue.

## How it works

- Cues are the `gains` keys: build, bolt, spirit, magic, gold, cart, and the pack cues hunt_start, win, lose, claw_hit, claw_flesh, building_break, tower_wind, tower_lightning, tower_ice, upgrade_done, stun and error, recall_dig and recall_rise, and the interface cues ui_open, ui_select, buy and sell. Files are loaded by `import.meta.glob` from `src/client/sounds/`, as mp3 or wav. A file's cue is its name without extension and without a trailing `_NN`, so `claw_hit_03.wav` is a variant of `claw_hit`. `activate()` loads every variant and `play()` picks one at random. `audio-source/sfx/build.py` still makes an `alarm` sound (the removed attack warning), an older `claw_hit` and the unused `tower_shot`: don't copy them in. `glade.mp3` is the looping music bed, not a cue.
- The other pack WAVs are generated from `audio-source/sfx/build.py`. Change the script, not the WAV files.
- `claw_hit` (buildings and carts) and `claw_flesh` (Gnomes, Moles and Sellswords) come from `audio-source/sfx/fiend_claw.py`: a fist and claws on a wooden door or in a body, with the same beast grunt behind, all from CC0 recordings. The script calls them `claw_i_grunt` and `flesh_c_wet`, because the names seed the variation: rename the files when you copy them, not the sounds.
- A `Shot` names no target, so `struckFlesh()` in `src/client/struck.ts` takes the unit nearest to where the blow lands, in the last two snapshots, since a killed Gnome is only in the older one.
- `recall_dig` and `recall_rise` come from `audio-source/sfx/fiend_recall.py`. The three swipes of the dig land on `DIG.contacts` in `src/client/consts.ts`. In the rise, the burst comes just before `DIG.surface` and the landing on `DIG.settle`. Change sound and animation together. Rendering it again needs the raw ElevenLabs takes, which exist only on the user's computer in `~/.sfx-skill/elevenlabs`.
- The interface cues come from `audio-source/sfx/interface.py`, all CC0 recordings and synthesis. The script calls them `ui_open_a`, `ui_select_a`, `buy_a` and `sell_i`, because the names seed the variation: rename the files when you copy them.
- ui_select is one cue for every key and button of every role, and ui_open marks the tray opening. A press that opens the tray plays only ui_open. Both are played in `src/client/actions.ts`, by `select` and `hud`.
- buy and sell play when a snapshot shows that the server accepted the deal (`src/client/deal.ts::deal`): items, crystal at the Pit, the player's own market trades, trained Moles, Sellswords and Apprentices, and a demolished building, which rings when it is gone and paid. They replace the gold cue for that snapshot. gold still marks pickups, gifts and a friend's market trade.
- `tower_wind`, `tower_lightning` and `tower_ice` come from `audio-source/sfx/tower_shots.py`: CC0 recordings and one Surge XT bell that all three share. The script calls them `wind_b`, `lightning_e` and `ice_b`, because the names seed the variation: rename the files when you copy them. **Trap:** the WAVs in `src/client/sounds/` are the ones the user approved, and a new render is not identical. The Surge performances they were made from were lost, and those in `audio-source/sfx/surge_takes` were recorded again, so the crystal in each sound differs. Don't replace the WAVs with a new render unless the user hears it first.
- `shotCue()` in `src/client/shot-cue.ts` picks the cue of a defender's shot from the snapshot alone. `firingTower` matches the shooter for both audio and 3D effects. A visible Tower at the shot's start gives the cue of its model (`LEVELS_PER_MODEL`), and a Sellsword near it gives bolt. A shot can arrive without its shooter, or with only a ghost of it (a building the player remembers). With no Sellsword near its start it plays `tower_wind`, so the sound tells nothing about a hidden tower. `tower_ice` has its own shorter gap, `ICE_SHOT_GAP`, because a level 13 Tower fires about as often as `SHOT_GAP` allows.
- `AudioContext` is created only inside `activate()`. It runs on a user gesture: Play, New room or Join, Back to CODE, or the first pointerdown when resuming. Until then no sound plays.
- The graph is: cue gain, master gain (effects volume), a `DynamicsCompressor`, then the output. Music has its own gain and is muted when `document.hidden` becomes true.
- `play(name, delay, pitch, wait)` starts the cue `wait` seconds later and returns early when muted, when the tab is hidden, or when the same cue played less than `delay` seconds ago. Each play gets a small random pitch change.
- Volume is stored in `localStorage` as `thornhold-volume` (default 55) and music as `thornhold-music` (default 18). The sliders live in `soundSlider()`. Moving the effects slider previews a gold cue on release.
- `listen(s, last, cam)` runs once per snapshot. It compares the two snapshots. It plays win or lose at the end of the match (same winner rule as `result()` in `dialogs.ts`), hunt_start when the hunt begins, and a spirit cue on role changes. Building hits within `HEARING_RANGE` of the camera play claw_hit. A hit building that vanishes plays building_break; demolition makes no hit, so it stays silent. There is no warning cue or text when the player is attacked. The Fiend's blows sound `FIEND_HIT_DELAY` late, on the contact of his swing animation; a Hound's sound at once. A building hit carries no attacker, so it counts as the Fiend's when his shot has the same time and point. If a Hound's building hit arrives in the same snapshot, the shared cue sounds at once. Shots in range play claw_flesh or claw_hit (a hunter's blow), bolt (spells or Sellsword shots) or the tower's cue. A new stun plays stun when near or own, a higher `refused` plays error, and a cart cue marks boarding. A build cue marks a new own building or Barrier and upgrade_done a rising level. A hunter near the camera, or your own, that starts to cast Recall plays recall_dig. If the cast ends without a fresh `arrival`, it was interrupted and the sound fades out within `DIG_FADE`. A fresh Recall `arrival` in hearing range, or your own, plays recall_rise. Recall is left out of the magic cue. A snapshot whose `t` is lower than the last one is ignored, which covers a new match. Gaps and gains for these cues are in `src/client/consts.ts`.


To make a new sound, follow `.claude/skills/game-sfx/SKILL.md`: taste, sources, licenses and wiring.

To add a cue: a file in `src/client/sounds/` named `cue.mp3` or `cue_NN.wav` (the variants share the cue), a name and gain in `gains`, and a `play()` call in `listen()` or the code that owns the event.

## Key files

| Path / symbol | Role |
|---|---|
| `src/client/shot-cue.ts::shotCue` | Which cue a Tower or Sellsword shot plays |
| `src/client/deal.ts::deal` | Whether the player bought or sold between two snapshots |
| `src/client/sound.ts::activate`, `play`, `listen` | Audio context, cue playback and snapshot-driven cues |

## Decisions

- 2026-12-28: Each tower model has its own shot sound: a gust, a high ragged zap and a glassy icicle. Chosen by the user. Rejected for lightning: a steady low buzz on one note, which sounded like electronic music.
- 2026-12-28: Sounds come from CC0 field recordings, Surge XT, ElevenLabs and synthesis, chosen by the user. ElevenLabs output is only ever one layer of a sound, and its raw files stay outside the repository, because its terms forbid offering output as isolated files and this repository is public. Rejected: shipping generated files as they are. Its free-tier terms apply, so the game must stay non-commercial and credit ElevenLabs: the credit is `TEXT.help.credits` in the help window. Keep it while any ElevenLabs layer ships.
- 2026-12-28: Selling is a two-beat ka-ching of about 0.3 s, as short as buying. Chosen by the user. Rejected: rising coins, and longer bells with a hiss at the end.

## Related

- [Client UI](client-ui.md): where the sliders live
- [Rendering](rendering.md): the visual side of the same events

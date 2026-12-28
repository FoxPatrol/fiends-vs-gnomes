---
title: Rendering
summary: "How the 3D board draws snapshots: models, animation, terrain, fog, effects and placement previews"
covers:
  - src/client/board.ts
  - src/client/models.ts
  - src/client/fiend.ts
  - src/client/gear.ts
  - src/client/turn.ts
  - src/client/terrain.ts
---

# Rendering

> How the 3D board draws snapshots: models, animation, terrain, fog, effects and placement previews

## Purpose

The browser draws each match from the latest snapshot the server sends. `Board` in `board.ts` owns the Three.js scene and a 2D overlay canvas on top of it. `models.ts` loads the Blender GLB models and animates them for every unit and building except the Fiend. `fiend.ts` handles the Fiend on its own. `terrain.ts` builds the height field, the ramp geometry and the placement grid. The client only draws. It never decides results, and it never draws units the server did not send. See [simulation.md](simulation.md) for how snapshots are made.

## How it works

### Lifecycle

1. `receiveGame` in `main.ts` creates a `Board` when a world message arrives for a map name it does not hold. For the same map, the old `Board` is reused, and `receiveGame` resets its positions, jumps and state.
2. The constructor builds `Terrain`, checks for WebGL2 and falls back to 2D when it is missing (`renderer` stays undefined). It starts the Fiend load and the GLB preloads, paints the floor and minimap canvases (16 floor pixels per tile), creates the static scenery batches, sets the plane's vertex heights, and draws once.
3. For each snapshot, `main.ts` calls `board.impacts(s)` and then sets `board.state = s`. There is no snapshot buffer. `impacts` queues floating numbers and clears its queues when `s.t` goes backwards or there is no previous state.
4. Each animation frame, `draw(now)` schedules the next frame first and returns early while `state` is undefined. It eases unit positions, moves the camera, draws the 3D scene, then draws the 2D overlay.
5. `dispose()` runs only when the next world has a different name. It cancels the frame loop and sets `disposed`, so a GLB that finishes loading late releases itself. It then disposes meshes, models, textures and the renderer. Going back to the menu does not call it, so the frame loop keeps drawing the last snapshot until another world message arrives.

### Frame order in `draw`

1. Positions: each unit eases toward `motion` (if set) or its tile centre, at rate `1 - exp(-delta * 15 * speed)`. The position snaps when the gap is over 3 tiles or when `speed` is 0. Carts jump on a 0.45 s arc instead.
2. Camera: an orthographic camera at a fixed tilt. Follow mode (`Board.follow`, a player's id) tracks your own unit or its cart, or another player's unit while the snapshot holds it. Arrow keys pan, and `cam` is clamped to the map.
3. 3D units: the Fiend goes to `Fiend.update` when its model has loaded. Other units go to `Models.update`. If that returns false, because the asset is missing, the primitive from `parts()` goes into the shared `Batch`.
4. `Models.finish` removes actors that were not drawn this frame and rebuilds the loot models.
5. `renderer.render`, then the overlay canvas: clear, floor (2D fallback only), fog, rings, previews, placement grid, unit bars and labels, shots, impact rings, floating text, minimap.

### Models, loading and fallbacks

- `Models.load(name, ready?)` fetches `./models/<name>.glb` (or the old file name that `consts.ts::MODEL_FILES` gives; only `pit-pillar` still has one) through `import.meta.glob` and stores the result in `assets`. It has no cache check, so a second call for the same name fetches again. Current callers do not repeat a name, so this is latent.
- `models.ts::modelName` picks the file from kind and level. Kinds in `consts.ts::LEVELS_PER_MODEL` have one file per run of levels: `wall-1` for levels 1 to 6, `wall-2` for 7 to 12, and so on. Markets and Carts have one per level. When a level-up crosses into a new file, `Models.update` swaps the actor, and keeps its facing and the level-up pulse. `UNIT_MODELS` derives the load list from the level counts in `balance.ts`.
- Within a file, `models.ts::badges` shows the one `Rank1` to `Rank6` node for the level. The Mole has one body, and its `Helmet1` to `Helmet8` nodes come from `mole-helmets.glb`.
- A Hound is drawn with one of three models, `consts.ts::HOUND_MODELS[a.look]`. Each loads together with its own `<name>-claws.glb`.
- `gear.ts::wear` hangs worn parts on their bones once, on the shared asset, with `attach`, because the bones are turned in the file and a plain `add` would turn the parts too. `gear.ts::equip` then shows the parts that match the items each frame, for Hounds and the Fiend: the best Claw on the right hand and the second on the left, the best Pauldron on the left shoulder and the second on the right, and the best one of everything else. The Pauldron and Helmet items show the `Heart` and `Salve` nodes: the model files keep the old item names, because `Helmet` nodes are the Mole's. A form lasts `LEVELS_PER_FORM` levels. An armour or cloak hides the Fiend's `Spikes` node, and a cloak hides his `Tail`, because they would stick out through it.
- The Fiend's gear is worn before `Fiend` copies the see-through materials, so stealth fades every piece. When the snapshot has no items for him, he keeps what he last wore, so newer items never leak.
- A failed load logs `Using fallback <name>` and does nothing else. `ready` runs only on success. Units keep their primitive shape, and scenery keeps its batch.
- `Models.update` clones the asset for each unit with `clone` from SkeletonUtils and gives it its own `AnimationMixer`. The asset name is `a.kind.toLowerCase()`, or the model of his `look` for a Hound. It returns false when no asset is loaded.
- Static scenery (boulders, pines, seams, ramp beacons, pit pillars) is placed once by `Models.place`. Each mesh in the GLB becomes one `InstancedMesh`. The fallback batch is removed when the load succeeds.
- `Models.paint` swaps in cached tinted clones. It matches material names `Team`, `Passenger` and `Tier`. `Models.fade` swaps in cached transparent clones for stealth.
- The Fiend has its own loader, `loadFiend`, which uses `new URL` and a separate `GLTFLoader`. Its constructor needs `Idle`, `Walk` and `Hit` clips and throws without them. Failure logs `Using fallback Fiend`, and the primitive is drawn. The Fiend never calls `paint`, so it gets no team or tier tint.

### Animation state from snapshot fields

| Feedback | Snapshot field | Where it is drawn |
|---|---|---|
| Facing | `Entity.facing`, else last move direction, else shot direction | `Models.update` and `Fiend.update`. `turn.ts::turn` eases the body there the short way round, at `TURN_RATE` in game time. A unit just come into view snaps. Idle finishes the last turn and keeps it. |
| Walking | Position change over 0.006 tiles with `Snapshot.speed > 0`. Movement holds for 0.14 s. The Spirit uses `Glide` and returns to `Idle` when stopped. The Fiend's clip rate is `Entity.moveSpeed / FIEND_STRIDE` | `Models.update`, `Fiend.update` |
| Attacking | `Snapshot.shots` (`fiend` flag for the Fiend, unit centre as origin for others) | `Hit` or `Fire` clip. The Fiend uses `HitRight` with one Claw and switches hands otherwise. A Tower has no clip: code moves its crystal (`RECOIL`), 2.1x faster at level 13. |
| Repairing | `Entity.repairing` | `Build` clip |
| Casting | `Entity.cast` | Any clip named like cast, spell or channel. `Cast` is stretched to last exactly as long as the cast. |
| Stun | `Entity.stun` | Rotation wobble, and the Team tint flashes (Models only) |
| Stealth | `hidden` or `stealthUntil` after `s.t` | Transparent fade near 0.34 opacity |
| Construction | `ready` after `s.t` | Upper, Granary_Upper, WallBody and Frame parts squash to 0.38 height |
| Upgrade | `finish` after `s.t`; a level change | Scale pulse, for 0.42 s after a level change |
| Cart jump | `jumpAt` | Jump clip and a parabolic arc peaking at 2.5 world units |
| Shaft hoist | `ready` and `s.t` | `hoist` moves the bucket, rope and spool |

Animation timing uses `s.t`, the simulation clock. Mixers advance by `dt * speed`, so a paused game stops animating.

### Overhead bars, labels and floating text

- Each unit has a health bar and a label. Labels show countdowns, `Stunned`, `Hexed`, `Haste`, `Warded`, `Surge`, stealth names, `Removing` and `Upgrading`. The Gnome's cap and Spirit's hat use the seat color from `GNOME_COLORS` on their `Team` material. The living Gnome's label also uses that color. The health bar keeps its own color.
- Timed effects get a bar for each key in the `bars` list: stun, hidden, ward, surge, hex, haste, cast, build and ready. A bar shrinks from its start time to its end time and shows the seconds left. The start is `stealthStart` when the sim sets it. Otherwise it is a fixed guess (for example `stun - 4`), see Gotchas.
- A Mint with `incomePenalty` shows a `-N% income` line under its bar.
- `damageText` draws building damage from `Snapshot.hits`, stacked upward. It also draws `Snapshot.events` with kinds `damage`, `heal`, `buy`, `sell` and `bounty`. Both last 1.8 s. Their age uses the wall clock (`performance.now()`), so they keep moving while the game is paused.

### Spells, projectiles and previews

- A shot is a dot that moves from `a` to `b` at `shot.speed` tiles per second. Spell shots are purple and larger. Hunter shots are red.
- When a shot arrives, a ring grows at the target for 320 ms. Its size is fixed and does not use the spell's radius.
- A cast draws a pulsing ring around the caster, three orbiting dots (orange for Recall, purple for others), and a dashed line to its spot or its target. `cast.radius` (Snare, Scan) fills the area it will hit, Barrier shows its footprint, and Surge, Ward and Rally ring the target. A flying Snare keeps its area on the ground until it lands.
- `Board.preview` (target, range and radius, set from the HUD) draws a range ring around the caster, on the board and on the minimap, because Rally reaches past the screen. A spell on ground shows its area at the tile it will hit, red when out of range. A spell on a unit or building rings every valid target in range, and the one `Board.aimed` picks at the cursor in yellow; with none there, the cursor marker is red. The Blink marker also turns red on fogged ground, using `sees` and `Snapshot.sight`, the same rule `Game.command` enforces.
- The Jump preview checks `jump.range`, the terrain characters `.`, `D` and `S`, and unit overlap. It mirrors `transport.ts`.

### Terrain, ramps and fog

- `Terrain` stores one height per grid vertex, with stride `w + 1`. Tiles marked `H` are raised to `rise` (1.22). A ramp plot sets its vertex heights with `rampPoint`, from the top to zero over four steps. `Terrain.at` samples the heights bilinearly.
- The plane's vertex order is assumed to match `Terrain.vertices` (row-major from the top, as `PlaneGeometry` builds it). This was read from the code and not run.
- `paintRamp` paints the steps and uphill arrows into the floor canvas.
- `flatY` lowers a point's screen y by its ground height times `incline`, so screen positions depend on terrain. `point` inverts this with 14 bisection steps.
- Fog is a dark layer on the overlay canvas. Each `Sight` disk clears a radial gradient in it, using the radius from the snapshot. A sight with `height` below 1 (low ground) is clipped to the tiles that pass `seesTile` (`src/shared/model.ts`), the same rule the server uses. The clip tile list is cached by the floored observer position, and the cache is cleared past 256 entries.

### Picking and camera

- `under` tests a screen box around each unit and returns every hit, the footprint furthest toward the camera first. Which one a click selects is in [client-ui.md](client-ui.md). The box top uses `models.top(id)`, the model's height in tiles, with a minimum per kind.
- `point` returns the ground point under a screen position.
- Zoom changes multiplicatively on the wheel. `main.ts` clamps it from 10 to 65, and it starts between 21 and 34, based on window width.

### Placement preview

- `ghost` takes the footprint size from `buildings[build][tier - 1]` and places it on the cursor tile. A wall snaps to its plot gate when the cursor is within 1.1 tiles.
- `buildGrid` marks each blue cell where some footprint of the selected size is valid. `fitsBuilding` checks reach, `legalGround` and overlap with units and `Snapshot.rubble` (spots of buildings just destroyed). Reach is 8 tiles for buildings and 6 for Barrier. The simulation uses the same numbers: builds fail beyond 8 tiles, and Barrier fails beyond 6.
- The grid recomputes once per snapshot, when the key (snapshot time, player, reach, size and centre) changes, not once per frame.
- Both sides use `legalGround` from `shared/model.ts`. `fitsBuilding` skips ghosts, which is harmless: only hunters have remembered structures, and hunters do not build.

### Time, pause and restart

- `Snapshot.speed` is the game speed: 0 when paused, otherwise 1, 2, 4 or 8. At 0, positions snap, mixers stop, and everything keyed to `s.t` freezes.
- Floating text and impact rings use wall-clock time, so they keep ageing while paused.
- On a restart with the same map, `receiveGame` clears the state. `Models.finish` removes actors that were not drawn, and `Models.finish` also removes all actors when `s.t` goes backwards. `Fiend.update` resets its clips when `s.t` goes backwards.

### Where to touch for new feedback

| To show | Snapshot field | Rendering place |
|---|---|---|
| A new unit animation | `Entity` state field, or a new `Snapshot` field (filter it in `Game.view`) | `Models.update` clip choice, or `Fiend.update` for the Fiend |
| A new timed effect | `Entity` timer field | `bars` list and label in `Board.draw`; tint slot in `Models.paint` |
| A new spell cue | `Entity.cast` or `Snapshot.shots` (`spell`, `speed`) | Cast block and shot loop in `Board.draw`, and `impactFxs` |
| Combat or trade text | `Snapshot.hits` or `Snapshot.events` (`kind`) | `Board.impacts` and `Board.damageText` |
| Build or upgrade progress | `Entity.ready` or `Entity.finish` | `Models.update` squash or pulse, and the `build` and `ready` bars |
| A new placement rule | Same as the simulation's rule | `fitsBuilding` and `buildGrid` in `terrain.ts`, and the reach in `Board.draw` |
| New fog behaviour | `Snapshot.sight` | Fog section of `Board.draw` |

## Key files

| Path / symbol | Role |
|---|---|
| `src/client/board.ts::Board` | Owns the scene, overlay, state and frame loop |
| `src/client/board.ts::Board.draw` | Per-frame order: positions, camera, 3D, overlay |
| `src/client/board.ts::Board.impacts` | Queues floating numbers from each snapshot |
| `src/client/board.ts::Batch`, `parts` | Primitive fallback shapes, instanced by shape |
| `src/client/models.ts::Models` | GLB loading, per-unit clones, animation, paint, fade, scenery |
| `src/client/fiend.ts::Fiend` | Single Fiend model with its own clips and stealth fade |
| `src/client/fiend.ts::loadFiend` | Loads `fiend.glb` and the `fiend-*.glb` gear files outside `Models` |
| `src/client/terrain.ts::Terrain` | Height field used for drawing and for `flatY` |
| `src/client/terrain.ts::buildGrid`, `fitsBuilding` | Placement preview |

## Invariants and contracts

- The Board draws only what the latest snapshot holds. Hidden units, paths and labels must be filtered by `Game.view`, not here.
- The only units drawn without being visible now are ghosts: remembered structures, drawn grey.
- The sim creates one Fiend per match (id 0), so one `Fiend` object is enough.
- Missing assets must fall back, not throw. The one exception is the non-null node lookups in `Models.update` (`SpinSocket`, `Lens`, `Center`, `Inner`, `Outer`, `Bucket`, `Rope`, `Spool`). The current GLBs contain these names. A new model without them throws inside `draw`, and that frame stops drawing.
- A shot counts as this unit's attack when its origin is within 0.05 tiles of the unit centre (`Models.update`).

## Gotchas

Suspected bugs (found by reading the code, not reproduced):

- **Fiend click box is too short.** `under` uses `models.top(id)`, which returns 0 for the Fiend because `Models` never holds it. The overhead bar uses a fixed 1.42 for the Fiend instead (`board.ts`, `draw`). The clickable area and the drawn model do not match.
- **Fiend swing can replay.** `Fiend.update` resets `lastHit` to -1 on reset, so a Fiend shot still in the snapshot plays `Hit` again. `Models` avoids this by setting `lastShot` at spawn. Possibly a bug; needs a playtest.
- **Sight clip cache uses the floored position as its key** (`board.ts`, `draw`). A second observer in the same tile reuses the first observer's clip list, so the clip can be off by up to one tile.

Gaps against AGENTS.md feedback rules:

- **Interrupted casts have no cue.** The sim clears a cast when the unit is stunned (`game.ts`, `step`), and it clears a finished cast in the same block. Neither path sends a generic completion or interruption event. Spell-specific text such as `Hexed` is the only signal. The Board shows the cast bar until `cast.end` or until the cast is gone, so it cannot tell an interrupted cast from a completed one.
- **Fiend has no team tint.** Its team colour appears only in the 2D overlay.
- **Floating income numbers are missing.** plan.md describes them, and no event kind carries income.

Mismatches with plan.md:

- plan.md says a tilted perspective camera. The code uses `OrthographicCamera` (`board.ts`, field `camera`).
- plan.md says snapshots play about 100 ms behind. The code has no buffer and eases toward the latest snapshot.
- plan.md says clicks are raycast. The code inverts the projection in `point`.

Limitations and traps:

- `Models.finish` clones every drop asset and removes the old drop meshes on every frame.
- Building hits (`Snapshot.hits`) reach Gnomes even outside their sight. That is intended: only Gnomes own buildings, and no attacker position is sent. `buy` and `sell` text goes to Gnomes only, because hunters do not use the market or own buildings.
- Status bar start times come from `durations` in `src/shared/balance.ts`: stun uses `durations.Snare` (4 s), hidden uses the key in `stealthKind`, ward uses `Ward`, a Barrier wall uses `Barrier`, surge, hex and haste use their own keys. They are only used as a fallback when the sim sets no start.
- The Fiend and other GLBs use two loading paths (`Models.load` and `loadFiend`), so a cache or retry change must cover both.
- The 2D fallback has no models, no tints and no Fiend. Its ground comes from the floor canvas.
- Shown numbers and rings use wall-clock time, while unit animation uses sim time, so the two drift apart when paused.

## Decisions

- 2026-12-27: No new magic numbers in rendering code. Named constants go in `src/client/consts.ts`, which does not exist yet and is created when first needed. Existing inline numbers stay until that code changes. Chosen by the user for readability. Rejected: keeping inline numbers in rendering code.
- from plan.md, date unknown: Art is low-poly 3D, with placeholders until the game is fun. Still true: every unit and building has a GLB, and primitive fallbacks remain.
- from plan.md, date unknown: The server is authoritative, and fog is applied on the server. The client only draws. Still true.
- from plan.md, date unknown: No client-side prediction in version 1. Still true: positions ease toward the latest snapshot.
- from plan.md, date unknown: Scenery uses instancing. Still true for scenery (`Models.place`). Units are cloned, not instanced.
- from plan.md, date unknown: Players are 2 to 8, with one Fiend. Still true.
- from plan.md, date unknown: Fog is a darkness texture over the ground. Still true.
- from plan.md, date unknown: The Fiend remembers last-seen buildings. Still true: ghosts.

## Related

- [Simulation](simulation.md): how snapshots, fog and shots are produced
- [Client UI](client-ui.md): the HUD, input, and the code that sets `board.preview`, `board.build` and `board.skill`
- [Maps and art](maps-and-art.md): how the GLB models and map rows are made
- [Testing](testing.md): how to check visual changes in the normal client

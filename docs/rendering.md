---
title: Rendering
summary: "How the 3D board draws snapshots: models, animation, terrain, fog, effects and placement previews"
covers:
  - src/client/board.ts
  - src/client/paint.ts
  - src/client/shapes.ts
  - src/client/buildingFx.ts
  - src/client/scenery.ts
  - src/client/pit.ts
  - src/client/unitLight.ts
  - src/client/textures.ts
  - src/client/ground.ts
  - src/client/rocks.ts
  - src/client/fog.ts
  - src/client/landBake.ts
  - src/client/aim.ts
  - src/client/status.ts
  - src/client/circles.ts
  - src/client/shots.ts
  - src/client/towerSpells.ts
  - src/client/spellFx.ts
  - src/client/recall.ts
  - src/client/snare.ts
  - src/client/stealth.ts
  - src/client/spellArt.ts
  - src/client/clockwork.ts
  - src/client/numbers.ts
  - src/client/hitFx.ts
  - src/client/income.ts
  - src/client/minimap.ts
  - src/client/models.ts
  - src/client/fiend.ts
  - src/client/gear.ts
  - src/client/turn.ts
  - src/client/terrain.ts
---

# Rendering

> How the 3D board draws snapshots: models, animation, terrain, fog, effects and placement previews

## Purpose

The browser draws each match from the latest snapshot the server sends. `Board` in `board.ts` owns the Three.js scene, the camera and picking. What is painted on the 2D overlay canvas above it has one file per job (see [Key files](#key-files)). `models.ts` loads the Blender GLB models and animates them for every unit and building except the Fiend and Barrier. `fiend.ts` handles the Fiend on its own. `terrain.ts` builds the height field, the ramp geometry and the placement grid. The client only draws. It never decides results, and it never draws units the server did not send. See [simulation.md](simulation.md) for how snapshots are made.

## Invariants and contracts

- The Board draws only what the latest snapshot holds. Hidden units, paths and labels must be filtered by `Game.view`, not here.
- Remembered structures draw as grey ghosts. Undetected enemies using stealth spells appear only through `silhouettes` in sight. Only the board's movement and model passes use these records. Picking, labels, trails and minimap markers use `units`.
- Unit light (`unitLight.ts`) is not a child of any model. `Models`, `Fiend` and `stealth.ts` traverse and swap the materials of every child mesh, and picking raycasts them, so a light there would be faded, masked or picked. It draws only for `units` and skips ghosts. It reads `silhouettes` only to keep the glow off, so a hidden unit leaks no shadow or glow.
- The sim creates one Fiend per match (id 0), so one `Fiend` object is enough.
- Missing assets must fall back, not throw. The one exception is the non-null node lookups in `Models.update` (`SpinSocket`, `Lens`, `Bucket`, `Rope`, `Spool`). The current GLBs contain these names. A new model without them throws inside `draw`, and that frame stops drawing.
- A shot counts as this unit's attack when its origin is within 0.05 tiles of the unit centre (`Models.update`).

## Gotchas

Suspected bugs (found by reading the code, not reproduced):

- **Fiend click box is too short.** `under` uses `models.top(id)`, which returns 0 for the Fiend because `Models` never holds it. The clickable area and the drawn model do not match.
- **Fiend swing can replay.** `Fiend.update` resets `lastHit` to -1 on reset, so a Fiend shot still in the snapshot plays `Hit` again. `Models` avoids this by setting `lastShot` at spawn. Possibly a bug; needs a playtest.
- **Sight clip cache uses the floored position as its key** (`fog.ts`). A second observer in the same tile reuses the first observer's clip list, so the clip can be off by up to one tile.

Gaps against AGENTS.md feedback rules:

- **Only a stun shows an interrupted cast.** The sim sends no interruption event. `SpellFx` draws a red burst when a cast vanishes before its end while the caster is stunned. A cast lost by boarding a cart, or one that fails at its end, has no cue on the board.
- **Fiend has no team tint.** Its team colour appears only in the 2D overlay.

## How it works

### Lifecycle

1. `receiveGame` in `main.ts` creates a `Board` when a world message arrives for a map name it does not hold. For the same map, the old `Board` is reused, and `receiveGame` resets its positions, jumps and state. `board.pending` holds a promise for each model and picture the first view needs. Push any new one there, or players see it pop in after the curtain opens ([client-ui.md](client-ui.md)).
2. The constructor builds `Terrain`, checks for WebGL2 and falls back to 2D when it is missing (`renderer` stays undefined). It starts the Fiend load and the GLB preloads, paints the floor and minimap canvases (24 floor pixels per tile), creates the static scenery batches, sets the plane's vertex heights, and draws once.
3. For each snapshot, `main.ts` calls `board.impacts(s)` and then sets `board.state = s`. There is no snapshot buffer. `impacts` queues floating numbers and clears its queues when `s.t` goes backwards or there is no previous state.
4. Each animation frame, `draw(now)` schedules the next frame first and returns early while `state` is undefined. It eases unit positions, moves the camera, draws the 3D scene, then draws the 2D overlay.
5. `dispose()` runs only when the next world has a different name. It cancels the frame loop and sets `disposed`, so a GLB that finishes loading late releases itself. It then disposes meshes, models, textures, the moon's shadow map and the renderer. Going back to the menu does not call it, so the frame loop keeps drawing the last snapshot until another world message arrives.

### Frame order in `draw`

1. Positions: each unit eases toward `motion` (if set) or its tile centre, at rate `1 - exp(-delta * 15 * speed)`. The position snaps when the gap is over 3 tiles or when `speed` is 0. Carts jump on a 0.45 s arc instead.
2. Camera: an orthographic camera at a fixed tilt. Follow mode (`Board.follow`, a player's id) tracks your own unit or its cart, or another player's unit while the snapshot holds it. Arrow keys pan, and `cam` is clamped to the map.
3. Draw the terrain and scenery, then fog. Keep the terrain depth buffer so rocks can still hide parts of a unit. The 2D fallback draws the floor and fog before its unit markers.
4. 3D units: the Fiend goes to `Fiend.update` when its model has loaded. Other units go to `Models.update`. If that returns false, because the asset is missing, the primitive from `parts()` goes into the shared `Batch`.
5. `Models.finish` removes actors that were not drawn this frame and rebuilds the loot models.
6. Draw the circles of `drawCircles` over the fog, then the actors and loot on top of them. The overlay draws walk markers, the placement grid, unit bars and labels, shots, floating text, minimap. Spell effects come right before the unit bars.

### Models, loading and fallbacks

- `Models.load(name, ready?)` fetches `./models/<name>.glb` (or the old file name that `consts.ts::MODEL_FILES` gives; only `pit-pillar` still has one) through `import.meta.glob` and stores the result in `assets`. It has no cache check, so a second call for the same name fetches again. Current callers do not repeat a name, so this is latent.
- `models.ts::modelName` picks the file from kind and level. Kinds in `consts.ts::LEVELS_PER_MODEL` have one file per run of levels: `wall-1` for levels 1 to 6, `wall-2` for 7 to 12, and so on. Markets and Carts have one per level. When a level-up crosses into a new file, `Models.update` swaps the actor, and keeps its facing and the level-up pulse. `UNIT_MODELS` derives the load list from the level counts in `balance.ts`.
- `Models.finish` gives each fallen Gnome a separate skeleton because a Spirit or Hound can reuse the same seat ID. `Snapshot.bodies` controls visibility. The fall starts with the last visible facing and uses match time, so returning to the site shows the settled pose. After a win, `Board.endMatch` focuses a visible final death and lets the fall finish on the draw clock before opening the results. A hidden death supplies no camera target.
- `Fiend.die` stops the live clips and keeps the last facing and equipment. `fallFiend` raises the head, spreads the arms and tips the rig forward. It samples absolute poses so the body stays down while the match clock is stopped. The next live update resets the rig. The [results scene](client-ui.md) uses the same final pose on a separate skeleton.
- The Armadillo (`Builder`) loads `armadillo.glb` at authored scale. The saddle takes the seat color. On Shaft placement, `Models.finish` keeps the last visible model at its current position and facing while `Snapshot.digs` includes its ID. It samples `Dig` at the elapsed match time, so pausing freezes the dive. The model loses its health bar and picking immediately. Losing sight or reaching the end of the clip removes it. Death and ordinary fog removal have no dig cue.
- Within a file, `models.ts::badges` shows the one `Rank1` to `Rank6` node for the level. The Mole has one body, and its `Helmet1` to `Helmet8` nodes come from `mole-helmets.glb`.
- A Hound is drawn with one of three models, `consts.ts::HOUND_MODELS[a.look]`. Each loads together with its own `<name>-claws.glb`.
- `gear.ts::wear` hangs worn parts on their bones once, on the shared asset, with `attach`, because the bones are turned in the file and a plain `add` would turn the parts too. `gear.ts::equip` then shows the parts that match the items each frame, for Hounds and the Fiend: the best Claw on the right hand and the second on the left, the best Pauldron on the left shoulder and the second on the right, and the best one of everything else. The Pauldron and Helmet items show the `Heart` and `Salve` nodes: the model files keep the old item names, because `Helmet` nodes are the Mole's. A form lasts `LEVELS_PER_FORM` levels. Armour hides `Spikes`. The tail stays visible. The Cloak item key shows `Effigy1` on the Head bone, opposite the Ring. The Claw key shows Quills on the Grip bones.
- The Fiend's gear is worn before `Fiend` copies the see-through materials, so stealth fades every piece. When the snapshot has no items for him, he keeps what he last wore, so newer items never leak.
- A failed load logs `Using fallback <name>` and does nothing else. `ready` runs only on success. Units keep their primitive shape, and scenery keeps its batch.
- `Models.update` clones the asset for each unit with `clone` from SkeletonUtils and gives it its own `AnimationMixer`. The asset name is `a.kind.toLowerCase()`, or the model of his `look` for a Hound. It returns false when no asset is loaded.
- `NIGHT` in `consts.ts` holds the night look: lights, ground palette, fog color and light pools. The land and the units are two scenes with separate lights. The land gets a cool moon from the back left, which casts shadows. Units get a warmer light, so they stand out from the ground.
- **The ground's light is a picture.** `LandBake` (`landBake.ts`) draws the ground once from straight above, with the moon, its shadows and the Pit's light, into a texture of the floor picture's size. After that the ground shows only this texture. Looking up shadows for every ground pixel in every frame took a third of a frame in software drawing. It draws again 250 ms after the last call to `refresh()`: when a scenery model lands, the floor picture changes or the browser restores a lost graphics context. Rocks cast shadows on the ground but take none. Anything new that moves in the land scene keeps a stale shadow, as the animated Pit props do.
- `paintGround` in `ground.ts` paints the floor per pixel at 8 pixels per tile and scales it up smoothly, because the full 24 would block the page for seconds. The ramps are drawn on top at full size. Light pools come after every ramp, or a ramp would cover the light of a lantern beside it. The floor has no tile grid: the build grid appears only while placing (`drawAim`).
- Static scenery (rocks, small plants, pines, seams, ramp beacons and Pit pillars) is placed once by `Models.place`. Each mesh in the GLB becomes one `InstancedMesh`. A model with an `Idle` clip (the four Pit props) keeps its node tree instead, and `Models.animateScenery` poses it from the snapshot time. The fallback batch is removed when the load succeeds.
- `buildLand` centers the Heartwell on the Pit and aligns the stall with the shared counter position. All four models use the same centers in `den.props` as the collision grid. `DEN_ART` sets their orientation and fallback colors. `drawUnits` sends mint crosses from the well to wounded hunters in range on their own side only. Snapshot time drives the effect.
- `Models.paint` swaps in cached tinted clones. It matches material names `Team`, `Passenger` and `Tier`. `Models.fade` swaps in cached transparent clones for stealth.
- Scale the Fiend and his equipped gear together with `FIEND_SCALE`. Keep `FIEND_STRIDE`, `FIEND_MODEL_BAR_LIFT` and the distances in `DIG.fiend` proportional so his feet stay planted, his horns clear the bar and Recall hides him underground. The ram and fallback keep their own bar height (`FIEND_BAR_LIFT`). His gameplay footprint stays the same.
- The Fiend has its own loader, `loadFiend`, which uses `new URL` and a separate `GLTFLoader`. Its constructor needs `Idle`, `Walk` and `Hit` clips and throws without them. Failure logs `Using fallback Fiend`, and the primitive is drawn. The Fiend never calls `paint`, so it gets no team or tier tint.

### Animation state from snapshot fields

| Feedback | Snapshot field | Where it is drawn |
|---|---|---|
| Facing | `Entity.facing`, else last move direction, else shot direction | `Models.update` and `Fiend.update`. `turn.ts::turn` eases the body there the short way round, at `TURN_RATE` in game time. A unit just come into view snaps. Idle finishes the last turn and keeps it. |
| Walking | Position change over 0.006 tiles with `Snapshot.speed > 0`. Movement holds for 0.14 s. The Spirit uses `Glide` and returns to `Idle` when stopped. The Fiend's clip rate is `Entity.moveSpeed / FIEND_STRIDE` | `Models.update`, `Fiend.update` |
| Attacking | `Snapshot.shots` (`fiend` flag for the Fiend, unit centre as origin for others) | `Hit` or `Fire` clip. The Fiend uses `HitRight` with one Claw and switches hands otherwise. A Tower has no clip: code moves its crystal (`RECOIL`), 2.1x faster at level 13. |
| Repairing | `Entity.repairing` | `Build` clip |
| Casting | `Entity.cast` | Recall and Snare use the poses described below. Other spells use a clip named like cast, spell or channel. `Cast` is stretched to last exactly as long as the cast. |
| Stun | `Entity.stun` | Rotation wobble, and the Team tint flashes (Models only) |
| Stealth | `hidden` or `stealthUntil` after `s.t` | Allies and detected enemies fade near 0.34 opacity |
| Construction | `ready` after `s.t` | Upper, Granary_Upper, WallBody and Frame parts squash to 0.38 height |
| Upgrade | `finish` after `s.t`; a level change | A scaffold rises with sparks, then retracts. The new level pulses for 0.42 s. |
| Sale | `demolishAt` | The building tilts and sinks in stages through dust and rubble. Sale replaces any construction or upgrade bar. |
| Cart jump | `jumpAt` | Jump clip and a parabolic arc peaking at 2.5 world units |
| Shaft hoist | `ready` and `s.t` | `hoist` moves the bucket, rope and spool |

`buildingFx.ts` draws only for visible buildings. The scaffold and debris share the primitive batch so they stay out of picking. `Models.update` restores the building pose each frame before the collapse is applied. Without WebGL, the marker gets a rising frame or shrinks into rubble.

Animation timing uses `s.t`, the simulation clock. Mixers advance by `dt * speed`, so a paused game stops animating.

### Overhead bars, labels and floating text

- Each unit has a health bar and a label. A building at full health shows no health bar, so the bar appears only once it takes damage. Labels show countdowns, `Stunned`, `Hexed`, `Haste`, `Warded`, `Surge`, stealth names, `Removing` and `Upgrading`. The Gnome's cap and Spirit's hat use the seat color from `GNOME_COLORS` on their `Team` material. The living Gnome's label also uses that color. The health bar keeps its own color.
- Timed effects get a bar for each key in the `bars` list: stun, hidden, ward, surge, hex, haste, cast, build, selling and ready. A bar shrinks from its start time to its end time and shows the seconds left. The start is `stealthStart` when the sim sets it. Otherwise it is a fixed guess (for example `stun - 4`), see Gotchas.
- A Mint with `incomePenalty` shows a `-N% income` line under its bar.
- `Numbers.draw` draws building damage from `Snapshot.hits`, stacked upward. It also draws `Snapshot.events` with kinds `damage`, `heal`, `buy`, `sell`, `bounty` and `gold`. `EVENT_COLORS` in `consts.ts` colors them: gold is yellow, and damage is the default red. A hunter's hits show no gold text, because the damage number is the gold earned. Both last 1.8 s. Their age uses the wall clock (`performance.now()`), so they keep moving while the game is paused.
- A `sell` event with an `entityId` makes a gold dollar sign rise below the refund. Only the Gnome side receives it. A disappearing building alone could mean lost sight or destruction.
- Income text (`+4g`, or `+0.25c` over a digging Mole) comes from `incomeTexts`, not from an event. Each full second the simulation pays, it reads every unit's `incomeRate` from the snapshot, which is the paid amount, so it costs no network. Only the Gnomes' side sees it, because a hunter's snapshot holds old rates of remembered buildings. Moles that share a tile get one text with their sum. It does not stack, or the older number would jump every second.

### Spells, projectiles and previews

- `Recall.draw` in `src/client/recall.ts` layers three digging strokes over the idle rig. `DIG` in `consts.ts` sets contact times, separate Fiend and Hound poses, the dive, displaced soil and dust. The hole follows terrain height. The terrain hides the model as it dives. `Board` restores the pose after rendering so equipment, facing and the next animation stay aligned. The saved rotations must be Euler angles: a body facing up the screen comes back from a quaternion as `x = z = PI`, and the next frame's `rotation.z = 0` would leave it upside down under the ground. `Snare` restores the same way.
- At match time `start`, `Recall.draw` uses `DIG.entrance` for the Fiend's first two claw strokes. The hole stays where the visible Fiend first appeared. Moving away speeds up the rise without delaying orders. Only `Snapshot.units` can start the effect, and seeing him later never restarts the clock.
- For Recall, only a successful `arrival` starts the emergence at the Pit. An interrupted Recall restores the hunter and collapses the hole. The client eases between snapshots by at most one tick and freezes when paused.

- `Board.draw` draws the viewer's route as a dashed line from the hero through `Snapshot.goal` and each stop in `Snapshot.queue`, with a gold cross on every stop. A selected building with a waypoint gets the same line, ending in a flag.
- For a visible Tower, `TowerSpells.draw` plays Gale Blade (levels 1-6), Fork Bolt (7-12) or Ice Lance (13). It poses the cast on the recoiling SpinSocket, aims the flight at the shot endpoint and fades the burst during the shot's final 0.15 s. It uses snapshot time plus up to one tick of interpolation. Fork Bolt advances one short link at a time. Each bend depends on the tower, shot time and link index. Links fade over 0.13 s behind the tip. The other projectiles travel along the path. Only shots drawn in 3D skip the overlay.
- Otherwise a shot is a dot that moves from `a` to `b` at `shot.speed` tiles per second. Hunter shots are red. A Snare is a spinning bola on an arc instead. Nobody sees its area once it is thrown. A shot that lands leaves no mark; damage numbers show the hit.
- `Snare.draw` in `src/client/snare.ts` draws the bola in 3D: the Gnome swings it during the cast and throws it, it flies along `shot`, then its cords wind round the legs of each hunter it stunned. `BOLA` in `consts.ts` holds its sizes and times. Like Recall, it poses bones over the running clip, and `Board` restores them after rendering. Without WebGL, `shots.ts` and `spellFx.ts` draw a flat bola and bindings instead.
- `stealth.ts` places a burst of rising smoke and dust where the board first sees Veil, Prowl or Silent Claws start. The cloud expands in the first tenth of a second, rises above the cast point and fades out by 0.6 seconds. It stays behind when the caster moves. For silhouettes, the animated meshes sample a slightly offset copy of the scene behind them. The board copies it once per frame when needed and restores the original materials after drawing.
- `src/client/spellFx.ts::SpellFx` draws the spells on the overlay, under the unit bars: casts, arrivals, lasting effects, passives and active scans. It uses the shapes of `spellArt.ts`, the colors of `SPELL_COLOR` and the sizes and times of `FX` (`consts.ts`). Never draw a spell's picture or sign on the board: those belong to the HUD.
- All teleports skip position smoothing on the first frame. Blink, Long Blink and Rally draw rising sparks and a burst at the landing spot from `Entity.arrival`, and at the departure spot if the viewer saw the cast there.
- A hexed Fiend is drawn as a wind-up ram (`src/client/clockwork.ts::WindupRam`) in place of his model. A Barrier is built from parts by `src/client/clockwork.ts::barricade`, not from a GLB.
- Casts other than Recall and Snare draw a glowing orb beside the caster in the spell's color, and a dashed line to its spot or its target. Barrier shows its footprint. The area of a Snare or Scan (`cast.radius`) shows only to its caster, until the cast ends. An enemy's snapshot has no spot or radius for it.
- `Board.preview` (target, range and radius, set from the HUD) draws a range ring around the caster, on the board and on the minimap, because Rally reaches past the screen. A spell on ground shows its area at the tile it will hit, red when out of range. A spell on a unit or building rings every valid target in range, and the one `Board.aimed` picks at the cursor in yellow; with none there, the cursor marker is red. Jump and both Blink previews check `walkable` for static obstacles, including Pit props. The Blink marker also turns red on fogged ground, using `sees` and `Snapshot.sight`, the same rule `Game.command` enforces.
- With `Board.skill` set to `Attack`, `drawCircles` fills a red circle of `attackReach` around the hunter. The same circle shows around a Fiend or Hound the player clicked, and a fainter one with the Tower's range around a clicked Tower, on either side. `selection.ts::reachOf` gives the radius. It goes when the tray closes, and a group of several shows none. The click marker of an attack-move is red too.
- **Circles are only for aiming and for the reach of a clicked Tower, Fiend or Hound** (chosen by the user, 2026-12-29): the attack-move reach, the cart's Jump range, and the range, area and targets of the player's own spell. Other selections, hits, impacts, pickups, casts of others, scans and auras have none, so don't add any. `circles.ts` lays them on the terrain as a mesh, so units and rocks cover them. Without WebGL, `Paint` draws them flat before the units. Ward shows by its label and time bar. Spell immunity has no sign on the board. For a Spirit's aura, a turning gear over each boosted Tower and Mole shows it.
- The Jump preview checks `jump.range`, the terrain characters `.`, `D` and `S`, and unit overlap. It mirrors `transport.ts`.

### Terrain, ramps and fog

- `Terrain` stores one height per grid vertex, with stride `w + 1`. Tiles marked `H` are raised to `rise` (1.22). A ramp plot sets its vertex heights with `rampPoint`, from the top to zero over four steps. `Terrain.at` samples the heights bilinearly.
- The plane's vertex order is assumed to match `Terrain.vertices` (row-major from the top, as `PlaneGeometry` builds it). This was read from the code and not run.
- `rocks` in `rocks.ts` chooses a model for each `#` tile. Outside the three-tile belt around high ground it is the boulder. In the belt it is one of four basalts: a big one on a 2 x 2 block of `#` tiles away from ramps, a low stump on outer corners, a mossy one in patches, or the plain column. Heights follow smooth noise, so neighbors rise and fall together. Beside a ramp a column steps back and stays short, to keep the lanterns clear. Only the scenery moves. The blocked cells stay in place. Only Cinder Hollow has `#` tiles: the other two maps are walled by pines and water.
- `dressing` in the same file scatters grass, moon flowers and pebbles on free ground. They block nothing and cast no shadow. Both functions are pure and give the same answer on every load.
- The Pit's floor and runes are pictures in `src/client/textures/`, each 17 tiles square around the Pit's center. `buildLand` lays the floor over the plum ground once it loads. `PitGlow` (`pit.ts`) draws the runes in the unit scene, after fog, so they show through fog: the Pit never moves, so this leaks nothing, and the land depth still hides them behind Pit props. It has two sets of four orange point lights: `unitPower` in the unit scene, and `landPower`, which shines only in the ground's baked picture.
- `paintRamp` uses the Highland Road layout in `consts.ts::RAMP` to paint staggered flagstones, slate curbs and brass chevrons into the floor canvas. Local X runs downhill, so both chevrons point toward zero.
- `flatY` lowers a point's screen y by its ground height times `incline`, so screen positions depend on terrain. `point` inverts this with 14 bisection steps.
- Fog starts as a dark canvas. Each `Sight` disk clears a radial gradient in it, using the radius from the snapshot. A sight with `height` below 1 (low ground) is clipped to the tiles that pass `seesTile` (`src/shared/model.ts`), the same rule the server uses. The clip tile list is cached by the floored observer position, and the cache is cleared past 256 entries.
- `HitFx` in `hitFx.ts` answers each new entry of `Snapshot.hits` with a flash, stone dust and a short shake of that building. The server filters `hits` by sight for hunters and sends Gnomes every hit on their buildings, so nothing else may start it. The effect starts when the claws land, not when the snapshot arrives (see Blow timing). A building hit again restarts its effect, because fast attackers would stack dozens. Only the drawn model shakes: bars, labels and picking use the unshaken position. Reduced motion stops the shake. Times and sizes are in `HIT_FX`.
- **Blow timing.** The simulation deals a hunter's damage at the start of his swing, and the strike clip starts when that snapshot arrives. The claws land later: in all four hunter models they reach the target around frame 8 of the 16-frame `Hit` clip (`HitRight` too), which is about 0.2 s at `STRIKE_RATE`. `HUNTER_HIT_DELAY` in `consts.ts` holds that time. `struck.ts::contactDelay` divides it by the match speed, and everything that shows the blow waits for it: the claw and building_break sounds, the flash, dust and shake of `HitFx`, and the red number in `Numbers`. Use it for any new hit effect. If you change a strike clip or `STRIKE_RATE`, change `HUNTER_HIT_DELAY` too: `test/struck.test.ts` compares it with the claws' reach in each model. **Limitation:** health and a destroyed building follow the snapshot, so a building's model vanishes about 0.2 s before the last blow lands.
- **Trap: the fog texture has no color space.** The fog is a full-screen canvas sent to the graphics card each frame. Marked as sRGB, Chrome copies it through the CPU: 27 ms a frame at 1080p on a Radeon RX 6750 XT, against 0.6 ms without the mark (measured 2026-12-29). So the canvas goes in unmarked and the material skips the output color step. Keep both when you change `layer` in `fog.ts`, and use the same way for any other canvas that is sent often.
- For low observers in WebGL, `Models.place` marks the exposed surfaces of static scenery in the stencil. `Fog.draw` applies smooth distance fog there and clips the floor by elevation. This keeps the tile boundary off rocks and ramp lanterns. High-only views and the 2D fallback need just one fog layer.
- Draw snapshot units, buildings and drops after fog. A wall seen from below stays fully lit while the ramp above the first row stays dark, even through gaps in the wall. Remembered buildings get a dark grey tint across the whole model. Picking and sight still use the same snapshot.

### Picking and camera

- `under` tests a screen box around each unit and returns every hit, the footprint furthest toward the camera first. Which one a click selects is in [client-ui.md](client-ui.md). For units the box top uses `models.top(id)`, the model's height in tiles, with the minimum `MIN_PICK_RISE`. A building's box is only its footprint, so the ground behind it stays clickable. A click above the footprint takes the building only where `Models.hit` meets its drawn model. A dragged box and the slack around an aimed spell use the footprint alone.
- `point` returns the ground point under a screen position.
- Zoom changes multiplicatively on the wheel. `input.ts` clamps it from 10 to 65, and it starts between 21 and 34, based on window width.

### Placement preview

- `ghost` takes the footprint size from `tiersOf(build)` and places it on the cursor tile. A wall snaps to its plot gate when the cursor is within 1.1 tiles.
- `buildGrid` marks each blue cell where some footprint of the selected size is valid. `fitsBuilding` checks reach, `legalGround` and overlap with units and `Snapshot.rubble` (spots of buildings just destroyed). Reach is 8 tiles for buildings and 6 for Barrier. The simulation uses the same numbers: builds fail beyond 8 tiles, and Barrier fails beyond 6.
- The grid recomputes once per snapshot, when the key (snapshot time, player, reach, size and centre) changes, not once per frame.
- Both sides use `legalGround` from `shared/model.ts`. `fitsBuilding` skips ghosts, which is harmless: only hunters have remembered structures, and hunters do not build.

### Time, pause and restart

- `Snapshot.speed` is the game speed: 0 when paused, otherwise 1, 2, 4 or 8. At 0, positions snap, mixers stop, and everything keyed to `s.t` freezes.
- Floating text uses wall-clock time, so it keeps ageing while paused.
- On a restart with the same map, `receiveGame` clears the state. `Models.finish` removes actors that were not drawn, and `Models.finish` also removes all actors when `s.t` goes backwards. `Fiend.update` resets its clips when `s.t` goes backwards.

### Where to touch for new feedback

| To show | Snapshot field | Rendering place |
|---|---|---|
| A new unit animation | `Entity` state field, or a new `Snapshot` field (filter it in `Game.view`) | `Models.update` clip choice, or `Fiend.update` for the Fiend |
| A new timed effect | `Entity` timer field | `bars` list and label in `drawUnits` (`status.ts`); tint slot in `Models.paint` |
| A new spell cue | `Entity.cast` or `Snapshot.shots` (`spell`, `speed`) | `channel` and `active` in `spellFx.ts`, `SPELL_COLOR`, and `drawShots` (`shots.ts`) |
| Combat or trade text | `Snapshot.hits` or `Snapshot.events` (`kind`) | `Numbers` (`numbers.ts`) |
| Building progress | `Entity.ready`, `Entity.finish` or `Entity.demolishAt` | `Models.update`, `buildingFx` and the bars in `drawUnits` |
| A new placement rule | Same as the simulation's rule | `fitsBuilding` and `buildGrid` in `terrain.ts`, and the reach in `drawAim` (`aim.ts`) |
| New fog behaviour | `Snapshot.sight` | `Fog.draw` (`fog.ts`) |

## Key files

| Path / symbol | Role |
|---|---|
| `src/client/board.ts::Board` | Owns the scene, overlay, state and frame loop |
| `src/client/board.ts::Board.draw` | Per-frame order: positions, camera, 3D, overlay |
| `src/client/scenery.ts::buildLand` | Floor and minimap pictures, terrain mesh, static scenery |
| `src/client/unitLight.ts::UnitLight` | Soft shadow under each unit, warm light round finished buildings, and the Fiend's red head glow. Own group in the unit scene |
| `src/client/pit.ts::PitGlow` | The Pit's runes (pulsing, unit scene) and its orange lights for units and ground |
| `src/client/textures.ts::textureUrl` | URLs of the pictures in `src/client/textures/` |
| `src/client/rocks.ts::rocks`, `src/client/rocks.ts::dressing` | Which rock stands on each wall tile, and the small plants |
| `src/client/ground.ts::paintGround` | Painted night ground; `pool` adds light on it, `noise` is the shared smooth noise |
| `src/client/fog.ts::Fog.draw` | Darkness over what the player's side can't see |
| `src/client/hitFx.ts::HitFx` | Flash, dust and shake where a building is hit |
| `src/client/landBake.ts::LandBake` | Draws the lit ground once into a picture |
| `src/client/aim.ts::drawAim` | Previews: jump, aimed spell, build grid |
| `src/client/status.ts::drawUnits` | Health bars, labels, timed bars |
| `src/client/spellFx.ts::SpellFx` | Casts, arrivals, lasting spell effects, passives, scans |
| `src/client/spellArt.ts` | The 2D shapes those effects use |
| `src/client/clockwork.ts::WindupRam`, `barricade` | The hexed Fiend and the Barrier in 3D |
| `src/client/shots.ts::drawShots` | Projectiles |
| `src/client/circles.ts` | The aiming circles, on the ground under the units |
| `src/client/snare.ts` | The Snare in 3D: swing, flight and bound legs |
| `src/client/numbers.ts::Numbers` | Floating damage, healing and trade text |
| `src/client/minimap.ts::drawMinimap` | The minimap |
| `src/client/paint.ts::Paint` | Shared overlay strokes: ring and area (no WebGL), cross, text, outline, box. Also the colors and the camera tilt |
| `src/client/buildingFx.ts` | Scaffolding, collapse and their flat markers |
| `src/client/shapes.ts::Batch`, `parts` | Primitive fallback shapes, instanced by shape |
| `src/client/models.ts::Models` | GLB loading, per-unit clones, animation, paint, fade, scenery |
| `src/client/fiend.ts::Fiend` | Single Fiend model with its own clips and stealth fade |
| `src/client/fiend.ts::loadFiend` | Loads `fiend.glb` and the `fiend-*.glb` gear files outside `Models` |
| `src/client/terrain.ts::Terrain` | Height field used for drawing and for `flatY` |
| `src/client/terrain.ts::buildGrid`, `fitsBuilding` | Placement preview |

## Decisions

- 2026-12-27: No new magic numbers in rendering code. Named constants go in `src/client/consts.ts`. Existing inline numbers stay until that code changes. Chosen by the user for readability. Rejected: keeping inline numbers in rendering code.
- 2026-12-29: The drifting mist over ground never seen was removed. The user found it distracting, and the game too slow.
- Date unknown: no client-side prediction. Positions ease toward the latest snapshot. Add prediction only if real matches feel slow.

## Related

- [Simulation](simulation.md): how snapshots, fog and shots are produced
- [Client UI](client-ui.md): the HUD, input, and the code that sets `board.preview`, `board.build` and `board.skill`
- [Art](art.md): how the GLB models are made
- [Maps](maps.md): how the map rows are made
- [Testing](testing.md): how to check visual changes in the normal client

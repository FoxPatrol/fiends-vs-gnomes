---
title: Maps and art
summary: "How maps and 3D models are generated, checked and brought into the game"
covers:
  - "tools/make_maps.py"
  - "tools/build_*.py"
  - "tools/blender_mcp.py"
  - "tools/asset_pipeline.py"
  - "tools/shoot-asset.ts"
  - "tools/studio.ts"
  - "tools/preview-*.mjs"
  - "tools/drafts.mjs"
  - "tools/icon_drafts.py"
  - "tools/item-icons.ts"
  - "tools/player-logos.ts"
  - "src/client/icons/*"
  - "maps/*"
  - "src/client/models/*"
  - "art/*"
---

# Maps and art

> How maps and 3D models are generated, checked and brought into the game

## Purpose

Every map and every 3D model in Fiends vs Gnomes comes from a script, not from a hand-made file. `tools/make_maps.py` generates the three maps in `maps/` and checks them. Each model has a Blender builder, `tools/build_<name>.py`, that writes a `.blend` source and a GLB into `src/client/models/`. The server reads the maps at startup, and the browser client loads the GLBs when a match is drawn. Both halves of this pipeline are generated, so the generator is the place to change anything.

## How it works

### Maps

1. `make_maps.py::MAPS` lists each map with its size, a seed, the glyph used for the outer border, and counts for plots, gold plots and thickets.
2. `make_maps.py::build` makes a seeded random generator from the seed. It draws the border, then the Pit in the middle, then places plots. Each plot is a shape from `SHAPES`, turned and stretched by `turn` and placed by `place` so a lane stays open to everything else.
3. Thickets fill leftover space with the border glyph. Ground too narrow for the Fiend is filled in as well.
4. Each plot gets one door. `doors` lists the places where a 4-tile neck reaches a lane. The plot's inner rim is then covered in crystals. The nearest plots to the Pit become gold plots and get a seam of 12 gold crystals.
5. `make_maps.py::check` runs asserts on every site: building room, Fiend reachability, a wall stopping the Fiend, a Gnome getting past it, and the walk from the Pit. The rules these asserts enforce are in [maps.md](../maps.md).
6. The `__main__` block writes the PNG first, then runs `check`, then writes the `.txt` and `.json`. A failing check therefore leaves a new PNG next to old `.txt` and `.json` files.

Legend for `maps/*.txt` (from the module docstring): `.` ground, `T` forest, `#` rock, `~` water, `*` blue crystal, `$` gold crystal, `D` Pit floor, `S` Gnome start. The generator treats only `.`, `D` and `S` as walkable (`WALKABLE`). Each map uses its own border glyph: `#` for Cinder Hollow, `T` for Blackbriar Basin and `~` for Drowned Reach.

### JSON and how the server reads it

`maps/<slug>.json` holds `size`, `den` (the Pit: x, y, size) and `sites`. Each site has `id`, `shape`, `door`, `gold`, `outward`, `crystals`, `building_slots`, and `walk_from_den`. Sites are sorted by walk distance from the Pit before ids are assigned, so ids change when the generator changes.

`src/sim/map.ts::loadMap(index)` reads only some of these fields:

| Read from files | Used for |
|---|---|
| `.txt` rows | Map size (`w`, `h`), `S` as Gnome spawns, `*` and `$` as mines |
| `json.den` (becomes `World.pit`) | The Pit position and size |
| `json.sites[].id`, `gold`, `door`, `outward` | The `Plot` objects |

`size`, `shape`, `crystals`, `building_slots` and `walk_from_den` are not read by `loadMap`. They are for review only.

`loadMap` derives the following on its own, from the door and outward direction:

- **Heights.** Crystal tiles and plot interiors are `H`. The 3 by 4 ramp in front of each door is `R`. `R` is written after `H`, so it wins. `heightAt` in `src/shared/model.ts` turns both into 1 and everything else into 0, so a ramp counts as high ground for vision. The simulation uses it for vision (`src/sim/view.ts`) and the client uses the same grid for terrain.
- **Plot points.** `gate` is a corner tile in the door's wall, `stand` is a tile two steps inside the plot from the door, and `towers` (two 2 by 2 spots), `home` (4 by 4) and `market` (4 by 4) are found by `spot`. `spot` only accepts ground that passes `legalGround` and sits inside the room flooded from `stand`. If no spot fits, `loadMap` throws `Missing build spot`.

### Map index to file

`src/shared/balance.ts::maps` is the list of names. `loadMap(index)` turns `maps[index]` into a file name by lowercasing it and replacing spaces with hyphens. Index 0 is `Cinder Hollow`, which reads `maps/cinder-hollow.txt` and `.json`. The server calls `loadMap` for every index at startup (`src/server/main.ts`). The browser never reads the files. It receives the whole world with the seat assignment when it joins a room or a match starts (`src/server/rooms.ts`, the `{ world, seat }` messages).

### Models

1. `tools/drafts.mjs` opens headless Chromium through Playwright, renders each study with three.js and saves `art/<slug>/draft.png` and `draft.glb` (`saveDraft`).
2. `art/<slug>/BUILD.md` is the brief for one asset. Thirteen folders have one, for the models in the game that still come from a brief. The style reference is `art/imp-demon/`, which was built from a sheet drawn by `tools/imp-drafts.mjs` and has none.
3. `tools/build_<name>.py` is a Blender 4.5 script. It writes `art/<slug>/source.blend` and `src/client/models/<slug>.glb`. `tools/build_barrier.py` shows the pattern: it saves the `.blend` and exports the GLB with the settings in [art/BLENDER.md](../art/BLENDER.md).
4. `tools/blender_mcp.py` runs Blender in background mode through `run()`. It finds Blender from the `BLENDER` environment variable, or from `~/.local/opt/blender-4.5.3-linux-x64/blender` if that is not set. Its MCP server exposes only `inspect_imp_demon` and `build_imp_demon`. For other assets, [art/BLENDER.md](../art/BLENDER.md) calls `run` directly.
5. Reopen the `.blend` and the GLB to check mesh, triangle, bone and action counts. The snippet is in [art/BLENDER.md](../art/BLENDER.md).
6. `tools/preview-<name>.mjs` loads the exported GLB with GLTFLoader and saves a preview image. `preview-barrier.mjs` writes `art/barrier/preview.png` and has its paths hard-coded, so do not copy it for a new asset. For a still picture, use `tools/shoot-asset.ts`. The drawing scripts `tools/item-icons.ts` and `tools/player-logos.ts` share their browser setup in `tools/studio.ts`, which is the one to copy for a new drawing script. Animated assets also get a silent `motion.mp4` (present in `art/barrier/` and `art/lantern/`). Only assets that still match their old brief have such a script; for the rest use `shoot-asset.ts`.
7. Integration into the client is a separate change, covered in the next section.

### Models from an image draft

The [Spirit comparison](../art/spirit/animations.png) shows frames from the three motion reels. The rows show idle, glide and cast from top to bottom.

The [Spirit brief](../art/rebrand.md#5-spirit) maps the draft names to the three Spirits. Lantern Spirit keeps its original `lantern-keeper` folder. Run `tools/build_lantern_keeper.py` through the Blender bridge to rebuild the source and GLB in `art/lantern-keeper/`. Copy the approved `model.glb` to `src/client/models/spirit.glb`, then run `node tools/player-logos.ts` to refresh the portraits. The older `tools/build_spirit.py` builds the previous design.

The [Workshop Spirit](../art/workshop-spirit/motion.mp4) and [Crystal Spirit](../art/crystal-spirit/motion.mp4) live only in the asset viewer. Run `tools/build_workshop_spirit.py` or `tools/build_crystal_spirit.py` through the bridge. Both use `tools/build_spirit_parts.py` for the forked beard, materials and export. They share Lantern Spirit's clip names and timing. The Workshop rig gives the tail tip its own joint. The Crystal rig moves the core and both shards independently.

Run `node tools/shoot-asset.ts workshop-spirit` for the draft comparison and `node tools/preview-spirits.mjs workshop-spirit` for the pose sheet and silent reel. Substitute `crystal-spirit` for the other model. The second command checks the exported skin, paint, clip lengths, loop endpoints and ground clearance. Pass `--stills` to skip the ffmpeg step.

Open `/art/world.html?asset=lantern-keeper` in the asset viewer or watch the [motion reel](../art/lantern-keeper/motion.mp4). At 24 fps, `Idle` loops over 144 frames and `Glide` over 32. The 24-frame `Cast` ends with the lantern raised. The reel blends back to idle after each cast. The viewer loops the raw clip. Clean each joint separately before joining the mesh, or the glove can weld to the handle and stretch across the chest when the hand opens. The hat crown takes the `Team` tint. The eyes and lantern share the emissive `Soul` material.

The Workshop Gnome uses the turnaround in [art/gnome/draft.png](../art/gnome/draft.png). `tools/build_gnome.py` calls the pipeline's bake, cleanup and skeleton helpers directly to keep the separate face, glass and leather colors. Only the cap takes the `Team` tint. The left hand holds the wrench and the right hip carries the tools.

The eight-second `Idle` keeps the arms down and includes one glance over the shoulder. `Walk` swings each arm opposite its leg over two strides in 24 frames. It plants the boots for normal movement at the client's 1.7 playback rate. Check [motion.mp4](../art/gnome/motion.mp4) for the passing poses, since the four standard preview samples all land on foot contacts.

`Build` solves the arm angles from a fixed bolt position so the wrench turns around its jaw from frames 5 through 16. `Cast` circles the raised wrench with the wrist. The builder keys these two clips and the walk every frame. [views.png](../art/gnome/views.png) shows the one-tile lane at both zoom levels. The game loads the approved Workshop Gnome and all four clips from `src/client/models/gnome.glb`. After a rebuild and review, copy `art/gnome/model.glb` there to update the game.

The `asset-maker` agent (`.claude/agents/asset-maker.md`) is a second, newer way to make a model, still or with a skeleton and clips. It starts from a picture (or one named picture on a sheet) instead of a `BUILD.md` brief, and refuses to start without one.

1. The agent writes `tools/build_<slug>.py`, which models the parts and ends with `asset_pipeline.py::finish`.
2. `finish` joins the parts and always runs the same five steps: merge by distance, decimate to `max_triangles` (5000 unless the builder passes another number), recolor to at most 6 flat colors, cut at x = 0 and mirror the +X half, then degenerate dissolve, delete loose and smooth by angle. It stops with an error if the result has too many colors or is not symmetric.
3. Optional arguments cover the other cases. `ground=False` keeps the modeled position, for parts worn by another model. `bones` and `clips` add an armature after the cleanup, with each vertex on exactly one bone. The mirror turns the `.L` parts into `.R`. `nodes` keeps parts in named nodes with their own turning point, and `paint(..., slot=)` gives a part a named material, for the names in the tables below. `uneven(part)` skips the mirror for that part.
4. It saves `art/<slug>/source.blend` and `art/<slug>/model.glb`. The game does not load `model.glb`. Copy an approved model into `src/client/models/` with a command such as `cp art/mastiff/model.glb src/client/models/mastiff.glb`.
5. `tools/shoot-asset.ts` draws the model under its draft in `art/<slug>/preview.png`, and two large views, front and back, in `close.png`. The agent checks both. With a clip name it draws four moments of that clip in `preview-<clip>.png`.
6. `npm run assets` serves `art/world.html` on port 5390: every `art/*/model.glb` on a tile grid, with the game's lights, an orbit camera, the draft, the triangle count and a button for each clip.

### Client integration

- `src/client/models.ts::Models.load` loads a GLB by name. Its `import.meta.glob('./models/*.glb')` bundles every file in the folder. The name list in `board.ts` decides which GLBs are actually loaded. It holds the 19 unit, structure and pickup names. Terrain (`boulder`, `pine`, `crystal-seam`, `gold-seam`, `ramp-beacon`, `pit-pillar`) is placed by the `stand` helper in `board.ts`. That helper collects the places into a scenery batch, which is loaded and placed with `Models.place`, and it keeps procedural fallback parts. Every one of the 26 GLBs is referenced somewhere in `src/client`.
- The Fiend has its own path. `src/client/fiend.ts::loadFiend` loads `models/fiend.glb` and one `models/fiend-<part>.glb` for each entry in `consts.ts::FIEND_GEAR`, and `board.ts` calls it.
- `models.ts::modelName` gives the file for a unit: the kind in lower case, plus a form number for kinds in `consts.ts::LEVELS_PER_MODEL` (`tower-2`), or `HOUND_MODELS[look]` for a Hound. A new level past the last form needs a new file. `consts.ts::MODEL_FILES` maps `pit-pillar` to `den-pillar.glb`, the only file with an old name. Hyphenated names such as `gold-pickup` and `hunter-cache` are used as they are.
- When an asset is missing, `Models.update` returns false and the caller draws a placeholder. A failed load logs `Using fallback`.

#### Clips and node names the client expects

Clip names are looked up by exact name, except for the casting regex.

| Name | Where | Meaning |
|---|---|---|
| `Idle`, `Walk` | `models.ts` (state choice), `fiend.ts` | Base loops. `Walk` plays at 1.7 times speed, and for the Fiend at `Entity.moveSpeed / FIEND_STRIDE`, so his feet stay planted with boots, Prowl and pack speed. |
| `Glide`, `Roll`, `Jump` | `models.ts` | Fallbacks for movement and jumps. `Jump` clamps at its last frame. |
| `Build` | `models.ts` | Plays while repairing. |
| `Fire`, `Hit` | `models.ts` (one-shots) | Sellsword shots and Hound strikes. Both play once. |
| any clip matching `/cast\|spell\|channel/i` | `models.ts` | Casting pose. |
| `Cast` | `models.ts`, `fiend.ts` | Plays once, stretched to the length of the cast. |

The Fiend needs `Idle`, `Walk`, `Hit` (left hand), `HitRight` and `Cast`. `fiend.ts` throws `Missing Fiend animation` if one is missing. `tools/build_fiend.py` creates them by calling `tools/build_nightstalker.py::build`, which holds his body, joints and all five clips.

Node names:

| Node | Where | Use |
|---|---|---|
| `Upper`, `Granary_Upper`, `WallBody`, `Frame` | `models.ts` | Scaled while under construction |
| `SpinSocket` | `models.ts` (`tower`) | Turns with the tower |
| `Lens` | `models.ts` (`lantern`) | Turns with the lantern |
| `Claw1L` to `Claw3R`, `Bracer1L` to `Bracer2R` | `gear.ts::wear`, `gear.ts::equip` | Hound and Fiend items. A Hound's come from `<body>-claws.glb`, all made by `tools/build_hound_claws.py`, the Fiend's from `fiend-claws.glb` |
| `Boots1L` to `Boots3R`, `Heart1L` to `Heart2R`, `Armour1` to `Armour3`, `Cloak1`, `Salve1`, `Salve2`, `Ring1` | same | The Fiend's other items, one file per item line. `Heart` is the Pauldron item and `Salve` the Helmet item |
| `Spikes`, `Tail` | `gear.ts::equip` | The Fiend's back spikes, hidden under an armour or cloak, and his tail, hidden under a cloak |
| `Rank1` to `Rank6` | `models.ts::badges` | Level marks in wall, tower, mint, shaft and sellsword files. One shows at a time |
| `Helmet1` to `Helmet8` | `gear.ts::wear`, `models.ts::badges` | Mole levels, from `mole-helmets.glb` |
| `GripL/R`, `ElbowL/R`, `BootL/R`, `ShoulderL/R`, `Spine`, `Head` | `gear.ts::wear` | Bones that carry worn parts. `BONES` in `gear.ts` says which part goes where |
| `Bucket`, `Rope`, `Spool` | `models.ts::hoist` (`shaft`) | Hoist animation |

If a node is missing, the code uses `!` on the lookup, so a rename breaks at runtime and not at build time.

## Key files

| Path / symbol | Role |
|---|---|
| `tools/make_maps.py::MAPS` | The three map specs: size, seed, border glyph, counts |
| `tools/make_maps.py::build`, `check`, `png` | Generation, the asserts, and the PNG writer |
| `tools/make_maps.py::SHAPES` | Plot shapes; order matters (see Invariants) |
| `src/sim/map.ts::loadMap` | Reads `maps/*.txt` and `.json`, derives plots and heights |
| `src/shared/model.ts::heightAt` | Height of a point, used by the simulation and the client fog |
| `src/shared/balance.ts::maps` | Map names; the index into this array selects the map |
| `src/client/terrain.ts::rampPoint`, `Terrain` | Ramp geometry and terrain mesh for the client |
| `tools/drafts.mjs` | Renders draft studies to `art/<slug>/` |
| `tools/hound-drafts.mjs` | Draws three Hound options to `art/hound-drafts/draft.png`, shapes included. The user chose all three on 2026-12-27: `art/hellhound`, `art/mastiff` and `art/two-heads` are built from it with `tools/build_<name>.py` |
| `tools/imp-drafts.mjs` | Draws the three clawed Hound options (`draft.png`) and three Claw and Bracers looks for the Demon (`items.png`) to `art/test-imp-4/`, shapes included. The Demon (`art/imp-demon`) stopped being a Hound when the three dogs came in. It was the Fiend's body until Nightstalker, and is the style reference now |
| `tools/icon_drafts.py` | Draws the icon drafts in `art/icons/drafts/*.svg`, shapes included, and `art/icons/drafts.html` shows them. The user chose A for gold and crystal on 2026-12-28: `src/client/icons/gold.svg` and `crystal.svg` are copies. The item drafts were not chosen |
| `tools/item-icons.ts` | Draws the item icons in `src/client/icons/*.png` from the `fiend-*.glb` models, one for each form, and the `unit-<model>.png` logos of the group panel from the whole unit and building models in its `UNITS` list. Run it again after changing one of those models, and add a new building there. The camera angle of each item is in its `ITEMS` table |
| `tools/player-logos.ts` | Draws the top bar's player logos, `src/client/icons/logo-*.png`: the Gnome and the Spirit in each of `GNOME_COLORS`, and the three Hounds. |
| `tools/build_<name>.py` | Blender builder for one asset or a family of forms |
| `tools/build_nightstalker.py` | Holds the Fiend's body, rig and five clips. Run directly, it builds the [Nightstalker study](../art/nightstalker/preview.png); `tools/build_fiend.py` builds the same model for the game. In the asset viewer, open `/art/world.html?asset=nightstalker` to play them individually. The [motion reel](../art/nightstalker/motion.mp4) shows them at their authored speed alongside the overhead view. |
| `tools/asset_pipeline.py::finish` | The five cleanup steps and checks for assets made from an image |
| `art/world.html`, `tools/shoot-asset.ts` | Browser viewer for those assets, and its still picture |
| `tools/blender_mcp.py::run` | Runs Blender in background mode; MCP tools for the reference Demon only |
| `tools/preview-<name>.mjs` | Renders the exported GLB to a preview image (11 scripts) |
| `src/client/models.ts::Models` | Loads, places, animates and fades the GLB assets |
| `src/client/fiend.ts::loadFiend`, `Fiend` | The Fiend's own loader and animation |
| `src/client/board.ts` (model name list) | Which GLBs are loaded |
| `.claude/hooks/config.json` (`protect`) | Files blocked from hand edits |
| `art/BLENDER.md` | The detailed Blender procedure (linked, not repeated) |
| `maps.md` | The design rules every map follows (linked, not repeated) |

## Invariants and contracts

- **Generation is deterministic per map.** `build` gives each map its own `random.Random(seed)`, and all maps run the same code and `SHAPES`. Adding a shape, reordering `SHAPES`, or making an extra random call changes every map, not just the one being edited.
- **The three files for a map must agree.** `loadMap` reads `.txt` and `.json` together. The `.txt` grid and the site doors in the `.json` must come from the same run.
- **Walkable ground is `.`, `D` and `S` .** `make_maps.py::WALKABLE` and `src/sim/map.ts::Grid` both use this set, so forest, rock, water and crystals block movement. Building is stricter: `legalGround` accepts only `.`. Plots and lanes are `.`, and the Pit is `D`. Crystals (`*`, `$`) sit on the plot rim and are mines, and `loadMap` raises them to height 1.
- **Each plot has one opening.** Only the chosen door's neck is carved to `.`. The other door candidates stay as border.
- **Gold plots are the nearest plots to the Pit.** `build` takes the first `gold` sites after sorting by walk distance, and `check` asserts that a gold site is no farther than the median walk.
- **Index order is shared state.** Map index selects a map in the lobby, the server, the tests and `tools/duel.ts`. Reordering `maps` in `balance.ts` moves the meaning of every index.
- **Model file names are keys.** A GLB name must match the lookup key used in `board.ts` or `models.ts`. Clip and node names in the table above must match what the exporter writes.

## Gotchas

- **Changing Nightstalker changes the Fiend's items (trap).** All worn items are fitted to the body in `tools/build_nightstalker.py` by hand-copied numbers. After moving a shape or a joint there, rebuild the Fiend with `build_fiend.py`, then refit and rebuild the items: `build_fiend_claws.py`, `build_fiend_body_gear.py` and `build_fiend_small_gear.py`. Copy each `art/<slug>/model.glb` into `src/client/models/`.
- **Plot counts in the spec are not the counts in the files (limitation).** `MAPS` asks for 11, 18 and 22 plots. The generated files hold 10, 16 and 21 (`maps/*.json`), because `check` accepts up to two fewer. [maps.md](../maps.md) shows the file counts.
- **Gnome counts are hard-coded per map index (bug risk).** `src/client/main.ts` sets `config.gnomes = [2, 4, 6][config.map]` when the map changes. A new map without a new entry gets `undefined` Gnomes.
- **Tests and the duel script depend on map 0 and on names.** Several test files use `[0, 1, 2].map(loadMap)` or `map: 0`. `tools/duel.ts` has Cinder Hollow coordinates and waits for the dialog text `Drowned Reach`.
- **`loadMap` uses paths relative to the working directory (limitation).** `map.ts` reads `maps/...` relative to the process's current directory. This works from the repo root and from `/app` in Docker, where `Dockerfile` copies `maps/`. It fails when the server is started from elsewhere.
- **A failed check leaves stale files.** `make_maps.py` writes the PNG before `check`, and `check` runs before the `.txt` and `.json` are written. After a failure the PNG is new and the rest are old.
- **Whole maps change on any generator edit.** Review the `.txt` diff for all three maps after running the script, not only the map you meant to change.
- **Most of the `.json` fields are unused.** `loadMap` ignores `walk_from_den`, `building_slots` and `crystals`. Do not treat them as inputs.
- **Names do not match exactly across the pipeline.** Builders are `build_crystal_seam.py` and previews are `preview-crystal-seam.mjs`, while folders and GLBs use `crystal-seam`. The mapping is by hand.
- **The MCP bridge covers only the reference Demon (limitation).** `blender_mcp.py` exposes `inspect_imp_demon` and `build_imp_demon`. [art/BLENDER.md](../art/BLENDER.md) uses `run` for other assets. The bridge imports the `mcp` Python package at module load. That package was not installed in the default `python3` checked here, so the project's Python environment is not confirmed.
- **A slot's paint is white on purpose.** The game multiplies a slot's color with the vertex paint, so `finish` paints `Team` and `Tier` parts white and keeps their color in the material.
- **three.js drops the dot in node names.** A `Form1.L` node from `finish` is `Form1L` in the client.
- **Two workflows disagree on style.** [art/BLENDER.md](../art/BLENDER.md) asks for flat face shading and many shades. The image pipeline uses at most 6 colors and smooths edges under 30 degrees. Models from both will look slightly different side by side.
- **The protect hook only stops Edit and Write tools.** `.claude/hooks/protect_files.mjs` runs on Edit, Write, MultiEdit and NotebookEdit. Scripts such as `make_maps.py`, the Blender builders and `drafts.mjs` write files directly and are not stopped.
- **`plan.md` is out of date on map size and location.** Its grid note says up to 176 by 128 tiles and lists the map under `shared/`. Drowned Reach is 192 by 160, and `loadMap` lives in `src/sim/map.ts`. [plan.md](../plan.md) is a historical design document, so it is not edited.
- **`art/index.html` has no generator in `tools/` (unverified).** `art/README.md` links to it as the index of 13 studies. No script in `tools/` writes that file.

- **`bmesh.ops.bevel` cuts stairs by default (trap).** Its `profile` is 0, unlike the Bevel modifier's 0.5. Pass `profile=0.5` for round edges.

## Decisions

- 2026-12-28: The user chose draft C, Nightstalker, as the Fiend, and asked for it in the game. All his items were refitted to its longer limbs and swept horns, and keep their looks: [items](../art/fiend/gear.png), [claw strikes](../art/fiend/slashes.png).
- 2026-12-28 (replaced the same day by Nightstalker): The user wanted the Fiend to look like `art/imp-demon`, in place of the orange brute with tusks.
- 2026-12-28: The user had the unused art removed: the `art/` folders of the replaced models, the early tests and the draft GLBs in `art/refresh/`. `art/imp-demon` stays: the user made it the one style reference, in place of `art/ravager`, which was removed too. Its builder, its preview script and its entry in `drafts.mjs` were removed too. `art/test-imp-4` stays for its War Claws sheet. Their 17 builders in `tools/` were removed too; git history has them. The 15 preview scripts that loaded removed models, and `refresh-drafts.mjs` with `refresh-models.mjs`, were removed later that day. The sheets in `art/refresh/` stay. `preview-den-pillar.mjs` and `preview-hunter-cache.mjs` show the Fiend for scale (redrawn and checked 2026-12-28). `drafts.mjs` would recreate the other removed drafts.
- 2026-12-27: The user approved `art/test-chest` as the level of detail for objects. The asset-maker agent reads its `close.png`, so keep that folder. Characters follow their own, simpler rules.
- 2026-12-27: About 5000 triangles is the recommended size for image-based assets, not a hard limit. The user found the first tests (130 to 1136 triangles) too plain, so the agent adds a detail pass beyond the draft.
- 2026-12-27: New assets start from an image the user gives, and go through five fixed cleanup steps in shared code, so the agent can't skip or reorder them. The steps were chosen by the user.
- 2026-12-27: The user wants bought items visible on the Fiend, and a new look every six levels for items and buildings. The Fiend loses his hammer and fights with his claws. Claw and Bracers replaced Blade and Gloves for him too, so he gets the Hound's War Claws look, fitted to his hands. Looks are in [art/item-looks.md](../art/item-looks.md), the work in [art/refresh-plan.md](../art/refresh-plan.md). Built and in the game since 2026-12-28.
- 2026-12-27: Generated maps (`maps/*.txt`, `maps/*.json`, `maps/*.png`), exported GLBs (`src/client/models/*.glb`), `.blend` files (`art/*.blend`), build output (`dist*/`) and the reference `.SC2Map` are blocked from hand edits. Change the generator instead: `tools/make_maps.py`, `tools/build_<name>.py`, or `npm run build`. Chosen by the user, because the next run overwrites a hand edit.
- 2026-12-27: The user rebranded the game to Fiends vs Gnomes. The new art followed on 2026-12-28, and the old models left the game. The brief is in [art/rebrand.md](../art/rebrand.md).
- Date unknown (from [plan.md](../plan.md), still true): models use glTF (`.glb`), with free CC0 packs or our own models.
- Date unknown (from [plan.md](../plan.md), still true): maps are text rows plus a JSON list of base sites, checked by a script.
- Date unknown (from [plan.md](../plan.md), section 8, still true for the studies): models are low-poly 3D, with placeholders until the game is fun. The client still draws placeholders when an asset is missing.
- Date unknown (from [maps.md](../maps.md), still true): one 4-tile entrance per plot, gold plots nearest the Pit, and no symmetric maps. These rules are enforced by `check`.

## Related

- [Rendering](rendering.md): how the client draws the board, models and terrain.
- [Simulation](simulation.md): how `loadMap` output is used in a match.
- [Testing](testing.md): the map and model tests and the browser suites.
- [Maps](../maps.md): the design rules every map follows, with pictures.
- [Blender workflow](../art/BLENDER.md): the detailed build, export and review procedure.
- [Art README](../art/README.md): the list of briefs and the integration rules.
- [Art rebrand plan](../art/rebrand.md): the models to build or change for the rebrand.
- [Item and level looks](../art/item-looks.md) and [refresh plan](../art/refresh-plan.md): the drafts and what to build from them.

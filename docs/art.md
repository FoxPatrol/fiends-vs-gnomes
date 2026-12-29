---
title: Art
summary: "How 3D models, icons and logos are made, checked and brought into the game"
covers:
  - "tools/build_*.py"
  - "tools/build_moonlit.mjs"
  - "src/client/textures/*"
  - "tools/quills.py"
  - "tools/blender_mcp.py"
  - "tools/asset_pipeline.py"
  - "tools/shoot-asset.ts"
  - "tools/studio.ts"
  - "tools/preview-*.mjs"
  - "tools/drafts.mjs"
  - "tools/icon_drafts.py"
  - "tools/item-icons.ts"
  - "tools/player-logos.ts"
  - "tools/menu-art.ts"
  - "src/client/icons/*"
  - "src/client/models/*"
  - "art/*"
---

# Art

> How 3D models, icons and logos are made, checked and brought into the game

## Purpose

Every 3D model comes from a script. A Blender builder, `tools/build_<name>.py`, writes a `.blend` source and a GLB, and the browser client loads the GLBs when a match is drawn. Change the builder, never the exported file. The Blender procedure itself is in [art/BLENDER.md](../art/BLENDER.md).

### Pit props

Run `tools/build_den.py` in Blender to rebuild the Imp Bazaar, Heartwell, Claw Rack and Fang Vault together. It writes each source under `art/<slug>/source.blend` and each vertex-painted model directly into `src/client/models/`. Each model holds separate moving parts and one looping `Idle` clip (the imp and his tongue, the well's heart, bubbles and steam, the hanging claws, the vault's lid and tongue). `Models.animateScenery` samples it at the game clock, so it stops on pause. Run `node tools/preview-den.mjs` to validate the exports and regenerate the [comparison sheet](../art/den.png) and the [idle reel](../art/den-idles.mp4). With `--stills` it skips the reel. The [client capture](../art/heartwell/ingame.png) shows the outer props at the edge of the Pit. The [gameplay clip](../art/heartwell/shop.mp4) shows a purchase during healing and a walk between the counter and the well. See [rendering](rendering.md) for placement and effects.

### Clockwork spells

The spell buttons in `src/client/icons/spell-*.png` are 256 x 256 pictures painted to the edges, with no frame: the client's CSS draws the edge and corners. The background color tells what the spell does, as set in brief A1 of [the Moonlit plan](../art/moonlit-plan.md). Shared spells use the same picture for every caster. Use lowercase names and replace spaces with hyphens. The Pack Speed, Spell Immunity and Spirit aura pictures use the shorter names `pack`, `immunity` and `aura`.
The Build hammer and Shop purse use the same format. Copy `build.png` and `buy.png` from `art/icons/drafts/` to `src/client/icons/spell-build.png` and `src/client/icons/spell-buy.png`.

The stealth smoke builder exports a single vertex-painted mesh named `Billow` in `stealth-smoke.glb`. The client reuses it for each puff and adds small octahedral dust particles in `stealth.ts`.

The temporary ram and barricade use Three.js geometry in `src/client/clockwork.ts`. Adjust the legs, key, wool and horns in `WindupRam` and the telescoping posts and steel plates in `barricade`. The match no longer loads the old Barrier GLB.

## Invariants and contracts

- **Model file names are keys.** A GLB name must match the lookup key used in `board.ts` or `models.ts`. Clip and node names in the table below must match what the exporter writes.

## Gotchas

- **Changing Nightstalker changes the Fiend's items (trap).** All worn items are fitted to the body in `tools/build_nightstalker.py` by hand-copied numbers. After moving a shape or a joint there, rebuild the Fiend with `build_fiend.py`, then refit and rebuild the items: `build_fiend_claws.py`, `build_fiend_body_gear.py` and `build_fiend_small_gear.py`. Copy each `art/<slug>/model.glb` into `src/client/models/`.
- **Names do not match exactly across the pipeline.** Builders are `build_crystal_seam.py` and previews are `preview-crystal-seam.mjs`, while folders and GLBs use `crystal-seam`. The mapping is by hand.
- **The MCP bridge covers only the reference Demon (limitation).** `blender_mcp.py` exposes `inspect_imp_demon` and `build_imp_demon`. [art/BLENDER.md](../art/BLENDER.md) uses `run` for other assets. The bridge imports the `mcp` Python package at module load. That package was not installed in the default `python3` checked here, so the project's Python environment is not confirmed.
- **A slot's paint is white on purpose.** The game multiplies a slot's color with the vertex paint, so `finish` paints `Team` and `Tier` parts white and keeps their color in the material.
- **three.js drops the dot in node names.** A `Form1.L` node from `finish` is `Form1L` in the client.
- **Two workflows disagree on style.** [art/BLENDER.md](../art/BLENDER.md) asks for flat face shading and many shades. The image pipeline uses at most 6 colors and smooths edges under 30 degrees. Models from both will look slightly different side by side.
- **The protect hook only stops Edit and Write tools.** `.claude/hooks/protect_files.mjs` runs on Edit, Write, MultiEdit and NotebookEdit. Scripts such as `make_maps.py`, the Blender builders and `drafts.mjs` write files directly and are not stopped.
- **`art/index.html` has no generator in `tools/` (unverified).** `art/README.md` links to it as the index of 13 studies. No script in `tools/` writes that file.
- **`bmesh.ops.bevel` cuts stairs by default (trap).** Its `profile` is 0, unlike the Bevel modifier's 0.5. Pass `profile=0.5` for round edges.

## How it works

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

### Armadillo

[Draft 02](../art/armadillo/draft.png) is the Armadillo trained at the Digsite. Run `tools/build_armadillo.py` in Blender to rebuild the source and GLB in `art/armadillo/`. The builder copies the export to `src/client/models/armadillo.glb`. Run `node tools/item-icons.ts` to redraw the [unit portrait](../src/client/icons/unit-armadillo.png).

At 24 fps, `Idle` lasts 96 frames and `Walk` lasts 8. The diagonal pairs of feet travel 0.327 tiles during ground contact at the client's 1.7 playback rate. The blanket uses the `Team` material.

The [Dig clip](../art/armadillo/dig.mp4) runs once over 36 frames. The root pitches and sinks while the front paws rake. Eight clods have independent bones so they can land after the tail goes under. The preview checks the last frame against the ground plane. Run `node tools/preview-armadillo.mjs` to check the skin, paint and loop endpoints and redraw the [views](../art/armadillo/views.png) and [motion reel](../art/armadillo/motion.mp4). Compare the [owner's view](../art/armadillo/Gnome.png) with the [Fiend's view](../art/armadillo/Fiend.png).

### Moonlit Keep

Run `node tools/preview-moonlit.mjs` to redraw the [model and texture sheet](../art/moonlit/assets.png) and the [Fiend reel](../art/moonlit/eyes.mp4). Pass `--stills` to skip the reel. The sheet uses a separate Three.js scene to check the Pit layers, mixed wall and mist seams independently of the placement code. The [spell sheet](../art/moonlit/spell-check.png) shows the shipped icons at 60 px in color and grayscale.

Run `tools/build_basalt.py` through the Blender bridge to rebuild the four rocks around the raised plots: [basalt](../art/basalt/preview.png), `basalt-moss`, `basalt-big` (2 x 2 tiles) and `basalt-low`. Each is one static mesh with one material, because the game draws thousands of them. The foot extends 0.9 tiles below the origin to meet sloping ground. Run `node tools/preview-boulder.mjs --basalt` to check the inset, cap silhouette and diagonal placements. Without the flag it still renders the lowland boulder.

Run `tools/build_ramp_beacon.py` through the Blender bridge to rebuild the four-sided stone lantern. Run `node tools/preview-ramp-beacon.mjs` to check the buried plinth against ramp corners on every map and render the [uphill and downhill views](../art/ramp-beacon/preview.png) with the client’s `paintRamp`. Keep the footprint samples in the preview in sync with the builder when changing the base.

### Client integration

- `src/client/models.ts::Models.load` loads a GLB by name. Its `import.meta.glob('./models/*.glb')` bundles every file in the folder. `UNIT_MODELS` in `models.ts` lists the unit and building models to load. Terrain (`boulder`, `basalt`, `pine`, `crystal-seam`, `gold-seam`, `ramp-beacon`, `pit-pillar`) is placed by the `stand` helper in `scenery.ts`. That helper collects the places into a scenery batch, which is loaded and placed with `Models.place`, and it keeps procedural fallback parts. The four Pit props use the same helper.
- Parts that shine at night (crystals, lamp glass, Pit pillar tops, the Fiend's eyes) carry their emission in the GLB, set by `tools/build_glow.py`, so the client needs no code for them. GLTFLoader splits each two-material terrain mesh into two primitives. Check both when counting triangles.
- `tools/build_dressing.py` builds `grass-tuft`, `moon-flowers` and `pebbles`. `tools/build_moonlit.mjs` draws the pictures in `src/client/textures/` (Pit floor and runes, mist, hit dust and flash).
- `tools/build_tower_spells.py` writes `art/tower-spells/source.blend` and `src/client/models/tower-spells.glb`. Each Gale, Fork and Ice row has Cast, Flight and Hit meshes with vertex colors. Each mesh has a one-second clip named after it with a Motion suffix. The client retimes these clips and aims local +X at the target. ForkFlight is one link along local +X, one tile long. Its clip narrows the core as the link ages. Run `node tools/preview-tower-spells.mjs` to render the still and video at normal and quarter speed.
- The Fiend has its own path. `src/client/fiend.ts::loadFiend` loads `models/fiend.glb` and one `models/fiend-<part>.glb` for each entry in `consts.ts::FIEND_GEAR`, and `board.ts` calls it.
- `models.ts::modelName` gives the file for a unit: the kind in lower case, plus a form number for kinds in `consts.ts::LEVELS_PER_MODEL` (`tower-2`), `armadillo` for a Builder, or `HOUND_MODELS[look]` for a Hound. A new level past the last form needs a new file. `consts.ts::MODEL_FILES` maps `pit-pillar` to `den-pillar.glb`, the only file with an old name. Hyphenated names such as `gold-pickup` and `hunter-cache` are used as they are.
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
| `SpinSocket` | `models.ts` and `towerSpells.ts` | Recoiling crystal and cast origin |
| `Lens` | `models.ts` (`lantern`) | Turns with the lantern |
| `Claw1L` to `Claw3R`, `Bracer1L` to `Bracer2R` | `gear.ts::wear`, `gear.ts::equip` | Quills and Wraps. A Hound's come from `<body>-claws.glb`, all made by `tools/build_hound_claws.py`, the Fiend's from `fiend-claws.glb` |
| `Boots1L` to `Boots3R`, `Heart1L` to `Heart2R`, `Armour1` to `Armour3`, `Effigy1`, `Salve1`, `Salve2`, `Ring1` | same | The Fiend's other items, one file per item line. `Heart` is the Pauldron item and `Salve` the Helmet item |
| `Spikes`, `Tail` | `gear.ts::equip` | Armour hides the back spikes. The tail stays visible with every item. |
| `Rank1` to `Rank6` | `models.ts::badges` | Level marks in wall, tower, mint, shaft and sellsword files. One shows at a time |
| `Helmet1` to `Helmet8` | `gear.ts::wear`, `models.ts::badges` | Mole levels, from `mole-helmets.glb` |
| `GripL/R`, `ElbowL/R`, `BootL/R`, `ShoulderL/R`, `Spine`, `Head` | `gear.ts::wear` | Bones that carry worn parts. `BONES` in `gear.ts` says which part goes where |
| `Bucket`, `Rope`, `Spool` | `models.ts::hoist` (`shaft`) | Hoist animation |

If a node is missing, the code uses `!` on the lookup, so a rename breaks at runtime and not at build time.

## Key files

| Path / symbol | Role |
|---|---|
| `tools/drafts.mjs` | Renders draft studies to `art/<slug>/` |
| `tools/hound-drafts.mjs` | Draws three Hound options to `art/hound-drafts/draft.png`, shapes included. The user chose all three on 2026-12-27: `art/hellhound`, `art/mastiff` and `art/two-heads` are built from it with `tools/build_<name>.py` |
| `tools/imp-drafts.mjs` | Draws the three clawed Hound options (`draft.png`) and three Claw and Bracers looks for the Demon (`items.png`) to `art/test-imp-4/`, shapes included. The Demon (`art/imp-demon`) stopped being a Hound when the three dogs came in. It was the Fiend's body until Nightstalker, and is the style reference now |
| `tools/icon_drafts.py` | Draws the icon drafts in `art/icons/drafts/*.svg`, shapes included, and `art/icons/drafts.html` shows them. The user chose A for gold and crystal on 2026-12-28: `src/client/icons/gold.svg` and `crystal.svg` are copies. The item drafts were not chosen |
| `tools/item-icons.ts` | Draws the item icons in `src/client/icons/*.png` from the `fiend-*.glb` models, one for each form, and the `unit-<model>.png` logos of the group panel from the whole unit and building models in its `UNITS` list. Run it again after changing one of those models, and add a new building there. The camera angle of each item is in its `ITEMS` table |
| `tools/player-logos.ts` | Draws the top bar's player logos, `src/client/icons/logo-*.png`: the Gnome and the Spirit in each of `GNOME_COLORS`, and the three Hounds. |
| `tools/menu-art.ts` | Draws the menu's still pictures in `src/client/icons/`: `menu-gnome.png` (Gnome in `GNOME_COLORS[0]`) and `menu-fiend.png`, both 640x640 full figures, and the 128x128 head of `logo-fiend.png`. Run it again after changing the Gnome, the Fiend, `GNOME_COLORS`, or `POSES` and `PORTRAIT` in `src/client/consts.ts`, which the moving characters of the menu share so they match the pictures. The map previews `map-<index>.png` come from `tools/make_maps.py` ([maps](maps.md)) |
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
- Date unknown: models use glTF (`.glb`), the standard format for the web.

## Related

- [Rendering](rendering.md): how the client draws and animates the models.
- [Testing](testing.md): the model tests.
- [Blender workflow](../art/BLENDER.md): the detailed build, export and review procedure.
- [Art README](../art/README.md): the list of briefs and the integration rules.
- [Item and level looks](../art/item-looks.md): what each item and level looks like.
- [Moonlit Keep plan](../art/moonlit-plan.md): the asset briefs and the client changes that use them.
- [Rebrand](../art/rebrand.md) and [refresh plan](../art/refresh-plan.md): the finished plans behind the current models.
- [Quills](../art/fiend-quills/PLAN.md) and [Effigy](../art/fiend-effigy/PLAN.md): the [equipped models](../art/fiend-quills/preview.png). `tools/quills.py` builds the same five forward points for all four bodies. The old Claw files and node names remain. The Effigy hangs from the right horn on the Head bone.

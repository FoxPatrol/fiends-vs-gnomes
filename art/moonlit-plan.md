# Plan: Moonlit Keep

The match gets the look of the menu: night, moonlight, warm lanterns and a Pit that burns. This file is for the artist agent (part 1) and the implementer (part 2). Models follow [BLENDER.md](BLENDER.md) and the `asset-maker` agent.

**Part 1 assets delivered (2026-12-29).** Review the [spell icons](moonlit/spell-check.png), [models and textures](moonlit/assets.png) and [Fiend clips](moonlit/eyes.mp4). The draft references below come from a copy of the game at commit `2b7bbbe`. The table lists which assets need Part 2 code to appear in a match.

![The target look](moonlit/match.png)

## Decided (user, 2026-12-29)

| Part | Decision |
|---|---|
| Theme | Moonlit Keep. The Pit's runes glow like a real light source |
| HUD | Night glass and brass |
| Ground | Mossy moon slate |
| Gnome | **No change:** same model, hat and pictures |
| Fiend | Ember Fiend: red glow from the head, dark shadow below. No cracks on the skin |
| Spells | Rich painted pictures without the gold frame, in the enamel tile with the color code |
| Extras | All nine: X1 to X9 in part 2 |

## Rules for every asset

- **Work on one asset at a time**, in the order of the table below. Each has its own brief.
- **Use the exact file name and folder.** The code finds files by name.
- **Match the palette.**

| Use | Colors |
|---|---|
| Night, darkest to lightest | `#070d1c` `#121b34` `#1a1f38` `#2b3350` |
| Rock: foot, side, top, moss | `#1a1f38` `#4a5270` `#a3aabd` `#5f957c` |
| Lane ground, worn dirt | `#384f60` `#44606a` `#527274`, `#77726f` |
| Plot grass, bright lip | `#4a7756` `#5c8a5c` `#719c62`, `#a9cf8a` |
| Pit stone | `#38182c` `#4a2338` `#5e2a3e` |
| Lantern light, brass, cream | `#ff9d3c` `#c9a565` `#ffe9bd` |
| Rune light, core to edge | `#fff0c4` `#ff9a3c` `#ff5a14` `#ff3a08` |
| Blue crystal, gold crystal | `#1b4f96` to `#2b8fd8`, `#8a4a10` to `#ffb52e` |

- **Warm light means safe or Pit, blue means night.** Nothing else on the ground may be orange, so lanterns and the Pit stay easy to find.
- **Model style:** broad flat facets, vertex paint, no textures. Game units: 1 tile = 1 Blender unit, origin at ground center.
- **Glowing parts of a model** go in a second material slot named `Glow`, with the emission color set in Blender. The GLB carries it, so the game needs no code for it. All other faces stay in the one vertex-painted slot.
- **Do not bake in shadows on the ground or halos.** The game draws those.

## Part 1: assets to make

| # | Asset | Files to deliver | Works on drop-in? | Draft |
|---|---|---|---|---|
| A1 | 18 spell pictures | `src/client/icons/spell-<name>.png` (replace) | Yes. The new tile frame comes with C2 | [sheet](moonlit/spells.png), [single files](moonlit/spells/) |
| A2 | Pit floor and runes | `src/client/textures/pit-floor.png`, `pit-runes.png` (new) | After C3 | [scene](moonlit/pit.png), [floor](moonlit/pit-floor.png), [runes](moonlit/pit-runes.png) |
| A3 | Rocks | `src/client/models/basalt.glb`, `boulder.glb` (replace), `basalt-moss.glb`, `basalt-big.glb`, `basalt-low.glb` (new) | Replaced files yes, new files after C4 | [rocks](moonlit/rocks.png) |
| A4 | Crystals | `src/client/models/crystal-seam.glb`, `gold-seam.glb` (replace) | Yes | [rocks](moonlit/rocks.png) |
| A5 | Lights: lantern posts and Pit pillars | `src/client/models/ramp-beacon.glb`, `den-pillar.glb` (replace) | Yes | [match](moonlit/match.png), [pit](moonlit/pit.png) |
| A6 | Ember Fiend eyes | `src/client/models/fiend.glb` (replace) | Yes. Glow and shadow come with C5 | [fiend](moonlit/fiend.png) |
| A7 | Ground dressing | `src/client/models/grass-tuft.glb`, `moon-flowers.glb`, `pebbles.glb` (new) | After C4 | [rocks](moonlit/rocks.png) |
| A8 | Mist | `src/client/textures/mist.png` (new) | After C6 | [scene](moonlit/mist.png), [tile](moonlit/mist-tile.png) |
| A9 | Hit effect | `src/client/textures/fx-dust.png`, `fx-hit.png` (new) | After C7 | [four moments](moonlit/hit.png), [dust](moonlit/fx-dust.png), [flash](moonlit/fx-hit.png) |

The HUD needs no art: it is all CSS (C2).

### A1. Spell pictures

![Spell drafts](moonlit/spells.png)

**Format:** PNG, 256 x 256, no transparency, painted to the edges. No frame, border, rounded corners or text: CSS adds the thin brass line and the corners. Keep each file under 150 KB.

**The drafts are the old paintings cut out of their gold frames.** They set the mood, richness and color. Repaint each at full size and fix these faults:

- Many subjects touch the edge. Keep the subject inside the middle 80%, because rounded corners cut the rest.
- Leave the top left corner calm: the key letter covers 18 of 60 px there. A price or lock can cover the bottom 18 px.
- Old frame corners and soft edges still show in a few.

**One recipe for all 18:**

- One big subject with a clear outline, seen slightly from above, light from the top left.
- Painted metal, cloth, stone and glass with strong highlights, and one small glowing accent.
- Background: soft round glow in the group's bright color, falling to its dark color at the edges, with at most two faint swirls. Nothing else in it.
- A soft dark shadow behind the subject, so it stands off the background.

**The background color tells what the spell does:**

| Group | Bright to dark | Spells |
|---|---|---|
| Trap | `#8a55d0` to `#24123f` purple | Snare, Hex |
| Help | `#e0a03a` to `#46260a` gold | Surge, Aura, Scan |
| Guard | `#3f93de` to `#0d2850` blue | Ward, Barrier, Immunity |
| Move | `#2fb0a4` to `#0a2f3a` teal | Blink, Long Blink, Haste, Fleet, Rally, Recall, Pack |
| Hide | `#5b74d6` to `#131a44` indigo | Prowl, Veil |
| Hurt | `#d8464c` to `#3d0c1a` red | Silent Claws |

| File `spell-….png` | What it does | Subject | Change from the draft |
|---|---|---|---|
| `snare` | Thrown trap that stuns | Three brass and steel balls on a glowing cyan rope | Turn the swirls purple, move the balls inward |
| `hex` | Curse that halves attack speed | Angry horned sheep head with a brass collar | Show both horn tips |
| `surge` | Speeds up one building | Lightning bolt between two brass gears | Smaller gears, whiter bolt |
| `aura` | Spirit that helps towers and mining nearby | Crossed pickaxe and arrow | Add a thin gold ring of light behind them, drop the purple |
| `scan` | Reveals a zone anywhere | Mechanical eye with a red glass lens | Show the whole eye and a thin light beam |
| `ward` | Makes a building invulnerable | Round-topped shield with a gear | Add a pale blue shine across it |
| `barrier` | Temporary wall | Steel and brass road block with stripes | Turn it slightly, show both posts whole |
| `immunity` | Fiend shrugs off spells | Dark shield with a golden horned skull | Small sparks bouncing off the edge |
| `blink` | Short teleport | Gear split by a cyan flash | Shift the two halves apart, to read as a jump |
| `long-blink` | Teleport anywhere | Bright star inside golden orbit rings | Teal background, keep the blue star |
| `haste` | Faster for 10 s | Winged hourglass with cyan sand | Show both wings whole |
| `fleet` | Always faster | Winged leather boot | Show the toe and the wing whole |
| `rally` | Teleport to a friend | Two crossed red flags on a gear | Show both flags whole |
| `recall` | Return to the Pit | Stone gate with an orange whirl | Use the Pit's rune light and pointed keystone |
| `pack` | Hunters run faster together | Running red hound | Add a second hound behind it, drop the arrows |
| `prowl` | Fiend hides and speeds up | Purple hood with yellow eyes | Make the face black, not blue |
| `veil` | Gnome fades and speeds up | Empty green cloak with a brass clasp | Let its lower end fade to nothing |
| `silent-claws` | Attack while hidden | Three glowing red claw cuts | Thicker cuts, dark torn cloth behind |

**Done when** all 18 are readable at 60 px side by side on `#121b34`, and no two look alike in grayscale.

### A2. Pit floor and runes

![The Pit](moonlit/pit.png)

Two square PNGs with transparency, seen straight from above, each covering 17 x 17 tiles with the Pit's center in the middle. The game lays them on the ground and tilts them.

**`pit-floor.png`, 1024 x 1024.** Cracked round stone floor in the Pit colors.

- Solid to a radius of 7 tiles (422 px), then a broken edge, fully clear by 8.2 tiles (494 px).
- Stone blocks in rings around the center, 8 to 24 per ring, with thin dark joints and a few chips. The draft's wavy joints are too messy: make them read as cut stone.
- No light painted on it. Keep it dark, so the runes own the brightness.

**`pit-runes.png`, 2048 x 2048.** Only light, on clear ground. The game adds its color to what lies below.

- Rings at radius 3, 6 and 6.35 tiles (361, 723 and 765 px). Radius 6 touches the four sides of the real 12 x 12 trade area, so do not move it.
- 12 runes between the inner two rings, at radius 4.5 tiles (542 px), each about 1.4 tiles wide. Use the draft's three signs in turn, or draw better ones with the same weight: pointed, simple and carved, never real letters.
- Every line has four layers: pale core 5 px, amber 11 px, orange 20 px, red halo that fades over 60 px.
- Leave the middle (radius under 2 tiles) empty: the Heartwell stands there.

**Done when** the runes are the brightest thing on the screen at night, and the Fiend, a Gnome and all four Pit props still stand out on top of them.

### A3. Rocks

![Rocks](moonlit/rocks.png)

Change the builders `tools/build_basalt.py` and `tools/build_boulder.py`, and keep their shapes unless noted. Today every rock is the same gray, so walls look like popcorn.

**Paint, for all five models:** light top `#a3aabd`, sides `#4a5270`, falling to `#1a1f38` at the foot. A thin pale edge on the two sides facing the back left, where the moon is. No grass at the foot.

| File | Shape | Size and limit |
|---|---|---|
| `basalt.glb` | As today, with fewer chips | 1 tile, 400 triangles |
| `basalt-moss.glb` | Same column. Moss `#5f957c` over about half the top, hanging 0.1 tiles over one edge | 1 tile, 450 triangles |
| `basalt-big.glb` | One huge column with one or two small ones grown onto its side | 2 x 2 tiles, about 1.3 times as high as a basalt column, 600 triangles |
| `basalt-low.glb` | Broken stump with a slanted, cracked top | 1 tile, about 0.45 times as high. Must still read as blocked, never as a step. 300 triangles |
| `boulder.glb` | As today, new paint | As today |

- Keep the foot 0.9 tiles below the origin, as in `basalt` today, so slopes show no gap.
- The game stretches columns in height (0.6 to 1.4). Avoid details that look wrong when stretched.
- One mesh and one material per file, because the game draws thousands of them at once.

**Done when** `node tools/preview-boulder.mjs --basalt` shows no gaps, and a wall of all four kinds has no visible repeat.

### A4. Crystals

Change `tools/build_crystal_seam.py` and `tools/build_gold_seam.py`. Same shapes, footprint and file names.

- Crystal faces go in the `Glow` slot. Blue: emission `#1b4f96` at strength 0.6. Gold: emission `#8a4a10` at strength 0.6. Keep the vertex paint lighter toward the tips.
- The rock foot stays in the normal slot, in the new rock colors.
- **Gold must be easy to tell from blue at night.** The old gold seam turns nearly black in the new light.

### A5. Lantern posts and Pit pillars

Change `tools/build_ramp_beacon.py` and `tools/build_den_pillar.py`. Same shapes.

- `ramp-beacon`: the lamp glass goes in the `Glow` slot, `#ffb45a`, strength 1.5. Stone in the new rock colors.
- `den-pillar`: the top crystal goes in the `Glow` slot, `#ff5a14`, strength 1.2. The body stays dark plum.

### A6. Ember Fiend

![Ember Fiend](moonlit/fiend.png)

**Only his eyes change in the model.** The red glow around his head and the shadow below him are drawn by the game (C5).

1. In `tools/build_nightstalker.py`, put the two `Eye` prisms in a `Glow` slot: `#ffd23f`, strength 2. Leave `Eye shadow` as it is.
2. Run `tools/build_fiend.py` and copy `art/fiend/model.glb` to `src/client/models/fiend.glb`.
3. **Move no shape or joint.** All his worn items are fitted to this body by hand.

**Done when** all five clips still play, and the eyes show from the game camera while he stands and walks.

### A7. Ground dressing

Small decoration that blocks nothing. It must never look like something to pick up or walk around.

| File | Shape | Limit |
|---|---|---|
| `grass-tuft.glb` | 5 to 7 bent blades, up to 0.35 tiles high, in the plot grass colors | 40 triangles |
| `moon-flowers.glb` | 3 tiny flowers on short stems, `#cfe6ff`, under 0.2 tiles high | 60 triangles |
| `pebbles.glb` | 2 or 3 flat stones, under 0.15 tiles high, in rock colors | 60 triangles |

One mesh and one material each, no `Glow` slot.

### A8. Mist

![Mist](moonlit/mist.png)

`mist.png`, 512 x 512 with transparency, **seamless on all four sides**. Soft night clouds from `#4a5c8a` to `#90a7df`, opacity 60% to 90%. Large slow shapes with some thin wisps. The draft tile is blurry noise: give it more cloud shape. No stars, faces or hard edges.

### A9. Hit effect

![Hit, at 0, 60, 140 and 260 ms](moonlit/hit.png)

- `fx-dust.png`, 1536 x 256 with transparency: 6 frames of 256 px in a row. Faceted stone puffs burst from the center, spread, shrink and thin out. Colors `#e8decd`, `#b0aab0`, `#686882`. Each frame stays 10 px inside its cell.
- `fx-hit.png`, 256 x 256 with transparency: one flash with 8 to 10 uneven points, core `#fff6d6`, points `#ffcd60`. Centered.

## Part 2: code

**Built (2026-12-29).** Slices C1 to C7 with extras X1 to X9 are in the client. How it works now is in [docs/rendering.md](../docs/rendering.md) and [docs/client-ui.md](../docs/client-ui.md). The mist (A8, C6, X8) was removed the same day: the user found it distracting. The Pit pillars were then made taller.

For the implementer, one slice at a time. **[reference.patch](moonlit/reference.patch) is the draft's code against commit `2b7bbbe`, for reading values from.** It is not production code: do not apply it. It has inline numbers, a global switch and no fallbacks, which the project rules forbid. [hud.css](moonlit/hud.css) holds the HUD draft.

![HUD draft for C2](moonlit/hud.png)

C1 comes first. After that the order is free, and each slice can start with the draft PNGs in place of the final art.

| # | Slice | What to do | Main files |
|---|---|---|---|
| C1 | Night light and ground | Moonlight with shadows from the back left, cool sky light, warmer light on units. Painted ground with soft edges in place of tile squares: grass, worn dirt, dark along rocks. Warm pools at lantern posts, blue light by crystals. Minimap in the new colors. **X2:** no grid until you build | `board.ts`, `scenery.ts`, `fog.ts`, `consts.ts` |
| C2 | HUD and letters | Restyle from `hud.css`. Tile frame for `.spell` pictures: 19% corners, thin brass line `#d9b676`. **X5:** Marcellus for titles and the clock, Alegreya Sans for the rest, in menu, HUD and name tags | `style.css`, `rooms.css`, `paint.ts` |
| C3 | Pit (**X3**) | Lay `pit-floor` into the ground picture. Draw `pit-runes` on its own additive layer after the fog, with a slow pulse of about 10%. Four orange point lights around the Pit, for the ground and for units | `scenery.ts`, `board.ts` |
| C4 | Rocks and dressing (**X4**, **X7**) | Place `basalt-big` on 2 x 2 blocked tiles, `basalt-low` on outer corners, `basalt-moss` by smooth noise. Heights by smooth noise. Never place a rock outside blocked tiles or a big one beside a ramp. Scatter the dressing on free ground | `scenery.ts`, `models.ts` |
| C5 | Unit light (**X1**, **X6**) | Fiend's red head glow and a soft shadow under every unit. Flat warm light on the ground around buildings. Hide a building's health bar at full health | `models.ts`, `board.ts`, `status.ts` |
| C6 | Fog that remembers (**X8**) | Ground this player has seen stays dark blue. Ground never seen is under drifting `mist` | `fog.ts` |
| C7 | Hit punch (**X9**) | On a building hit: flash for 80 ms, dust for 400 ms, building shakes by 0.05 tiles for 150 ms | `numbers.ts` or a new file, `board.ts` |

**Watch out:**

- **No leaks (C3, C5, C6, C7).** Light and effects may come only from what the snapshot shows. The Fiend's glow goes away when he is hidden from the viewer, and is as faint as his body when he sees himself hidden. Mist comes from the player's own `sight` list, never from units. The Pit's light is allowed in the fog because the Pit never moves.
- **The Pit's rules do not change (C3).** Trading still uses the 12 x 12 square, while the new floor is round and larger.
- **Night must stay readable (C1).** Compare Gnome, Mole and Fiend against lane, grass and Pit in grayscale. If one sinks in, raise the unit light, not the ground.
- **HUD sizes stay fixed (C2).** The draft uses larger letters. Check the longest number and name in every cell.
- **Fonts (C2).** Both are under the Open Font License. Ship the `.woff2` files and license texts in the repository, and load nothing from Google.
- **Shadow map (C1).** Draw it once before the first frame, or the ground stays black. The land does not move, so redraw it only when a model finishes loading.
- **Speed.** The drafts were only drawn in software. Measure on a real graphics card after C1 and C3: shadow size and the eight Pit lights cost the most. Phones and browsers without WebGL2 keep the flat fallback.
- **Reduced motion.** No shake, pulse or drift when the system asks for less motion.
- **New folder.** `src/client/textures/` needs its own `import.meta.glob`, like the one in `icons.ts`.

## Not included

- The Build and Shop buttons keep their flat hammer and bag. Beside the painted spells they may look plain.
- The menu, lobby and map pictures stay, apart from letters and spell tiles: [menu draft](moonlit/menu.png).
- Building models stay as they are.

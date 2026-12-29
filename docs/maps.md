---
title: Maps
summary: "How maps are generated, checked and loaded"
covers:
  - "tools/make_maps.py"
  - "maps/*"
  - "src/client/icons/map-*.png"
---

# Maps

> How maps are generated, checked and loaded

## Purpose

No map is drawn by hand. `tools/make_maps.py` generates the three maps in `maps/` and checks them, and the server reads them at startup. Change the generator, never the files. The design rules are in [maps.md](../maps.md).

## Invariants and contracts

- **Generation is deterministic per map.** `build` gives each map its own `random.Random(seed)`, and all maps run the same code and `SHAPES`. Adding a shape, reordering `SHAPES`, or making an extra random call changes every map, not just the one being edited.
- **The three files for a map must agree.** `loadMap` reads `.txt` and `.json` together. The `.txt` grid and the site doors in the `.json` must come from the same run.
- **Walkable ground is `.`, `D` and `S` .** `make_maps.py::WALKABLE` and `src/sim/map.ts::Grid` both use this set, so forest, rock, water and crystals block movement. Building is stricter: `legalGround` accepts only `.`. Plots and lanes are `.`, and the Pit is `D`. The [simulation](simulation.md) adds the solid prop footprints when it builds the movement grid. Crystals (`*`, `$`) sit on the plot rim and are mines, and `loadMap` raises them to height 1.
- **Each plot has one opening.** Only the chosen door's neck is carved to `.`. The other door candidates stay as border.
- **Gold plots are the nearest plots to the Pit.** `build` takes the first `gold` sites after sorting by walk distance, and `check` asserts that a gold site is no farther than the median walk.
- **Index order is shared state.** Map index selects a map in the lobby, the server, the tests and `tools/duel.ts`. Reordering `maps` in `balance.ts` moves the meaning of every index.

## Gotchas

- **Plot counts in the spec are not the counts in the files (limitation).** `MAPS` asks for 11, 18 and 22 plots. The generated files hold 10, 16 and 21 (`maps/*.json`), because `check` accepts up to two fewer. [maps.md](../maps.md) shows the file counts.
- **Gnome counts are hard-coded per map index (bug risk).** `src/client/setup.ts` sets `config.gnomes = [2, 4, 6][config.map]` when the map changes. A new map without a new entry gets `undefined` Gnomes.
- **Tests and the duel script depend on map 0 and on names.** Several test files use `[0, 1, 2].map(loadMap)` or `map: 0`. `tools/duel.ts` has Cinder Hollow coordinates and waits for the dialog text `Drowned Reach`.
- **`loadMap` uses paths relative to the working directory (limitation).** `map.ts` reads `maps/...` relative to the process's current directory. This works from the repo root and from `/app` in Docker, where `Dockerfile` copies `maps/`. It fails when the server is started from elsewhere.
- **A failed check leaves stale files.** `make_maps.py` writes the PNG before `check`, and `check` runs before the `.txt` and `.json` are written. After a failure the PNG is new and the rest are old.
- **Whole maps change on any generator edit.** Review the `.txt` diff for all three maps after running the script, not only the map you meant to change.
- **Most of the `.json` fields are unused.** `loadMap` ignores `walk_from_den`, `building_slots` and `crystals`. Do not treat them as inputs.

## How it works

### The generator

1. `make_maps.py::MAPS` lists each map with its size, a seed, the glyph used for the outer border, and counts for plots, gold plots and thickets.
2. `make_maps.py::build` makes a seeded random generator from the seed. It draws the border, then the Pit in the middle, then places plots. Each plot is a shape from `SHAPES`, turned and stretched by `turn` and placed by `place` so a lane stays open to everything else.
3. Thickets fill leftover space with the border glyph. Ground too narrow for the Fiend is filled in as well.
4. Each plot gets one door. `doors` lists the places where a 4-tile neck reaches a lane. The plot's inner rim is then covered in crystals. The nearest plots to the Pit become gold plots and get a seam of 12 gold crystals.
5. `make_maps.py::check` runs asserts on every site: building room, Fiend reachability, a wall stopping the Fiend, a Gnome getting past it, and the walk from the Pit. The rules these asserts enforce are in [maps.md](../maps.md).
6. The `__main__` block writes the PNG first, then runs `check`, then writes the `.txt` and `.json`. A failing check therefore leaves a new PNG next to old `.txt` and `.json` files.
7. The same block writes the menu preview `src/client/icons/map-<index>.png`, with `<index>` the map's place in `MAPS`: one pixel per tile, the outer two tiles cut off on every side. `PREVIEW` gives each map's ground and solid colour (`T`, `#`, `~`), and `PREVIEW_GLYPHS` the crystals, the Pit and the Gnome start.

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

## Key files

| Path / symbol | Role |
|---|---|
| `tools/make_maps.py::MAPS` | The three map specs: size, seed, border glyph, counts |
| `tools/make_maps.py::PREVIEW`, `PREVIEW_GLYPHS` | Colours of the menu previews `src/client/icons/map-<index>.png` |
| `tools/make_maps.py::build`, `check`, `png` | Generation, the asserts, and the PNG writer |
| `tools/make_maps.py::SHAPES` | Plot shapes; order matters (see Invariants) |
| `src/sim/map.ts::loadMap` | Reads `maps/*.txt` and `.json`, derives plots and heights |
| `src/shared/model.ts::heightAt` | Height of a point, used by the simulation and the client fog |
| `src/shared/balance.ts::maps` | Map names; the index into this array selects the map |
| `src/client/terrain.ts::rampPoint`, `Terrain` | Ramp geometry and terrain mesh for the client |

## Decisions

- Date unknown: maps are text rows plus a JSON list of base sites, checked by a script.
- Date unknown: one 4-tile entrance per plot, gold plots nearest the Pit, and no symmetric maps. These rules are enforced by `check`.

## Related

- [Map rules](../maps.md): the rules every map follows, with pictures.
- [Simulation](simulation.md): how the grid, plots and heights are used in a match.
- [Rendering](rendering.md): how the client draws terrain and ramps.

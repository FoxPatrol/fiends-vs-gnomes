# Art plan for the Fiends vs Gnomes rebrand

The code and text use the new names. The art does not yet: every model keeps its old file name, and the game maps each unit to its old file. This plan lists what to build, what to keep and what to rename. Build models one at a time, following [BLENDER.md](BLENDER.md).

| Unit or place | Current files | Work | Order |
|---|---|---|---|
| Gnome (was Warden) | `warden` | **New model** | 1 |
| Mole (was Mote) | `mote` | **New model** | 2 |
| Mint (was Hearth) | `hearth` | Small change: coin sign | 3 |
| Burrow (was Depot) | `depot` | Small change: mole doorway | 4 |
| Spirit (was Shade) | `shade` | Small change: gnome hat, after the Gnome is approved | 5 |
| Fiend (was Ravager) | `ravager` | Keep: already red, horned and heavy | |
| Imp (was Thrall) | `thrall` | Keep: one horn, clearly the Fiend's kin | |
| Pit pillar (was Den pillar) | `den-pillar` | Keep: horns and a fire gem | |

All other models stay as they are. Two choices are open, see the end.

## 1. Gnome

**Problem today:** a tall, slim figure with a hood, a hidden face and long pointed ears. It reads as an elf.

**Look:** short and wide, about three heads tall including the hat. A tall, bent pointy hat, a round nose, a big pale beard and visible eyes. Teal work tunic, brass belt buckle, tool pouch, heavy boots. A big brass wrench replaces the spear-like staff.

- 1 tile wide, about 1.7 high including the hat. It must stay clearly smaller than the Fiend and fit a 1-tile gap.
- The hat carries the player tint (material slot `Team`): teal for you, blue for allies. The beard stays pale, so hat plus beard reads from above.
- No pointed ears and no hood.

**Clips:** `Idle` 0–48 loop, `Walk` 0–24 loop with short quick steps, `Build` 0–20 once with a wrench tap at 10, `Cast` 0–24 once with the tool raised (casts last one second). The game invents a cast pose only when the model has no `Cast` clip, so include one.

**Accept when:** it passes between two walls without clipping, reads as a gnome at 32 and 16 pixels per tile, and cannot be confused with the Sellsword.

**Portrait:** the menu card and the HUD show a drawn hooded face with a long pointed ear (`src/client/art.ts::portrait`). Redraw it as the Gnome: bent hat, round nose, pale beard. It is code, not a Blender model, but do it with the model so both match. The Fiend portrait stays.

## 2. Mole

**Problem today:** a floating blue crystal. It also looks like the crystals it mines.

**Look:** a plump, dark-furred mole with a pink nose, two oversized pale digging claws and a small brass miner's helmet with a lamp. A small crystal basket on its back.

- 1 tile wide, about 0.9 high. Low and round, so it never reads as a Gnome.
- One model for all eight levels.
- Keep blue and gold off the body, so it stands out against both kinds of crystal.

**Clips:** `Idle` 0–30 loop, `Walk` 0–24 loop, `Mine` 0–24 loop facing the crystal, with claws striking at 8 and 16. The current model glides; the game already prefers `Walk` when the clip exists.

**Accept when:** four moles working at different phases beside blue and gold crystals are easy to count at 32 pixels per tile.

## 3. Mint

**Keep** the timber house, orange roof, chimney and gold peak. Ten levels share it.

**Change:** put a large gold coin, seen from above, in place of the gold peak, and a coin emblem in place of the diamond on the door. Keep the static mesh and its tint materials unchanged.

**Accept when:** it reads as the gold building next to a Market at 20 pixels per tile.

## 4. Burrow

**Keep** the cobalt roof, crates and crystal crest. The crest still tells players it is the crystal building.

**Change:** make the loading bay a round, dark tunnel mouth with a rim of dug earth. Keep the bay clear, because carts appear near it.

**Accept when:** a Mole beside the doorway looks like it lives there.

## 5. Spirit

**Keep** the ice eyes, violet body, chest shard and two wisps, with the same rig and clips (`Idle`, `Glide`, `Cast`).

**Change:** replace the hood with a ghostly copy of the Gnome's bent hat and add a faint, faceted beard, so players see a dead Gnome. It stays violet, not teal.

**Accept when:** side by side, Gnome and Spirit are clearly the same creature, alive and dead.

## 6. Rename the files

Do this last, in one change, when the models above are approved.

1. New models are built under their new names from the start: `tools/build_gnome.py`, `art/gnome/`, `src/client/models/gnome.glb`, and the same for `mole`.
2. Rename the kept and changed ones: `ravager` to `fiend`, `thrall` to `imp`, `shade` to `spirit`, `hearth` to `mint`, `depot` to `burrow`, `den-pillar` to `pit-pillar`. Each has a builder, a preview script, an `art/` folder and a model.
3. Update the output paths and titles inside those scripts, then rerun them. Do not edit exported models by hand. Preview sheets still say "Thornhold", so rerunning also fixes their titles.
4. Update `tools/drafts.mjs`, `tools/blender_mcp.py`, [README.md](README.md), [BLENDER.md](BLENDER.md), [index.html](index.html), the `BUILD.md` briefs and [maps-and-art.md](../docs/maps-and-art.md).
5. Remove the old-name mapping from the client, and delete the unused `warden` and `mote` files.

When a new model lands before this step, point its entry in the mapping at the new file.

## Checks for every model

- The export and review steps in [BLENDER.md](BLENDER.md).
- `npm run check`, `npm test` and `npm run test:browser`.
- A look in the real game, as both a Gnome and the Fiend, including construction, stealth, stun and fog.

## Open choices

1. **Imp size.** "Imp" suggests something small, but this unit is 2 tiles wide by the rules, which stops it slipping through 1-tile gaps. The plan keeps it big. A smaller look would mislead players about where it fits.
2. **Gnome tool.** The plan uses a wrench. A hammer is the more common builder's tool, but the Fiend already carries one.

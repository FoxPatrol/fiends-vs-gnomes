# Art plan for the Fiends vs Gnomes rebrand

**Status: done (2026-12-28).** The new models are in the game under their new names. Only the Pit pillar keeps its old file, `den-pillar`. The rest of this file is the plan as it was. Build models one at a time, following [BLENDER.md](BLENDER.md). Drafts of all five are in [refresh/rebrand.png](refresh/rebrand.png). How models change with level, and the order across all art work, are in [refresh-plan.md](refresh-plan.md).

| Unit or place | Current files | Work | Order |
|---|---|---|---|
| Gnome (was Warden) | `warden` | **New model** | 1 |
| Mole (was Mote) | `mote` | **New model** | 2 |
| Mint (was Hearth) | `hearth` | Small change: coin sign | 3 |
| Burrow (was Depot) | `depot` | Small change: mole doorway | 4 |
| Spirit (was Shade) | `shade` | Small change: gnome hat, after the Gnome is approved | 5 |
| Fiend (was Ravager) | `ravager` | Keep the body. Remove his armour so items show, see [refresh-plan.md](refresh-plan.md) | |
| Hound (was Thrall, then Imp) | `hellhound`, `mastiff`, `two-heads` | **Done:** three dogs, each with its own `-claws` file. A Hound gets one at random | |
| Pit pillar (was Den pillar) | `den-pillar` | Keep: horns and a fire gem | |

No other model needs a change for the rebrand. Two choices are open, see the end.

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

**Look:** a plump, dark-furred mole with a pink nose, two oversized pale digging claws and a helmet. A small crystal basket on its back.

- 1 tile wide, about 0.9 high. Low and round, so it never reads as a Gnome.
- One body with a different helmet for each of the eight levels, see [item-looks.md](item-looks.md).
- Keep blue and gold off the body, so it stands out against both kinds of crystal. Only the level 8 crown is gold.

**Clips:** `Idle` 0–30 loop, `Walk` 0–24 loop, `Mine` 0–24 loop facing the crystal, with claws striking at 8 and 16. The current model glides; the game already prefers `Walk` when the clip exists.

**Accept when:** four moles working at different phases beside blue and gold crystals are easy to count at 32 pixels per tile.

## 3. Mint

**Keep** the timber house, orange roof and chimney for levels 1–6. Levels 7–10 get a new form, see [item-looks.md](item-looks.md).

**Change:** put a large gold coin, seen from above, in place of the gold peak, and a coin emblem in place of the diamond on the door. Keep the static mesh and its tint materials unchanged.

**Accept when:** it reads as the gold building next to a Market at 20 pixels per tile.

## 4. Burrow

**Keep** the cobalt roof, crates and crystal crest. The crest still tells players it is the crystal building.

**Change:** make the loading bay a round, dark tunnel mouth with a rim of dug earth. Keep the bay clear, because carts appear near it.

**Accept when:** a Mole beside the doorway looks like it lives there.

## 5. Spirit

**Default since 2026-12-28.** The game uses Lantern Spirit. The goggles and beard tie all three Spirits to the Workshop Gnome. Each hat takes the player's color.

| [Draft](lantern-keeper/draft.png) | Spirit name | Cast |
|---|---|---|
| A · Workshop Echo | [Workshop Spirit](workshop-spirit/views.png) | Raises the wrench and reaches out with the free hand |
| B · Lantern Keeper | [Lantern Spirit](lantern-keeper/views.png) | Lifts the lantern |
| C · Crystal Wisp | [Crystal Spirit](crystal-spirit/views.png) | Spins the core and spreads the two shards |

**Future customization.** All three models are built. Only Lantern Spirit is in the game. Players will be able to choose their Spirit appearance later.

**Accept when:** side by side, Gnome and Spirit are clearly the same creature, alive and dead.

## 6. Rename the files

Do this last, in one change, when the models above are approved.

1. New models are built under their new names from the start: `tools/build_gnome.py`, `art/gnome/`, `src/client/models/gnome.glb`, and the same for `mole`.
2. Rename the kept and changed ones: `ravager` to `fiend`, `shade` to `spirit`, `hearth` to `mint`, `depot` to `burrow`, `den-pillar` to `pit-pillar`. Each has a builder, a preview script, an `art/` folder and a model.
3. Update the output paths and titles inside those scripts, then rerun them. Do not edit exported models by hand. Preview sheets still say "Thornhold", so rerunning also fixes their titles.
4. Update `tools/drafts.mjs`, `tools/blender_mcp.py`, [README.md](README.md), [BLENDER.md](BLENDER.md), [index.html](index.html), the `BUILD.md` briefs and [maps-and-art.md](../docs/maps-and-art.md).
5. Remove the old-name mapping from the client, and delete the unused `warden` and `mote` files.

When a new model lands before this step, point its entry in the mapping at the new file.

## Checks for every model

- The export and review steps in [BLENDER.md](BLENDER.md).
- `npm run check`, `npm test` and `npm run test:browser`.
- A look in the real game, as both a Gnome and the Fiend, including construction, stealth, stun and fog.

## Open choices

1. **Hound size.** Settled: the three dogs stay about 2 tiles wide, which stops them slipping through 1-tile gaps. A smaller look would mislead players about where they fit.
2. **Gnome tool.** The plan uses a wrench. A hammer is the more common builder's tool, but the Fiend carries one today.

# Plan: refresh the models

What to build so that items and levels show in the game. The looks are in [item-looks.md](item-looks.md), the drafts in [refresh/](refresh/). Production follows [BLENDER.md](BLENDER.md). The Gnome, Mole, Mint, Burrow and Spirit briefs, and the file renames, stay in [rebrand.md](rebrand.md).

**Status: done (2026-12-28).** Every model here is built and in the game, and the old ones are out of `src/client/models/`. The final file names differ from the tables below: `fiend`, `fiend-<item>`, `wall-1` to `wall-3` and so on, see [docs/maps-and-art.md](../docs/maps-and-art.md). The rest of this file is the plan as it was. Not built: studs that show the exact level of the Fiend's items, and Hound looks for items other than Claw and Bracers.

## Decided

- **Claw and Bracers replace Blade and Gloves for everyone** (user, 2026-12-27). Same stats and prices. The Fiend wears the Hound's look, fitted to his hands.
- **The Fiend loses his hammer** (user, 2026-12-27). He fights with his claws, which matches his claw sounds and the Silent Claws ability.
- **Pauldron (the old Heart) is layered warrior shoulder armour,** with no heart symbol.
- **Each Mole level has its own helmet.**
- **The Hound (called Imp until 2026-12-27) is one of three dogs, at random** (user, 2026-12-27): `hellhound`, `mastiff` or `two-heads`. At most three play in a match, all different. **He wears War Claws:** metal over his claws and finned bracers. The Demon (`art/imp-demon`) was the Fiend's body for a while on 2026-12-28, until Nightstalker (`art/nightstalker`) replaced it. See [item-looks.md](item-looks.md).

## Still open

1. **Are Boots, Cloak and Ring right?** You did not name a look for them, so these are proposals.
2. **The Hound's other items** (Armour, Pauldron, Helmet, Boots, Cloak, Ring) have no chosen look on the dogs yet.

## What to build

"Add" means the finished model stays and gets new parts.

| # | Asset | Work | New files | Draft |
|---|---|---|---|---|
| 1 | Fiend | **Change:** take off hammer and armour, give him claws, new attack clips | `ravager` | [gear](refresh/fiend-gear.png) |
| 2 | Fiend's Claw and Bracers | **Refit** the Hound's: 3 and 2 forms, left and right | `fiend-claws` | [War Claws](test-imp-4/items.png) |
| 3 | Helmet | **New,** 2 forms | `gear-salve` | [items](refresh/items.png) |
| 4 | Pauldron | **New,** 2 forms, left and right | `gear-heart` | [shoulders](refresh/shoulder-levels.png) |
| 6 | Armour vest | **New,** 3 forms | `gear-armour` | [items](refresh/items.png) |
| 7 | Boots | **New,** 3 forms, left and right | `gear-boots` | [items](refresh/items.png) |
| 8 | Cloak, Ring | **New,** 1 form each | `gear-cloak`, `gear-ring` | [items](refresh/items.png) |
| 9 | Wall | **New** forms 1 and 3, **add** to form 2 | `wall-1`, `wall-2`, `wall-3` | [wall](refresh/wall-levels.png) |
| 10 | Tower | **New** forms 1 and 3, **add** to form 2 | `tower-1`, `tower-2`, `tower-3` | [tower](refresh/tower-levels.png) |
| 11 | Mint | **Add** to form 1, **new** form 2 | `mint-1`, `mint-2` | [mint](refresh/mint-levels.png) |
| 12 | Gnome | **New** | `gnome` | [rebrand](refresh/rebrand.png) |
| 13 | Mole | **New,** one body and 8 helmets | `mole` | [mole](refresh/mole-levels.png) |
| 14 | Market | **New** level 1, **add** for level 3 | `market-1`, `market-2`, `market-3` | [market](refresh/market-levels.png) |
| 15 | Deep Shaft | **Add** to form 1, **new** form 2 | `shaft-1`, `shaft-2` | [shaft](refresh/shaft-levels.png) |
| 16 | Sellsword | **Add** for form 2 | `sellsword-1`, `sellsword-2` | [sellsword](refresh/sellsword-levels.png) |
| 17 | Cart | **Add** for sizes 2 and 3 | `cart-1`, `cart-2`, `cart-3` | [cart](refresh/cart-levels.png) |
| 18 | Spirit, Burrow | **Add** | `spirit`, `burrow` | [rebrand](refresh/rebrand.png) |
| 19 | Hound | **Done:** three dogs in the game | `hellhound`, `mastiff`, `two-heads` | [dogs](hound-drafts/draft.png) |
| 20 | Hound's Claw and Bracers | **Done:** 3 and 2 forms, left and right, in the game, fitted to each dog | `hellhound-claws`, `mastiff-claws`, `two-heads-claws` | [War Claws](test-imp-4/items.png) |

**No change:** Library, Lantern, Hall, Granary, Barrier, terrain and pickups.

## Order

Each step can be played and judged alone.

1. **Fiend, Claw and Bracers (1, 2).** Proves that gear can be worn. Stop here and play a match before building more.
2. **The other items (3, 4, 6–8).**
3. **Wall and Tower (9, 10).** Proves the forms. These are the buildings the Fiend must judge before attacking.
4. **Mint, Gnome and Mole (11–13).** The rest of what every match opens with.
5. **Market, Shaft, Sellsword, Cart, Spirit and Burrow (14–18).**
6. **File renames,** as in [rebrand.md](rebrand.md#6-rename-the-files).

## How to build them

**Items.** One file per item. Inside it, one node per form (`Form1` to `Form3`). Pairs have one node per side (`Form1.L`, `Form1.R`). The claw file uses the names `Claw1.L` to `Claw3.R` and `Bracer1.L` to `Bracer2.R`. Model each piece in the Fiend's rest pose at his own scale, so it lines up when attached. No skeleton of its own.

| Piece | Fiend bone |
|---|---|
| Claw | `Grip.R`, then `Grip.L` |
| Bracers | `Elbow.L/R` |
| Armour, Cloak | `Spine` |
| Pauldron | `Shoulder.L/R`, so the plates move with the arm |
| Helmet, Ring | `Head` |
| Boots | `Boot.L/R` |

- The first Claw goes on `Grip.R`, as on the Hound. Today's attack clip swings the left arm, so the new `HitRight` must play for it.
- `models.ts::wear` and `Models.equip` already hang and pick these parts for the Hound. Reuse them.
- The hair is its own node, so the helm can hide it. The drafts let some hair show behind the helm.
- The Fiend needs `HitRight` as well as `Hit`. With two Claws or none he alternates arms.

**Building and unit forms.** One file per form, with the footprint of the old model. Put each level's studs and extra parts in nodes `Rank1` to `Rank6`, each one merged mesh holding everything that level shows. The game shows one of them, so a level costs one extra draw call. Carts and Markets need no rank nodes. The Mole is one file with the helmets as nodes `Helmet1` to `Helmet8` on its head bone.

Every form must keep what the game looks up by name: the material slots `Team` and `Tier`, the node that is squashed during construction (`Upper`, `WallBody` or `Frame`), `SpinSocket` on towers, `Bucket`, `Rope` and `Spool` on shafts, and all clips on units. The names are listed in [maps-and-art.md](../docs/maps-and-art.md). A missing `SpinSocket` or hoist node crashes the client.

**Triangle limits:** 600 per item form, 2,000 per wall or tower form, 2,500 per 4x4 building form. Today's wall has 1,936 and the Fiend 4,548. A big base can hold dozens of walls.

### If the `asset-maker` agent builds them

Put these in each task:

- **The picture:** the sheet and the exact cell, for example "`art/refresh/items.png`, ARMOUR 12".
- **The triangle limit** from above.
- **For worn items, a reference model** already in place on the body: the finished `art/fiend-<item>/model.glb`, or `art/<hound>-claws/model.glb`. The draft GLBs used for the first build were deleted once the models were done.
- **For units, the clips** with names and lengths. The Gnome and Mole clips are in [rebrand.md](rebrand.md).
- **The named nodes and material slots** from "How to build them", with exact names.
- **Which parts are uneven:** the level studs (lit from one side), the Ring, a chimney, coin piles and nuggets, and anything held in one hand.

## Game code that has to change

| File | Change |
|---|---|
| `src/shared/balance.ts` | One helper that turns a level into form and rank, used everywhere |
| `src/client/fiend.ts` | Attach the pieces for his current items and swap them on buy or sell. The see-through materials are collected once when he loads, so new pieces must be added to them. If not, a hidden Fiend's gear stays solid |
| `src/client/board.ts` | Pass the items to the Fiend, and load the new file names |
| `src/client/models.ts` | Pick the file by form and replace the model when the form changes. Keep the level-up pulse. Shafts at levels 7 and 8 must no longer be scaled from the small model |
| `src/sim/game.ts` (`Game.view`) | Send `fiendItems` to Hound players when they can see the Fiend. Today only Gnomes and Spirits get them, so Hounds would see him bare |

**No fog leaks.** Gnomes already receive the Fiend's items, but only while he is visible. When only his last known position is shown, draw the gear he was last seen with. Never send newer items.

## Accept when

- At 32 pixels per tile, someone who has not seen the plan can sort walls, towers and claws into their forms.
- One Claw, two Claws, helm and shoulder armour can be told apart from above, facing both ways.
- At the same zoom, all eight Mole levels can be told apart, also beside blue and gold crystals.
- Nothing cuts through him while he walks, swings, casts or recalls.
- With Prowl and Silent Claws, all gear fades with him.
- A mixed build works, for example a level 14 Claw with a level 3 Claw.
- Buying, selling, reconnecting and restarting a match all leave the right pieces on.
- Construction, upgrade progress, stun, Ward and fog still look right on every form.
- `npm run check`, `npm test`, `npm run test:browser` pass. The `Game.view` change also has a unit test for who receives `fiendItems`.
- Frame time in a crowded base is no worse than before the change.

## Redraw the drafts

`node tools/refresh-drafts.mjs` rewrites everything in `art/refresh/`: the sheets, and and one GLB per item, building and unit. Each GLB has a node per form, at that form's last level, so every part is in it. The Mole has a node per level. The shapes are in `tools/refresh-models.mjs`. The GLBs are plain studies for tracing the silhouette. They have no `Team` slots, rank nodes or clips. The Fiend in the sheets is the finished model with its armour removed by colour, not a new model.

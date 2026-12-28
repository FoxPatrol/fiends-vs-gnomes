# Plan: Quills

A fan of long porcupine spikes, strapped to the back of the hand. It replaces the look of the War Claws. The item adds damage, has 14 levels, and gets a new form every six levels.

Read `art/BLENDER.md` first. This file only holds what is special about this asset.

## Approved design

Q3 Crown from the [equipped concepts](../effigy-quills-equipped.png). [Fiend](preview.png) · [Hounds](hounds.png) · [Shop](shop.png)

## Look

- **Five spikes in a fan**, all from one base. The middle one is the longest, the outer two are the shortest and lean out the most.
- Each spike is round, thick at the base and ends in a sharp point, with a slight curve. Four to six sides are enough.
- **A strap** holds them: one wide dark band around the palm, with a raised pad on the back of the hand where the spikes start.
- Crown (Q3) points forward over the fingers or toes in the direction of the strike. The middle point extends farthest.
- His own gold claws stay bare. Nothing covers the fingers.

| Form | Levels | Spikes | Tips | Middle spike |
|---|---|---|---|---|
| 1 | 1 to 6 | bone white | black, the last quarter | about 0.65 tiles |
| 2 | 7 to 12 | black | violet, the last third | about 0.72 tiles |
| 3 | 13 and 14 | black | burning orange, the last third | about 0.79 tiles |

Forms 2 and 3 may also have thicker spikes. The number stays five, so the item is always recognized as the same one.

Form 1 must be told from form 2 by color, and form 2 from form 3 by color and length, at 32 pixels per tile from above.

## How it is worn

- One item: right hand. Two or more: both hands, the best level on the right. The game already does this.
- Wraps sit nearer the elbow, behind the palm strap.

## Files and nodes

Keep the old file and node names. Then the game needs no code change.

| Body | Builder | Output | Nodes |
|---|---|---|---|
| Fiend | `tools/build_fiend_claws.py` | `fiend-claws` | `Claw1.L`, `Claw2.L`, `Claw3.L` |
| Three Hounds | `tools/build_hound_claws.py` | `hellhound-claws`, `mastiff-claws`, `two-heads-claws` | the same |

- Both builders use `tools/quills.py` for the shared crown and points. The same files also hold `Bracer1.L` and `Bracer2.L`: keep their shape, their nodes and their place.
- List only the `.L` nodes. The pipeline makes the `.R` ones.
- No clips. The part moves with the hand bone (`Grip`).

## Place and size on the Fiend

Blender axes: Z up, front is −Y, 1 unit is 1 tile. These are the points in `tools/build_nightstalker.py`. The builder lowers everything by `DROP`, as it does now.

- Wrist, where the node turns: `(.89, -.19, .875)`. Leave it as it is.
- Palm: from `(.885, -.19, .968)` down to `(.945, -.30, .66)`, about 0.1 to 0.2 thick. The strap goes around its middle, near `z = .82`.
- The rest pose points the fingers down and forward. Check the longest form against the floor through Walk and both strikes.

## Place and size on the Hounds

- Same design, scaled to the paw. The points per body are in `BODIES` in `tools/build_hound_claws.py`.
- Fit the strap around the paw and clear the ground through the stride.
- Make the middle spike about as long as the paw is wide in form 1, and longer in each form, in the same steps as on the Fiend.
- No spike may go into the ground or into the chest.

## Limits

- Triangles: keep each file under the limit its builder already passes (2600 for the Fiend's file). That counts all three forms, both sides and the Bracers.
- At most 6 colors per file, and the Bracers count too: bone `#e6dcc0`, iron `#66768a`, night `#3b3560` (also the strap), violet `#a65cff`, black `#221d2c`, orange `#ff7a26`.
- Bone replaces the old light gray `#a9b8c0`, so the trim of the first Bracers turns from gray to bone. Show this to the user.
- Spikes are at least 0.02 thick until just before the point.

## Icon

The same fan with the tips up, a little to the side, with the strap at the bottom.

- The `claw` row sets the camera angles in `tools/item-icons.ts`. Run `node tools/item-icons.ts`.
- It writes `src/client/icons/claw-1.png` to `claw-3.png`. The three must be easy to tell apart at 32 pixels.

## Verification

The model test samples both hands and all three forms at 48 Hz across every animation of the Fiend and the three Hounds. It fails if any part of the Quills goes below ground. Run `node --test test/fiend.test.ts test/models.test.ts` after rebuilding.

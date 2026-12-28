# Plan: Effigy

A small straw doll of the Fiend that hangs from his right horn. It replaces the Cloak of Immunity: after a Snare or Hex, he stays immune 3 seconds longer. The doll takes the curse for him. The item has one level, so there is one form.

Read `art/BLENDER.md` first. This file only holds what is special about this asset.

## Approved design

E1 Patchwork from the [equipped concepts](../effigy-quills-equipped.png). [Horn attachment](preview.png) · [Full Fiend](../fiend-quills/fiend.png)

## Look

- **A chubby straw doll of the Fiend.** Big round head, about half of the doll. Short body, two stub arms held out, two stub legs.
- **Two tiny dark horns** on the head, so it reads as him.
- **Two stitched yellow eyes**, large and slanted like his. No mouth.
- **Plum cloth** wrapped around the body, with a torn hem. It keeps the color of the old cloak.
- **One gold pin** stuck in the chest, with a big round head. It is the brightest point.
- Straw ends stick out at the hands and feet as three or four thick tufts. No thin straws.
- **A short rope** goes from the top of the head to a loop around the horn.

It should look cute and a little creepy.

## How it is worn

- On his **right** horn, which is at −X. The Ring of Sight sits on the left horn, and both can be worn together.
- It hangs outside the head, behind the ear and clear of the shoulder.
- It is not a cape, so his tail and back spikes show again.

## File and node

| What | Value |
|---|---|
| Slug and output | `fiend-effigy` |
| Builder | `fiend_effigy` in `tools/build_fiend_small_gear.py`, next to `fiend_ring` |
| Node | `Effigy1`, with its point at `HEAD`, as `Ring1` has |
| Bone in the game | `Head` |
| Clips | none |

It is on one side only, so pass every part through `uneven`, as `fiend_ring` does. Don't use a `.L` node.

## Place and size

Blender axes: Z up, front is −Y, 1 unit is 1 tile. These are the points in `tools/build_nightstalker.py`. The builder lowers everything by `DROP`, as it does now.

- Right horn, thick part: from `(-.48, .035, 2.65)` to `(-.535, .265, 2.75)`, about 0.1 thick. The loop goes here.
- Right ear: ends at `(-.68, -.12, 2.31)`. Stay behind it.
- Head: about 0.65 wide and 0.42 high.
- Doll: about 0.45 high from head to feet and 0.30 wide. Rope: about 0.10 long between the loop and the doll.
- Keep a gap of at least 0.03 to the head, ear and shoulder.

**Trap: he keeps his head tilted.** In Idle, the `Head` bone turns −25 degrees around X, which swings the lower end of a hanging part to the front. Model the doll in the rest pose with its feet about 25 degrees to the back, so it hangs straight down in Idle. Judge it in Idle, not in the rest pose. In Walk the head tilts further, and the doll may swing with it.

## Limits

- Triangles: 900 at most.
- At most 6 colors: straw `#d9b25f`, plum `#6b2f5c`, black `#221d2c` (horns), eye yellow `#ffd84a`, gold `#e0a030` (pin), rope brown `#7a5534`. If the builder already has a color for gold or black, use that one.
- Nothing thinner than 0.02. Make the rope 0.03 to 0.04.

## Icon

The doll from the front, straight, filling the frame, with a short end of rope on top.

- In `tools/item-icons.ts`, use the `effigy` row (model `effigy`, node `Effigy#`, 1 form). Then run `node tools/item-icons.ts`.
- It writes `src/client/icons/effigy-1.png`. The horns, eyes and pin must read at 32 pixels.

## In the game

The simulation keeps the `Cloak` key. The client loads `fiend-effigy.glb`, attaches `Effigy1` to the head and uses `effigy-1.png` in the shop and inventory. Only armour hides the back spikes.

## Verification

The Fiend test verifies that `Effigy1` belongs to `Head`, appears alongside the Ring and leaves the tail and back spikes visible. The doll and the ring follow the head throughout the animations. Run `node --test test/fiend.test.ts test/models.test.ts` after rebuilding.

# Build the Gold Seam

Read the [shared Blender instructions](../BLENDER.md) first. Work from the repository root with `slug=gold-seam`. Compare the [study](draft.png), [draft mesh](draft.glb) and [finished Demon](../imp-demon/preview.png). Deliver just this asset.

**Terrain** · $ cell. Aim for 1 wide and 1.75–2.2 high.

## Model

Use the same slate base as the crystal deposit. Grow three amber masses with broad clipped tops, warm ochre shadows and buttery highlights. Keep one dominant upright vein and two staggered wedges. Make the profile blockier than the ice shards.

## Rig and pivots

One centered, grounded mesh for instancing. Zero bones, separate moving parts or clips. Seat wedges in the base with visible stone between them. Pivot on the center of the cell.

## Motion at 24 fps

Stationary and persistent while mined. Test instance yaw without changing the deposit identity. Keep payout effects external.

## Acceptance shot

Place beside Crystal Seam and Gold Pickup. Check that the cropped vein tops still read in grayscale, the deposit clearly belongs to the terrain and a nearby Mote remains visible.

## Return

Build with `tools/build_gold_seam.py`. Save `art/gold-seam/source.blend`, `src/client/models/gold-seam.glb` and `art/gold-seam/preview.png`. Include `motion.mp4` beside the sheet for animated work. Report the reloaded GLB measurements, clip and node names, test results and any runtime hooks still needed. Follow the shared export and review checks.

# Build the Gold Pickup

Read the [shared Blender instructions](../BLENDER.md) first. Work from the repository root with `slug=gold-pickup`. Compare the [study](draft.png), [draft mesh](draft.glb) and [finished Ravager](../ravager/preview.png). Deliver just this asset.

**Pickups** · Ordinary drop, cache=false. Aim for 0.6 wide and 0.5 high.

## Model

Stack five thick offset coins with alternating amber edges and yellow faces. Lean one coin against the stack, with a large embossed diamond facing out and up. Use a dark contact edge under the stack.

## Rig and pivots

One centered, grounded mesh for instancing. Zero bones, separate moving parts or clips. Place the origin under the stack and seat the leaning coin on the same plane. Keep the diamond proud of the face.

## Motion at 24 fps

Hold still until collected. Preview instant removal under a passing Warden. The client owns the ring and value label.

## Acceptance shot

Test inside the existing radius 0.29 ring beside a Gold Seam. Keep a circular coin face legible at board angle. Check that the stack disappears cleanly when the drop is removed.

## Return

Build with `tools/build_gold_pickup.py`. Save `art/gold-pickup/source.blend`, `src/client/models/gold-pickup.glb` and `art/gold-pickup/preview.png`. Include `motion.mp4` beside the sheet for animated work. Report the reloaded GLB measurements, clip and node names, test results and any runtime hooks still needed. Follow the shared export and review checks.

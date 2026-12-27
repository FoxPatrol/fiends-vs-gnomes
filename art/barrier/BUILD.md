# Build the Barrier

Read the [shared Blender instructions](../BLENDER.md) first. Work from the repository root with `slug=barrier`. Compare the [study](draft.png), [draft mesh](draft.glb) and [finished Ravager](../ravager/preview.png). Deliver just this asset.

**Structures** · Temporary 2 × 2 obstruction with a six-second lifetime. Aim for 2.5 high.

## Model

Arrange two offset rows of ice and violet crystal blades on a shallow purple seal. Make the center pair tallest and keep the lower half dense enough to read as blocked. Use opaque light-facing facets and dark inner planes.

## Rig and pivots

Zero bones. Use a static Seal with three rigid groups Center, Inner and Outer pivoted at their respective shard bases. Pair front and rear blades by height. Keep all tips inside the footprint.

## Motion at 24 fps

Preview procedural Rise over 0–6, scaling local heights from 0.05 to 1 with center first and outer pair two frames later. Hold through frame 138 and reverse to 144 for Expire. Export full-size resting nodes. Allow immediate removal at any time. No gameplay delay or baked timer.

## Acceptance shot

Compare against Wall and Crystal Seam on the same board. Freeze at rise, full height and collapse. Verify the seal covers the blocked area from frame zero and the blades never slide sideways.

## Return

Build with `tools/build_barrier.py`. Save `art/barrier/source.blend`, `src/client/models/barrier.glb` and `art/barrier/preview.png`. Include `motion.mp4` beside the sheet for animated work. Report the reloaded GLB measurements, clip and node names, test results and any runtime hooks still needed. Follow the shared export and review checks.

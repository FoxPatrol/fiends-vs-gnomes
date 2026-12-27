# Build the Market

Read the [shared Blender instructions](../BLENDER.md) first. Work from the repository root with `slug=market`. Compare the [study](draft.png), [draft mesh](draft.glb) and [finished Ravager](../ravager/preview.png). Deliver just this asset.

**Structures** · 4 × 4 tiles, three levels. Aim for 3.2 high.

## Model

Build an open stall with red stepped roof and a forward-sloping scalloped red and ivory awning. Group the produce into three broad mint, red and gold piles on the counter. Recess the shop interior and give the canvas a visible underside.

## Rig and pivots

Static mesh, zero bones and zero actions. Join posts, counter, produce and awning. Put Team on the plinth and Tier on the canopy edging. Leave stripes untinted.

## Motion at 24 fps

Keep the finished structure still. Preview construction and ghost tint using the shared state checks. Keep the canopy taut and goods stationary during trades.

## Acceptance shot

Frame beside Hearth and Depot. Check that stripes survive downsampling, the counter is visible under the canopy and the front posts fit inside the footprint.

## Return

Build with `tools/build_market.py`. Save `art/market/source.blend`, `src/client/models/market.glb` and `art/market/preview.png`. Include `motion.mp4` beside the sheet for animated work. Report the reloaded GLB measurements, clip and node names, test results and any runtime hooks still needed. Follow the shared export and review checks.

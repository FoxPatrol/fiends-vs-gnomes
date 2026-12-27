# Build the Granary

Read the [shared Blender instructions](../BLENDER.md) first. Work from the repository root with `slug=granary`. Compare the [study](draft.png), [draft mesh](draft.glb) and [finished Ravager](../ravager/preview.png). Deliver just this asset.

**Structures** · 2 × 2 tiles. Aim for 2.7 high.

## Model

Build a round oak silo with alternating staves, dark hoops, a two-step straw cone and a recessed hatch. Spread three bright wheat kernels in a fan over the hatch. Keep the roof diameter below two tiles.

## Rig and pivots

Static mesh, zero bones and zero actions. Join hoops, stave shell, hatch and thatch. Use Team on a narrow foundation band. Keep the grain gold.

## Motion at 24 fps

Keep the finished structure still. Preview construction and ghost tint using the shared state checks. The change in Mote capacity has no physical moving part.

## Acceptance shot

Compare the circular roof with Hall and Lantern in a dense base. Verify the hoops sit against the barrel without flicker and the wheat badge remains visible.

## Return

Build with `tools/build_granary.py`. Save `art/granary/source.blend`, `src/client/models/granary.glb` and `art/granary/preview.png`. Include `motion.mp4` beside the sheet for animated work. Report the reloaded GLB measurements, clip and node names, test results and any runtime hooks still needed. Follow the shared export and review checks.

# Build the Hearth

Read the [shared Blender instructions](../BLENDER.md) first. Work from the repository root with `slug=hearth`. Compare the [study](draft.png), [draft mesh](draft.glb) and [finished Ravager](../ravager/preview.png). Deliver just this asset.

**Structures** · 4 × 4 tiles, ten levels. Aim for 3.5 high.

## Model

Build a warm timber home on a stepped stone base. Frame the recessed door with a golden diamond. Stack three overlapping burnt-orange roof courses with bright ridge planes. Offset a dark-mouthed chimney behind the central gold finial. Widen the roof emblem until it reads from above.

## Rig and pivots

Static mesh, zero bones and zero actions. Join the chimney, roof and foundation. Reserve Team on the sill and Tier on the ridge bands. Keep gold windows independent of tint.

## Motion at 24 fps

Keep the finished structure still. Preview construction and ghost tint using the shared state checks. Use painted amber recesses for warmth. Keep income ticks, smoke and sale cache outside the mesh.

## Acceptance shot

Compare levels 1 and 10 using trim mockups. Frame the Hearth behind a Wall beside a Market. Check that the gold peak and chimney remain separate at small scale.

## Return

Build with `tools/build_hearth.py`. Save `art/hearth/source.blend`, `src/client/models/hearth.glb` and `art/hearth/preview.png`. Include `motion.mp4` beside the sheet for animated work. Report the reloaded GLB measurements, clip and node names, test results and any runtime hooks still needed. Follow the shared export and review checks.

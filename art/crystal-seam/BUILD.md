# Build the Crystal Seam

Read the [shared Blender instructions](../BLENDER.md) first. Work from the repository root with `slug=crystal-seam`. Compare the [study](draft.png), [draft mesh](draft.glb) and [finished Ravager](../ravager/preview.png). Deliver just this asset.

**Terrain** · * cell. Aim for 0.95 wide and 1.75–2.5 high.

## Model

Nest three long, double-ended cyan crystals in a low slate matrix. Splay the shorter shards away from a tall cool-blue center. Cut a narrow white ridge on one side and deep cobalt facets beneath. Eliminate the floating gap under tips.

## Rig and pivots

One centered, grounded mesh for instancing. Zero bones, separate moving parts or clips. Anchor beneath the matrix and bury the lower points in stone. Preserve a clear top triangle from all yaw angles.

## Motion at 24 fps

Stationary through mining. Variation comes from instance rotation and height. Leave all work motion to the Mote.

## Acceptance shot

Frame a Mote at an adjacent cell. Compare the uneven cluster with the regular paired rows of Barrier and the squat Gold Seam in fog.

## Return

Build with `tools/build_crystal_seam.py`. Save `art/crystal-seam/source.blend`, `src/client/models/crystal-seam.glb` and `art/crystal-seam/preview.png`. Include `motion.mp4` beside the sheet for animated work. Report the reloaded GLB measurements, clip and node names, test results and any runtime hooks still needed. Follow the shared export and review checks.

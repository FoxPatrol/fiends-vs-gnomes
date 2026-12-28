# Build the Ramp Beacon

Read the [shared Blender instructions](../BLENDER.md) first. Work from the repository root with `slug=ramp-beacon`. Compare the [study](draft.png), [draft mesh](draft.glb) and [finished Demon](../imp-demon/preview.png). Deliver just this asset.

**Terrain** · One marker, four per ramp. Target 0.55 wide and 1.75 high.

## Model

Build a short dark post with a flared foot, two brass bands and a small amber spear-shaped lens. Widen the study shaft toward the renderer proportions. Keep the upper rim darker than the lens.

## Rig and pivots

One centered, grounded mesh for instancing. Zero bones, separate moving parts or clips. Origin at the foot center. Allow a short inset skirt below zero if needed to meet sloping ground. Record any inset.

## Motion at 24 fps

Stationary. Match each foot to its own ramp height. Keep all posts vertical and the amber tip fixed.

## Acceptance shot

Preview at rampPoint depths 0.12 and 2.88 with offsets −0.03 and 4.03. Look uphill and downhill. Confirm four independent bases and a clear central lane.

## Return

Build with `tools/build_ramp_beacon.py`. Save `art/ramp-beacon/source.blend`, `src/client/models/ramp-beacon.glb` and `art/ramp-beacon/preview.png`. Include `motion.mp4` beside the sheet for animated work. Report the reloaded GLB measurements, clip and node names, test results and any runtime hooks still needed. Follow the shared export and review checks.

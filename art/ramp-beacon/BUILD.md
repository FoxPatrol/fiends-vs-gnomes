# Build the Ramp Beacon

Read the [shared Blender instructions](../BLENDER.md) first. Work from the repository root with `slug=ramp-beacon`. Use [Highland Road](preview.png) as the current reference. The original wooden post study is superseded.

**Terrain** · One marker, four per ramp. Target 0.78 wide and 1.75 high above ground.

## Model

Build a tapered stone plinth with linked diamonds on all four faces. Frame the amber panes with dark corner posts under a chamfered slate roof. Extend the foot 0.65 tiles below ground to meet sloping corners.

## Rig and pivots

One centered, grounded mesh for instancing. Zero bones, separate moving parts or clips. Origin at the foot center. Allow a short inset skirt below zero if needed to meet sloping ground. Record any inset.

## Motion at 24 fps

Stationary. Match each foot to its own ramp height. Keep all posts vertical and the amber light fixed.

## Acceptance shot

Preview at rampPoint depths 0.12 and 2.88 with offsets −0.03 and 4.03. Look uphill and downhill. Confirm four independent bases and a clear central lane.

## Return

Build with `tools/build_ramp_beacon.py`. Save `art/ramp-beacon/source.blend`, `src/client/models/ramp-beacon.glb` and `art/ramp-beacon/preview.png`. Include `motion.mp4` beside the sheet for animated work. Report the reloaded GLB measurements, clip and node names, test results and any runtime hooks still needed. Follow the shared export and review checks.

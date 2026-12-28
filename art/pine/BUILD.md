# Build the Pine

Read the [shared Blender instructions](../BLENDER.md) first. Work from the repository root with `slug=pine`. Compare the [study](draft.png), [draft mesh](draft.glb) and [finished Demon](../imp-demon/preview.png). Deliver just this asset.

**Terrain** · T cell. Aim for 2–3 high with a canopy up to 1.65 wide.

## Model

Plant a short umber trunk beneath three staggered seven-sided skirts. Cut irregular lower boughs, offset each tier slightly and lighten from deep teal to pine green at the tip. Keep the trunk inside one tile.

## Rig and pivots

One centered, grounded mesh for instancing. Zero bones, separate moving parts or clips. Pivot on the trunk axis. Join skirts with enough overlap to hide daylight at eye level.

## Motion at 24 fps

Stationary. Preview seeded yaw and modest height variation per instance. Keep the trunk vertical and avoid per-tree mixers.

## Acceptance shot

Render a grove with a one-tile lane. Check for repeating patterns, bare seams under the canopy and hidden Warden heads at the edge.

## Return

Build with `tools/build_pine.py`. Save `art/pine/source.blend`, `src/client/models/pine.glb` and `art/pine/preview.png`. Include `motion.mp4` beside the sheet for animated work. Report the reloaded GLB measurements, clip and node names, test results and any runtime hooks still needed. Follow the shared export and review checks.

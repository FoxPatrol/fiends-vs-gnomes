# Build the Boulder

Read the [shared Blender instructions](../BLENDER.md) first. Work from the repository root with `slug=boulder`. Compare the [study](draft.png), [draft mesh](draft.glb) and [finished Ravager](../ravager/preview.png). Deliver just this asset.

**Terrain** · # cell. Aim for 1.4 wide and 1.3–2 high.

## Model

Cut a squat slate mass with an off-axis shoulder, one smaller dark fracture and a broad muted moss cap. Use a cool underside and warmer upper planes. Truncate the bottom to sit firmly on the ground.

## Rig and pivots

One centered, grounded mesh for instancing. Zero bones, separate moving parts or clips. Place the origin under the main mass. Keep moss flush with its supporting facet using face color wherever possible.

## Motion at 24 fps

Stationary. Preview randomized yaw and height at both cliff and lowland placements. Keep the broad face grounded.

## Acceptance shot

Build a diagonal rock line at a ramp edge. Check for floating corners and walkable-looking gaps. Compare the top hue with Pine and the silhouette with an ore seam.

## Return

Build with `tools/build_boulder.py`. Save `art/boulder/source.blend`, `src/client/models/boulder.glb` and `art/boulder/preview.png`. Include `motion.mp4` beside the sheet for animated work. Report the reloaded GLB measurements, clip and node names, test results and any runtime hooks still needed. Follow the shared export and review checks.

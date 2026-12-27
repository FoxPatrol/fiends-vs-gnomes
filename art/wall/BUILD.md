# Build the Wall

Read the [shared Blender instructions](../BLENDER.md) first. Work from the repository root with `slug=wall`. Compare the [study](draft.png), [draft mesh](draft.glb) and [finished Ravager](../ravager/preview.png). Deliver just this asset.

**Structures** · 2 × 2 tiles, eighteen levels. Aim for 2 high.

## Model

Fit the plinth to 1.96 square. Build staggered cool stone courses with dark recessed seams, thick coping and four square merlons. Repeat teal shields with brass bosses on opposing sides. Keep the top central gap dark and all geometry inside the cell.

## Rig and pivots

Static mesh, zero bones and zero actions. Place origin at the base center. Join blocks into one body. Reserve Team on shield fields and Tier on coping and reinforcement strips.

## Motion at 24 fps

Keep the finished structure still. Preview construction and ghost tint using the shared state checks. Represent reinforcement by changing trim color and contrast. Leave damage and repair feedback to the renderer.

## Acceptance shot

Test a straight run, an L corner and two sections across a four-tile entrance. Inspect seams and coplanar faces. Put a Warden through a one-tile gap and check that the edge reads clearly.

## Return

Build with `tools/build_wall.py`. Save `art/wall/source.blend`, `src/client/models/wall.glb` and `art/wall/preview.png`. Include `motion.mp4` beside the sheet for animated work. Report the reloaded GLB measurements, clip and node names, test results and any runtime hooks still needed. Follow the shared export and review checks.

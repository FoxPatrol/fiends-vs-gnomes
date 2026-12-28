# Build the Hall

Read the [shared Blender instructions](../BLENDER.md) first. Work from the repository root with `slug=hall`. Compare the [study](draft.png), [draft mesh](draft.glb) and [finished Demon](../imp-demon/preview.png). Deliver just this asset.

**Structures** · 2 × 2 tiles. Aim for 2.8 high.

## Model

Compress the timber house into a compact plum garrison. Cross two broad pale blades over a dark round shield with a gold boss. Lift the insignia onto the forward roof slope and repeat the Sellsword shield rim. Use a strongly recessed door.

## Rig and pivots

Static mesh, zero bones and zero actions. Bind the insignia to the roof geometry with clear depth steps between sword, shield and boss. Put Team on the door surround.

## Motion at 24 fps

Keep the finished structure still. Preview construction and ghost tint using the shared state checks. Keep recruitment effects and fighters out of the building.

## Acceptance shot

Position a Sellsword at the door. Check that both blade tips read against the roof and the shield matches the carried one. Test between two walls for overhang.

## Return

Build with `tools/build_hall.py`. Save `art/hall/source.blend`, `src/client/models/hall.glb` and `art/hall/preview.png`. Include `motion.mp4` beside the sheet for animated work. Report the reloaded GLB measurements, clip and node names, test results and any runtime hooks still needed. Follow the shared export and review checks.

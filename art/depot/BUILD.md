# Build the Depot

Read the [shared Blender instructions](../BLENDER.md) first. Work from the repository root with `slug=depot`. Compare the [study](draft.png), [draft mesh](draft.glb) and [finished Ravager](../ravager/preview.png). Deliver just this asset.

**Structures** · 4 × 4 tiles. Aim for 3.5 high.

## Model

Set a broad, dark loading bay under a layered cobalt roof. Place reinforced oak crates to either side with large diagonal braces. Crown it with three unequal ice shards angled like Mote fins. Give the middle shard the brightest top facet.

## Rig and pivots

Static mesh, zero bones and zero actions. Join the crate braces and sockets to the building. Keep Team on the threshold. Leave the bay center open visually and mark its forward midpoint in the handoff.

## Motion at 24 fps

Keep the finished structure still. Preview construction and ghost tint using the shared state checks. Training and shaft-builder inventory are game state. Keep spawned units and counters separate.

## Acceptance shot

Place a Cart at the threshold and a Mote above one crate. The bay, crystal crest and worker should be easy to distinguish. Check that the crest looks mounted from all sides.

## Return

Build with `tools/build_depot.py`. Save `art/depot/source.blend`, `src/client/models/depot.glb` and `art/depot/preview.png`. Include `motion.mp4` beside the sheet for animated work. Report the reloaded GLB measurements, clip and node names, test results and any runtime hooks still needed. Follow the shared export and review checks.

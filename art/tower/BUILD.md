# Build the Tower

Read the [shared Blender instructions](../BLENDER.md) first. Work from the repository root with `slug=tower`. Compare the [study](draft.png), [draft mesh](draft.glb) and [finished Ravager](../ravager/preview.png). Deliver just this asset.

**Structures** · 2 × 2 tiles, thirteen levels. Aim for 3.7 high.

## Model

Taper a cool masonry shaft into a broad stepped teal and brass crown. Frame a large ice-blue crystal with four low iron prongs and echo the crystal on the front. Keep the top open with a clear dark gap under the floating point.

## Rig and pivots

Use rigid nodes, zero bones. Base stays fixed. Parent Crystal to a socket centered on its vertical axis at the gem midpoint. Keep the crown out of its swept radius. Reserve Team on the rim and Tier on the prong bands.

## Motion at 24 fps

Keep continuous spin procedural, about 1 radian/s around Blender Z. Author Fire 0–10 once on Crystal local height only, rise 0.08 at 2, recoil 0.05 below rest at 4 and settle by 10. Spin the socket independently. For 0.2 s fire intervals test a compressed recoil. Supply a shot origin at the crystal center. Leave bolts external.

## Acceptance shot

Compare a crowded line with Lanterns behind a Wall. Scrub a full revolution during repeated Fire. Check every prong, the clear muzzle and the silhouette at the lowest construction height.

## Return

Build with `tools/build_tower.py`. Save `art/tower/source.blend`, `src/client/models/tower.glb` and `art/tower/preview.png`. Include `motion.mp4` beside the sheet for animated work. Report the reloaded GLB measurements, clip and node names, test results and any runtime hooks still needed. Follow the shared export and review checks.

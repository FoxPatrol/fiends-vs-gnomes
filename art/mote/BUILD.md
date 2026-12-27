# Build the Mote

Read the [shared Blender instructions](../BLENDER.md) first. Work from the repository root with `slug=mote`. Compare the [study](draft.png), [draft mesh](draft.glb) and [finished Ravager](../ravager/preview.png). Deliver just this asset.

**Units and transport** · 1 tile. Aim for 1.2 high with the center near 0.88.

## Model

Build a floating sapphire spindle with a brass equator, bright forward lens and twin pale fins. Cut a broad highlight plane into the upper half. Leave air between fins and core. Use one compact silhouette for eight worker levels.

## Rig and pivots

Root → Float → Core, Fin.L and Fin.R. Bind lens and band to Core. Place fin pivots at the inner roots. Use rigid pieces and keep the lower point above the ground.

## Motion at 24 fps

Idle 0–30 loop with ±0.15 bob and a small fin flutter. Glide 0–24 loop, bank forward 10 degrees and sweep fins back. Mine 0–24 loop facing an adjacent seam, open fins at 6, dip lens toward ore at 12, recoil at 16 and return by 24. Do not animate resource payouts.

## Acceptance shot

Show mining beside both * and $ cells. Check several workers together with staggered phases. Keep the lens visible and the tips clear of neighboring ore. The worker must read as mobile next to a static crystal.

## Return

Build with `tools/build_mote.py`. Save `art/mote/source.blend`, `src/client/models/mote.glb` and `art/mote/preview.png`. Include `motion.mp4` beside the sheet for animated work. Report the reloaded GLB measurements, clip and node names, test results and any runtime hooks still needed. Follow the shared export and review checks.

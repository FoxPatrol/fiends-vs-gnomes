# Build the Warden

Read the [shared Blender instructions](../BLENDER.md) first. Work from the repository root with `slug=warden`. Compare the [study](draft.png), [draft mesh](draft.glb) and [finished Ravager](../ravager/preview.png). Deliver just this asset.

**Units and transport** · 1 tile. Aim for 2.1 high plus staff tip.

## Model

Give the builder a swept mint hood, dark recessed face, two warm eye slits and long ivory ears. Layer a teal split tunic over short boots with a brass hem and belt buckle. Set the gold staff head clear of the ear in the overhead view. Keep the free glove visible against the coat.

## Rig and pivots

Use the 15-bone biped plus Staff under Grip.L at the palm. Bind the hood and ears to Head, buckle and upper skirt to Pelvis, lower split panels to their respective thighs. Leave room inside the hem for a high knee.

## Motion at 24 fps

Idle 0–48 loop, breathe 0.02 and glance toward the staff at 24. Walk 0–24 loop with light quick steps, free arm counter-swing and staff nearly vertical. Build 0–20 once, look down and lift the grip at 4, reach forward at 8, tap the staff butt beside the leading boot at 10, settle by 20. Use for placement or repair when signaled. Keep the tip above ground during travel.

## Acceptance shot

Walk down a single open tile between two walls. Inspect both passing poses for boot breakthrough. Show Build beside a foundation and compare local mint and allied blue versions with the Sellsword.

## Return

Build with `tools/build_warden.py`. Save `art/warden/source.blend`, `src/client/models/warden.glb` and `art/warden/preview.png`. Include `motion.mp4` beside the sheet for animated work. Report the reloaded GLB measurements, clip and node names, test results and any runtime hooks still needed. Follow the shared export and review checks.

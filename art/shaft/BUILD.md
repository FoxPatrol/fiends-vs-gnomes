# Build the Shaft

Read the [shared Blender instructions](../BLENDER.md) first. Work from the repository root with `slug=shaft`. Compare the [study](draft.png), [draft mesh](draft.glb) and [finished Ravager](../ravager/preview.png). Deliver just this asset.

**Structures** · Levels 1, 2–6 and 7–8 occupy 1, 2 and 4 tiles per side respectively.

## Model

Build a one-tile stone curb around a dark recessed pit. Brace twin oak uprights with diagonal beams, cap with a broad lintel and suspend a gold-filled bucket on a thick rope. Target 1.2 high at level 1. Preview horizontal scales 1/2/4 and height scales 1/1.6/2.5. Keep the base centered as it grows.

## Rig and pivots

Zero bones. Fixed Frame with children Spool, Rope and Bucket. Set Spool origin on horizontal X axle, Rope origin at upper tangent and Bucket origin at handle. Parent the gold to Bucket. Keep Team on the curb and Tier on spool collars.

## Motion at 24 fps

Drive one procedural 72-frame cycle in the preview. Lift bucket 0.22 local units over 0–28, pause through 36, lower by 64 and rest to 72. Shorten rope by the same amount and wind axle by travel / radius radians. Export resting nodes without actions for instancing. Record local rope length and radius.

## Acceptance shot

Show all three sizes beside a Warden and scrub both travel extremes. Rope stays taut, bucket clears curb and spool, and no part breaches the one-tile footprint.

## Return

Build with `tools/build_shaft.py`. Save `art/shaft/source.blend`, `src/client/models/shaft.glb` and `art/shaft/preview.png`. Include `motion.mp4` beside the sheet for animated work. Report the reloaded GLB measurements, clip and node names, test results and any runtime hooks still needed. Follow the shared export and review checks.

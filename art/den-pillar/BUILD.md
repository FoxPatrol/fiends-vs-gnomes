# Build the Den Pillar

Read the [shared Blender instructions](../BLENDER.md) first. Work from the repository root with `slug=den-pillar`. Compare the [study](draft.png), [draft mesh](draft.glb) and [finished Demon](../imp-demon/preview.png). Deliver just this asset.

**Terrain** · One of four corner markers. Target 0.96 wide and 9.8 high: tall and thin, 1.75 times the Fiend (user, 2026-12-29).

## Model

Taper a plum shaft between dark forged collars. Cradle a hot orange diamond between two outward ivory horns. Use a deep red lower gem facet and a pale tip. Echo the Fiend horn taper and iron edge colors.

## Rig and pivots

One centered, grounded mesh for instancing. Zero bones, separate moving parts or clips. Pivot at the foot center. Seat horns in the upper collar and socket the diamond into the crown. Export only one pillar.

## Motion at 24 fps

Stationary. The renderer places four instances around the Den and paints the floor rings independently.

## Acceptance shot

Preview all four at center offsets (±5, ±5) with the Fiend in the middle. Confirm horns remain separate from the gem, the center stays open and the marker differs from a gold beacon.

## Return

Build with `tools/build_den_pillar.py`. Save `art/den-pillar/source.blend`, `src/client/models/den-pillar.glb` and `art/den-pillar/preview.png`. Include `motion.mp4` beside the sheet for animated work. Report the reloaded GLB measurements, clip and node names, test results and any runtime hooks still needed. Follow the shared export and review checks.

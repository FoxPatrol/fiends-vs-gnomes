# Build the Shade

Read the [shared Blender instructions](../BLENDER.md) first. Work from the repository root with `slug=shade`. Compare the [study](draft.png), [draft mesh](draft.glb) and [finished Ravager](../ravager/preview.png). Deliver just this asset.

**Units and transport** · 1 tile. Aim for 2.25 high including hover clearance.

## Model

Shape a hollow indigo hood around a near-black face with two ice eyes. Echo the Warden hood tip. Taper the violet body into floating facets with a bright chest shard and two detached icy wisps. Use opaque color separation for readability.

## Rig and pivots

Root at ground → Float at chest. Parent Head, Tail, Wisp.L and Wisp.R to Float. Pivot Tail below the chest and wisps at their inner ends. Eyes follow Head. Maintain at least 0.1 clearance at the lowest point.

## Motion at 24 fps

Idle 0–30 loop, bob ±0.12 with delayed tail and opposing wisp arcs. Glide 0–24 loop, lean forward 12 degrees, lift the tail back and trail the wisps. Cast 0–18 once for Hex, Veil, Surge or Haste. Draw wisps in at 4, fan them out around the chest at 8, settle at 18. Keep spell-specific effects external.

## Acceptance shot

Show a complete bob and a side-on Glide to Cast transition. Check that the eyes remain distinct against fog and the wisps never read as planted legs.

## Return

Build with `tools/build_shade.py`. Save `art/shade/source.blend`, `src/client/models/shade.glb` and `art/shade/preview.png`. Include `motion.mp4` beside the sheet for animated work. Report the reloaded GLB measurements, clip and node names, test results and any runtime hooks still needed. Follow the shared export and review checks.

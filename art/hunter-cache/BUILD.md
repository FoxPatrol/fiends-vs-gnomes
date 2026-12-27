# Build the Hunter Cache

Read the [shared Blender instructions](../BLENDER.md) first. Work from the repository root with `slug=hunter-cache`. Compare the [study](draft.png), [draft mesh](draft.glb) and [finished Ravager](../ravager/preview.png). Deliver just this asset.

**Pickups** · Sold Hearth drop, cache=true. Aim for 0.85 wide and 0.7 high.

## Model

Build a low plum chest with arched wood lid, two dark iron straps edged in brass and a large red diamond clasp. Carry the red accent onto the lid for overhead visibility. Break the lid seam with a deep shadow.

## Rig and pivots

One centered, grounded mesh for instancing. Zero bones, separate moving parts or clips. Center on the base, fuse lid and straps for export and keep clasp clear of the seam. Use the same geometry for every value.

## Motion at 24 fps

Keep closed. Preview immediate removal on Ravager or Thrall collection. The simulation owns value and eligibility. Skip opening or loot animations.

## Acceptance shot

Place near ordinary coins on the former Hearth footprint. Check that the red lock and arch survive at game zoom. Show the chest under a passing hunter with room for its value label.

## Return

Build with `tools/build_hunter_cache.py`. Save `art/hunter-cache/source.blend`, `src/client/models/hunter-cache.glb` and `art/hunter-cache/preview.png`. Include `motion.mp4` beside the sheet for animated work. Report the reloaded GLB measurements, clip and node names, test results and any runtime hooks still needed. Follow the shared export and review checks.

# Build the Library

Read the [shared Blender instructions](../BLENDER.md) first. Work from the repository root with `slug=library`. Compare the [study](draft.png), [draft mesh](draft.glb) and [finished Ravager](../ravager/preview.png). Deliver just this asset.

**Structures** · 4 × 4 tiles. Aim for 3.7 high.

## Model

Flank a violet roof with two pale masonry turrets and pointed purple caps. Make an open ivory book the largest roof detail. Split the pages into two angled masses with gold corners and a deep central crease. Seat a small amethyst above the spine.

## Rig and pivots

Static mesh, zero bones and zero actions. Join page blocks to a dark cover and support the jewel on a short setting. Reserve Team on column collars. Keep the ivory pages neutral.

## Motion at 24 fps

Keep the finished structure still. Preview construction and ghost tint using the shared state checks. Use a bright facet on the jewel for the unlock theme. Hold the book open.

## Acceptance shot

Look straight down and at board angle. Both pages must read as a book without tiny text. Compare its paired turrets with the single roof of the Lantern.

## Return

Build with `tools/build_library.py`. Save `art/library/source.blend`, `src/client/models/library.glb` and `art/library/preview.png`. Include `motion.mp4` beside the sheet for animated work. Report the reloaded GLB measurements, clip and node names, test results and any runtime hooks still needed. Follow the shared export and review checks.

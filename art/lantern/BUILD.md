# Build the Lantern

Read the [shared Blender instructions](../BLENDER.md) first. Work from the repository root with `slug=lantern`. Compare the [study](draft.png), [draft mesh](draft.glb) and [finished Demon](../imp-demon/preview.png). Deliver just this asset.

**Structures** · 2 × 2 tiles. Aim for 4 high.

## Model

Build a slender stone watchlight with four thin dark uprights, a gold suspended lens, teal conical cap and warm inset badge. Make the cap narrower than the gallery so the amber lens shows from above. Keep the roof outline continuous.

## Rig and pivots

Zero bones. Join the post, cage and roof. Separate Lens at its vertical centerline. Leave a generous gap around every facet. Team goes on the lower collar.

## Motion at 24 fps

No baked actions. Preview a smooth 1 radian/s vertical lens rotation in the viewer. Keep cage and cap fixed. Detection range, visibility and light effects belong to the game.

## Acceptance shot

Pair with a Tower at board angle. A warm enclosed lantern and open blue weapon should be distinguishable in grayscale by roof shape alone. Verify the lens clears all uprights.

## Return

Build with `tools/build_lantern.py`. Save `art/lantern/source.blend`, `src/client/models/lantern.glb` and `art/lantern/preview.png`. Include `motion.mp4` beside the sheet for animated work. Report the reloaded GLB measurements, clip and node names, test results and any runtime hooks still needed. Follow the shared export and review checks.

# Build the Cart

Read the [shared Blender instructions](../BLENDER.md) first. Work from the repository root with `slug=cart`. Compare the [study](draft.png), [draft mesh](draft.glb) and [finished Ravager](../ravager/preview.png). Deliver just this asset.

**Units and transport** · 1 tile for all three capacities. Target body width 0.95 and overall length about 1.5.

## Model

Shorten the draft drawbars for tight corners. Build a chunky oak bed with teal end boards, dark iron tires, brass hubs and asymmetric spoke highlights. Keep an open load well and isolate a Passenger panel for the occupied gold tint. Use trim bands for capacity.

## Rig and pivots

Root → Chassis and four independent Wheel.FL, Wheel.FR, Wheel.BL, Wheel.BR bones at axle centers. Local X runs through both hubs. Weight bed, shafts and panel to Chassis. Wheels share radius r and touch Z=0. Keep wheel bones independent of bed bounce.

## Motion at 24 fps

Idle is the rest pose. Roll 0–24 loop, rotate every wheel one full forward turn with linear quarter keys at 0/6/12/18/24, add 0.02 bed bounce twice per turn. Record r for distance / (2πr) cycles. Jump 0–16 once, compress bed at 2, pitch nose up at 6, down at 10, absorb landing at 12 and settle. Lift the whole assembly locally by 0.25 at 7. The simulation changes cell instantly. Keep horizontal travel external.

## Acceptance shot

Show one circumference of travel with a marked spoke and no sliding. Test occupied and empty, then jump and stop. Check that no wheel sinks, clips the rail or spins backward on landing.

## Return

Build with `tools/build_cart.py`. Save `art/cart/source.blend`, `src/client/models/cart.glb` and `art/cart/preview.png`. Include `motion.mp4` beside the sheet for animated work. Report the reloaded GLB measurements, clip and node names, test results and any runtime hooks still needed. Follow the shared export and review checks.

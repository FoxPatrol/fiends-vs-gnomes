# Build the Sellsword

Read the [shared Blender instructions](../BLENDER.md) first. Work from the repository root with `slug=sellsword`. Compare the [study](draft.png), [draft mesh](draft.glb) and [finished Ravager](../ravager/preview.png). Deliver just this asset.

**Units and transport** · 1 tile. Aim for 2.2 high.

## Model

Build a ranged guard. Keep the pale helm, blue tabard, pointed ears, brass-rimmed round shield and gold-tipped casting rod in the study. Add a dark brow, thick shield boss and layered shoulder plates. Give all eleven levels the same stance and outline.

## Rig and pivots

Use the 15-bone biped plus Staff under Grip.L and Shield under Grip.R. Pivot the shield behind the boss and align the handle with the glove. Keep its rim off the knee. Put a small contrasting facet at the rod tip for aiming.

## Motion at 24 fps

Idle 0–48 loop in raised guard. Walk 0–24 loop with short marching steps, shield stable and rod tilted out. Fire 0–12 once, sight along rod at 0, thrust toward target at 2, kick back at 4 and recover by 12. Keep feet planted. For the 0.2 s rapid volley and Surge, test accelerated playback or restart the short recoil on each shot. Leave projectiles to the client.

## Acceptance shot

Show the firing line from above with shield clear of face and tip. Replay five rapid shots and transition straight to Walk. Check for grip slips and cumulative torso twist.

## Return

Build with `tools/build_sellsword.py`. Save `art/sellsword/source.blend`, `src/client/models/sellsword.glb` and `art/sellsword/preview.png`. Include `motion.mp4` beside the sheet for animated work. Report the reloaded GLB measurements, clip and node names, test results and any runtime hooks still needed. Follow the shared export and review checks.

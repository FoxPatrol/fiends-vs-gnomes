# Build the Thrall

Read the [shared Blender instructions](../BLENDER.md) first. Work from the repository root with `slug=thrall`. Compare the [study](draft.png), [draft mesh](draft.glb) and [finished Ravager](../ravager/preview.png). Deliver just this asset.

**Units and transport** · 2 × 2 tiles. Aim for 2.8 high, clearly smaller than Ravager.

## Model

Make a forward-hunched plum hunter with one amber horn, narrow hot eyes, short tusks, iron shoulder studs, wrist wraps and two heavy bare fists. Break symmetry with a battered bracer. Preserve the single-horn silhouette and visible knuckles from above.

## Rig and pivots

Use the 15-bone biped. Grip.L and Grip.R carry closed fists. Pivot shoulders inside the torso and elbows above the wraps. Attach the studs to shoulder caps and horn to Head. Keep neck overlap through full flexion.

## Motion at 24 fps

Idle 0–48 loop, hunched breathing with a small fist clench suggested by wrist roll. Walk 0–24 loop with low hips, broad planted steps and dragging arms. Hit 0–16 once, load right shoulder at 4, twist and drive Grip.R forward at 8, follow through at 10 and uncoil by 16. Counterbalance with left arm and bent lead knee. Face the melee target.

## Acceptance shot

Place next to Ravager and punch a Wall. Check that the fist reaches the near face while both boots stay planted. Verify the horn survives the crouch in silhouette and the fists clear the knees.

## Return

Build with `tools/build_thrall.py`. Save `art/thrall/source.blend`, `src/client/models/thrall.glb` and `art/thrall/preview.png`. Include `motion.mp4` beside the sheet for animated work. Report the reloaded GLB measurements, clip and node names, test results and any runtime hooks still needed. Follow the shared export and review checks.

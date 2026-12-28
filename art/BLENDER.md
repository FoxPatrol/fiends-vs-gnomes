# Blender instructions for one Thornhold asset

Use this with the assigned [asset brief](README.md). Work in the existing repository. The brief supplies the slug, art direction, motion targets and acceptance shot. These are production specifications for new work. Only the Fiend currently has a dedicated GLB player. Document new animation triggers and procedural controls for later integration.

## 1. Inspect before building

Open the assigned draft.png and [Demon preview](imp-demon/preview.png), the style reference. Look at its [walk](imp-demon/preview-Walk.png) and [hit](imp-demon/preview-Hit.png) for weight transfer, contact and recovery. Compare its [builder](../tools/build_imp_demon.py), a [preview script](../tools/preview-barrier.mjs) and the [Fiend's player](../src/client/fiend.ts). Inspect the matching design in [drafts.mjs](../tools/drafts.mjs). Running the draft generator overwrites every study.

Use the registered **thornhold_blender** MCP server. Call `inspect_imp_demon` with `{"source":true}` for the Blender scene, or `{"source":false}` for the GLB. The Blender 4.5.3 LTS scene has 1,455 polygons, one painted mesh, one armature, 17 bones and three actions at 24 fps. Idle spans 0–48, Walk 0–24 and Hit 0–16. The GLB contains 2,982 triangles. Use this as a complexity reference for a character. Aim considerably lower for repeated props.

The [project MCP bridge](../tools/blender_mcp.py) exposes only that inspector and `build_imp_demon`. **Never call build_imp_demon for a new asset**. It overwrites the reference. Each call starts a separate background Blender process. No viewport connection or add-on is required. If the tools are absent, invoke the same MCP client locally in Ubuntu WSL from the repo root.

```bash
PY="$HOME/.local/opt/thornhold-mcp/bin/python"
"$PY" tools/blender_mcp.py inspect_imp_demon
"$PY" tools/blender_mcp.py source
```

For other slugs use the bridge's Python runner locally. This bypasses the Demon-only tool names while retaining factory startup, disabled autoexec and Python error checks. Use Bash in WSL. Replace lantern with the assigned directory name and keep the same shell for subsequent commands.

```bash
PY="$HOME/.local/opt/thornhold-mcp/bin/python"
export slug=lantern
export builder="tools/build_${slug//-/_}.py"
"$PY" - <<'PY'
import os
from tools.blender_mcp import run
path = f"art/{os.environ['slug']}/draft.glb"
print(run('--python-expr', f"""import bpy
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath={path!r})
print('draft objects',len(bpy.context.scene.objects))"""))
PY
```

If the local environment differs, use a Python with the mcp package and set BLENDER to the absolute Blender executable. The runner defaults to ~/.local/opt/blender-4.5.3-linux-x64/blender, times out after 180 s and prints the final 1,600 characters. Keep preview rendering separate. A direct fallback is `"$BLENDER" -b --factory-startup --disable-autoexec --python-exit-code 1 --python "$builder"` with BLENDER set.

## 2. Establish scale and style

- Use [board.ts](../src/client/board.ts) for visual size, [balance.ts](../src/shared/balance.ts) for tiers and [game.ts](../src/sim/game.ts) for behavior. Drafts are framed independently. Brief heights are artistic targets in tiles. Preserve simulation footprints. A tile is one Blender unit. Put the origin at ground center, Z up, front toward −Y. The brief builders map (x, forward, height) to (x, −forward, height). Check Three.js +Z front, Y up. Export at intended size with unit root scale. The Fiend alone uses a 0.9 runtime multiplier.
- Start from the study silhouette. Rebuild large masses with shaped rings, tapered blocks and cut planes. Add secondary forms where they explain construction, then sparse bright edge facets. Match the Demon's broad facets, simple face, readable hands and amount of detail. Judge the top silhouette before adding small detail. Avoid tiny floating ornaments, noisy texture, outlines baked into lighting and featureless stacks of primitives.
- Sample the draft palette. Useful anchors are ink #203042, iron #263149, stone #89969c, oak #b36940, brass #e6a649, gold #ffdb76, teal #116c67, mint #4bddab, ice #75edff and plum #662038. Keep broad value differences in grayscale.
- Use flat face shading, as in [build_barrier.py](../tools/build_barrier.py), and Paint attribute (BYTE_COLOR on CORNER, assign color_srgb). Connect ShaderNodeVertexColor to Principled Base Color. Prefer one opaque vertex-painted material. For independently tinted regions use named neutral material slots Team, Tier or Passenger only where needed. Preview owner teal, ally blue and gray ghost without recoloring identifying accents. Combine static parts by material. Avoid hidden duplicate faces, zero-area triangles, flipped normals and coincident surfaces.
- For permanent buildings keep the foundation fixed and test the upper structure compressed to 38% height above its base, matching the intent of board.parts. Separate the upper geometry if required. Test ghost and upgrade variants in the preview without baking temporary states into the default model. Static terrain should remain cheap to instance.

## 3. Rig and animate

For a 15-bone biped use the hierarchy below. Expand each paired chain on both sides. In the reference +X in Blender is anatomical left. Add the brief's equipment bones after these.

```text
Pelvis
  Spine
    Head
    Shoulder.L/R → Elbow.L/R → Grip.L/R
  Thigh.L/R → Shin.L/R → Boot.L/R
```

Place the pelvis between hip sockets, spine at the waist, head at the neck, limb pivots at joint centers and boots at ankles. As in the reference, use unconnected parented bones with consistent local axes (tail 0.17 along Blender +Y from head). Rotate a test pose before keying. Attach rigid islands to exactly one matching vertex group at weight 1.0, parent mesh to the rig and add one Armature modifier. Check every vertex, including eyes and trim. Overlap joint caps to hide gaps. Keep equipment rigid around the palm. For rigid node animation put origins on real axes and apply mesh scale before parenting.

- Set 24 fps. Reset every channel before each action, key starting pose, extremes, contact and recovery. Use named actions with fake users. Match loop endpoints and velocities. Use linear interpolation for continuous turns and sample fast arcs at least every two frames. Keep root motion in place. Animate local weight shifts only. No cumulative translation or yaw.
- Walk contacts at 0/12/24 alternate feet, weight settles at 2/14, passing poses at 6/18 and push-off at 10/22. Counter-rotate hips and chest. Move the planted foot backward at the intended travel speed and verify it against a moving ground grid. Report stride length per loop. Keep distinct left and right contacts.
- Return one-shots to a blendable stance. Test interrupted actions and brief crossfades around 0.07 s. Aim and horizontal displacement belong to the game. Shots already record gameplay hits. Never delay simulation damage to match a pose. The Fiend's 1.7 Walk and 1.55 Hit rates are specific to its player.
- For procedural motion supply named nodes, rest transforms, axes, units and a working preview demonstration. For static assets omit armatures, dummy Idle tracks and unnecessary animated materials.

## 4. Build and verify

Write the assigned builder with a clean scene and deterministic geometry. Reuse helper patterns from build_barrier.py without importing it, since importing executes the build. Save only to the assigned paths. Keep the studies and other agents' outputs intact. Save source.blend in a useful framed view with vertex colors visible. Exclude lights, cameras, test neighbors and reference geometry from export.

Use Blender GLB export with export_vertex_color="MATERIAL". For a single rig use export_animation_mode="ACTIONS", export_frame_range=False, export_force_sampling=True and export_anim_single_armature=True. For node clips export the keyed node's action and verify the resulting name. Disable animations for static and purely procedural assets. Run the new script and independently reopen both files.

```bash
"$PY" - <<'PY'
import os
from tools.blender_mcp import run
s = os.environ['slug']
print(run('--python', os.environ['builder']))
for path in [f'art/{s}/source.blend', f'src/client/models/{s}.glb']:
    print(run('--python-expr', f"""import bpy, os
p = os.path.abspath({path!r})
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.context.scene.render.fps = 24
if p.endswith('.blend'):
    bpy.ops.wm.open_mainfile(filepath=p)
else:
    bpy.ops.import_scene.gltf(filepath=p, bone_shape_scale_factor=1.0, disable_bone_shape=True)
meshes = [o.data for o in bpy.context.scene.objects if o.type == 'MESH']
assert meshes, 'empty model'
for m in meshes: m.calc_loop_triangles()
print('meshes, triangles, bones',len(meshes),sum(len(m.loop_triangles) for m in meshes),sum(len(a.bones) for a in bpy.data.armatures))
print('actions',[(a.name,list(a.frame_range)) for a in bpy.data.actions])
print('materials',list(bpy.data.materials.keys()))"""))
PY
```

Adapt [preview-barrier.mjs](../tools/preview-barrier.mjs) in a slug-specific file. Replace all hardcoded names, URLs, clips, sample times, framing and outputs. Render the exported GLB via GLTFLoader. Use AnimationMixer for clips and sample in seconds (frame / 24). Check actual clip names and durations, COLOR_0, skin binding and materials. Use Box3.setFromObject(model,true) after updating world matrices. Sample every frame for animated bounds and use a consistent camera size across poses.

Return a labeled sheet with front, side, elevated diagonal and gameplay views plus the brief's acceptance shot. Match the board orthographic camera at roughly 55.5° above horizontal (tilt 0.824), with a 32 px/tile sample and a smaller sample. Use neighboring drafts or simple footprint proxies where finished assets are unavailable. For animated or procedural motion also record a silent MP4 showing loops twice, one-shots and transitions. Inspect playback for popping, clipping, sliding, sinking, culling and color loss. Fix problems and repeat. Report dimensions, triangle/material/bone counts, exact clips and durations, procedural controls, evidence paths and outstanding issues. Stop at asset delivery.

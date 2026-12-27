"""Shared start and cleanup for assets made by the asset-maker agent. Runs inside Blender.

A builder (tools/build_<slug>.py) calls start(), models with bpy, colors parts with
paint(), and ends with finish(), which always runs the same five steps in order.
See .claude/agents/asset-maker.md.
"""

from math import radians
from pathlib import Path
import json
import bpy
import bmesh
from mathutils import Color, Vector
from mathutils.kdtree import KDTree

ROOT = Path(__file__).resolve().parents[1]
TRIANGLES = 5000  # recommended, not a limit: a builder can pass another max_triangles
MAX_COLORS = 6
MERGE = 0.0005
DEGENERATE = 0.0001
SMOOTH_ANGLE = 30
FPS = 24


def rgb(color):
    return tuple(int(color.lstrip("#")[i : i + 2], 16) / 255 for i in (0, 2, 4))


def swatches(path, count=24):
    """Print the most common colors of an image, to pick the palette from."""
    import numpy as np

    image = bpy.data.images.load(str(Path(path).resolve()))
    pixels = np.array(image.pixels[:]).reshape(-1, image.channels)
    if image.channels == 4:
        pixels = pixels[pixels[:, 3] > 0.5]
    pixels = pixels[:, :3]
    # Group in steps of 16 so shading and edge blur don't split one color into many.
    steps = (pixels * 255 // 16).astype(int)
    _, group, sizes = np.unique(steps @ [256, 16, 1], return_inverse=True, return_counts=True)
    for i in np.argsort(-sizes)[:count]:
        mean = pixels[group == i].mean(axis=0) * 255
        print("#%02x%02x%02x" % tuple(int(round(c)) for c in mean), f"{sizes[i] / len(pixels):.1%}")


def start():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def paint(obj, color, slot=None):
    """Color an object with a "#rrggbb" color. A slot is a material of that name, which the game can recolor."""
    material = bpy.data.materials.get(slot or color) or bpy.data.materials.new(slot or color)
    if slot:
        assert material.get("color", color) == color, f"Slot {slot} can have only one color"
        material["color"] = color
    obj.data.materials.clear()
    obj.data.materials.append(material)
    return obj


def bone(obj, name):
    """Tie a part to one bone. For a rigged asset, every part needs one."""
    obj["bone"] = name
    return obj


def node(obj, name):
    """Keep a part out of the main mesh, in a node of this name from the nodes table."""
    obj["node"] = name
    return obj


def uneven(obj):
    """Keep a part as modeled: no cut and no mirror."""
    obj["uneven"] = True
    return obj


def triangles(mesh):
    mesh.calc_loop_triangles()
    return len(mesh.loop_triangles)


def edit(mesh, change):
    bm = bmesh.new()
    bm.from_mesh(mesh)
    change(bm)
    bm.to_mesh(mesh)
    bm.free()
    mesh.update()


def apply(obj, kind, **settings):
    modifier = obj.modifiers.new(kind, kind)
    for name, value in settings.items():
        setattr(modifier, name, value)
    bpy.ops.object.modifier_apply(modifier=modifier.name)


def merge_objects(objects):
    bpy.ops.object.select_all(action="DESELECT")
    for o in objects:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objects[0]
    if len(objects) > 1:
        bpy.ops.object.join()
    return objects[0]


def bake(bones, nodes):
    """Bake every object, with its modifiers and transform, into one mesh per (node, uneven)."""
    scene = bpy.context.scene
    objects = [o for o in scene.objects if o.type in {"MESH", "CURVE", "SURFACE", "FONT", "META"}]
    bpy.context.view_layer.update()
    for o in objects:
        assert o.type == "META" or any(o.data.materials), f"{o.name} has no color, call paint()"
    bpy.ops.object.select_all(action="DESELECT")
    for o in objects:
        o.hide_set(False)
        o.select_set(True)
    bpy.context.view_layer.objects.active = objects[0]
    # Objects sharing one mesh would block the modifier bake.
    bpy.ops.object.make_single_user(object=True, obdata=True)
    bpy.ops.object.convert(target="MESH")
    parts = list(bpy.context.selected_objects)
    for part in parts if bones else ():
        name = part.get("bone")
        assert name in bones, f"{part.name} has no bone from the bones table, call bone()"
        part.vertex_groups.clear()
        # The mirror swaps .L and .R only when both groups exist.
        for each in bones:
            part.vertex_groups.new(name=each)
        part.vertex_groups[name].add(range(len(part.data.vertices)), 1, "REPLACE")
    bpy.context.view_layer.objects.active = parts[0]
    bpy.ops.object.parent_clear(type="CLEAR_KEEP_TRANSFORM")
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    for other in list(bpy.data.objects):
        if other not in parts:
            bpy.data.objects.remove(other)
    groups = {}
    for part in parts:
        name = part.get("node")
        assert name is None or name in nodes, f"{part.name}: node {name} is not in the nodes table"
        assert name is None or not name.endswith(".R"), f"{part.name}: put it on the .L node, {name} is made from that"
        # The other side of a .L node becomes a node of its own, so there is nothing to mirror.
        side = name is not None and name.endswith(".L")
        groups.setdefault((name, side or bool(part.get("uneven"))), []).append(part)
    return {key: merge_objects(group) for key, group in groups.items()}


def nearest(color, palette):
    return min(palette, key=lambda c: (Vector(rgb(c)) - Vector(color)).length)


def recolor(mesh, palette):
    """Give each face the nearest palette color, in one Paint attribute. Slots keep their own material."""
    used = list(mesh.materials)
    chosen = [nearest(rgb(m.get("color", m.name)), palette) for m in used]
    faces = [chosen[p.material_index] for p in mesh.polygons]
    layer = mesh.color_attributes.new(name="Paint", type="BYTE_COLOR", domain="CORNER")
    for polygon, color in zip(mesh.polygons, faces):
        for loop in polygon.loop_indices:
            layer.data[loop].color_srgb = (*rgb(color), 1)
    material = bpy.data.materials.get("Flat paint")
    if not material:
        material = bpy.data.materials.new("Flat paint")
        material.use_nodes = True
        nodes = material.node_tree.nodes
        color = nodes.new("ShaderNodeVertexColor")
        color.layer_name = "Paint"
        shader = nodes["Principled BSDF"]
        shader.inputs["Roughness"].default_value = 0.92
        material.node_tree.links.new(color.outputs["Color"], shader.inputs["Base Color"])
    slots = [m for m in used if "color" in m]
    for slot in slots:
        slot.use_nodes = True
        plain = slot.node_tree.nodes["Principled BSDF"]
        plain.inputs["Roughness"].default_value = 0.92
        plain.inputs["Base Color"].default_value = (
            *Color(rgb(chosen[used.index(slot)])).from_srgb_to_scene_linear(), 1)
    index = [slots.index(m) + 1 if m in slots else 0 for m in used]
    where = [index[p.material_index] for p in mesh.polygons]
    mesh.materials.clear()
    for m in [material, *slots]:
        mesh.materials.append(m)
    for polygon, i in zip(mesh.polygons, where):
        polygon.material_index = i


def clean(obj, palette, target, mirror):
    mesh = obj.data
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    # 1. Merge by distance. Fix the winding here, while closed parts are still whole.
    def merge(bm):
        bmesh.ops.remove_doubles(bm, verts=bm.verts[:], dist=MERGE)
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])

    edit(mesh, merge)
    # 2. Decimate.
    count = triangles(mesh)
    if count > target:
        apply(obj, "DECIMATE", ratio=target / count, use_collapse_triangulate=True)
    # 3. Recolor.
    recolor(mesh, palette)
    # 4. Cut in half and mirror. Keeps the +X half. Uneven parts skip this.
    if mirror:
        apply(
            obj,
            "MIRROR",
            use_axis=(True, False, False),
            use_bisect_axis=(True, False, False),
            use_mirror_merge=True,
            merge_threshold=MERGE,
            bisect_threshold=MERGE,
        )

    # 5. Degenerate dissolve, delete loose, shade smooth by angle.
    def tidy(bm):
        # A face lying in the cut plane is doubled by the mirror and hidden inside.
        inside = [f for f in bm.faces if mirror and all(abs(v.co.x) < MERGE for v in f.verts)]
        bmesh.ops.delete(bm, geom=inside, context="FACES_ONLY")
        bmesh.ops.dissolve_degenerate(bm, edges=bm.edges[:], dist=DEGENERATE)
        bmesh.ops.delete(bm, geom=[e for e in bm.edges if not e.link_faces], context="EDGES")
        bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context="VERTS")

    edit(mesh, tidy)
    # The cut blends corner colors and can round them one step off the palette.
    layer = mesh.color_attributes["Paint"].data
    for polygon in mesh.polygons:
        color = (*rgb(nearest(layer[polygon.loop_start].color_srgb[:3], palette)), 1)
        for loop in polygon.loop_indices:
            layer[loop].color_srgb = color
    bpy.ops.object.shade_smooth_by_angle(angle=radians(SMOOTH_ANGLE))


def check_mirror(mesh):
    points = [v.co.copy() for v in mesh.vertices]
    assert points, "Nothing left: the cut keeps the +X half, so model there"
    tree = KDTree(len(points))
    for i, p in enumerate(points):
        tree.insert(p, i)
    tree.balance()
    lonely = sum(tree.find((-p.x, p.y, p.z))[2] > MERGE * 4 for p in points)
    assert not lonely, f"{lonely} vertices have no mirror twin"


def flipped(obj):
    """A copy of an object on the other side of x = 0."""
    twin = obj.copy()
    twin.data = obj.data.copy()
    bpy.context.collection.objects.link(twin)
    for v in twin.data.vertices:
        v.co.x *= -1
    twin.data.flip_normals()
    return twin


def place(objects, nodes):
    """Give each node its origin and parent. A node without parts becomes an empty."""
    for name, (_, origin) in nodes.items():
        if name not in objects:
            objects[name] = bpy.data.objects.new(name, None)
            bpy.context.collection.objects.link(objects[name])
        elif objects[name].data:
            for v in objects[name].data.vertices:
                v.co -= Vector(origin)
    for name, (parent, origin) in nodes.items():
        objects[name].parent = objects[parent] if parent else None
        objects[name].location = Vector(origin) - Vector(nodes[parent][1] if parent else (0, 0, 0))


def skeleton(objects, bones, clips):
    """Add the armature, hang each vertex on its strongest bone, and key the clips."""
    data = bpy.data.armatures.new("Rig")
    rig = bpy.data.objects.new("Rig", data)
    bpy.context.collection.objects.link(rig)
    bpy.ops.object.select_all(action="DESELECT")
    bpy.context.view_layer.objects.active = rig
    rig.select_set(True)
    bpy.ops.object.mode_set(mode="EDIT")
    for name, (parent, head) in bones.items():
        made = data.edit_bones.new(name)
        made.head = head
        # Pointing along +Y keeps the pose axes equal to the world axes.
        made.tail = Vector(head) + Vector((0, 0.17, 0))
        made.parent = data.edit_bones[parent] if parent else None
    bpy.ops.object.mode_set(mode="OBJECT")
    for obj in objects:
        for v in obj.data.vertices:
            best = max(v.groups, key=lambda g: g.weight).group
            for i in [g.group for g in v.groups]:
                obj.vertex_groups[i].add([v.index], float(i == best), "REPLACE")
        obj.parent = rig
        obj.modifiers.new("Skeleton", "ARMATURE").object = rig
    bpy.context.scene.render.fps = FPS
    rig.animation_data_create()

    def pose(name, x=0, y=0, z=0, move=(0, 0, 0)):
        rig.pose.bones[name].rotation_euler = [radians(a) for a in (x, y, z)]
        rig.pose.bones[name].location = move

    for name, (frames, at) in clips.items():
        action = bpy.data.actions.new(name)
        action.use_fake_user = True
        rig.animation_data.action = action
        for frame in [*range(0, frames, 2), frames]:
            for b in rig.pose.bones:
                b.rotation_mode = "XYZ"
                pose(b.name)
            at(pose, frame / frames)
            for b in rig.pose.bones:
                b.keyframe_insert("rotation_euler", frame=frame)
                b.keyframe_insert("location", frame=frame)


def report(meshes, raw, limit):
    points = [v.co for mesh in meshes for v in mesh.vertices]
    colors, loose = set(), 0
    for mesh in meshes:
        uses = {}
        paint_of = mesh.color_attributes["Paint"].data
        for polygon in mesh.polygons:
            colors.add(tuple(round(c * 255) for c in paint_of[polygon.loop_start].color_srgb[:3]))
            for key in polygon.edge_keys:
                uses[key] = uses.get(key, 0) + 1
        loose += sum(n == 1 for n in uses.values())
    low = [min(p[i] for p in points) for i in range(3)]
    high = [max(p[i] for p in points) for i in range(3)]
    total = sum(triangles(mesh) for mesh in meshes)
    assert total <= limit, f"{total} triangles"
    assert len(colors) <= MAX_COLORS, f"{len(colors)} colors"
    return {
        "raw_triangles": raw,
        "triangles": total,
        "colors": ["#%02x%02x%02x" % c for c in sorted(colors)],
        "size_xyz": [round(h - l, 3) for l, h in zip(low, high)],
        "open_edges": loose,
    }


def finish(slug, palette, max_triangles=TRIANGLES, ground=True, bones=None, clips=None, nodes=None):
    """Run the five steps, check the result, then save the .blend and the GLB.

    max_triangles: what step 2 decimates to, when 5000 doesn't suit the asset. Counts all nodes.
    ground: False keeps the modeled height, for a part that is worn or attached.
    bones: {name: (parent or None, (x, y, z))}, parents first. Pairs end in .L (+X) and .R.
    clips: {name: (frames, at)}. at(pose, t) sets the pose at t from 0 to 1, by calling
        pose(bone, x, y, z, move=(x, y, z)) in degrees and tiles. 24 frames are 1 second.
    nodes: {name: (parent or None, (x, y, z))}, parents first. The point is where the node turns
        and scales. List only the .L node of a pair, and .R is made from it.
    """
    bones, clips, nodes = bones or {}, clips or {}, dict(nodes or {})
    assert bones or not clips, "Clips need bones"
    assert 1 <= len(palette) <= MAX_COLORS, f"Palette needs 1 to {MAX_COLORS} colors"
    assert slug not in nodes, "The main mesh has the slug as its name"
    for name, (parent, (x, y, z)) in list(nodes.items()):
        assert parent is None or parent in nodes, f"Node {name}: parent {parent} is not in the nodes table"
        assert not name.endswith(".R"), f"List only the .L node, not {name}"
        assert not (parent or "").endswith(".L") or name.endswith(".L"), f"Node {name}: under a .L node, its name must end in .L too"
        assert not bones or (parent is None and not (x or y or z) and not name.endswith(".L")), \
            f"Node {name}: with bones, a node has no parent, no point and no side. The bones move it"
        if name.endswith(".L"):
            other = parent[:-2] + ".R" if parent and parent.endswith(".L") else parent
            nodes[name[:-2] + ".R"] = (other, (-x, y, z))
    parts = bake(bones, nodes)
    # A .L node ends up in the file twice.
    copies = {key: 2 if key[0] and key[0].endswith(".L") else 1 for key in parts}
    sources = {key: obj.data.copy() for key, obj in parts.items()}
    size = {key: triangles(source) for key, source in sources.items()}
    raw = sum(size[key] * copies[key] for key in parts)
    target = max_triangles
    while True:
        for key, obj in parts.items():
            clean(obj, palette, target * size[key] / raw, mirror=not key[1])
        total = sum(triangles(obj.data) * copies[key] for key, obj in parts.items())
        if total <= max_triangles:
            break
        # The mirrored half can be the denser one: decimate the source harder.
        target = int(target * max_triangles / total * 0.99)
        assert target, f"Can't get from {total} to {max_triangles} triangles: model it simpler"
        for key, obj in parts.items():
            obj.data = sources[key].copy()
    for (name, plain), obj in parts.items():
        if not plain:
            check_mirror(obj.data)
    objects = {}
    for name in dict.fromkeys(name for name, _ in parts):
        obj = objects[name or slug] = merge_objects([o for key, o in parts.items() if key[0] == name])
        if name and name.endswith(".L"):
            objects[name[:-2] + ".R"] = flipped(obj)
    # Free the names first, or Blender adds .001 to one that a part had.
    for obj in objects.values():
        obj.name = obj.data.name = "_"
    for name, obj in objects.items():
        obj.name = obj.data.name = name
    # Put the lowest point on the ground.
    meshes = [obj.data for obj in objects.values()]
    drop = min(v.co.z for mesh in meshes for v in mesh.vertices) if ground else 0
    for mesh in meshes:
        for v in mesh.vertices:
            v.co.z -= drop
    lower = lambda table: {n: (up, (x, y, z - drop)) for n, (up, (x, y, z)) in table.items()}
    result = report(meshes, raw, max_triangles)
    # The game multiplies a slot's color with the paint, so its paint has to be white.
    for mesh in meshes:
        for polygon in mesh.polygons:
            if "color" in mesh.materials[polygon.material_index]:
                for loop in polygon.loop_indices:
                    mesh.color_attributes["Paint"].data[loop].color_srgb = (1, 1, 1, 1)
    if nodes:
        result["nodes"] = {n: triangles(objects[n].data) if n in objects else 0 for n in nodes}
    if bones:
        skeleton(objects.values(), lower(bones), clips)
        result |= {"bones": len(bones), "clips": list(clips)}
    else:
        place(objects, lower(nodes))
    for source in sources.values():
        bpy.data.meshes.remove(source)
    for material in [m for m in bpy.data.materials if not m.users]:
        bpy.data.materials.remove(material)
    folder = ROOT / "art" / slug
    folder.mkdir(parents=True, exist_ok=True)
    bpy.context.preferences.filepaths.save_version = 0
    bpy.ops.wm.save_as_mainfile(filepath=str(folder / "source.blend"))
    bpy.ops.export_scene.gltf(
        filepath=str(folder / "model.glb"),
        export_format="GLB",
        export_vertex_color="MATERIAL",
        export_animations=bool(clips),
        export_animation_mode="ACTIONS",
        export_frame_range=False,
        export_force_sampling=True,
    )
    print("ASSET", json.dumps(result))

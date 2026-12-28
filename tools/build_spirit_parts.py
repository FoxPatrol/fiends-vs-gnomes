"""Shared modeling and rig export for the alternate Spirits."""
from math import cos, sin, pi, radians
import bpy
from mathutils import Euler, Vector
from asset_pipeline import ROOT, bake, bone, paint, clean, merge_objects, skeleton, triangles, uneven

PLUM, PURPLE, HAT, EDGE = "#432355", "#723387", "#a74ab0", "#ca64c1"
INK, BELT, BRASS, GOLD, LIGHT = "#13162a", "#572836", "#ad5921", "#ffae25", "#ffda69"
BEARD, CREAM, ROSE = "#e2bdb2", "#fff1dc", "#ff9590"
GLASS, SKY, JADE, MINT = "#29526c", "#8ce1f6", "#12b68f", "#85ffdd"


# Same faceted construction as the Workshop Gnome.
def solid(name, owner, color, points, faces, bevel=0, slot=None):
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata([Vector(p) for p in points], [], faces)
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    if bevel:
        made = obj.modifiers.new("Bevel", "BEVEL")
        made.width, made.segments, made.limit_method = bevel, 1, "ANGLE"
    return bone(paint(obj, color, slot), owner)


def skin(name, owner, color, rings, slot=None):
    """Closed solid from rings of points, all with the same count."""
    n = len(rings[0])
    faces = [
        (k * n + j, k * n + (j + 1) % n, (k + 1) * n + (j + 1) % n, (k + 1) * n + j)
        for k in range(len(rings) - 1)
        for j in range(n)
    ]
    faces += [tuple(reversed(range(n))), tuple(range((len(rings) - 1) * n, len(rings) * n))]
    return solid(name, owner, color, [p for r in rings for p in r], faces, slot=slot)


def mass(name, owner, color, rings, n=10, x=0, y=0):
    """Upright mass. Rings: (z, half width, half depth, y shift). A flat side faces front."""
    turn = [(j + 0.5) / n * 2 * pi for j in range(n)]
    return skin(
        name, owner, color, [[(x + sin(a) * w, y + dy - cos(a) * d, z) for a in turn] for z, w, d, dy in rings]
    )


def tube(name, owner, color, points, n=8, slot=None):
    """Bent limb. Points: (x, y, z, radius) or (x, y, z, side radius, front radius)."""
    at = [Vector(p[:3]) for p in points]
    front = Vector((0, -1, 0))
    rings = []
    for k, p in enumerate(points):
        along = (at[min(k + 1, len(at) - 1)] - at[max(k - 1, 0)]).normalized()
        front = (front - along * front.dot(along)).normalized()
        side = along.cross(front)
        turn = [(j + 0.5) / n * 2 * pi for j in range(n)]
        rings.append([at[k] + side * sin(a) * p[3] + front * cos(a) * p[-1] for a in turn])
    return skin(name, owner, color, rings, slot)


def ball(name, owner, color, at, size, n=8, turn=(0, 0, 0)):
    """Faceted ball with four rings, so it stays cheap and crisp."""
    spin = Euler([radians(a) for a in turn]).to_matrix()
    rings = []
    for z, r in ((-1, 0.36), (-0.36, 1), (0.43, 0.98), (1, 0.36)):
        rings.append(
            [
                Vector(at) + spin @ Vector((sin(a) * r * size[0], -cos(a) * r * size[1], z * size[2]))
                for a in ((j + 0.5) / n * 2 * pi for j in range(n))
            ]
        )
    return skin(name, owner, color, rings)



def plate(name, owner, color, outline, at, depth, turn=(0, 0, 0), bevel=0):
    """Outline in (x, z), pushed out along y to both sides of its place."""
    spin = Euler([radians(a) for a in turn]).to_matrix()
    n = len(outline)
    points = [Vector(at) + spin @ Vector((x, y, z)) for y in (-depth / 2, depth / 2) for x, z in outline]
    faces = [(j, (j + 1) % n, (j + 1) % n + n, j + n) for j in range(n)]
    faces += [tuple(reversed(range(n))), tuple(range(n, 2 * n))]
    return solid(name, owner, color, points, faces, bevel)


def rect(w, h, cut=0.0):
    """Upright rectangle of half sizes, with its corners cut."""
    if not cut:
        return [(-w, -h), (w, -h), (w, h), (-w, h)]
    return [
        (-w + cut, -h),
        (w - cut, -h),
        (w, -h + cut),
        (w, h - cut),
        (w - cut, h),
        (-w + cut, h),
        (-w, h - cut),
        (-w, -h + cut),
    ]



def soul(obj):
    return paint(obj, MINT, "Soul")


def beard():
    for s in (-1, 1):
        tube("Lock", "Head", BEARD, [(s*.13,-.28,1.42,.142),(s*.186,-.30,1.27,.101),
                                    (s*.19,-.32,1.15,.008)])
        tube("Fork", "Head", CREAM, [(s*.072,-.342,1.375,.119),(s*.08,-.369,1.248,.118),
                                     (s*.079,-.403,1.064,.008)])
        tube("Curl", "Head", CREAM, [(0,-.428,1.435,.044),(s*.116,-.442,1.401,.079),
             (s*.229,-.412,1.389,.074),(s*.32,-.349,1.412,.041),(s*.397,-.32,1.49,.004)])


def ease(t, start, end):
    k = min(1, max(0, (t-start)/(end-start)))
    return k*k*(3-2*k)


def export(slug, bones, colors, idle, glide, cast):
    palette = [PLUM, PURPLE, HAT, EDGE, INK, BELT, BRASS, GOLD, LIGHT, BEARD, CREAM, ROSE, GLASS, SKY, JADE, MINT] + colors
    clips = {"Idle":(144,idle),"Glide":(32,glide),"Cast":(24,cast)}
    for part in bpy.context.scene.objects:
        uneven(part)
        part["node"] = part["bone"].replace(".","_")
    # Keep adjacent moving parts from welding across joints.
    parts = bake(bones,{name.replace(".","_") for name in bones})
    for part in parts.values():
        clean(part,palette,triangles(part.data),mirror=False)
    obj = merge_objects(list(parts.values()))
    obj.name = obj.data.name = slug
    for face in obj.data.polygons:
        face.use_smooth = False
        if obj.data.materials[face.material_index].name in ("Team","Soul"):
            for i in face.loop_indices:
                obj.data.color_attributes["Paint"].data[i].color_srgb = (1,1,1,1)
    shader = bpy.data.materials["Soul"].node_tree.nodes["Principled BSDF"]
    shader.inputs["Emission Color"].default_value = (.14,1,.71,1)
    shader.inputs["Emission Strength"].default_value = .68
    skeleton([obj],bones,clips)
    assert not obj.data.validate()
    assert triangles(obj.data) <= 5000
    obj.parent.animation_data.action = bpy.data.actions["Idle"]
    scene = bpy.context.scene
    scene.frame_start,scene.frame_end = 0,144
    scene.frame_set(0)
    folder = ROOT / "art" / slug
    folder.mkdir(exist_ok=True)
    (folder / "draft.png").write_bytes((ROOT / "art/lantern-keeper/draft.png").read_bytes())
    bpy.context.preferences.filepaths.save_version = 0
    bpy.ops.wm.save_as_mainfile(filepath=str(folder / "source.blend"))
    bpy.ops.export_scene.gltf(filepath=str(folder / "model.glb"),export_format="GLB",
        export_vertex_color="MATERIAL",export_animation_mode="ACTIONS",export_frame_range=False,
        export_force_sampling=True,export_anim_single_armature=True)
    print(slug,triangles(obj.data),list(obj.data.materials.keys()))

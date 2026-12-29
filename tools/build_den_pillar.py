"""Build the static Den corner marker in Blender 4.5 from the project root."""

from math import cos, sin, pi, radians
from pathlib import Path

import sys
import bpy
from mathutils import Euler

sys.path.insert(0, "tools")
from build_glow import glow

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.fps = 24
root = Path.cwd()
verts, faces, colors = [], [], []

iron = "263149"
edge = "65758a"
shadow = "181a28"
plum = "662038"


def face(indices, color):
    faces.append(indices)
    colors.append(color)


def rings(profile, bands, count=8, phase=0, caps=(shadow, iron)):
    """Closed faceted volume with per-band and optional per-facet paint."""
    first = len(verts)
    for z, rx, ry, x in profile:
        for i in range(count):
            angle = phase + 2 * pi * i / count
            verts.append((x + cos(angle) * rx, sin(angle) * ry, z))
    face(list(reversed(range(first, first + count))), caps[0])
    for k, band in enumerate(bands):
        lower = first + k * count
        upper = lower + count
        for i in range(count):
            j = (i + 1) % count
            color = band if isinstance(band, str) else band[i % len(band)]
            face([lower + i, lower + j, upper + j, upper + i], color)
    last = first + (len(profile) - 1) * count
    face(list(range(last, last + count)), caps[1])


# The shaft is drawn out so the pillar stands 1.75 times the Fiend's height (5.6 tiles in the game).
# Everything above it keeps its shape and moves up; the whole pillar is then slimmed.
HEIGHT, SLIM, SHAFT = 9.8, .8, 1.54
RISE = HEIGHT - 3.199

# Continuous shaft and forged collars: broad dark flats, shallow bright bevels.
rings(
    [
        (0.0, .51, .51, 0), (.06, .60, .60, 0),
        (.23, .60, .60, 0), (.31, .49, .49, 0),
        (.38, .48, .48, 0), (1.54, .39, .39, 0),
        (1.60, .39, .39, 0), (1.65, .56, .56, 0),
        (1.84, .56, .56, 0), (1.91, .49, .49, 0),
        (1.93, .34, .34, 0), (2.03, .29, .29, 0),
    ],
    [
        shadow, iron, edge, "3b2232",
        (plum, "702940", "58203a", "522039"), "481c30",
        "4b5268", iron, "68788b", "303a4a", "742638",
    ],
    caps=(shadow, "742638"),
)

# A narrow horn socket seats each ivory spike into the crown. Each horn leans
# outward, leaving a clear gap at the diamond's widest point.
for side in (-1, 1):
    rings(
        [
            (1.82, .095, .11, side * .415),
            (1.91, .125, .13, side * .425),
            (1.97, .119, .12, side * .445),
        ],
        [iron, edge], count=6, caps=(iron, edge),
    )
    rings(
        [
            (1.94, .106, .11, side * .439),
            (2.12, .09, .09, side * .47),
            (2.41, .05, .06, side * .53),
            (2.62, .022, .026, side * .568),
            (2.75, .003, .003, side * .59),
        ],
        ["bd945c", ("e4c487", "f0d7a1"), ("ffebb0", "ddc38e"), "ffefbd"],
        count=6, caps=("bd945c", "fff4cb"),
    )

first_glow = len(faces)

# A warm cut diamond rises from the plum setting. The red keel and pale tip
# read as separate broad planes, including under the game's overhead light.
rings(
    [
        (1.98, .075, .075, 0), (2.43, .40, .40, 0),
        (3.04, .083, .083, 0), (3.199, .001, .001, 0),
    ],
    [
        ("a52b23", "c43a25", "8d241f", "bd3a25"),
        ("ff6b2e", "e94321", "fe8541", "d84a22"),
        ("ffd395", "ff9c5e", "ffdca7", "ffb873"),
    ],
    count=4, caps=("861f20", "ffe0ab"),
)

verts = [(x * SLIM, y * SLIM, z + RISE if z >= SHAFT else z) for x, y, z in verts]

mesh = bpy.data.meshes.new("Den pillar geometry")
mesh.from_pydata(verts, [], faces)
mesh.update()
obj = bpy.data.objects.new("Den Pillar", mesh)
scene.collection.objects.link(obj)
paint = mesh.color_attributes.new(name="Paint", type="BYTE_COLOR", domain="CORNER")
for polygon, color in zip(mesh.polygons, colors):
    rgba = tuple(int(color[i:i + 2], 16) / 255 for i in (0, 2, 4)) + (1,)
    for loop in polygon.loop_indices:
        paint.data[loop].color_srgb = rgba

material = bpy.data.materials.new("Forge paint")
material.use_nodes = True
nodes = material.node_tree.nodes
vertex_color = nodes.new("ShaderNodeVertexColor")
vertex_color.layer_name = "Paint"
bsdf = nodes["Principled BSDF"]
bsdf.inputs["Roughness"].default_value = .85
material.node_tree.links.new(vertex_color.outputs["Color"], bsdf.inputs["Base Color"])
mesh.materials.append(material)
glow(mesh, range(first_glow, len(faces)), "ff5a14", 1.2)

bpy.context.view_layer.objects.active = obj
obj.select_set(True)
for area in bpy.context.screen.areas:
    if area.type == "VIEW_3D":
        space = area.spaces.active
        space.region_3d.view_distance = 14
        space.region_3d.view_location = (0, 0, HEIGHT / 2)
        space.region_3d.view_rotation = Euler((radians(77), 0, radians(23))).to_quaternion()
        space.shading.color_type = "VERTEX"
        space.overlay.show_overlays = False

bpy.context.preferences.filepaths.save_version = 0
bpy.ops.wm.save_as_mainfile(filepath=str(root / "art/den-pillar/source.blend"))
bpy.ops.export_scene.gltf(
    filepath=str(root / "src/client/models/den-pillar.glb"),
    export_format="GLB",
    export_vertex_color="MATERIAL",
    export_animations=False,
)
mesh.calc_loop_triangles()
print(f"{len(mesh.polygons)} polygons, {len(mesh.loop_triangles)} triangles, 0 bones")

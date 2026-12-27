"""Build the static, vertex-painted pine with a grounded trunk axis.

Run from the repository root in Blender 4.5.
"""

from math import cos, sin, pi, radians
from pathlib import Path

import bpy
from mathutils import Euler

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.fps = 24
scene.frame_start = scene.frame_end = 0

vertices, faces, colors = [], [], []
sides = 14  # Seven branch tips interleaved with seven recessed cuts.
root = Path.cwd()


def shade(color, factor):
    return tuple(min(1.0, int(color[i:i + 2], 16) / 255 * factor) for i in (0, 2, 4)) + (1.0,)


def face(indices, color, factor=1.0):
    faces.append(indices)
    colors.append(shade(color, factor))


def ring(z, radius, phase=0, center=(0, 0), cuts=None, notch=0.86,
         lobes=None):
    """Return one irregular radial ring, traversed counterclockwise."""
    start = len(vertices)
    cuts = cuts or (0.0,) * sides
    lobes = lobes or (1.0,) * 7
    for j in range(sides):
        angle = radians(phase) + j * 2 * pi / sides
        r = radius * lobes[j // 2] * (notch if j % 2 else 1.0)
        vertices.append((center[0] + r * cos(angle),
                         center[1] + r * sin(angle), z + cuts[j]))
    return list(range(start, start + sides))


# These paired values model broad illuminated and shadowed branch planes.
facets = (0.98, 1.10, 0.93, 1.04, 0.87, 0.95, 1.06, 0.9, 0.96, 1.08,
          0.92, 1.01, 1.06, 0.90)


def connect(lower, upper, color, detail=False):
    for j in range(sides):
        k = (j + 1) % sides
        if detail:
            # One deliberate dark cut on each branch flank breaks up the
            # skirt without tiny decoration or texture noise.
            face([lower[j], lower[k], upper[j]], color, facets[j] * 0.93)
            face([lower[k], upper[k], upper[j]], color, facets[j] * 1.03)
        else:
            face([lower[j], lower[k], upper[k], upper[j]], color, facets[j])


# Grounded root flare and tapered, seven-ridged umber trunk.
ground = ring(0, 0.175, phase=11, notch=0.94)
face(ground[::-1], "49342b")
trunk = ring(0.13, 0.145, phase=11, notch=0.94)
connect(ground, trunk, "735141")
neck = ring(0.57, 0.117, phase=11, notch=0.94)
connect(trunk, neck, "79513e")

# Each tier joins continuously into the next, including the dark underside.
# The many-sided rim preserves the seven primary branch directions while
# letting its individual tips sag or lift by a few centimeters.
tiers = [
    dict(z=0.56, r=0.80, phase=11, center=(-0.015, 0.012),
         cuts=(-0.055, 0.055, 0.018, 0.075, -0.035, 0.06, -0.065,
               0.045, -0.025, 0.07, 0.01, 0.06, -0.04, 0.045),
         lobes=(0.99, 0.96, 1.0, 0.92, 0.98, 0.93, 0.98),
         shoulder=(0.83, 0.65), neck=(1.34, 0.255),
         inner="173e3b", edge="23574e", body="29675a"),
    dict(z=1.20, r=0.66, phase=33, center=(0.034, -0.039),
         cuts=(-0.05, 0.05, -0.025, 0.035, 0.01, 0.06, -0.025,
               0.04, -0.06, 0.05, 0.001, 0.06, -0.015, 0.035),
         lobes=(0.98, 1.0, 0.92, 0.96, 0.98, 0.92, 1.0),
         shoulder=(1.43, 0.54), neck=(1.94, 0.205),
         inner="1e5247", edge="2c715a", body="347c61"),
    dict(z=1.82, r=0.46, phase=5, center=(-0.035, 0.026),
         cuts=(-0.04, 0.025, 0.01, 0.04, -0.025, 0.035, 0.0,
               0.045, -0.04, 0.035, 0.0, 0.035, -0.03, 0.04),
         lobes=(1.0, 0.93, 0.99, 0.94, 0.98, 0.94, 1.0),
         shoulder=(2.05, 0.35), neck=(2.36, 0.13),
         inner="26634f", edge="378062", body="408e68"),
]

for tier in tiers:
    phase, center, lobes = tier["phase"], tier["center"], tier["lobes"]
    rim = ring(tier["z"], tier["r"], phase, center, tier["cuts"], 0.79, lobes)
    connect(neck, rim, tier["inner"], detail=True)
    z, radius = tier["shoulder"]
    shoulder = ring(z, radius, phase + 1.5, center,
                    tuple(cut * 0.27 for cut in tier["cuts"]), 0.95, lobes)
    connect(rim, shoulder, tier["edge"], detail=True)
    z, radius = tier["neck"]
    neck = ring(z, radius, phase + 6, center, notch=0.97)
    connect(shoulder, neck, tier["body"])

tip = len(vertices)
vertices.append((-0.005, -0.012, 2.71))
for j in range(sides):
    face([neck[j], neck[(j + 1) % sides], tip], "49976d", facets[j])

mesh = bpy.data.meshes.new("Pine canopy and trunk")
mesh.from_pydata(vertices, [], faces)
mesh.update()
assert not mesh.validate(), "Mesh needed correction"
tree = bpy.data.objects.new("Pine", mesh)
scene.collection.objects.link(tree)
paint = mesh.color_attributes.new(name="Paint", type="BYTE_COLOR", domain="CORNER")
for polygon, color in zip(mesh.polygons, colors):
    polygon.use_smooth = False
    for index in polygon.loop_indices:
        paint.data[index].color_srgb = color

material = bpy.data.materials.new("Pine paint")
material.use_nodes = True
nodes = material.node_tree.nodes
vertex_color = nodes.new("ShaderNodeVertexColor")
vertex_color.layer_name = "Paint"
material.node_tree.links.new(vertex_color.outputs["Color"], nodes["Principled BSDF"].inputs["Base Color"])
nodes["Principled BSDF"].inputs["Roughness"].default_value = 0.94
mesh.materials.append(material)

bpy.context.view_layer.objects.active = tree
tree.select_set(True)
bpy.context.preferences.filepaths.save_version = 0
for area in bpy.context.screen.areas:
    if area.type == "VIEW_3D":
        space = area.spaces.active
        space.region_3d.view_distance = 4.7
        space.region_3d.view_location = (0, 0, 1.35)
        space.region_3d.view_rotation = Euler((radians(70), 0, radians(23))).to_quaternion()
        space.shading.color_type = "VERTEX"
        space.overlay.show_overlays = False

bpy.ops.wm.save_as_mainfile(filepath=str(root / "art/pine/source.blend"))
bpy.ops.export_scene.gltf(
    filepath=str(root / "src/client/models/pine.glb"),
    export_format="GLB",
    export_vertex_color="MATERIAL",
    export_animations=False,
)
mesh.calc_loop_triangles()
print("Pine:", len(mesh.polygons), "polygons,", len(mesh.loop_triangles), "triangles",
      tuple(round(v, 3) for v in tree.dimensions), "dimensions")

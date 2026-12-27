"""Build the static Ramp Beacon for Thornhold in Blender 4.5."""

from math import cos, sin, pi, radians
from pathlib import Path

import bpy
from mathutils import Euler

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.fps = 24
root = Path.cwd()

# A single watertight stepped profile. The lower skirt is embedded in the
# ramp; the nominal ground plane is at Z=0, directly through the boot.
# Each ring lists height, radius and the paint on the surface above it.
profile = [
    (-0.32, 0.248, "303137"),
    (0.00, 0.275, "303137"),
    (0.07, 0.275, "59606a"),
    (0.12, 0.236, "3e3a37"),
    (0.24, 0.185, "514239"),
    (0.28, 0.172, "422f28"),
    (0.31, 0.172, "926030"),
    (0.33, 0.198, "c38c46"),
    (0.40, 0.198, "e6a649"),
    (0.42, 0.173, "47352d"),
    (0.96, 0.153, "504139"),
    (1.00, 0.177, "9f713b"),
    (1.02, 0.216, "c38c46"),
    (1.10, 0.216, "ad7737"),
    (1.12, 0.187, "392f2c"),
    (1.16, 0.186, "49403a"),
    (1.20, 0.176, "80532c"),
    (1.22, 0.104, "cf832e"),
    (1.40, 0.186, "ffcb59"),
]

verts, faces, colors = [], [], []
sides = 8
for height, radius, _ in profile:
    for j in range(sides):
        angle = j * 2 * pi / sides
        verts.append((radius * cos(angle), radius * sin(angle), height))

faces.append(tuple(reversed(range(sides))))
colors.append("303137")
for i, (_, _, color) in enumerate(profile[:-1]):
    for j in range(sides):
        a = i * sides + j
        b = i * sides + (j + 1) % sides
        faces.append((a, b, b + sides, a + sides))
        # Alternate sparse facets of the amber glass across its lower flanks.
        colors.append("ae6026" if i == len(profile) - 2 and j % 4 == 2 else color)

tip = len(verts)
verts.append((0, 0, 1.75))
for j in range(sides):
    a = (len(profile) - 1) * sides + j
    b = (len(profile) - 1) * sides + (j + 1) % sides
    faces.append((a, b, tip))
    colors.append(["ffcf60", "ffe18c", "ffca50", "eba344"][j % 4])

mesh = bpy.data.meshes.new("Ramp beacon mesh")
mesh.from_pydata(verts, [], faces)
mesh.update()
obj = bpy.data.objects.new("RampBeacon", mesh)
scene.collection.objects.link(obj)
bpy.context.view_layer.objects.active = obj
obj.select_set(True)

paint = mesh.color_attributes.new(name="Paint", type="BYTE_COLOR", domain="CORNER")
for face, color in zip(mesh.polygons, colors):
    face.use_smooth = False
    rgba = tuple(int(color[i:i + 2], 16) / 255 for i in (0, 2, 4)) + (1.0,)
    for loop in face.loop_indices:
        paint.data[loop].color_srgb = rgba

material = bpy.data.materials.new("Beacon paint")
material.use_nodes = True
nodes = material.node_tree.nodes
vertex_color = nodes.new("ShaderNodeVertexColor")
vertex_color.layer_name = "Paint"
bsdf = nodes["Principled BSDF"]
bsdf.inputs["Roughness"].default_value = 0.82
material.node_tree.links.new(vertex_color.outputs["Color"], bsdf.inputs["Base Color"])
mesh.materials.append(material)

bpy.context.preferences.filepaths.save_version = 0
for area in bpy.context.screen.areas:
    if area.type == "VIEW_3D":
        space = area.spaces.active
        space.region_3d.view_distance = 3.3
        space.region_3d.view_location = (0, 0, 0.76)
        space.region_3d.view_rotation = Euler((radians(77), 0, radians(23))).to_quaternion()
        space.shading.color_type = "VERTEX"
        space.overlay.show_overlays = False

bpy.ops.wm.save_as_mainfile(filepath=str(root / "art/ramp-beacon/source.blend"))
bpy.ops.export_scene.gltf(
    filepath=str(root / "src/client/models/ramp-beacon.glb"),
    export_format="GLB",
    export_vertex_color="MATERIAL",
    export_animations=False,
)
mesh.calc_loop_triangles()
print(f"{len(mesh.polygons)} polygons, {len(mesh.loop_triangles)} triangles, 0 bones")

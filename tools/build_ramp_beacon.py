"""Build the static Ramp Beacon for Thornhold in Blender 4.5."""

from math import radians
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


def face(indices, color):
    faces.append(tuple(indices))
    colors.append(color)


def stone(rings, x=0, y=0):
    """Stack chamfered squares. Each ring paints the band above it."""
    start = len(verts)
    for i, (z, r, cut, color) in enumerate(rings):
        a = r - cut
        for u, v in [(-a, -r), (a, -r), (r, -a), (r, a),
                     (a, r), (-a, r), (-r, a), (-r, -a)]:
            verts.append((x + u, y + v, z))
        if i:
            base = start + (i - 1) * 8
            for j in range(8):
                u, v = base + j, base + (j + 1) % 8
                face((u, v, v + 8, u + 8), rings[i - 1][3])
    face(reversed(range(start, start + 8)), rings[0][3])
    face(range(len(verts) - 8, len(verts)), rings[-1][3])


# Buried plinth, battered stone shaft and a projecting sill.
stone([
    (-.65, .38, .065, "1a1f38"), (.12, .38, .065, "a3aabd"),
    (.18, .32, .05, "4a5270"), (.21, .32, .05, "606881"),
    (.74, .295, .05, "a3aabd"), (.78, .27, .04, "1a1f38"),
    (.81, .27, .04, "4a5270"), (.83, .345, .045, "626980"),
    (.90, .345, .045, "a3aabd"), (.93, .31, .035, "313954"),
])
# Amber panes with dark corner mullions.
stone([(.92, .255, .02, "ffb42c"), (1.45, .255, .02, "ffdf72")])
for x in (-.253, .253):
    for y in (-.253, .253):
        stone([(.92, .055, .012, "4c3a32"), (1.45, .055, .012, "493328")], x, y)
stone([
    (1.42, .30, .04, "1a1f38"), (1.45, .39, .05, "303850"),
    (1.51, .39, .05, "a3aabd"), (1.54, .36, .05, "4a5270"),
    (1.75, .08, .015, "a3aabd"),
])

# A golden core and a pair of linked diamonds on every approach.
for side in range(4):
    def panel(points, depth, color):
        start = len(verts)
        for u, z in points:
            x, y = u, -depth
            for _ in range(side):
                x, y = -y, x
            verts.append((x, y, z))
        face(range(start, len(verts)), color)

    panel([(-.105, 1.02), (.105, 1.02), (.105, 1.29), (-.105, 1.29)], .257, "fff494")
    for center, depth in [(-.075, .322), (.075, .323)]:
        def diamond(radius):
            return [(center + radius * u, .49 + radius * v)
                    for u, v in [(0, -1), (1, 0), (0, 1), (-1, 0)]]
        outer, inner = diamond(.133), diamond(.074)
        for j in range(4):
            panel([outer[j-1], outer[j], inner[j], inner[j-1]], depth, "564d49")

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
glass = [i for i, c in enumerate(colors) if c in ("ffb42c", "ffdf72", "fff494")]
glow(mesh, glass, "ffb45a", 1.5)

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

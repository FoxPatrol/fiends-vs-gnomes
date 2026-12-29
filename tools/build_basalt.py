"""Build the Highland Road basalt column with one chipped cap and a broken foot."""

from math import cos, sin, tau, radians
from pathlib import Path
import bpy
import bmesh
from mathutils import Euler

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
root = Path.cwd()
vertices, faces, colors = [], [], []


def facet(indices, color):
    faces.append(tuple(indices))
    colors.append(color)


def column(x, y, radius, height, turn, cap):
    # The long sides alternate with narrow split edges. The buried skirt
    # reaches through the diagonal terrain triangles at the plateau lip.
    corners = []
    for i, size in enumerate([1, .97, 1.04, .98, 1, .96]):
        angle = turn + tau * i / 6
        corners.append((size * cos(angle), size * sin(angle)))
    start = len(vertices)
    for z, scale, bevel in [(-.9, 1.09, .04), (.18, 1.05, .045),
                            (.93, .97, .065), (1, .85, .055)]:
        for i, (u, v) in enumerate(corners):
            for neighbor in (i - 1, (i + 1) % 6):
                a, b = corners[neighbor]
                dx = (u + (a - u) * bevel) * radius * scale
                dy = (v + (b - v) * bevel) * radius * scale
                level = z if z < 0 else z * height + .21 * dx - .13 * dy
                vertices.append((x + dx, y + dy, level))
    facet(reversed(range(start, start + 12)), "282838")
    sides = ["525469", "666879", "45475b", "595968", "41445a", "646373"]
    rim = ["c6bbaa", "ebdbc1", "c0b9ad", "b6afac", "d5c9b9", "e2d6c6"]
    for row in range(3):
        for i in range(12):
            a = start + row * 12 + i
            b = start + row * 12 + (i + 1) % 12
            paint = ["333445", sides[i // 2], rim[i // 2]][row]
            if i % 2 == 0:
                paint = ["454554", "858292", "f0e2c6"][row]
            facet((a, b, b + 12, a + 12), paint)
    # A shallow fracture splits one corner off the otherwise flat crown.
    top = start + 36
    facet((top, top + 1, top + 2, top + 3), "878493")
    facet([top, *range(top + 3, top + 8)], cap)
    facet([top, *range(top + 7, top + 12)], "96949b")


column(0, 0, .63, 1.62, .2, "a19fa4")
column(-.44, -.41, .244, .54, -.1, "928e91")
column(.02, -.61, .137, .28, .52, "aca39c")

# Triangular blades nestle between the split stones at the foot.
for x, lean, height, paint in [(-.32, -.14, .26, "99a447"),
                               (-.29, .01, .38, "b5bf53"),
                               (-.27, .12, .23, "7a8d38")]:
    base = len(vertices)
    vertices.extend([(x - .048, -.685, -.035), (x + .048, -.685, -.035),
                     (x, -.76, -.035), (x + lean, -.77, height)])
    facet((base, base + 1, base + 2), "50632f")
    for i in range(3):
        facet((base + (i + 1) % 3, base + i, base + 3), paint if i else "64722f")

mesh = bpy.data.meshes.new("Basalt columns")
mesh.from_pydata(vertices, [], faces)
mesh.update()
assert not mesh.validate(), "Invalid mesh"
bm = bmesh.new()
bm.from_mesh(mesh)
assert all(e.is_manifold for e in bm.edges), "Open edge"
assert bm.calc_volume(signed=True) > 0, "Inward winding"
assert all(f.calc_area() > 0.00001 for f in bm.faces), "Degenerate face"
bm.free()

obj = bpy.data.objects.new("Basalt", mesh)
scene.collection.objects.link(obj)
paint = mesh.color_attributes.new(name="Paint", type="BYTE_COLOR", domain="CORNER")
for face, color in zip(mesh.polygons, colors):
    rgba = tuple(int(color[j:j+2],16)/255 for j in (0,2,4)) + (1,)
    for loop in face.loop_indices:
        paint.data[loop].color_srgb = rgba

material = bpy.data.materials.new("Basalt paint")
material.use_nodes = True
nodes = material.node_tree.nodes
vertex_color = nodes.new("ShaderNodeVertexColor")
vertex_color.layer_name = "Paint"
shader = nodes["Principled BSDF"]
shader.inputs["Roughness"].default_value = 0.92
material.node_tree.links.new(vertex_color.outputs["Color"], shader.inputs["Base Color"])
mesh.materials.append(material)

bpy.context.view_layer.objects.active = obj
obj.select_set(True)
bpy.context.preferences.filepaths.save_version = 0
for area in bpy.context.screen.areas:
    if area.type == "VIEW_3D":
        space = area.spaces.active
        space.region_3d.view_distance = 3.65
        space.region_3d.view_location = (0, 0, 0.76)
        space.region_3d.view_rotation = Euler((radians(59),0,radians(28))).to_quaternion()
        space.shading.color_type = "VERTEX"
        space.overlay.show_overlays = False

bpy.ops.wm.save_as_mainfile(filepath=str(root / "art/basalt/source.blend"))
bpy.ops.export_scene.gltf(
    filepath=str(root / "src/client/models/basalt.glb"),
    export_format="GLB",
    export_vertex_color="MATERIAL",
    export_animations=False,
)
mesh.calc_loop_triangles()
print("Basalt", len(mesh.polygons), "polygons,", len(mesh.loop_triangles), "triangles",
      list(obj.dimensions), "dimensions")


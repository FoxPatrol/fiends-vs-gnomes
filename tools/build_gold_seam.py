"""Build the grounded, vertex-painted Gold Seam for one terrain cell."""
from math import radians, sin, cos
from pathlib import Path

import bpy
import bmesh
from mathutils import Euler

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.fps = 24
root = Path.cwd()
verts, faces, colors = [], [], []


def face(indices, paint):
    faces.append(indices)
    colors.append(paint)


def loft(rings, side_paints, bottom, top):
    """Connect counter-clockwise rings with beveled and painted facets."""
    start = len(verts)
    n = len(rings[0])
    verts.extend(point for ring in rings for point in ring)
    face(list(reversed(range(start, start + n))), bottom)
    for k, paints in enumerate(side_paints):
        a = start + k * n
        for j in range(n):
            next_j = (j + 1) % n
            face([a + j, a + next_j, a + n + next_j, a + n + j], paints[j])
    face(list(range(start + n * (len(rings)-1), start + n * len(rings))), top)


# Match the Crystal Seam's chipped slate matrix, enlarged to one tile wide.
outline = [(-.47, -.11), (-.34, -.34), (-.06, -.41), (.28, -.34),
           (.48, -.10), (.39, .21), (.13, .39), (-.25, .31)]
levels = [
    (.70, [0] * 8),
    (1.00, [.12, .14, .10, .17, .11, .13, .15, .12]),
    (.78, [.29, .31, .25, .26, .30, .24, .33, .28]),
]
rings = []
for scale, heights in levels:
    ring = []
    for (x, y), z in zip(outline, heights):
        ring.append(len(verts))
        verts.append(((x - .005) / .95 * scale, y * 1.0625 * scale, z))
    rings.append(ring)
face(list(reversed(rings[0])), "263149")
lower = ["354252", "3b4e60", "28394b", "3e5363", "344553", "263749", "41505b", "2d3f51"]
upper = ["576b77", "819098", "596f80", "677b88", "4d6273", "52616f", "687889", "87969c"]
for j in range(8):
    k = (j + 1) % 8
    face([rings[0][j], rings[0][k], rings[1][k], rings[1][j]], lower[j])
    face([rings[1][j], rings[1][k], rings[2][k], rings[2][j]], upper[j])
crown = len(verts)
verts.append((-.035, .024, .305))
crown_colors = ["7c929d", "607581", "8d9fa5", "637885", "51677b", "8398a4", "70828e", "889aa3"]
for j, color in enumerate(crown_colors):
    face([rings[2][j], rings[2][(j + 1) % 8], crown], color)

# The clipped cross section has four broad faces and four narrower glint facets.
section = [
    (-.68, -1), (.70, -1), (1, -.62), (1, .66),
    (.58, 1), (-.67, 1), (-1, .60), (-1, -.68),
]


def vein(x, y, bottom, height, width, depth, lean_x, lean_y, turn, scale, wedge=False):
    angle = radians(turn)
    # z and the top slopes are continuous planes across each respective ring.
    rings = []
    for fraction, taper, lateral, slope in [
        (0, .56, 0, 0),
        (.13, .91, .08, .01),
        (.30, 1, .24, .035),
        (.80 if wedge else .84, .83 if wedge else .89, .88, -.11 if turn < -9 else .11),
        (.94, .64 if wedge else .72, 1, -.13 if turn < -9 else .13),
    ]:
        ring = []
        for px, py in section:
            u, v = px * width * taper, py * depth * taper
            ring.append((
                x + lean_x * lateral + u * cos(angle) - v * sin(angle),
                y + lean_y * lateral + u * sin(angle) + v * cos(angle),
                bottom + height * fraction + height * slope * (.54 * px + .46 * py),
            ))
        rings.append(ring)
    palettes = [
        ["945620", "b77829", "ad6c25", "845020", "9d6022", "b77829", "936021", "c58a30"],
        ["b47a2c", "e2a543", "b77c28", "a46b26", "b47a2c", "d99b37", "b67c28", "edb94e"],
        ["e8ac3f", "ffe19a", "bd842d", "ce9332", "b37b24", "de9f36", "edb44b", "ffca62"],
        ["ffd779", "fff0b0", "e6ad42", "e2a747", "d29838", "e9ad47", "ffd17a", "ffe59a"],
    ]
    # Each wedge has a slightly different warm value, without adding texture noise.
    def tint(color):
        return "".join(f"{min(255, round(int(color[i:i+2],16)*scale)):02x}" for i in (0, 2, 4))
    loft(rings, [[tint(c) for c in row] for row in palettes], tint("8b551e"), tint("ffe697"))


vein(-.025, .09, .18, 1.77, .163, .145, .025, .01, -8, 1)
vein(-.170, -.10, .17, 1.12, .177, .135, -.185, -.057, -13, .95, True)
vein(.168, -.105, .17, 1.37, .180, .143, .165, -.060, 17, .99, True)

mesh = bpy.data.meshes.new("Gold Seam mesh")
mesh.from_pydata(verts, [], faces)
mesh.update()
obj = bpy.data.objects.new("Gold Seam", mesh)
scene.collection.objects.link(obj)
paint = mesh.color_attributes.new(name="Paint", type="BYTE_COLOR", domain="CORNER")
for poly, color in zip(mesh.polygons, colors):
    rgba = tuple(int(color[i:i + 2], 16) / 255 for i in (0, 2, 4)) + (1,)
    for loop in poly.loop_indices:
        paint.data[loop].color_srgb = rgba

material = bpy.data.materials.new("Ore paint")
material.use_nodes = True
nodes = material.node_tree.nodes
vertex_color = nodes.new("ShaderNodeVertexColor")
vertex_color.layer_name = "Paint"
shader = nodes["Principled BSDF"]
shader.inputs["Roughness"].default_value = .82
material.node_tree.links.new(vertex_color.outputs["Color"], shader.inputs["Base Color"])
mesh.materials.append(material)

# Check the closed components, winding, triangle areas, and grounded footprint.
bm = bmesh.new()
bm.from_mesh(mesh)
assert all(e.is_manifold for e in bm.edges)
assert bm.calc_volume(signed=True) > 0
assert all(f.calc_area() > 0.00001 for f in bm.faces)
bm.free()
mesh.calc_loop_triangles()
assert all(t.area > 0.00001 for t in mesh.loop_triangles)
bpy.context.view_layer.objects.active = obj
obj.select_set(True)
assert abs(min(v.co.z for v in mesh.vertices)) < 1e-6

for screen in bpy.data.screens:
    for area in screen.areas:
        if area.type == "VIEW_3D":
            space = area.spaces.active
            space.region_3d.view_distance = 3.3
            space.region_3d.view_location = (0, 0, 1)
            space.region_3d.view_rotation = Euler((radians(70), 0, radians(24))).to_quaternion()
            space.shading.color_type = "VERTEX"
            space.overlay.show_overlays = False

bpy.context.preferences.filepaths.save_version = 0
bpy.ops.wm.save_as_mainfile(filepath=str(root / "art/gold-seam/source.blend"))
bpy.ops.export_scene.gltf(
    filepath=str(root / "src/client/models/gold-seam.glb"),
    export_format="GLB",
    export_vertex_color="MATERIAL",
    export_animations=False,
)
print(len(mesh.polygons), "polygons", len(mesh.loop_triangles), "triangles", tuple(obj.dimensions))



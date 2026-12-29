"""Build the grounded, vertex-painted slate terrain boulder in Blender 4.5."""

from pathlib import Path
from math import radians
import bpy
import bmesh
from mathutils import Euler

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.fps = 24
root = Path.cwd()

# Counterclockwise rings viewed from above. The broad, nearly flat sole
# keeps the mass planted; the shoulder is displaced toward the back right.
rings = [
    [(0.01,-.53,0), (.38,-.50,0), (.58,-.26,0), (.60,.16,0),
     (.34,.51,0), (-.03,.59,0), (-.40,.43,0), (-.59,.18,0),
     (-.61,-.18,0), (-.40,-.48,0)],
    [(-.03,-.66,.35), (.43,-.58,.31), (.72,-.28,.43), (.68,.21,.38),
     (.45,.64,.31), (-.10,.66,.42), (-.51,.44,.28), (-.70,.12,.43),
     (-.68,-.21,.38), (-.50,-.59,.53)],
    [(0.02,-.58,.91), (.46,-.49,1.05), (.66,-.13,1.02), (.64,.28,1.21),
     (.37,.57,1.19), (-.05,.59,1.11), (-.47,.38,.99), (-.60,.14,.95),
     (-.49,-.23,.73), (-.27,-.55,.73)],
    [(0.09,-.35,1.30), (.36,-.30,1.39), (.49,-.08,1.47), (.45,.23,1.53),
     (.27,.43,1.43), (-.06,.40,1.36), (-.30,.26,1.34), (-.40,.08,1.26),
     (-.26,-.21,1.24), (-.13,-.32,1.28)],
    [(0.10,-.27,1.39), (.28,-.22,1.44), (.40,-.08,1.50), (.35,.18,1.54),
     (.22,.34,1.46), (-.04,.32,1.40), (-.22,.20,1.37), (-.28,.05,1.31),
     (-.19,-.12,1.31), (-.02,-.23,1.34)],
]
rings[0] = [(x, y, -.9) for x, y, _ in rings[0]]
vertices = [point for ring in rings for point in ring]
faces, colors = [], []

def facet(indices, color):
    faces.append(indices)
    colors.append(color)

# Two pale facets catch the moon on the back-left bevel.
paint_rows = [
    [("1a1f38", "272f49")] * 10,
    [("414966", "4a5270")] * 10,
    [("68738d", "717d97")] * 10,
    [("c4d2ec", "c4d2ec") if i in (5, 6) else ("8793ad", "909bb2") for i in range(10)],
]

facet(tuple(reversed(range(10))), "1a1f38")
for level, row in enumerate(paint_rows):
    for i, (a, b) in enumerate(row):
        j = (i + 1) % 10
        lower = level * 10
        upper = lower + 10
        if (level + i) % 2:
            facet((lower+i, lower+j, upper+i), a)
            facet((lower+j, upper+j, upper+i), b)
        else:
            facet((lower+i, lower+j, upper+j), a)
            facet((lower+i, upper+j, upper+i), b)

# The upper cap is part of the closed slate mesh. No overlay or extra shell.
center = len(vertices)
vertices.append((0.07, 0.04, 1.47))
top = 40
for i in range(10):
    facet((top+i, top+(i+1)%10, center), "a3aabd")

mesh = bpy.data.meshes.new("Boulder slate")
mesh.from_pydata(vertices, [], faces)
mesh.update()
assert not mesh.validate(), "Invalid mesh"
bm = bmesh.new()
bm.from_mesh(mesh)
assert all(e.is_manifold for e in bm.edges), "Open edge"
assert bm.calc_volume(signed=True) > 0, "Inward winding"
assert all(f.calc_area() > 0.00001 for f in bm.faces), "Degenerate face"
bm.free()

obj = bpy.data.objects.new("Boulder", mesh)
scene.collection.objects.link(obj)
paint = mesh.color_attributes.new(name="Paint", type="BYTE_COLOR", domain="CORNER")
for face, color in zip(mesh.polygons, colors):
    rgba = tuple(int(color[j:j+2],16)/255 for j in (0,2,4)) + (1,)
    for loop in face.loop_indices:
        paint.data[loop].color_srgb = rgba

material = bpy.data.materials.new("Slate paint")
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

bpy.ops.wm.save_as_mainfile(filepath=str(root / "art/boulder/source.blend"))
bpy.ops.export_scene.gltf(
    filepath=str(root / "src/client/models/boulder.glb"),
    export_format="GLB",
    export_vertex_color="MATERIAL",
    export_animations=False,
)
mesh.calc_loop_triangles()
print("Boulder", len(mesh.polygons), "polygons,", len(mesh.loop_triangles), "triangles",
      list(obj.dimensions), "dimensions")


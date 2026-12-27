"""Build the grounded, stationary Gold Pickup in Blender 4.5 from the repo root."""

from math import cos, sin, pi, radians
from pathlib import Path

import bpy
from mathutils import Euler, Vector

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.fps = 24
root = Path.cwd()
verts, faces, colors = [], [], []
SIDES = 12


def face(indices, color):
    faces.append(indices)
    colors.append(color)


def coin(center, radius, thickness, rotation, bright, stamped=False, base=False):
    """One beveled coin, including the relief and raised rim in its surface."""
    transform = Euler(tuple(map(radians, rotation))).to_matrix()
    shade = "965221" if base else ("c28435" if bright else "98551f")
    edge = "e8bd57" if bright else "c57e30"
    rim = "ffe59a" if bright else "ffc765"
    field = "f5cc65" if bright else "f1bb57"
    start = len(verts)
    h = thickness / 2
    profile = [
        (-h, .88, shade),
        (-h + .014, 1, shade),
        (h - .014, 1, edge),
        (h, .90, rim),
        (h, .78, rim),
        (h - .005, .73, field),
    ]
    for k, (z, r, color) in enumerate(profile):
        offset = len(verts)
        for j in range(SIDES):
            a = 2 * pi * j / SIDES
            verts.append(transform @ Vector((radius * r * cos(a), radius * r * sin(a), z)) + Vector(center))
        if k == 0:
            face(list(reversed(range(start, start + SIDES))), shade)
        else:
            for j in range(SIDES):
                i = offset + j
                next_i = offset + (j + 1) % SIDES
                face([i - SIDES, next_i - SIDES, next_i, i], color)
    if not stamped:
        face(list(range(offset, offset + SIDES)), field)
        return
    # The diamond's four facets rise continuously from the circular coin field.
    diamond = len(verts)
    for j in range(SIDES):
        a = 2 * pi * j / SIDES
        # Ray intersection with a diamond of width 0.88r and height 1.14r.
        r = 1 / (abs(cos(a)) / (.44 * radius) + abs(sin(a)) / (.57 * radius))
        verts.append(transform @ Vector((r * cos(a), r * sin(a), h - .005)) + Vector(center))
    relief = len(verts)
    verts.append(transform @ Vector((0, 0, h + .037)) + Vector(center))
    facet_colors = ["fff0aa", "ffe18c", "d29738", "b6782e"]
    for j in range(SIDES):
        n = (j + 1) % SIDES
        face([offset+j, offset+n, diamond+n, diamond+j], field)
        face([diamond+j, diamond+n, relief], facet_colors[j // 3])


# Small lateral offsets read at tabletop distance. Individual coins are seated
# with narrow dark recesses between bevels and the base contacts the ground.
for i, (x, y, angle) in enumerate([
    (-.041, .037, 8), (-.015, .048, -8), (-.036, .045, 4),
    (-.051, .059, 16), (-.050, .041, 0),
]):
    coin((x, y, .043 + i * .0865), .227, .086, (0, 0, angle), i % 2 == 1, stamped=False, base=i == 0)

# Positive local Z points forward (-Y) and upward after the lean. Calculate
# exact center height from the transformed underside and circular extremum.
lean_radius, lean_thickness = .225, .079
lean_rotation = (75, 0, 8)
transform = Euler(tuple(map(radians, lean_rotation))).to_matrix()
lowest = min((transform @ Vector((lean_radius * r * cos(2*pi*j/SIDES),
                                     lean_radius * r * sin(2*pi*j/SIDES), z))).z
             for z, r in [(-lean_thickness/2, .88), (-lean_thickness/2+.014, 1)]
             for j in range(SIDES))
coin((.100, -.207, -lowest), lean_radius, lean_thickness, lean_rotation, False, stamped=True)

mesh = bpy.data.meshes.new("GoldPickup")
mesh.from_pydata(verts, [], faces)
mesh.update()
obj = bpy.data.objects.new("GoldPickup", mesh)
scene.collection.objects.link(obj)
paint = mesh.color_attributes.new(name="Paint", type="BYTE_COLOR", domain="CORNER")
for polygon, color in zip(mesh.polygons, colors):
    rgba = tuple(int(color[j:j+2], 16) / 255 for j in (0, 2, 4)) + (1,)
    for index in polygon.loop_indices:
        paint.data[index].color_srgb = rgba
mat = bpy.data.materials.new("Coin paint")
mat.use_nodes = True
nodes = mat.node_tree.nodes
shader = nodes["Principled BSDF"]
shader.inputs["Roughness"].default_value = .73
attribute = nodes.new("ShaderNodeVertexColor")
attribute.layer_name = "Paint"
mat.node_tree.links.new(attribute.outputs["Color"], shader.inputs["Base Color"])
mesh.materials.append(mat)

bpy.context.view_layer.objects.active = obj
obj.select_set(True)
bpy.context.preferences.filepaths.save_version = 0
for area in bpy.context.screen.areas:
    if area.type == "VIEW_3D":
        space = area.spaces.active
        space.region_3d.view_distance = 1.5
        space.region_3d.view_location = (0, 0, .24)
        space.region_3d.view_rotation = Euler((radians(41), 0, radians(22))).to_quaternion()
        space.shading.color_type = "VERTEX"
        space.overlay.show_overlays = False
bpy.ops.wm.save_as_mainfile(filepath=str(root / "art/gold-pickup/source.blend"))
bpy.ops.export_scene.gltf(filepath=str(root / "src/client/models/gold-pickup.glb"),
                          export_format="GLB", export_vertex_color="MATERIAL", export_animations=False)
mesh.calc_loop_triangles()
print(f"{len(mesh.polygons)} polygons, {len(mesh.loop_triangles)} triangles, dimensions {tuple(obj.dimensions)}")

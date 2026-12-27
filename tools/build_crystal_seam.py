"""Build the grounded, vertex-painted Crystal Seam in Blender 4.5."""

from math import cos, sin, pi, radians
from pathlib import Path

import bpy
from mathutils import Euler, Vector


bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.fps = 24
root = Path.cwd()
vertices, faces, colors = [], [], []


def vertex(point):
    vertices.append(tuple(point))
    return len(vertices) - 1


def face(indices, color):
    faces.append(indices)
    colors.append(color)


# The slate matrix is a single chipped slab with an irregular crown. Its
# underside is flat at Z=0, with its narrow roots inside the footprint.
outline = [(-.47, -.11), (-.34, -.34), (-.06, -.41), (.28, -.34),
           (.48, -.10), (.39, .21), (.13, .39), (-.25, .31)]
levels = [
    (.70, [0] * 8),
    (1.00, [.12, .14, .10, .17, .11, .13, .15, .12]),
    (.78, [.29, .31, .25, .26, .30, .24, .33, .28]),
]
rings = [[vertex((x * scale, y * scale, height))
          for (x, y), height in zip(outline, heights)]
         for scale, heights in levels]
face(list(reversed(rings[0])), '263149')
lower = ['354252', '3b4e60', '28394b', '3e5363', '344553', '263749', '41505b', '2d3f51']
upper = ['576b77', '819098', '596f80', '677b88', '4d6273', '52616f', '687889', '87969c']
for j in range(len(outline)):
    k = (j + 1) % len(outline)
    face([rings[0][j], rings[0][k], rings[1][k], rings[1][j]], lower[j])
    face([rings[1][j], rings[1][k], rings[2][k], rings[2][j]], upper[j])
crown = vertex((-.035, .024, .305))
crown_colors = ['7c929d', '607581', '8d9fa5', '637885', '51677b', '8398a4', '70828e', '889aa3']
for j in range(len(outline)):
    face([rings[2][j], rings[2][(j + 1) % len(outline)], crown], crown_colors[j])


def crystal(bottom, tip, radius, turn, palette):
    """Six broad prism planes and a slim cut ridge on the forward corner."""
    bottom, tip = Vector(bottom), Vector(tip)
    axis = tip - bottom
    direction = axis.normalized()
    right = Vector((1, 0, 0))
    right = (right - right.dot(direction) * direction).normalized()
    up = direction.cross(right)
    # Truncate one vertex of the hexagon to expose a narrow, bright seam.
    hexagon = [Vector((cos(turn + i*pi/3), sin(turn + i*pi/3))) for i in range(6)]
    section = [hexagon[0].lerp(hexagon[5], .10), hexagon[0].lerp(hexagon[1], .10), *hexagon[1:]]
    lower, body, cap = palette
    # Both terminations are real closed points. The buried point joins the
    # bedrock, while the elongated cap reads as a distinct triangular silhouette.
    start = vertex(bottom)
    ring_a, ring_b = [], []
    shoulder = [.00, .00, .018, -.012, .008, -.018, .008]
    for i, point in enumerate(section):
        radial = right * point.x + up * point.y
        ring_a.append(vertex(bottom + axis * (.32 + shoulder[i]) + radial * radius))
        ring_b.append(vertex(bottom + axis * (.61 + shoulder[i]) + radial * radius * .93))
    end = vertex(tip)
    for i in range(len(section)):
        j = (i + 1) % len(section)
        face([start, ring_a[j], ring_a[i]], lower[i])
        face([ring_a[i], ring_a[j], ring_b[j], ring_b[i]], body[i])
        face([ring_b[i], ring_b[j], end], cap[i])


crystal((-.025, .02, .055), (-.035, .055, 2.19), .235, radians(-130), (
    ['4aafce', '28678e', '265080', '254871', '388bb1', '3290af', '2b79a5'],
    ['d5fcf7', '87e7f2', '49b9dc', '337ba8', '3897c4', '72d9ed', '86e6f4'],
    ['e9ffff', 'a4f6fb', '60d7ed', '307fae', '4cadd5', '7de7f5', '95edf7'],
))
crystal((-.09, .04, .075), (-.456, -.19, 1.48), .169, radians(-96), (
    ['4fa9cd', '317c9a', '285170', '234775', '2b779e', '419ebb', '2a7196'],
    ['cef9f4', '65cce7', '4ba4c9', '3d88af', '58c5dd', '8ae8ed', '6cdce6'],
    ['e3ffff', '86e2ec', '64c9df', '3e9fc3', '70dcea', 'a8f4f4', '80edee'],
))
crystal((.075, .035, .085), (.439, -.125, 1.26), .157, radians(-149), (
    ['60c7e4', '275c8a', '234774', '2b6997', '3d96b8', '287599', '2d6087'],
    ['d5ffff', '79d8ec', '378eb9', '3b82a7', '62c9e6', '87eaf4', '98e6ef'],
    ['f0ffff', '9cf1f8', '4aadd3', '4aa7cb', '88e8f4', 'a7f5f8', 'a1f2f5'],
))

mesh = bpy.data.meshes.new('Crystal Seam facets')
mesh.from_pydata(vertices, [], faces)
mesh.update()
object_ = bpy.data.objects.new('Crystal Seam', mesh)
scene.collection.objects.link(object_)
paint = mesh.color_attributes.new(name='Paint', type='BYTE_COLOR', domain='CORNER')
for polygon, color in zip(mesh.polygons, colors):
    rgba = tuple(int(color[i:i + 2], 16) / 255 for i in (0, 2, 4)) + (1,)
    for loop in polygon.loop_indices:
        paint.data[loop].color_srgb = rgba

material = bpy.data.materials.new('Crystal and slate')
material.use_nodes = True
nodes = material.node_tree.nodes
vertex_color = nodes.new('ShaderNodeVertexColor')
vertex_color.layer_name = 'Paint'
material.node_tree.links.new(vertex_color.outputs['Color'], nodes['Principled BSDF'].inputs['Base Color'])
nodes['Principled BSDF'].inputs['Roughness'].default_value = .73
mesh.materials.append(material)

bpy.context.view_layer.objects.active = object_
object_.select_set(True)
bpy.context.preferences.filepaths.save_version = 0
for area in bpy.context.screen.areas:
    if area.type == 'VIEW_3D':
        space = area.spaces.active
        space.region_3d.view_location = (0, 0, 1.05)
        space.region_3d.view_distance = 3.9
        space.region_3d.view_rotation = Euler((radians(70), 0, radians(23))).to_quaternion()
        space.shading.color_type = 'VERTEX'
        space.overlay.show_overlays = False

assert not mesh.validate(), 'Invalid geometry'
mesh.calc_loop_triangles()
assert all(t.area > 1e-8 for t in mesh.loop_triangles)
bpy.ops.wm.save_as_mainfile(filepath=str(root / 'art/crystal-seam/source.blend'))
bpy.ops.export_scene.gltf(filepath=str(root / 'src/client/models/crystal-seam.glb'),
                         export_format='GLB', export_vertex_color='MATERIAL',
                         export_animations=False)
print('Crystal Seam:', len(mesh.polygons), 'polygons;', len(mesh.loop_triangles), 'triangles')

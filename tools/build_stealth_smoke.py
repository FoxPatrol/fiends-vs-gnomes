"""One wind-sheared puff. The client scatters and animates copies at cast time."""
from pathlib import Path
from math import sin, cos
import bpy
from mathutils import Vector

bpy.ops.wm.read_factory_settings(use_empty=True)
root = Path.cwd()
bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=3)
puff = bpy.context.object
puff.name = "Billow"
mesh = puff.data
# A broad lower bank and three rounded crests. Keep a single closed surface
# so overlapping lobes don't stack opacity inside each puff.
lobes = [Vector(v).normalized() for v in [(-1,0,.4),(.4,0,1),(.8,.6,0),(0,-1,.2),(-.4,.8,-.4)]]
paint = mesh.color_attributes.new(name="Paint", type="FLOAT_COLOR", domain="POINT")
for v in mesh.vertices:
    x,y,z = v.co
    swell = sum(max(0, v.co.dot(axis))**9 for axis in lobes)
    r = .73 + .33*swell + .045*sin(8*x)*cos(7*y+z)
    v.co = (x*r + .18*z, y*r, z*r*.84)
    light = .5 + .4*z - .1*x
    paint.data[v.index].color = (.09+.54*light, .085+.59*light, .15+.64*light, 1)
mesh.update()
mat = bpy.data.materials.new("Ash")
mat.use_nodes = True
paint_node = mat.node_tree.nodes.new("ShaderNodeVertexColor")
paint_node.layer_name = "Paint"
mat.node_tree.links.new(paint_node.outputs["Color"], mat.node_tree.nodes["Principled BSDF"].inputs["Base Color"])
mesh.materials.append(mat)
for area in bpy.context.screen.areas:
    if area.type == 'VIEW_3D':
        area.spaces.active.shading.color_type = 'VERTEX'
        area.spaces.active.region_3d.view_distance = 4
bpy.context.preferences.filepaths.save_version = 0
bpy.ops.wm.save_as_mainfile(filepath=str(root/'art/stealth-smoke/source.blend'),compress=True)
bpy.ops.export_scene.gltf(filepath=str(root/'src/client/models/stealth-smoke.glb'), export_format='GLB', export_vertex_color='MATERIAL', export_animations=False)

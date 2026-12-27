"""Build the static Hunter Cache from the repository root in Blender 4.5."""

from math import radians
from pathlib import Path

import bpy
import bmesh
from mathutils import Euler


bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.fps = 24
root = Path.cwd()
vertices, faces, colors = [], [], []


def solid(rings, side_colors, cap_colors):
    """Closed faceted solid with matching vertex order on each ring."""
    start = len(vertices)
    count = len(rings[0])
    for ring in rings:
        vertices.extend(ring)
    faces.append(tuple(reversed(range(start, start + count))))
    colors.append(cap_colors[0])
    for k in range(len(rings) - 1):
        a = start + k * count
        for j in range(count):
            next_j = (j + 1) % count
            faces.append((a+j, a+next_j, a+count+next_j, a+count+j))
            colors.append(side_colors[k][j] if isinstance(side_colors[k], list) else side_colors[k])
    faces.append(tuple(range(start + (len(rings)-1)*count, start + len(rings)*count)))
    colors.append(cap_colors[1])


def rectangle(w, d, z, chamfer, center=(0, 0)):
    x, y = center
    return [(x+u, y+v, z) for u, v in [
        (-w+chamfer, -d), (w-chamfer, -d), (w, -d+chamfer), (w, d-chamfer),
        (w-chamfer, d), (-w+chamfer, d), (-w, d-chamfer), (-w, -d+chamfer)]]


def chest_body():
    # Heavy bottom lip, tapered plum timber and a deeply recessed dark lid seam.
    rings = [rectangle(w, d, z, c) for z, w, d, c in [
        (0, .39, .276, .045), (.035, .425, .295, .038),
        (.081, .422, .294, .038), (.105, .402, .278, .042),
        (.356, .414, .287, .036), (.385, .419, .293, .036),
        (.401, .405, .277, .040), (.414, .396, .269, .040)]]
    solid(rings, ['291e30', '442137', '79314c',
                  ['74314b','512236','5e273e','502037',
                   '572238','512236','6c2b43','7e3650'],
                  '79344d', '29192b', '1d1725'], ('261a2c', '1c1723'))


# The wooden barrel lid's cross-section. Front is negative Y. Sparse variation
# across the broad longitudinal staves makes the arch read even at game zoom.
profile = [(-.299, .416), (-.274, .514), (-.198, .601),
           (-.092, .651), (.092, .651), (.198, .601),
           (.274, .514), (.299, .416), (.273, .407), (-.273, .407)]


def arch_ring(x, rise=0, spread=0):
    return [(x, y + spread*y/.299, z+rise) for y, z in profile]


chest_body()
solid([arch_ring(-.410, -.010, -.017), arch_ring(-.384),
       arch_ring(.384), arch_ring(.410, -.010, -.017)],
      [['834734','92543b','a45f3f','a66546','98513b','784131','66392e','432436','34202d','472634'],
       ['774334','8e5039','a86343','b47450','9d5a40','7a3d32','603128','51293a','3a1c2a','4c2b39'],
       ['67372e','77402e','8f5038','92573a','844635','6c3629','573028','422233','321f2a','492534']],
      ('65352f', '60332c'))


def lid_strap(center):
    # Continuous arch strap, raised dark iron web with warm brass side rails.
    # Each band is a closed thin solid seated in the same shaped barrel surface.
    outer = [(y + .012*y/.299, z+.018) for y, z in profile[:8]]
    inner = [(y + .002*y/.299, z+.002) for y, z in reversed(profile[:8])]
    strap_section = outer + inner
    rings = [[(center+x, y, z) for y,z in strap_section] for x in (-.056,-.038,.038,.056)]
    shade = ['e2a54f', '293449', 'bc8036']
    solid(rings, [[c]*7 + ['302636'] + [c]*7 + ['302636'] for c in shade], ('aa743d','875a36'))


def face_strap(center, front):
    # Side rails continue along the vertical body but stop at the seam.
    section = [(front*.274,.039),(front*.305,.039),(front*.305,.382),(front*.274,.382)]
    rings = [[(center+x,y,z) for y,z in section] for x in (-.056,-.039,.039,.056)]
    solid(rings, ['cb9141','293449','dfa44e'], ('aa743d','875a36'))


for x in (-.267,.267):
    lid_strap(x)
    for front in (-1,1):
        face_strap(x, front)


def diamond_clasp():
    z = .268
    # The lock does not cross the lid seam. Larger brass bezel silhouettes the
    # red stone and the forward apex throws one readable geometric highlight.
    def ring(y, w, h):
        return [(-w,y,z),(0,y,z-h),(w,y,z),(0,y,z+h)]
    solid([ring(-.286,.120,.107), ring(-.311,.123,.110),
           ring(-.326,.108,.095), ring(-.330,.084,.073)],
          ['784a35','e8ae52','9b5b36'], ('663b30','491b2a'))
    start = len(vertices)
    vertices.extend(ring(-.333,.080,.069) + [(0,-.379,z)])
    faces.append((start+3,start+2,start+1,start))
    colors.append('761f31')
    for j,c in enumerate(['ae263a','7c2030','d84949','fc6851']):
        faces.append((start+j,start+(j+1)%4,start+4))
        colors.append(c)


diamond_clasp()

# The second red diamond is a shallow crown seal on the wood, visible from
# directly overhead. Its stepped facets follow the barrel lid rather than
# floating above the sloping staves.
for w, length, offset, paint in [(.133,.187,.004,'dcaa59'),(.109,.150,.014,'b9273b')]:
    start = len(vertices)
    def height(y):
        return .651 - max(0, abs(y)-.092)*(.050/.106) + offset
    middle = w*(1-.092/length)
    outline = [(-w,0),(-middle,-.092),(0,-length),(middle,-.092),
               (w,0),(middle,.092),(0,length),(-middle,.092)]
    for x,y in outline:
        vertices.append((x,y,height(y)))
    vertices.append((0,0,.651+offset+.014))
    for x,y in outline:
        vertices.append((x,y,height(y)-offset-.003))
    for j,c in enumerate([paint]*8 if paint=='dcaa59' else ['c63542','e44943','ed5245','ed5245','961f34','961f34','b02739','b02739']):
        n = (j+1)%8
        faces.append((start+j,start+n,start+8))
        colors.append(c)
        faces.append((start+n,start+j,start+9+j,start+9+n))
        colors.append('a16a38' if paint=='dcaa59' else '8f2333')


mesh = bpy.data.meshes.new('HunterCache')
mesh.from_pydata(vertices, [], faces)
mesh.update()
obj = bpy.data.objects.new('HunterCache', mesh)
scene.collection.objects.link(obj)
paint = mesh.color_attributes.new(name='Paint', type='BYTE_COLOR', domain='CORNER')
for polygon,color in zip(mesh.polygons,colors):
    rgba = tuple(int(color[j:j+2],16)/255 for j in (0,2,4)) + (1,)
    for index in polygon.loop_indices:
        paint.data[index].color_srgb = rgba

bm = bmesh.new()
bm.from_mesh(mesh)
bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))
bm.to_mesh(mesh)
bm.free()
mat = bpy.data.materials.new('Cache paint')
mat.use_nodes = True
shader = mat.node_tree.nodes['Principled BSDF']
shader.inputs['Roughness'].default_value = .79
attribute = mat.node_tree.nodes.new('ShaderNodeVertexColor')
attribute.layer_name = 'Paint'
mat.node_tree.links.new(attribute.outputs['Color'], shader.inputs['Base Color'])
mesh.materials.append(mat)

bpy.context.view_layer.objects.active = obj
obj.select_set(True)
bpy.context.preferences.filepaths.save_version = 0
for area in bpy.context.screen.areas:
    if area.type == 'VIEW_3D':
        space = area.spaces.active
        space.region_3d.view_distance = 1.65
        space.region_3d.view_location = (0,0,.34)
        space.region_3d.view_rotation = Euler((radians(59),0,radians(28))).to_quaternion()
        space.shading.color_type = 'VERTEX'
        space.overlay.show_overlays = False
bpy.ops.wm.save_as_mainfile(filepath=str(root / 'art/hunter-cache/source.blend'))
bpy.ops.export_scene.gltf(filepath=str(root / 'src/client/models/hunter-cache.glb'),
                          export_format='GLB', export_vertex_color='MATERIAL', export_animations=False)
mesh.calc_loop_triangles()
print(f'{len(mesh.polygons)} polygons, {len(mesh.loop_triangles)} triangles, dimensions {tuple(obj.dimensions)}')

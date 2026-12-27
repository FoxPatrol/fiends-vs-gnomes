"""Build the Market static structure in Blender 4.5 from the repository root."""
from pathlib import Path
import bpy
from mathutils import Vector

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.fps = 24
ROOT = Path.cwd()

def rgba(hex):
    return tuple(int(hex[i:i + 2], 16) / 255 for i in (0, 2, 4)) + (1.0,)

def material(name):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    nodes = mat.node_tree.nodes
    bsdf = nodes.get("Principled BSDF")
    bsdf.inputs["Roughness"].default_value = 0.88
    vertex = nodes.new("ShaderNodeVertexColor")
    vertex.layer_name = "Paint"
    mat.node_tree.links.new(vertex.outputs["Color"], bsdf.inputs["Base Color"])
    return mat

materials = [material(name) for name in ("Painted Market", "Team", "Tier")]

class Mesh:
    def __init__(self):
        self.vertices, self.faces, self.paint, self.slots = [], [], [], []

    def face(self, indices, color, slot=0):
        self.faces.append(indices)
        self.paint.append(color)
        self.slots.append(slot)

    def ring(self, x, y, z, w, d, cut):
        coords = [(-w + cut, -d), (w - cut, -d), (w, -d + cut), (w, d - cut),
                  (w - cut, d), (-w + cut, d), (-w, d - cut), (-w, -d + cut)]
        ids = list(range(len(self.vertices), len(self.vertices) + 8))
        self.vertices.extend([(a + x, b + y, z) for a, b in coords])
        return ids

    def loft(self, x, y, rings, sides, cap=None, slot=0):
        first = self.ring(x, y, *rings[0])
        self.face(first[::-1], sides[0] if isinstance(sides[0], str) else sides[0][0], slot[0] if isinstance(slot, list) else slot)
        for index, (dims, paint) in enumerate(zip(rings[1:], sides)):
            second = self.ring(x, y, *dims)
            for i in range(8):
                j = (i + 1) % 8
                self.face([first[i], first[j], second[j], second[i]],
                          paint if isinstance(paint, str) else paint[i], slot[index] if isinstance(slot, list) else slot)
            first = second
        self.face(first, cap or (sides[-1] if isinstance(sides[-1], str) else sides[-1][0]), slot[-1] if isinstance(slot, list) else slot)

    def box(self, x, y, z, w, d, h, color, edge=0.025, cap=None, slot=0):
        cut = min(edge, w * 0.3, d * 0.3)
        if edge < .035:
            start = len(self.vertices)
            self.vertices.extend([(x + a, y + b, z + c) for c in (0, h)
                                  for a, b in ((-w, -d), (w, -d), (w, d), (-w, d))])
            self.face([start + i for i in (3, 2, 1, 0)], color, slot)
            for i in range(4):
                j = (i + 1) % 4
                self.face([start + k for k in (i, j, j + 4, i + 4)], color, slot)
            self.face([start + i for i in (4, 5, 6, 7)], cap or color, slot)
        else:
            self.loft(x, y, [(z, w, d, cut), (z + h, w, d, cut)], [color], cap, slot)

    def build(self, name, pivot):
        mesh = bpy.data.meshes.new(name)
        mesh.from_pydata([(x, y, z - pivot) for x, y, z in self.vertices], [], self.faces)
        mesh.update()
        for mat in materials:
            mesh.materials.append(mat)
        attr = mesh.color_attributes.new(name="Paint", type="BYTE_COLOR", domain="CORNER")
        for p, color, slot in zip(mesh.polygons, self.paint, self.slots):
            p.material_index = slot
            for i in p.loop_indices:
                attr.data[i].color_srgb = rgba(color)
        obj = bpy.data.objects.new(name, mesh)
        bpy.context.collection.objects.link(obj)
        obj.location.z = pivot
        return obj


ink, stone, oak, timber, edge = "253340", "89969c", "754230", "a7643c", "c18a57"
plaster, brass, gold = "d3bd93", "c38b43", "ffdb76"
red, dark_red, ivory = "cd4238", "882d32", "fff0c8"

foundation = Mesh()
foundation.loft(0,0, [(0,1.91,1.91,.13),(.08,1.96,1.96,.13),(.30,1.96,1.96,.13),(.39,1.88,1.88,.11)], [ink,"49585d",stone], "a9b0a7")
foundation.loft(0,0, [(.27,1.972,1.972,.13),(.35,1.972,1.972,.13)], ["b4bdbd"], "d6dcda", slot=1)
foundation.loft(0,0, [(.39,1.87,1.87,.11),(.44,1.80,1.80,.11)], [stone], "a6a59a")

upper = Mesh()
# Rear and side walls frame a real, recessed shop opening.
upper.box(0,1.38,.44,1.48,.24,1.67,plaster,.07,"c1ac89")
for s in (-1,1):
    upper.box(s*1.40,.63,.44,.16,.69,1.66,plaster,.04)
    for y in (.02,1.44):
        upper.box(s*1.40,y,.44,.18,.18,1.66,timber,.045,edge)
    for y in (.50,1.02):
        upper.box(s*1.57,y,.97,.045,.18,.60,oak)
        upper.box(s*1.62,y,1.04,.025,.13,.45,"73502e")
        upper.box(s*1.65,y,1.12,.018,.095,.30,"edbc65")
    upper.box(s*1.46,.70,.52,.16,.79,.13,oak)
    upper.box(s*1.45,.70,1.88,.17,.79,.22,timber)
upper.box(0,1.10,.48,1.27,.07,1.38,"493c32")
for z in (1.06,1.58):
    upper.box(0,.98,z,1.25,.16,.10,oak,cap=edge)
for x in (-1.05,0,1.05):
    upper.box(x,.92,.48,.075,.13,1.37,oak)
upper.box(0,-.10,1.89,1.56,.15,.20,oak,.045,edge)

# Hipped roof with three deep red courses and gilded cap.
for base,w,d,top,tw,td in [(2.03,1.79,1.13,2.43,1.16,.76),
                           (2.37,1.26,.84,2.78,.68,.47),
                           (2.72,.78,.54,3.08,.27,.22)]:
    upper.loft(0,.55, [(base,w-.05,d-.03,.12),(base+.085,w,d,.10),
                        (base+.14,w-.04,d-.04,.10),(top,tw,td,.07)],
               [dark_red,"e7684b",["d64a36","bd3b33","ad3431","942e30",
                                   "ae3730","b43b32","d75239","eb6244"]], "c44135")
upper.loft(0,.55, [(3.035,.28,.23,.06),(3.09,.34,.27,.07),
                    (3.17,.29,.23,.07),(3.20,.22,.17,.045)],
           ["ad742f",brass,gold],"ffe2a1")

# Solid scalloped canvas panels, with a shaded underside.
start = len(upper.vertices)
sections = 15
for offset in (0,-.052):
    for i in range(sections):
        x = -1.72 + i * 3.44 / (sections-1)
        upper.vertices.extend([(x,-.31,2.18+offset),(x,-1.35,1.85+offset),
                               (x,-1.39,1.69+(.082 if i%2==0 else 0)+offset)])
layer = 3 * sections
for i in range(sections-1):
    pale = (i//2)%2==0
    color, under, trim = (ivory,"b69f7e","e5cc98") if pale else (red,"8d302b","a53330")
    a,b = start+i*3,start+(i+1)*3
    for j in (0,1):
        upper.face([a+j,a+j+1,b+j+1,b+j], color if j==0 else trim)
        upper.face([a+j+layer,b+j+layer,b+j+layer+1,a+j+layer+1],under)
    upper.face([a,b,b+layer,a+layer],under)
    upper.face([a+2,a+layer+2,b+layer+2,b+2],trim)
for a in (start,start+3*(sections-1)):
    for j in (0,1):
        upper.face([a+j,a+j+layer,a+j+layer+1,a+j+1],"b69f7e")
upper.box(0,-.31,2.12,1.75,.075,.096,"c5c6bf",slot=2)
for s in (-1,1):
    upper.loft(s*1.59,-1.26,[(.44,.12,.11,.03),(.62,.105,.10,.035),
                            (1.80,.095,.095,.025)],[oak,timber],edge)
    upper.box(s*1.59,-1.26,1.70,.135,.12,.12,"d1d1c8",.035,"eee7d4",slot=2)

# Project the counter beyond the awning so produce remains visible from above.
upper.loft(0,-1.35,[(.44,1.50,.40,.075),(.76,1.50,.40,.06),
                     (.86,1.55,.42,.07),(.97,1.57,.43,.06)],
           [oak,"956040",edge],"b9804e")
for x in (-1.17,-.39,.39,1.17):
    upper.box(x,-1.776,.51,.32,.03,.25,"9e623e",.045,"b67d50")
upper.box(0,-1.786,.78,1.46,.045,.075,oak,cap=edge)

def fruit(x,y,z,w,depth,h,palette):
    from math import cos,sin,tau
    first = None
    n = 6
    for level,(dz,scale) in enumerate([(-h*.70,.60),(-h*.20,1), (h*.42,.85),(h*.67,.42)]):
        ids = list(range(len(upper.vertices),len(upper.vertices)+n))
        upper.vertices.extend((x+w*scale*cos((i+.5)*tau/n),
                               y+depth*scale*sin((i+.5)*tau/n),z+dz) for i in range(n))
        if first is None:
            upper.face(ids[::-1],palette[0])
        else:
            for i in range(n):
                j=(i+1)%n
                upper.face([first[i],first[j],ids[j],ids[i]],palette[min(level-1,2)])
        first=ids
    upper.face(first,palette[-1])

for x,colors in [(-.98,("26785d","3dbf90","76e6b5")),
                 (0,("a93639","db483c","fc7852")),
                 (.98,("b77931","f7c253","ffe08b"))]:
    upper.loft(x,-1.48,[(.97,.405,.23,.055),(1.015,.425,.25,.055)],[oak],"895435")
    for dx,dy,z,w in [(-.24,-.09,1.12,.165),(.02,-.09,1.13,.18),
                      (.25,-.07,1.13,.17),(-.13,.11,1.16,.18),
                      (.14,.10,1.17,.17),(0,-.01,1.29,.18)]:
        fruit(x+dx,-1.48+dy,z,w,.145,.16,colors)

base_obj=foundation.build("Foundation",0)
body_obj=upper.build("Upper",.44)
for obj in (base_obj,body_obj):
    bpy.context.view_layer.objects.active=obj
    obj.select_set(True)
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.mesh.normals_make_consistent(inside=False)
    bpy.ops.object.mode_set(mode="OBJECT")
    obj.select_set(False)
for obj in (base_obj,body_obj):
    obj.select_set(True)
for screen in bpy.data.screens:
    for area in screen.areas:
        if area.type=="VIEW_3D":
            space=area.spaces.active
            space.region_3d.view_distance=7.5
            space.region_3d.view_location=Vector((0,0,1.45))
            space.region_3d.view_rotation=Vector((5,-8,6)).to_track_quat("Z","Y")
            space.region_3d.view_perspective="ORTHO"
            space.shading.color_type="VERTEX"
scene.world=bpy.data.worlds.new("Market World")
scene.world.color=(.3,.3,.3)
bpy.context.preferences.filepaths.save_version=0
bpy.ops.wm.save_as_mainfile(filepath=str(ROOT/"art/market/source.blend"))
bpy.ops.export_scene.gltf(filepath=str(ROOT/"src/client/models/market.glb"),
                          export_format="GLB",export_vertex_color="MATERIAL",export_animations=False)
for obj in (base_obj,body_obj):
    obj.data.calc_loop_triangles()
    print(obj.name,len(obj.data.loop_triangles))

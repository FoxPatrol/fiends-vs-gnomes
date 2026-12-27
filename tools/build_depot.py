"""Build the Depot static structure in Blender 4.5 from the repository root."""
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

materials = [material(name) for name in ("Painted Depot", "Team")]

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

# The threshold is part of the uncompressed foundation, while roof, crates,
# structural walls and socket assembly share a construction-height pivot.
ink, iron, steel = "203042", "354558", "89969c"
oak, wood, honey = "9c5635", "75422d", "c17c48"
brass, gold = "b47c38", "e6a649"
base = Mesh()
base.loft(0, 0, [(0,1.90,1.88,.14),(.08,1.97,1.97,.16),
                    (.23,1.97,1.97,.16),(.30,1.90,1.90,.13)],
          [ink,"48576a",steel], "a3acab")
base.loft(0, 0, [(.30,1.84,1.84,.13),(.36,1.84,1.84,.13),
                    (.42,1.78,1.78,.11)],
          [wood,oak], "857164")
# A neutral team-tinted loading threshold and stone ramp.
base.loft(0,-1.64,[(.29,.70,.30,.04),(.38,.70,.30,.04),(.42,.64,.26,.04)],
          ["87959b","bdc5c6"], "d6dcda", slot=1)
base.box(0,-.96,.415,.68,.39,.025,"756960")
for sign in (-1,1):
    for y in (-.74,.69):
        base.box(sign*1.973,y,.12,.02,.30,.09,"596c78")
    base.box(sign*1.24,-1.974,.15,.28,.022,.075,"657786")

upper = Mesh()
# Thick rear wall and side walls form a true sheltered bay.
upper.box(0,1.47,.42,1.54,.20,1.42,"9c9689",.06)
for s in (-1,1):
    upper.box(s*1.43,.10,.42,.18,1.28,1.42,"c4bb9f",.055)
    upper.box(s*1.07,-1.12,.42,.42,.20,1.39,"a9a08c",.035)
    for y in (-1.24,1.46):
        upper.loft(s*1.50,y,[(.42,.15,.16,.035),(.52,.17,.17,.042),
                             (1.84,.14,.15,.04)],[wood,oak],honey)
    upper.box(s*1.61,.12,.46,.045,1.25,.13,wood)
    upper.box(s*1.61,.12,1.65,.055,1.38,.13,oak,cap=honey)
    # Front jamb reinforced with dark iron and a copper lintel across the bay.
    upper.loft(s*.78,-1.285,[(.42,.125,.12,.03),(.54,.155,.145,.035),
                                 (1.79,.125,.12,.03)], [iron,wood], honey)
    for y in (-.72,.05,.80):
        upper.box(s*1.616,y,.81,.04,.22,.59,wood,.025)
        upper.box(s*1.665,y,.89,.018,.155,.43,"3d5263",.015)
        upper.box(s*1.687,y,.93,.013,.124,.34,"8fb0bd",.01)
        upper.box(s*1.704,y,1.077,.010,.143,.05,iron)
    upper.box(s*1.07,-1.337,1.27,.20,.035,.40,"284975",.025)
    upper.box(s*1.07,-1.377,1.31,.15,.017,.32,"508ed0",.02)
upper.box(0,-1.20,1.69,.84,.19,.16,wood,.04,honey)
upper.box(0,-1.416,1.75,.91,.065,.13,brass,.035,gold)
# Deep backing keeps the loading bay legible from front and at gameplay tilt.
upper.box(0,1.255,.42,1.20,.028,1.31,"313746")
for x in (-.86,-.42,0,.42,.86):
    upper.box(x,1.215,.43,.018,.021,1.27,"444451")
upper.box(0,1.228,1.49,1.13,.048,.12,wood)
# Reinforced oak crates, fixed to upper geometry. Large diagonal brace per crate
# and framed edges on both front and outboard sides.
def brace(mesh, p, q, width, thickness, color):
    # Build an oriented rectangular prism along a vector in the XZ/YZ planes.
    p,q = Vector(p),Vector(q)
    axis = (q-p).normalized()
    normal = Vector((0,-1,0)) if abs(axis.x) > .01 else Vector((1,0,0))
    side = normal.cross(axis).normalized()
    start = len(mesh.vertices)
    ring = [(-1,-1),(1,-1),(1,1),(-1,1)]
    for v in (p,q):
        mesh.vertices.extend([tuple(v + side*a*width/2 + normal*b*thickness/2) for a,b in ring])
    mesh.face([start+i for i in [3,2,1,0]],wood)
    for i in range(4):
        j=(i+1)%4
        mesh.face([start+i,start+j,start+j+4,start+i+4],color if i!=0 else honey)
    mesh.face([start+i for i in [4,5,6,7]],wood)
for s in (-1,1):
    x=s*1.24
    upper.loft(x,-1.44,[(.42,.52,.45,.045),(.48,.54,.46,.045),
                          (1.20,.54,.46,.045),(1.24,.49,.42,.04)],
               [wood,oak,honey], "cd8954")
    # Broad end panels and thick corner reinforcement.
    upper.box(x,-1.905,.51,.45,.025,.62,"b36940",.025)
    for dx in (-.42,.42):
        upper.box(x+dx,-1.94,.45,.066,.029,.76,wood,.012)
        for z in (.52,1.10):
            upper.box(x+dx,-1.973,z,.035,.014,.047,steel)
    for z in (.48,1.13):
        upper.box(x,-1.943,z,.44,.03,.095,wood,.016,honey)
    brace(upper,(x-.38,-1.976,.59),(x+.38,-1.976,1.13),.125,.045,wood)
    out=s*1.79
    for y in (-1.82,-1.06):
        upper.box(out,y,.47,.035,.053,.72,wood,.015)
    brace(upper,(s*1.827,-1.79,.61),(s*1.827,-1.11,1.13),.11,.05,wood)
    for y in (-1.79,-1.10):
        upper.box(x,y,1.232,.46,.04,.035,wood,.012)
# Layered, gently clipped cobalt roof. Narrow brighter exposed fascia lips.
for bottom,w,d,top,tw,td in [
    (1.80,1.96,1.84,2.18,1.27,1.17),
    (2.12,1.41,1.31,2.45,.74,.68),
    (2.39,.86,.80,2.65,.32,.31),
]:
    upper.loft(0,.05,[(bottom,w-.07,d-.07,.12),
                     (bottom+.07,w,d,.14),
                     (bottom+.14,w-.06,d-.06,.12),
                     (top,tw,td,.065)],
               ["1c3659","477da9",["3f77b1","2b598e","315f98","254d80","2c5687","426fa1","4d85c1","72a5d6"]],
               "5a8bbd")
# Shared crest plinth and three metal socket collars anchored in the roof.
upper.loft(0,.05,[(2.56,.54,.34,.07),(2.66,.61,.36,.08),
                    (2.75,.57,.33,.06)],[iron,brass],gold)
def crystal(x,y,z,lean,wind,height,width,palette):
    # Pentagonal faceted shard: lower collar, broad shoulder, offset top tip.
    from math import cos,sin,pi
    st=len(upper.vertices)
    for ratio,radius,shift in ((0,width*.56,0),(.30,width,.22),(.64,width*.65,.64)):
        for i in range(5):
            angle=2*pi*i/5+pi/10
            upper.vertices.append((x+radius*cos(angle)+lean*shift,y+radius*.70*sin(angle)+wind*shift,z+height*ratio))
    tip=len(upper.vertices)
    upper.vertices.append((x+lean,y+wind,z+height))
    upper.face(list(range(st,st+5))[::-1],palette[0])
    for n in range(2):
        for i in range(5):
            j=(i+1)%5
            upper.face([st+5*n+i,st+5*n+j,st+5*(n+1)+j,st+5*(n+1)+i],palette[(i+n)%5])
    for i in range(5):
        upper.face([st+10+i,st+10+(i+1)%5,tip],
                   ["c6ffff","9cf8ff","80eaff","b4fbff","ecffff"][i] if x == 0 else palette[i])
for x,h,lean,wind,w,p in [
    (-.40,.63,-.26,.08,.23,["379faf","5fcfe2","348caa","26708f","80e5eb"]),
    (0,.79,.015,-.03,.30,["b8fbff","75edff","328ca9","347fa5","e1ffff"]),
    (.40,.57,.29,.12,.21,["68d6e5","4ebacb","26728e","2d84a4","a2f1f0"]),
]:
    upper.loft(x,.05,[(2.69,.18,.17,.04),(2.77,.22,.19,.04),
                       (2.81,.18,.15,.03)],[brass,iron],gold)
    crystal(x,.05,2.74,lean,wind,h,w,p)
base_obj = base.build("Foundation",0)
upper_obj = upper.build("Upper",.42)
bpy.context.view_layer.objects.active = upper_obj
for obj in (base_obj,upper_obj):
    obj.select_set(True)
for screen in bpy.data.screens:
    for area in screen.areas:
        if area.type == "VIEW_3D":
            space=area.spaces.active
            space.region_3d.view_distance=8.5
            space.region_3d.view_location=Vector((0,0,1.6))
            space.region_3d.view_rotation=Vector((6,-8,6)).to_track_quat("Z","Y")
            space.region_3d.view_perspective="ORTHO"
            space.shading.color_type="VERTEX"
scene.world=bpy.data.worlds.new("Depot World")
scene.world.color=(.3,.3,.3)
bpy.context.preferences.filepaths.save_version=0
bpy.ops.wm.save_as_mainfile(filepath=str(ROOT/"art/depot/source.blend"))
bpy.ops.export_scene.gltf(filepath=str(ROOT/"src/client/models/depot.glb"),export_format="GLB",
                         export_vertex_color="MATERIAL",export_animations=False)
for obj in (base_obj,upper_obj):
    obj.data.calc_loop_triangles()
    print(obj.name,len(obj.data.loop_triangles))


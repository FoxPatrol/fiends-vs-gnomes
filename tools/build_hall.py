"""Build the static Hall using Blender 4.5 from the repository root."""
from math import cos, sin, pi, radians
from pathlib import Path
import bpy
from mathutils import Vector, Euler

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.fps = 24
root = Path.cwd()
PLUM, CLARET, ROSE = "662038", "4d2231", "88334a"
INK, IRON, STEEL = "203042", "263149", "89969c"
BRASS, GOLD, AMBER = "d59a42", "ffdb76", "94602e"
OAK, WOOD, DARKWOOD = "b36940", "744632", "422c2a"
PLASTER, SHADE = "c4ba9e", "a39883"
BASE = .30
parts = {"Foundation": [[], [], []], "Hall paint": [[], [], []], "Team": [[], [], []]}


def prism(part, rings, colors):
    vertices, faces, palette = parts[part]
    start = len(vertices)
    n = len(rings[0])
    vertices.extend(p for ring in rings for p in ring)
    faces.append(tuple(start + j for j in reversed(range(n))))
    palette.append(colors[0])
    for k in range(1, len(rings)):
        for j in range(n):
            a, b = start + (k - 1) * n + j, start + (k - 1) * n + (j + 1) % n
            faces.append((a, b, b + n, a + n))
            c = colors[k - 1]
            palette.append(c[j % len(c)] if isinstance(c, tuple) else c)
    end = start + (len(rings)-1)*n
    faces.append(tuple(end + j for j in range(n)))
    palette.append(colors[-1])


def corners(x, y, z, w, d, cut):
    return [(x+dx,y+dy,z) for dx,dy in [
        (-w+cut,-d),(w-cut,-d),(w,-d+cut),(w,d-cut),
        (w-cut,d),(-w+cut,d),(-w,d-cut),(-w,-d+cut)]]


def block(part, c, x, y, z, w, d, h, cut=.02, bevel=.015):
    chamfer = cut >= .035
    cut = min(cut, w*.45, d*.45)
    bevel = min(bevel, h*.20, w*.20, d*.20)
    def ring(z, w, d):
        if chamfer:
            return corners(x,y,z,w,d,cut)
        return [(x+dx,y+dy,z) for dx,dy in [(-w,-d),(w,-d),(w,d),(-w,d)]]
    prism(part, [ring(z-h/2,w-bevel,d-bevel),
                 ring(z-h/2+bevel,w,d),
                 ring(z+h/2-bevel,w,d),
                 ring(z+h/2,w-bevel,d-bevel)], [c,c,c,c])


def box(part, c, x, y, z, w, d, h):
    rings = [[(x-w,y-d,k),(x+w,y-d,k),(x+w,y+d,k),(x-w,y+d,k)] for k in (z-h/2,z+h/2)]
    prism(part,rings,[c,c])


F, U, T = "Foundation", "Hall paint", "Team"
block(F,INK,0,0,.115,.99,.99,.23,.09,.04)
block(F,STEEL,0,0,.23,.94,.94,.09,.08,.018)
block(F,WOOD,0,0,.285,.87,.87,.03,.065,.006)
block(F,STEEL,0,-.86,.22,.38,.12,.17,.035,.02)

# Solid wall masses with an open, deep entrance channel.
box(U,PLASTER,0,.08,.91,.715,.64,1.22)
for s in (-1,1):
    block(U,PLASTER,s*.556,-.68,.91,.18,.1,1.22)
    block(U,DARKWOOD,s*.734,-.733,.92,.11,.105,1.27)
    block(U,WOOD,s*.734,.71,.92,.107,.105,1.27)
    block(U,OAK,s*.734,-.733,1.46,.125,.12,.14)
    block(U,OAK,s*.734,.71,1.46,.125,.12,.14)
    # Low and upper sill courses, timber braces and recessed side windows.
    block(U,WOOD,s*.725,0,.49,.055,.69,.15)
    block(U,WOOD,s*.725,0,1.41,.055,.69,.14)
    for y in (-.43,.04,.51):
        block(U,DARKWOOD,s*.735,y,.93,.052,.175,.42)
        box(U,INK,s*.791,y,.93,.014,.132,.31)
        for yy in (-.046,.046):
            box(U,AMBER,s*.808,y+yy,.93,.012,.027,.265)
        box(U,WOOD,s*.82,y,.93,.02,.15,.035)
    block(U,WOOD,s*.55,-.77,1.05,.11,.04,.53)
    block(U,PLUM,s*.55,-.81,1.05,.078,.024,.41)
    # neutral door jambs are a separate tintable mesh under Upper.
    block(T,"b7c0c5",s*.315,-.766,.875,.085,.085,1.15)
    block(U,BRASS,s*.315,-.858,1.22,.046,.026,.072,.012)
    block(U,DARKWOOD,s*.315,-.765,.39,.105,.1,.15)
box(U,INK,0,-.585,.86,.27,.025,1.09)
for s in (-1,1):
    box(U,DARKWOOD,s*.116,-.613,.82,.114,.019,.92)
    box(U,WOOD,s*.116,-.637,.62,.107,.015,.045)
    box(U,IRON,s*.107,-.64,1.00,.028,.022,.035)
block(T,"b7c0c5",0,-.77,1.45,.42,.09,.17)
block(U,BRASS,0,-.843,1.50,.43,.043,.075)
block(U,IRON,0,-.848,1.43,.38,.033,.036)
block(U,WOOD,0,.746,1.42,.74,.065,.11)
for x in (-.43,0,.43):
    block(U,DARKWOOD,x,.748,.91,.061,.054,1.0)

# Hip roof with strong broad face colors, stepped eaves and thick ridge cap.
def roof_ring(z,w,d):
    return corners(0,0,z,w,d,.065 if w>.25 else .025)

prism(U,[roof_ring(1.48,.93,.94),roof_ring(1.60,.97,.96),
         roof_ring(1.68,.91,.90)], [DARKWOOD,CLARET,PLUM])
prism(U,[roof_ring(1.68,.91,.90),roof_ring(2.07,.68,.59),
         roof_ring(2.48,.39,.27),roof_ring(2.67,.27,.12)],
      [(PLUM,CLARET,CLARET,CLARET,CLARET,CLARET,ROSE,ROSE),
       (ROSE,CLARET,CLARET,CLARET,PLUM,CLARET,ROSE,ROSE),
       (PLUM,CLARET,CLARET,CLARET,PLUM,CLARET,ROSE,ROSE), PLUM])
block(U,AMBER,0,0,2.68,.29,.145,.12,.085,.02)
block(U,BRASS,0,0,2.75,.235,.12,.10,.063,.02)

# Embossed insignia. The roof plane rises backward: V follows its pitch,
# N brings the swords, rim and boss toward the viewer in distinct steps.
origin = Vector((0,-.55,2.15))
v = Vector((0,.63,.777)).normalized()
n = Vector((0,-v.z,v.y))
def emblem_point(x,z,depth):
    return tuple(origin + Vector((x,0,0)) + v*z + n*depth)

def symbol(poly, depth0, depth1, color, side):
    prism(U, [[emblem_point(x,z,d) for x,z in poly] for d in (depth0,depth1)], [side,color])

for s in (-1,1):
    axis = Vector((s*.68,.733))
    right = Vector((axis.y,-axis.x))
    def blade(points):
        return [tuple(axis*z+right*x) for x,z in points]
    symbol(blade([(-.085,-.25),(.085,-.25),(.095,.54),(0,.68),(-.095,.54)]),.034,.083,"d5e0dc",STEEL)
    symbol(blade([(-.02,-.25),(.02,-.25),(.02,.54),(0,.68),(-.02,.54)]),.083,.095,"f5ecd0","b4bec0")
    symbol(blade([(-.15,-.31),(.15,-.31),(.15,-.25),(-.15,-.25)]),.046,.10,BRASS,AMBER)
    symbol(blade([(-.043,-.49),(.043,-.49),(.043,-.31),(-.043,-.31)]),.049,.092,DARKWOOD,WOOD)


def shield(ring_data, colors, sides=12, center=(0,0)):
    rings = []
    for depth, radius in ring_data:
        rings.append([emblem_point(center[0]+radius*cos(j*2*pi/sides),
                                  center[1]+radius*sin(j*2*pi/sides),depth) for j in range(sides)])
    prism(U,rings,colors)

# A broad ferrule penetrates the roof and supports the relief assembly.
shield([(-.075,.23),(.017,.28),(.095,.26)], [DARKWOOD,IRON,IRON])
# Dark plate and gold boss, with the Sellsword's brass bevel and eight rivets.
shield([(.09,.255),(.116,.345),(.153,.345),(.177,.315),(.20,.286),(.209,.277)],
       [IRON,STEEL,BRASS,GOLD,AMBER,INK])
shield([(.21,.276),(.232,.25),(.237,.115)], [IRON,INK,INK])
shield([(.235,.105),(.263,.145),(.307,.098),(.35,.008)], [AMBER,BRASS,GOLD,GOLD],8)
for j in range(8):
    a = j*pi/4
    shield([(.184,.018),(.208,.018),(.221,.013)], [AMBER,BRASS,GOLD],6,
           (.302*cos(a),.302*sin(a)))


def material(name):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    paint = mat.node_tree.nodes.new("ShaderNodeVertexColor")
    paint.layer_name = "Paint"
    bsdf = mat.node_tree.nodes["Principled BSDF"]
    mat.node_tree.links.new(paint.outputs["Color"],bsdf.inputs["Base Color"])
    bsdf.inputs["Roughness"].default_value = .85
    return mat


upper = bpy.data.objects.new("Upper",None)
scene.collection.objects.link(upper)
upper.location.z = BASE
paint = material("Forge paint")
team = material("Team")
for name,(verts,faces,colors) in parts.items():
    if name != F:
        verts = [(x,y,z-BASE) for x,y,z in verts]
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(verts,[],faces)
    mesh.update()
    obj = bpy.data.objects.new(name,mesh)
    scene.collection.objects.link(obj)
    if name != F:
        obj.parent = upper
    mesh.materials.append(team if name == T else paint)
    attribute = mesh.color_attributes.new(name="Paint",type="BYTE_COLOR",domain="CORNER")
    for face,c in zip(mesh.polygons,colors):
        if isinstance(c,tuple):
            c = c[0]
        rgba = tuple(int(c[j:j+2],16)/255 for j in (0,2,4))+(1,)
        for i in face.loop_indices:
            attribute.data[i].color_srgb = rgba
    bpy.context.view_layer.objects.active = obj
    obj.select_set(True)
    # Correct winding where independent relief islands cross.
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.mesh.normals_make_consistent(inside=False)
    bpy.ops.object.mode_set(mode="OBJECT")
    obj.select_set(False)

bpy.context.preferences.filepaths.save_version = 0
for area in bpy.context.screen.areas:
    if area.type == "VIEW_3D":
        space = area.spaces.active
        space.region_3d.view_distance = 5.8
        space.region_3d.view_location = (0,0,1.35)
        space.region_3d.view_rotation = Euler((radians(61),0,radians(28))).to_quaternion()
        space.shading.color_type = "VERTEX"
        space.overlay.show_overlays = False
bpy.ops.wm.save_as_mainfile(filepath=str(root/"art/hall/source.blend"))
bpy.ops.export_scene.gltf(filepath=str(root/"src/client/models/hall.glb"),
    export_format="GLB",export_animations=False,export_vertex_color="MATERIAL")

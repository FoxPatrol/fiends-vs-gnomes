"""Run in Blender 4.5 from the project root via blender_mcp.py."""

from math import sin, cos, pi, radians
from pathlib import Path
import bpy
from mathutils import Vector, Euler

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.fps = 24
root = Path.cwd()
verts, faces, colors, weights, joints = [], [], [], {}, {}
skin, dark, scarlet, nose = "ce4335", "812435", "ed6040", "a83232"
iron, edge, steel, shadow = "263149", "65758a", "9daeb5", "151422"
gold, amber, ivory, horn = "ffbd50", "b96b27", "ffebb0", "cb8945"
hide, wrap, cloth, red = "502330", "763539", "6c1933", "b12b36"


def joint(name, parent, x, d, z):
    joints[name] = (parent, (x, -d, z))
    weights[name] = []


def poly(ids, color):
    faces.append(ids)
    colors.append(color)


def loft(b, color, x, d, z, rings, n=8, rot=(0, 0, 0)):
    # Rings run from bottom to top. Positive depth faces the viewer.
    matrix = Euler(tuple(map(radians, rot))).to_matrix()
    start = len(verts)
    for k, ring in enumerate(rings):
        h, w, depth, dx, dd = (*ring, 0, 0)[:5]
        for j in range(n):
            angle = (j + 0.5) * 2 * pi / n
            point = Vector((dx + sin(angle) * w, -dd - cos(angle) * depth, h))
            weights[b].append(len(verts))
            verts.append(matrix @ point + Vector((x, -d, z)))
        a = start + k * n
        if not k:
            poly(
                list(reversed(range(a, a + n))),
                color if isinstance(color, str) else color[0],
            )
        else:
            for j in range(n):
                u, v = a + j, a + (j + 1) % n
                poly(
                    [u - n, v - n, v, u],
                    color if isinstance(color, str) else color[k - 1],
                )
    poly(list(range(a, a + n)), color if isinstance(color, str) else color[-1])


def oval(b, c, x, d, z, w, t, h, n=8, rot=(0, 0, 0)):
    loft(
        b,
        c,
        x,
        d,
        z,
        [
            (-h, 0.46 * w, 0.46 * t),
            (-0.34 * h, w, t),
            (0.4 * h, w, t),
            (h, 0.52 * w, 0.52 * t),
        ],
        n,
        rot,
    )


def band(b, c, x, d, z, w, t, h, n=8, rot=(0, 0, 0)):
    loft(b, c, x, d, z, [(-h / 2, w, t), (h / 2, w, t)], n, rot)


def block(b, c, x, d, z, w, t, h, rot=(0, 0, 0)):
    band(b, c, x, d, z, w * 0.7071, t * 0.7071, h, 4, rot)


def fang(b, c, x, d, z, r, h, lean=0, forward=0, n=6):
    loft(
        b,
        c,
        x,
        d,
        z,
        [
            (0, r, r),
            (0.46 * h, r * 0.72, r * 0.73, lean * 0.32, forward * 0.35),
            (h, 0.008, 0.008, lean, forward),
        ],
        n,
    )


from math import atan2, acos, sqrt
from mathutils import Quaternion
import bmesh

ink, iron, edge, steel, pale = "203042", "394756", "89969c", "b6c0b9", "e2dfcb"
blue, blue2, navy = "367bbd", "569bd1", "24588c"
brass, gold, amber = "d59a42", "ffdb76", "94602e"
leather, hide, skin = "603a31", "87513c", "e9c393"
red, darkred, ice = "cf4f49", "812435", "75edff"
P, T, H = "Pelvis", "Spine", "Head"
joint(P, None, 0, 0, .87)
joint(T, P, 0, 0, 1.03)
joint(H, T, 0, 0, 1.45)
# Body and split coat with contrasting collar and hem.
loft(T, [navy, blue, blue2, blue], 0, 0, 0, [
    (.98,.28,.22), (1.13,.31,.25), (1.35,.39,.25),
    (1.43,.34,.23), (1.49,.18,.15)], 10)
loft(P, [navy, blue, blue, blue], 0, 0, 0, [
    (.56,.37,.37), (.60,.40,.40), (.68,.38,.365),
    (.83,.34,.32), (1.04,.285,.23)], 10)
band(P, brass, 0, 0, .61, .402, .402, .039, 10)
band(P, leather, 0, 0, .99, .32, .255, .105, 10)
block(P, amber, 0, .257, .99, .16, .055, .125)
block(P, gold, 0, .29, .99, .10,.035,.10, (0,45,0))
for s in [-1,1]:
    block(T, iron, s*.165, .23, 1.31, .07,.055,.26, (0,-s*28,0))
    block(T, brass, s*.22,.245,1.215,.065,.035,.055,(0,s*22,0))
band(T, edge, 0, 0, 1.463,.225,.21,.08, 10)
# Closed pale helm, visor and brow.
loft(H, [edge, steel, pale, pale, steel], 0, .018, 0, [
    (1.44,.245,.21),(1.54,.34,.29),(1.76,.39,.33),
    (1.94,.34,.29),(2.035,.25,.23),(2.085,.14,.12)], 10)
loft(H, [ink, iron, ink], 0, .243, 0, [
    (1.49,.155,.09),(1.58,.27,.12),(1.77,.285,.135),
    (1.84,.20,.10)], 8)
for s in [-1,1]:
    block(H, ink, s*.145,.355,1.791,.245,.085,.075,(0,-s*14,s*17))
    block(H, gold, s*.135,.397,1.739,.125,.032,.043,(0,-s*14,s*14))
    block(H, edge, s*.259,.253,1.622,.08,.08,.22,(0,s*15,-s*17))
    fang(H,[skin, pale], s*.318,-.03,1.67,.083,.15,s*.23,-.025,6)
    block(H, brass, s*.33,.117,1.81,.053,.045,.065,(0,45,0))
block(H, gold, 0,.27,1.95,.115,.08,.16,(0,45,0))
# Crest curves over the back of the helmet.
loft(H,[darkred, red, red],0,-.055,0, [
    (2.015,.09,.11),(2.06,.105,.15),(2.16,.085,.18),(2.20,.05,.11,0,-.05)], 8)
oval(H, darkred, 0,-.245,2.035,.085,.13,.115,8,(20,0,0))
# Boots, articulated armor and equipment arms.
for s in [-1,1]:
    side = "L" if s>0 else "R"
    L,K,F = ["%s.%s"%(b,side) for b in ["Thigh","Shin","Boot"]]
    x=s*.175
    joint(L,P,x,0,.83)
    joint(K,L,x,.075,.49)
    joint(F,K,x,0,.15)
    oval(L,hide,x,.025,.66,.12,.13,.205,8)
    oval(K,leather,x,.04,.325,.125,.135,.205,8)
    loft(K,[iron,steel,edge],x,.077,0,[
        (.17,.105,.105),(.22,.136,.14),(.43,.15,.13),(.49,.12,.13)],8)
    oval(K,steel,x,.145,.466,.115,.073,.102,6)
    band(K,brass,x,.045,.248,.139,.147,.045,8)
    loft(F,[ink, leather, hide],x,.057,0,[
        (.005,.145,.228),(.058,.155,.238),(.14,.145,.22),(.237,.117,.13,0,-.025)],8)
    oval(F,iron,x,.204,.11,.143,.105,.07,6)
    A,E,W=["%s.%s"%(b,side) for b in ["Shoulder","Elbow","Grip"]]
    joint(A,T,s*.34,0,1.355)
    joint(E,A,s*.455,.065,1.13)
    joint(W,E,s*.52,.31,1.245)
    oval(A,navy,s*.408,.03,1.255,.14,.15,.20,8,(0,-s*17,0))
    loft(A,[iron,edge,steel,pale],s*.366,.01,0,[
        (1.28,.165,.185),(1.32,.224,.24),(1.375,.236,.245),
        (1.47,.175,.19),(1.51,.10,.12)],8)
    loft(A,[iron,steel,edge],s*.464,.012,0,[
        (1.20,.112,.156),(1.24,.15,.18),(1.28,.171,.194),(1.315,.153,.177)],8)
    block(A,brass,s*.435,.23,1.381,.074,.042,.065,(0,s*17,0))
    oval(E,blue,s*.486,.17,1.182,.13,.143,.19,8,(66,0,-s*11))
    oval(E,iron,s*.503,.245,1.218,.135,.12,.14,8,(65,0,-s*10))
    band(E,brass,s*.513,.267,1.231,.136,.136,.041,8,(66,0,0))
    oval(W, leather,s*.52,.31,1.245,.114,.117,.129,8)
    for i in [-1,0,1]:
        block(W,hide,s*.52+i*.054,.407,1.244,.044,.061,.10,(0,0,i*8))
    oval(W,hide,s*.52-s*.081,.359,1.3,.058,.068,.066,6)

# Shield mounted forward from palm; normal points straight along the firing line.
S="Shield"
joint(S,"Grip.R",-.52,.36,1.245)
# loft rotation +90 projects ring height toward the front.
loft(S,[iron,edge,brass,gold,amber],-.52,.37,1.245,[
    (-.038,.255,.255),(0,.345,.345),(.055,.345,.345),
    (.083,.316,.316),(.102,.286,.286),(.115,.277,.277)],12,(90,0,0))
# The rim encloses a broad warm gold plate with a deep, crimson, faceted central boss.
loft(S,[amber,brass,gold],-.52,.48,1.245,[
    (0,.278,.278),(.016,.271,.271),(.035,.19,.19),(.041,.10,.10)],12,(90,0,0))
loft(S,[darkred,red,red],-.52,.525,1.245,[
    (0,.165,.165),(.027,.184,.184),(.076,.112,.112),(.13,.01,.01)],8,(90,0,0))
# Rivets indicate rim thickness.
for j in range(8):
    a=j*pi/4
    oval(S,gold,-.52+.299*sin(a),.483,1.245+.299*cos(a),.025,.014,.025,6)
# Grip behind the boss: short transverse bar passes through palm.
band(S,leather,-.52,.343,1.245,.057,.105,.23,8,(0,0,0))

# Casting rod. Geometry is built vertical through the glove and transformed
# about the Staff origin by the pose, preserving palm contact.
B="Staff"
joint(B,"Grip.L",.52,.31,1.245)
loft(B,[leather, hide, leather],.52,.31,1.245,[
    (-.41,.054,.054),(-.32,.061,.061),(.35,.059,.059),(.55,.055,.055)],8)
for offset in [-.36,-.25,-.16,.14,.39,.48,.55]:
    band(B,amber if offset==-.25 else brass,.52,.31,1.245+offset,.075,.075,.055,8)
for z in [-.08,-.035,.01,.055,.10]:
    band(B,hide,.52,.31,1.245+z,.068,.068,.028,8)
loft(B,[amber,gold,gold],.52,.31,1.245,[
    (.55,.062,.062),(.65,.125,.125),(.72,.103,.103),(.85,.012,.012)],6)
loft(B,ice,.52,.31,1.245,[(.815,.037,.037),(.864,.01,.01)],6)
# Geometry, skin and exported paint.
mesh=bpy.data.meshes.new("Sellsword painted armor")
mesh.from_pydata(verts,[],faces)
mesh.update()
bm=bmesh.new()
bm.from_mesh(mesh)
bmesh.ops.recalc_face_normals(bm,faces=list(bm.faces))
bm.to_mesh(mesh)
bm.free()
obj=bpy.data.objects.new("Sellsword armor",mesh)
scene.collection.objects.link(obj)
palette=mesh.color_attributes.new(name="Paint",type="BYTE_COLOR",domain="CORNER")
for face,c in zip(mesh.polygons,colors):
    rgba=tuple(int(c[j:j+2],16)/255 for j in [0,2,4])+(1,)
    for i in face.loop_indices:
        palette.data[i].color_srgb=rgba
mat=bpy.data.materials.new("Sellsword paint")
mat.use_nodes=True
nodes=mat.node_tree.nodes
paint=nodes.new("ShaderNodeVertexColor")
paint.layer_name="Paint"
bsdf=nodes["Principled BSDF"]
bsdf.inputs["Roughness"].default_value=.82
mat.node_tree.links.new(paint.outputs["Color"],bsdf.inputs["Base Color"])
mesh.materials.append(mat)
data=bpy.data.armatures.new("Sellsword bones")
rig=bpy.data.objects.new("Sellsword rig",data)
scene.collection.objects.link(rig)
bpy.context.view_layer.objects.active=rig
rig.select_set(True)
data.display_type="STICK"
bpy.ops.object.mode_set(mode="EDIT")
for name,(parent,pos) in joints.items():
    bone=data.edit_bones.new(name)
    bone.head=pos
    bone.tail=Vector(pos)+Vector((0,.17,0))
    if parent:
        bone.parent=data.edit_bones[parent]
bpy.ops.object.mode_set(mode="OBJECT")
for name,ids in weights.items():
    obj.vertex_groups.new(name=name).add(ids,1,"REPLACE")
obj.parent=rig
obj.modifiers.new("Skeleton","ARMATURE").object=rig
rig.animation_data_create()
bones=rig.pose.bones
for b in bones:
    b.rotation_mode="XYZ"

def pose(name,x=0,y=0,z=0):
    bones[name].rotation_euler=tuple(map(radians,(x,y,z)))

def march(side,d,lift,hip):
    """Two-link planar solution, knee forward, ankle kept level."""
    from math import degrees
    a=sqrt(.075**2+.34**2)
    b=a
    vertical=.68+hip-lift
    dist=sqrt(d*d+vertical*vertical)
    angle=atan2(d,vertical)
    bend=acos(min(1,dist/(2*a)))
    rest=atan2(.075,.34)
    thigh=-(angle+bend-rest)
    shin=2*(bend-rest)
    pose("Thigh."+side,degrees(thigh))
    pose("Shin."+side,degrees(shin))
    pose("Boot."+side,degrees(-thigh-shin))

def key(frame):
    for b in bones:
        b.keyframe_insert("rotation_euler",frame=frame,group=b.name)
    bones[P].keyframe_insert("location",frame=frame,group=P)

for name,end in [("Idle",48),("Walk",24),("Fire",12)]:
    action=bpy.data.actions.new(name)
    action.use_fake_user=True
    rig.animation_data.action=action
    for frame in range(end+1):
        for b in bones:
            pose(b.name)
        bones[P].location=(0,0,0)
        u=2*pi*frame/end
        pose(B,32)
        pose(S,0,0,-5)
        if name=="Idle":
            pose(T,1.4*sin(u),0,1.5*sin(u))
            pose(H,-1.4*sin(u),0,-1.5*sin(u))
            pose("Shoulder.L",-2*sin(u))
            pose("Shoulder.R",1.3*sin(u))
        elif name=="Walk":
            hip=-.065-.018*cos(2*u)
            bones[P].location.z=hip
            pose(T,5,0,3*cos(u))
            pose(H,-5,0,-3*cos(u))
            pose("Shoulder.L",-5*cos(u))
            pose("Shoulder.R",2*cos(u))
            pose(B,34,-13,0)
            for side,offset in [("L",0),("R",12)]:
                phase=(frame+offset)%24
                if phase<=12:
                    d=.225-.45*phase/12
                    lift=0
                else:
                    t=(phase-12)/12
                    d=-.225+.45*t
                    lift=.10*sin(pi*t)
                march(side,d,lift,hip)
        else:
            # At 0, sight along rod, extend at two, recoil at four, return to guard.
            arm=[-44,-50,-60,-55,-45,-38,-30,-24,-17,-11,-6,-2,0][frame]
            elbow=[16,30,45,20,-10,-6,0,4,6,4,2,1,0][frame]
            staff=[117,110,111,118,120,112,96,79,63,52,43,36,32][frame]
            pitch=[-2,-3,-6,-2,4,3,2,1,0,0,0,0,0][frame]
            pose(T,pitch,0,2 if frame<5 else 0)
            pose(H,-pitch,0,-2 if frame<5 else 0)
            pose("Shoulder.L",arm)
            pose("Elbow.L",elbow)
            pose(B,staff)
            pose("Shoulder.R",-pitch)
        key(frame)
rig.animation_data.action=bpy.data.actions["Idle"]
scene.frame_start=0
scene.frame_end=48
scene.frame_set(0)
bpy.context.preferences.filepaths.save_version=0
for area in bpy.context.screen.areas:
    if area.type=="VIEW_3D":
        space=area.spaces.active
        space.region_3d.view_distance=4.5
        space.region_3d.view_location=(0,0,1.15)
        space.region_3d.view_rotation=Euler((radians(77),0,radians(25))).to_quaternion()
        space.shading.color_type="VERTEX"
        space.overlay.show_overlays=False
bpy.ops.wm.save_as_mainfile(filepath=str(root/"art/sellsword/source.blend"))
bpy.ops.export_scene.gltf(
    filepath=str(root/"src/client/models/sellsword.glb"),
    export_format="GLB",
    export_animation_mode="ACTIONS",
    export_frame_range=False,
    export_force_sampling=True,
    export_vertex_color="MATERIAL",
    export_anim_single_armature=True,
)
mesh.calc_loop_triangles()
print(len(mesh.polygons),"polygons",len(mesh.loop_triangles),"triangles",len(joints),"bones")




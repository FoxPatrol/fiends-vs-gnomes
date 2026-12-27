"""Imp: the Thrall's builder with heavier shapes. Same bones and clips.

Run from the project root:
  ~/.local/opt/blender-4.5.3-linux-x64/blender -b --factory-startup -P tools/build_test_imp_3.py
"""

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


def beam(b, c, sections):
    # Four-corner sections from the middle outward, for the brow.
    start = len(verts)
    for section in sections:
        for x, d, z in section:
            weights[b].append(len(verts))
            verts.append(Vector((x, -d, z)))
    n = len(sections)
    rings = [[0, 1, 2, 3], [4 * n - 1, 4 * n - 2, 4 * n - 3, 4 * n - 4]]
    rings += [[4*k+j, 4*k+4+j, 4*k+4+(j+1)%4, 4*k+(j+1)%4] for k in range(n-1) for j in range(4)]
    for ids in rings:
        ids = [start + i for i in ids]
        poly(ids if sections[-1][0][0] > 0 else ids[::-1], c)


# Plum skin, charcoal leather, bruised rose facets and warm amber accents.
skin, dark, scarlet, nose = "903751", "5a1b37", "ad4964", "71243f"
iron, edge, steel, shadow = "263149", "596777", "9daeb5", "171724"
gold, amber, ivory, horn = "e9ad50", "b67b32", "f7ddb3", "d18a37"
hide, wrap, cloth, red = "39232f", "684853", "572639", "6f3147"
rim = "8496a3"
P, T, H = "Pelvis", "Spine", "Head"
joint(P, None, 0, 0, .86)
joint(T, P, 0, 0, 1.03)
joint(H, T, 0, .32, 1.83)
loft(T, [dark, skin, skin, scarlet, skin], 0, 0, 0, [
    (.94,.37,.31), (1.19,.47,.36), (1.51,.71,.42,0,-.07),
    (1.80,.78,.44,0,-.04), (2.03,.53,.39,0,.03), (2.15,.26,.23,0,.13)
],10)
loft(P, cloth, 0, 0, 0, [(.58,.50,.37), (.78,.49,.38), (1.05,.41,.32)],10)
band(P, iron, 0, 0, .99, .48,.39,.15,10)
band(P, edge, 0,0,1.055,.49,.40,.035,10)
# Horned skull buckle: brow, jaw, eye slit and two horns on an amber plate.
block(P, amber, 0,.40,.985,.34,.09,.25)
block(P,ivory,0,.46,1.0,.15,.06,.10)
block(P,ivory,0,.455,.925,.085,.05,.09)
block(P,shadow,0,.485,.995,.115,.03,.032)
loft(P, [dark,red],0,.31,0,[(.48,.08,.06),(.62,.27,.11),(.96,.24,.055)],4)
# Neck sits inside torso and head, with a lowered projecting jaw.
oval(T,skin,0,.22,1.86,.28,.31,.31,8,(-15,0,0))
loft(H,[dark,skin,skin,scarlet],0,.49,0,[
    (1.69,.27,.26),(1.85,.44,.36),(2.09,.49,.40),
    (2.34,.40,.36),(2.43,.22,.21)
],10)
oval(H,dark,0,.81,1.82,.425,.28,.22,10)
oval(H,nose,0,.90,1.95,.39,.25,.19)
block(H,shadow,0,1.13,1.88,.55,.055,.064)
oval(H,scarlet,0,.96,2.095,.20,.16,.12)
# One broad, backward-raked horn.
fang(H,[amber,gold],0,.43,2.35,.161,.46,.015,-.10,7)
band(H,horn,0,.42,2.39,.168,.161,.065,7)
for s in [-1,1]:
    oval(H,shadow,s*.215,.805,2.16,.155,.095,.086,6,(0,-s*16,0))
    block(H,"ffe060",s*.22,.90,2.148,.20,.06,.056,(0,-s*18,s*14))
    beam(H,dark,[[(s*x,d,z) for x,d,z in ring] for ring in [
        [(0,1.07,2.10),(0,1.04,2.215),(0,.80,2.27),(0,.80,2.10)],
        [(.24,.975,2.195),(.24,.945,2.31),(.24,.70,2.345),(.24,.70,2.195)],
        [(.41,.76,2.265),(.385,.73,2.355),(.30,.55,2.33),(.35,.55,2.265)],
    ]])
    loft(H,ivory,s*.285,1.03,1.80,[
        (0,.095,.095),(.12,.078,.078,s*.05,.02),(.285,.008,.008,s*.065,.03)
    ],6)
    fang(H,skin,s*.38,.41,1.98,.11,.14,s*.20,-.11)
    oval(T,skin,s*.29,.32,1.63,.35,.17,.22,8,(0,-s*13,0))
    # Hip and leg chain. Rest knee slightly bent, segmented heavy boots.
    side="L" if s>0 else "R"
    L,K,F=[name+"."+side for name in ("Thigh","Shin","Boot")]
    x=s*.285
    joint(L,P,x,0,.86)
    joint(K,L,x,.10,.49)
    joint(F,K,x,.015,.14)
    oval(L,hide,x,.05,.67,.23,.235,.25,8)
    oval(K,hide,x,.04,.35,.195,.205,.235,6)
    oval(K,iron,x,.18,.47,.18,.09,.13,6)
    band(K,wrap,x,.02,.29,.198,.205,.07,8)
    loft(F,[shadow,hide,iron],x,.06,0,[
        (.005,.219,.31),(.09,.232,.32),(.18,.22,.29),(.26,.16,.18,0,-.055)
    ],8)
    band(F,shadow,x,.06,.045,.235,.324,.08,8)
    oval(F,edge,x,.275,.14,.182,.13,.075,6)
    # Shoulder caps rotate on the shoulder and carry their own riveted studs.
    A,E,W=[name+"."+side for name in ("Shoulder","Elbow","Grip")]
    joint(A,T,s*.62,.02,1.81)
    joint(E,A,s*.83,.09,1.37)
    joint(W,E,s*.85,.22,.91)
    oval(A,skin,s*.74,.03,1.57,.26,.28,.36,8,(0,-s*20,0))
    # Two overlapping plates, spikes and rivets share one tilted frame.
    tilt=(0,s*12,0)
    loft(A,[rim,iron,iron],s*.69,.01,1.80,[
        (-.25,.495,.445,s*.02),(-.18,.49,.44,s*.02),(.02,.43,.39,s*.02)
    ],8,tilt)
    loft(A,[rim,iron,edge],s*.69,.01,1.80,[
        (-.045,.475,.43),(.02,.47,.425),(.15,.35,.325),(.22,.19,.18)
    ],8,tilt)
    for x,h,size in [(.30,.03,.30),(.03,.16,.26)]:
        loft(A,steel,s*.69,.01,1.80,[
            (h,.115,.115,s*x),(h+.46*size,.08,.08,s*(x+.05)),(h+size,.008,.008,s*(x+.15))
        ],6,tilt)
    for angle in [0,45,90]:
        a=radians(angle)
        loft(A,steel,s*.69,.01,1.80,[
            (h,.045,.045,s*(.02+.445*sin(a)),.40*cos(a)) for h in (-.145,-.08)
        ],4,tilt)
    oval(E,skin,s*.85,.13,1.20,.265,.282,.34,8,(-15,0,0))
    band(E,wrap,s*.85,.19,1.045,.268,.284,.18,8,(-15,0,0))
    band(E,amber,s*.85,.19,1.045,.282,.298,.06,8,(-15,0,0))
    if side=="L":
        # Battered asymmetric outside bracer with blunt hardware.
        block(E,iron,s*1.05,.17,1.12,.13,.40,.27,(-12,0,0))
        block(E,edge,s*1.115,.22,1.19,.055,.28,.10,(-12,-17,0))
        for j in [-1,1]:
            block(E,steel,s*1.14,.20+j*.12,1.08,.045,.05,.05)
    # Broad exposed fists, knuckles projecting beyond the hand and visible above.
    loft(W,[dark,skin,scarlet],s*.862,.36,.79,[
        (-.25,.21,.20),(-.10,.306,.30),(.144,.30,.28),(.264,.18,.19)
    ],8)
    for j in [-1.5,-.5,.5,1.5]:
        block(W,skin,s*.862+j*.13,.63,.885,.11,.18,.19,(-13,0,0))
    oval(W,scarlet,s*.646,.484,.958,.11,.156,.126,6)
    block(P,ivory,s*.105,.455,1.05,.10,.05,.045,(0,-s*40,0))
    # Side skirt seam and shoulder strap.
    loft(P,[dark,red],s*.38,.0, .72,[(-.16,.13,.29),(.14,.11,.32)],6)
    block(T,hide,s*.42,.36,1.47,.10,.09,.56,(0,s*21,s*10))
    block(T,amber,s*.36,.414,1.40,.11,.07,.07,(0,45,0))
mesh = bpy.data.meshes.new("Imp")
mesh.from_pydata(verts, [], faces)
mesh.update()
obj = bpy.data.objects.new("Plum Imp", mesh)
scene.collection.objects.link(obj)
palette = mesh.color_attributes.new(name="Paint", type="BYTE_COLOR", domain="CORNER")
for face, c in zip(mesh.polygons, colors):
    rgba = tuple(int(c[j : j + 2], 16) / 255 for j in [0, 2, 4]) + (1,)
    for i in face.loop_indices:
        palette.data[i].color_srgb = rgba
mat = bpy.data.materials.new("Forge paint")
mat.use_nodes = True
nodes = mat.node_tree.nodes
paint = nodes.new("ShaderNodeVertexColor")
paint.layer_name = "Paint"
mat.node_tree.links.new(
    paint.outputs["Color"], nodes["Principled BSDF"].inputs["Base Color"]
)
obj.data.materials.append(mat)
data = bpy.data.armatures.new("Imp bones")
rig = bpy.data.objects.new("Imp rig", data)
scene.collection.objects.link(rig)
bpy.context.view_layer.objects.active = rig
rig.select_set(True)
data.display_type = "STICK"
bpy.ops.object.mode_set(mode="EDIT")
for name, (parent, pos) in joints.items():
    bone = data.edit_bones.new(name)
    bone.head = pos
    bone.tail = Vector(pos) + Vector((0, 0.17, 0))
    if parent:
        bone.parent = data.edit_bones[parent]
bpy.ops.object.mode_set(mode="OBJECT")
for name, ids in weights.items():
    obj.vertex_groups.new(name=name).add(ids, 1, "REPLACE")
obj.parent = rig
obj.modifiers.new("Skeleton", "ARMATURE").object = rig
rig.animation_data_create()
bones = rig.pose.bones
for b in bones:
    b.rotation_mode = "XYZ"


def pose(name, x=0, y=0, z=0):
    bones[name].rotation_euler = tuple(map(radians, (x, y, z)))


def key(frame):
    for b in bones:
        b.keyframe_insert("rotation_euler", frame=frame, group=b.name)
    bones[P].keyframe_insert("location", frame=frame, group=P)


from math import acos, atan2, hypot, sqrt, degrees

def plant_leg(side, d, lift, pelvis_z):
    # Analytic two-link solution keeps horizontal soles and controls foot contact.
    a,b=hypot(.10,.37),hypot(.085,.35)
    down=.72+pelvis_z-lift
    dist=hypot(d,down)
    knee=acos(max(-1,min(1,(dist*dist-a*a-b*b)/(2*a*b))))
    thigh=atan2(-d,down)-atan2(b*sin(knee),a+b*cos(knee))
    base_thigh=-atan2(.10,.37)
    base_knee=atan2(.085,.35)-base_thigh
    thigh_delta=degrees(thigh-base_thigh)
    knee_delta=degrees(knee-base_knee)
    pose("Thigh."+side,thigh_delta)
    pose("Shin."+side,knee_delta)
    pose("Boot."+side,-thigh_delta-knee_delta)

for name,end in [("Idle",48),("Walk",24),("Hit",16)]:
    action=bpy.data.actions.new(name)
    action.use_fake_user=True
    rig.animation_data.action=action
    for frame in range(0,end+1,2):
        u=2*pi*frame/end
        for bone in bones:
            pose(bone.name)
        bones[P].location=(0,0,0)
        pose(T,5)
        pose(H,-3)
        pose("Elbow.L",-9)
        pose("Elbow.R",-9)
        if name=="Idle":
            pose(T,5+1.6*sin(u))
            pose(H,-3-1.6*sin(u))
            pose("Grip.L",0,3*sin(u),1)
            pose("Grip.R",0,-4*sin(u),-1)
        elif name=="Walk":
            # 0.64-tile stride, planted foot sweeps linearly backward for half a loop.
            pelvis_z=-.07-.02*cos(2*u)
            bones[P].location.z=pelvis_z
            pose(T,7,0,6*cos(u))
            pose(H,-4,0,-4*cos(u))
            for side,phase,sign in [("L",0,1),("R",12,-1)]:
                t=((frame+phase)%24)/12
                if t<=1:
                    d=.015+.16-.32*t
                    lift=0
                else:
                    d=.015-.16+.32*(t-1)
                    lift=.125*sin(pi*(t-1))
                plant_leg(side,d,lift,pelvis_z)
                pose("Shoulder."+side,sign*17*cos(u)+4)
                pose("Elbow."+side,-9-11*sin(u)*sign)
        else:
            load,drive=[(0,0),(.55,0),(1,0),(.64,.27),(0,1),(0,.93),(0,.58),(0,.20),(0,0)][frame//2]
            pose(T,5-9*load+10*drive,0,-23*load+25*drive)
            pose(H,-3+7*load-8*drive,0,20*load-22*drive)
            pose("Shoulder.R",24*load-78*drive,-8*load,8*drive)
            pose("Elbow.R",-9-71*load-5*drive)
            pose("Grip.R",9*drive,0,-5*load)
            pose("Shoulder.L",-24*load+19*drive)
            pose("Elbow.L",-9-20*load)
            pose("Grip.L",0,9*drive)
            pelvis_z=-.055*drive-.02*load
            bones[P].location.z=pelvis_z
            for side in ["L","R"]:
                plant_leg(side,.015,0,pelvis_z)
        key(frame)

rig.animation_data.action = bpy.data.actions["Idle"]
scene.frame_start = 0
scene.frame_end = 48
scene.frame_set(0)
bpy.context.preferences.filepaths.save_version = 0
for area in bpy.context.screen.areas:
    if area.type == "VIEW_3D":
        space = area.spaces.active
        space.region_3d.view_distance = 5.2
        space.region_3d.view_location = (0, 0, 1.38)
        space.region_3d.view_rotation = Euler(
            (radians(78), 0, radians(20))
        ).to_quaternion()
        space.shading.color_type = "VERTEX"
        space.overlay.show_overlays = False
bpy.ops.wm.save_as_mainfile(filepath=str(root / "art/test-imp-3/source.blend"))
bpy.ops.export_scene.gltf(
    filepath=str(root / "art/test-imp-3/model.glb"),
    export_format="GLB",
    export_animation_mode="ACTIONS",
    export_frame_range=False,
    export_force_sampling=True,
    export_vertex_color="MATERIAL",
    export_anim_single_armature=True,
)
mesh.calc_loop_triangles()
print(
    len(mesh.polygons),
    "polygons",
    len(mesh.loop_triangles),
    "triangles",
    len(joints),
    "bones",
)


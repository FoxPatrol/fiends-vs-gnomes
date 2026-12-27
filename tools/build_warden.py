"""Build the Warden asset in Blender 4.5 from the repository root."""
from math import sin, cos, pi, radians, atan2, acos, hypot
from pathlib import Path
import bpy
from mathutils import Vector, Euler

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.fps = 24
root = Path.cwd()
verts, faces, colors, weights, joints = [], [], [], {}, {}
ink, shadow, teal, deep = "203042", "101e2b", "167d76", "104d51"
mint, pale, brass, gold = "Team", "a0f4ca", "c18238", "ffdb76"
hide, leather, sole, ivory = "674033", "a16c49", "302a2b", "ffebb0"

def joint(name, parent, x, d, z):
    joints[name] = (parent, (x, -d, z))
    weights[name] = []

def vertex(b, x, d, z):
    index = len(verts)
    verts.append((x, -d, z))
    weights[b].append(index)
    return index

def poly(ids, color):
    faces.append(ids)
    colors.append(color)

def loft(b, color, x, d, z, rings, n=8, rot=(0, 0, 0)):
    matrix = Euler(tuple(map(radians, rot))).to_matrix()
    rows = []
    for h,w,t,dx,dd in [(*r,0,0)[:5] for r in rings]:
        row = []
        for j in range(n):
            angle = (j+.5)*2*pi/n
            p = matrix @ Vector((dx+sin(angle)*w,-dd-cos(angle)*t,h))
            row.append(vertex(b,x+p.x,d-p.y,z+p.z))
        rows.append(row)
    palette = [color]*(len(rows)-1) if isinstance(color,str) else color
    poly(rows[0][::-1],palette[0])
    for i, (a,c) in enumerate(zip(rows,rows[1:])):
        for j in range(n):
            k=(j+1)%n
            poly([a[j],a[k],c[k],c[j]],palette[i])
    poly(rows[-1],palette[-1])

def oval(b,c,x,d,z,w,t,h,n=8,rot=(0,0,0)):
    loft(b,c,x,d,z,[(-h,.45*w,.52*t),(-.32*h,w,t),(.4*h,w,t),(h,.52*w,.55*t)],n,rot)

def band(b,c,x,d,z,w,t,h,n=8,rot=(0,0,0)):
    loft(b,c,x,d,z,[(-h/2,w,t),(h/2,w,t)],n,rot)

def block(b,c,x,d,z,w,t,h,rot=(0,0,0)):
    band(b,c,x,d,z,w*.7071,t*.7071,h,4,rot)

P,T,H = "Pelvis","Spine","Head"
joint(P,None,0,0,.76)
joint(T,P,0,0,.97)
joint(H,T,0,0,1.42)
# Layered fitted coat.
loft(T,[deep,teal,teal,deep],0,0,0,[(.88,.20,.14),(1.00,.20,.16),(1.22,.25,.175),(1.38,.26,.17),(1.48,.13,.115)],10)
loft(P,[deep,teal],0,0,0,[(.65,.255,.185),(.83,.23,.17),(1.00,.205,.157)],10)
band(P,hide,0,0,.96,.223,.181,.105,10)
for z in [.915,1.005]:
    band(P,leather,0,0,z,.228,.186,.018,10)
block(P,brass,0,.181,.96,.18,.052,.13)
block(P,ink,0,.210,.96,.12,.021,.085)
block(P,gold,0,.228,.96,.076,.026,.076,(0,45,0))
for s in [-1,1]:
    block(P,gold,s*.147,.134,.96,.048,.045,.045,(0,0,s*25))
# Cowl shoulders and clasp; narrow front opening keeps the shadowed head visible.
loft(T,[deep,teal,mint],0,-.014,0,[(1.31,.27,.15),(1.39,.31,.19),(1.48,.22,.155),(1.53,.125,.11)],10)
block(T,brass,0,.179,1.32,.085,.029,.104,(0,45,0))
block(T,gold,0,.198,1.32,.043,.018,.048,(0,45,0))
# Sculpt hood as a series of profile rings. The innermost edge recedes into the mask.
profile=[(0,2.095),(.15,2.03),(.255,1.9),(.306,1.76),(.24,1.55),(.12,1.44),(0,1.46),(-.12,1.44),(-.24,1.55),(-.306,1.76),(-.255,1.9),(-.15,2.03)]
center_z=1.76
rows=[]
for scale,d,shift in [(0.69,.195,0),(0.85,.255,0),(1,.09,0),(.92,-.13,.05),(.58,-.265,.13),(.10,-.305,.31)]:
    rows.append([vertex(H,x*scale,d,center_z+(z-center_z)*scale+shift) for x,z in profile])
for i,(a,c) in enumerate(zip(rows,rows[1:])):
    for j in range(len(a)):
        k=(j+1)%len(a)
        poly([a[j],c[j],c[k],a[k]],[deep,mint,mint,mint,teal][i])
poly(rows[-1][::-1],teal)
# Dark faceted face recessed behind the edge.
mask=[vertex(H,x*.694,.185,center_z+(z-center_z)*.694) for x,z in profile]
ridge=vertex(H,0,.218,1.76)
for j in range(len(mask)):
    poly([mask[j],mask[(j+1)%len(mask)],ridge],ink if j<6 else shadow)
for s in [-1,1]:
    block(H,shadow,s*.090,.215,1.79,.139,.032,.060,(0,-s*10,0))
    block(H,gold,s*.091,.235,1.796,.112,.022,.035,(0,-s*10,0))
    # Spindle-shaped ivory ear with a ridge and smaller shaded inner face.
    a=vertex(H,s*.244,.026,1.77)
    b=vertex(H,s*.305,.070,1.71)
    c=vertex(H,s*.465,-.024,1.916)
    e=vertex(H,s*.306,-.026,1.817)
    m=vertex(H,s*.33,.064,1.793)
    for ids,col in [([a,b,m],brass),([b,c,m],ivory),([c,e,m],"d9b880"),([e,a,m],ivory),([a,e,c,b],"b69468")]:
        poly(ids if s>0 else ids[::-1],col)
    # Pivots, coat panels and short sturdy boots.
    side="L" if s>0 else "R"
    L,K,F,A,E,W=[n+"."+side for n in ("Thigh","Shin","Boot","Shoulder","Elbow","Grip")]
    x=s*.133
    joint(L,P,x,0,.72)
    joint(K,L,x,0,.43)
    joint(F,K,x,0,.14)
    oval(L,deep,x,0,.555,.108,.107,.18)
    # Each skirt half flares outside the knee and follows its respective thigh.
    loft(L,[brass,teal,teal],s*.146,0,0,[(.337,.15,.178),(.37,.15,.175),(.405,.146,.17),(.69,.126,.137)],8)
    oval(K,ink,x,0,.30,.083,.086,.166)
    band(K,leather,x,0,.205,.096,.095,.104)
    loft(F,[sole,hide,leather],x,.051,0,[(.008,.111,.144),(.051,.114,.145),(.13,.105,.132),(.204,.088,.087,0,-.033)],8)
    band(F,sole,x,.055,.034,.115,.149,.046)
    block(F,brass,x,.149,.116,.087,.024,.035)
    joint(A,T,s*.245,0,1.37)
    joint(E,A,s*.335,.018,1.16)
    joint(W,E,s*.365,.194,1.015)
    oval(A,teal,s*.295,.01,1.255,.093,.10,.146,8,(0,-s*20,0))
    oval(A,mint,s*.282,.015,1.365,.125,.15,.103,8,(0,-s*17,0))
    oval(E,deep,s*.352,.103,1.09,.081,.084,.144,8,(-52,0,0))
    band(E,brass,s*.356,.155,1.055,.084,.087,.043,8,(-52,0,0))
    oval(W,leather,s*.365,.205,1.007,.086,.084,.085)
    for i in [-1,1]:
        block(W,hide,s*.365+i*.026,.266,1.006,.032,.032,.072)
# Forehead badge and swept apex ridge
loft(H,[brass,gold],0,.215,1.95,[(-.07,.008,.018),(0,.061,.045),(.073,.008,.018)],4)
# Staff: short ferrules, warm wooden shaft, broad faceted gold head.
B="Staff"
x,d,z=.390,.285,1.015
joint(B,"Grip.L",x,d,z)
band(B,hide,x,d,1.135,.038,.038,1.96,8)
for zz in [.171,.232,.925,1.10,1.995,2.06]:
    band(B,brass,x,d,zz,.049,.049,.043)
band(B,ink,x,d,1.005,.047,.047,.12)
loft(B,[brass,gold,"fff0a3"],x,d,0,[(2.067,.038,.038),(2.15,.083,.083),(2.21,.079,.079),(2.345,.005,.005)],6)

mesh=bpy.data.meshes.new("Warden paint")
mesh.from_pydata(verts,[],faces)
mesh.update()
obj=bpy.data.objects.new("Mint Warden",mesh)
scene.collection.objects.link(obj)
palette=mesh.color_attributes.new(name="Paint",type="BYTE_COLOR",domain="CORNER")
for face,c in zip(mesh.polygons,colors):
    if c=="Team":
        face.material_index=1
        c="ffffff"
    rgba=tuple(int(c[j:j+2],16)/255 for j in (0,2,4))+(1,)
    for i in face.loop_indices:
        palette.data[i].color_srgb=rgba
paint=bpy.data.materials.new("Warden paint")
paint.use_nodes=True
nodes=paint.node_tree.nodes
vc=nodes.new("ShaderNodeVertexColor")
vc.layer_name="Paint"
bsdf=nodes["Principled BSDF"]
paint.node_tree.links.new(vc.outputs["Color"],bsdf.inputs["Base Color"])
bsdf.inputs["Roughness"].default_value=.84
team=bpy.data.materials.new("Team")
team.use_nodes=True
def linear(x): return x/12.92 if x<.04045 else ((x+.055)/1.055)**2.4
team.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value=tuple(linear(int("4bddab"[j:j+2],16)/255) for j in (0,2,4))+(1,)
team.node_tree.nodes["Principled BSDF"].inputs["Roughness"].default_value=.84
obj.data.materials.append(paint)
obj.data.materials.append(team)
# Recalculate normals for the assembled closed islands and hood profile.
bpy.context.view_layer.objects.active=obj
obj.select_set(True)
bpy.ops.object.mode_set(mode="EDIT")
bpy.ops.mesh.select_all(action="SELECT")
bpy.ops.mesh.normals_make_consistent(inside=False)
bpy.ops.object.mode_set(mode="OBJECT")
obj.select_set(False)
data=bpy.data.armatures.new("Warden bones")
rig=bpy.data.objects.new("Warden rig",data)
scene.collection.objects.link(rig)
bpy.context.view_layer.objects.active=rig
rig.select_set(True)
data.display_type="STICK"
bpy.ops.object.mode_set(mode="EDIT")
for name,(parent,pos) in joints.items():
    bone=data.edit_bones.new(name)
    bone.head=pos
    bone.tail=Vector(pos)+Vector((0,.17,0))
    if parent: bone.parent=data.edit_bones[parent]
bpy.ops.object.mode_set(mode="OBJECT")
for name,ids in weights.items():
    obj.vertex_groups.new(name=name).add(ids,1,"REPLACE")
obj.parent=rig
obj.modifiers.new("Skeleton","ARMATURE").object=rig
rig.animation_data_create()
bones=rig.pose.bones
for b in bones: b.rotation_mode="XYZ"

def pose(name,x=0,y=0,z=0):
    bones[name].rotation_euler=tuple(map(radians,(x,y,z)))

def leg(side,forward,height,zroot):
    # Solve the two hinges against target ankle positions; soles stay level.
    h=.72+zroot-height
    dist=min(.5799,hypot(forward,h))
    alpha=acos(max(-1,min(1,dist/.58)))
    hip=-atan2(forward,h)-alpha
    knee=2*alpha
    bones["Thigh."+side].rotation_euler.x=hip
    bones["Shin."+side].rotation_euler.x=knee
    bones["Boot."+side].rotation_euler.x=-hip-knee

def key(frame):
    for b in bones: b.keyframe_insert("rotation_euler",frame=frame,group=b.name)
    bones[P].keyframe_insert("location",frame=frame,group=P)

for clip,end in [("Idle",48),("Walk",24),("Build",20)]:
    action=bpy.data.actions.new(clip)
    action.use_fake_user=True
    rig.animation_data.action=action
    for f in range(end+1):
        for b in bones: pose(b.name)
        bones[P].location=(0,0,0)
        if clip=="Idle":
            u=f/end*2*pi
            drop=.01*(cos(u)-1)
            bones[P].location.z=drop
            pose(T,2*sin(u))
            pose(H,0,0,13*(1-cos(u))/2)
            for side in ["L","R"]: leg(side,0,.14,drop)
            pose("Shoulder.R",3*sin(u))
        elif clip=="Walk":
            u=f/end*2*pi
            drop=-.040+.014*sin(u)**2
            bones[P].location=(0,0,drop)
            pose(T,2,0,-3*cos(u))
            pose(H,-1,0,2*cos(u))
            for s,side in [(1,"L"),(-1,"R")]:
                phase=(f+(0 if s==1 else 12))%24
                if phase<=12:
                    forward=.17-.34*phase/12
                    lift=0
                else:
                    t=(phase-12)/12
                    forward=-.17+.34*t
                    lift=.105*sin(pi*t)
                leg(side,forward,.14+lift,drop)
            pose("Shoulder.R",-18*cos(u))
            pose("Elbow.R",-7-4*sin(u))
            pose("Shoulder.L",-2+3*cos(u))
            pose("Elbow.L",-2)
        else:
            # Lift, extend, tap, then return to the same neutral stance.
            samples=[(0,0,0),(4,1,0),(8,.7,.5),(10,0,1),(14,0,.45),(20,0,0)]
            for a,b in zip(samples,samples[1:]):
                if a[0]<=f<=b[0]:
                    t=(f-a[0])/(b[0]-a[0])
                    lift=(1-t)*a[1]+t*b[1]
                    tap=(1-t)*a[2]+t*b[2]
                    break
            drop=-.147*tap
            bones[P].location=(0,-.045*tap,drop)
            pose(T,-11*tap)
            pose(H,12*lift+24*tap)
            pose("Shoulder.L",-12*lift-1.5*tap)
            pose("Elbow.L",-28*lift+13*tap)
            pose("Shoulder.R",10*tap)
            pose("Elbow.R",-12*tap)
            leg("L",.115*tap,.14,drop)
            leg("R",-.05*tap,.14,drop)
        # Maintain the staff nearly vertical in world space while the palm moves.
        bpy.context.view_layer.update()
        parent=bones[B].parent.matrix.to_quaternion()
        target=Euler((radians(-4*tap if clip=="Build" else 0),0,0)).to_quaternion()
        bones[B].rotation_euler=(parent.inverted()@target).to_euler()
        key(f)
    for layer in action.layers:
        for strip in layer.strips:
            for slot in action.slots:
                bag=strip.channelbag(slot)
                if bag:
                    for curve in bag.fcurves:
                        for k in curve.keyframe_points: k.interpolation="LINEAR"
rig.animation_data.action=bpy.data.actions["Idle"]
scene.frame_start=0
scene.frame_end=48
scene.frame_set(0)
bpy.context.preferences.filepaths.save_version=0
for area in bpy.context.screen.areas:
    if area.type=="VIEW_3D":
        space=area.spaces.active
        space.region_3d.view_distance=4.5
        space.region_3d.view_location=(0,0,1.16)
        space.region_3d.view_rotation=Euler((radians(80),0,radians(20))).to_quaternion()
        space.shading.type="MATERIAL"
        space.overlay.show_overlays=False
bpy.ops.wm.save_as_mainfile(filepath=str(root/"art/warden/source.blend"))
bpy.ops.export_scene.gltf(filepath=str(root/"src/client/models/warden.glb"),export_format="GLB",
    export_animation_mode="ACTIONS",export_frame_range=False,export_force_sampling=True,
    export_vertex_color="MATERIAL",export_anim_single_armature=True)
mesh.calc_loop_triangles()
print(len(mesh.polygons),"polygons",len(mesh.loop_triangles),"triangles",len(joints),"bones")




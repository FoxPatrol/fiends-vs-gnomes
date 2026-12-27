"""Build the Cart from the project root using Blender 4.5."""
from math import cos, sin, pi, radians
from pathlib import Path
import bpy
from mathutils import Vector, Euler

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.fps = 24
root = Path.cwd()
verts, faces, paints, slots, groups = [], [], [], [], {}
radius = 0.21
oak, shadow, bright = "b36940", "673e30", "d68e55"
iron, edge, ink = "263149", "596977", "182532"
brass, gold, amber = "e6a649", "ffdb76", "a66a30"
teal, teal_light = "116c67", "298a7d"

joints = {"Root": (None, (0, 0, 0)), "Chassis": ("Root", (0, 0, 0.36))}
for ax, y in (("F", -0.30), ("B", 0.35)):
    for side, s in (("L", 1), ("R", -1)):
        joints["Wheel."+ax+side] = ("Root", (s*0.452, y, radius))
for name in joints:
    groups[name] = []

def vertex(bone, v):
    groups[bone].append(len(verts))
    verts.append(v)
    return len(verts)-1

def face(ids, color, slot=0):
    faces.append(ids)
    paints.append(color)
    slots.append(slot)

def block(bone, center, size, colors, bevel=0.009, rot=0, slot=0, axis="X"):
    # Chamfered rectangular cross sections make visible edge planes.
    x, y, z = [v/2 for v in size]
    cut = min(bevel, x*.45, y*.45, z*.45)
    matrix = Euler((rot,0,0) if axis=="X" else (0,0,rot)).to_matrix()
    if min(size) < .1:
        points = [(-x,-y,-z),(x,-y,-z),(x,y,-z),(-x,y,-z),(-x,-y,z),(x,-y,z),(x,y,z),(-x,y,z)]
        ids = [vertex(bone,matrix@Vector(point)+Vector(center)) for point in points]
        base,mid,light=colors
        for js,c in [((0,3,2,1),base),((0,1,5,4),mid),((1,2,6,5),mid),((2,3,7,6),mid),((3,0,4,7),mid),((4,5,6,7),light)]:
            face([ids[j] for j in js],c,slot)
        return
    rings = []
    for h, xx, yy in [(-z,x-cut,y-cut),(-z+cut,x,y),(z-cut,x,y),(z,x-cut,y-cut)]:
        corners = [(-xx+cut,-yy),(xx-cut,-yy),(xx,-yy+cut),(xx,yy-cut),
                   (xx-cut,yy),(-xx+cut,yy),(-xx,yy-cut),(-xx,-yy+cut)]
        rings.append([vertex(bone, matrix@Vector((a,b,h))+Vector(center)) for a,b in corners])
    base, mid, light = colors
    face(rings[0][::-1],base,slot)
    for k in range(3):
        for j in range(8):
            n=(j+1)%8
            face([rings[k][j],rings[k][n],rings[k+1][n],rings[k+1][j]], [base,mid,light][k],slot)
    face(rings[-1],light,slot)

def drum(bone, x, y, z, profile, colors, segments=20, closed=False):
    rings=[]
    for dx, r in profile:
        rings.append([vertex(bone,(x+dx,y+r*sin(2*pi*j/segments),z-r*cos(2*pi*j/segments))) for j in range(segments)])
    for k in range(len(rings) if closed else len(rings)-1):
        next_k=(k+1)%len(rings)
        for j in range(segments):
            n=(j+1)%segments
            face([rings[k][j],rings[k][n],rings[next_k][n],rings[next_k][j]],colors[k%len(colors)])
    if not closed:
        face(rings[0][::-1],colors[0])
        face(rings[-1],colors[-1])

C="Chassis"
wood=(shadow,oak,bright)
metal=(ink,iron,edge)
gild=(amber,brass,gold)
painted=("0c4844",teal,teal_light)
# Underframe and five individually highlighted load planks.
block(C,(0,.075,.32),(.775,1.10,.105),wood,.015)
for i in range(5):
    block(C,((i-2)*.145,.075,.387),(.14,1.035,.035), (shadow,oak,["c58450","bd7547"][i%2]),.006)
for s in (-1,1):
    for y in (-.445,.59):
        block(C,(s*.347,y,.535),(.07,.07,.29),wood)
        block(C,(s*.347,y,.646),(.085,.085,.045),metal)
    # Oaken sideboards, horizontal iron sill and a contrasting capacity band.
    for z in (.455,.555):
        block(C,(s*.358,.075,z),(.068,1.105,.085),wood,.008)
    block(C,(s*.382,.075,.425),(.019,1.07,.037),metal,.004)
    block(C,(s*.386,.075,.575),(.017,.98,.024),("999999","bcbcbc","eeeeee"),.003,slot=2)
    for y in (-.42,.53):
        block(C,(s*.387,y,.506),(.018,.074,.21),metal,.004)
        for z in (.466,.556):
            block(C,(s*.4,y,z),(.018,.027,.027),gild,.004)
    # Compact drawbars: the shafts extend .38 from the bed.
    block(C,(s*.21,-.579,.31),(.088,.52,.087),wood,.009,rot=-s*.055,axis="Z")
    block(C,(s*.20,-.805,.31),(.091,.067,.095),metal,.006)
for y in (-.46,.61):
    for z in (.455,.555):
        block(C,(0,y,z),(.638,.060,.086),painted,.009)
    block(C,(0,y,.606),(.63,.071,.032),wood,.005)
    # Neutral passenger material on framed inset plate at either end.
    s=1 if y>0 else -1
    block(C,(0,y+s*.035,.518),(.25,.023,.105),gild,.007)
    block(C,(0,y+s*.051,.518),(.214,.018,.079),("9c9c9c","c2c2c2","f0f0f0"),.005,slot=1)
    for x in (-.218,.218):
        block(C,(x,y+s*.034,.543),(.024,.024,.024),gild,.004)
# Axle centers stay grounded even as the sprung bed bobs.
for ax,y in (("F",-.30),("B",.35)):
    block("Root",(0,y,radius),(.884,.064,.064),metal,.009)
    for side,s in (("L",1),("R",-1)):
        wheel="Wheel."+ax+side
        x=s*.452
        # Closed, open center tire with a broad iron tread and bevel highlight.
        drum(wheel,x,y,radius,[(-.037,.164),(-.045,.187),(-.032,radius),(.032,radius),(.045,.187),(.037,.164)],
             [edge,edge,iron,edge,ink,ink],24,True)
        drum(wheel,x,y,radius,[(-.033,.136),(-.033,.177),(.033,.177),(.033,.136)],
             [oak,shadow,bright,shadow],24,True)
        for j in range(5):
            angle=2*pi*j/5
            v=0.106
            color=(amber,brass,gold) if j==0 else wood
            block(wheel,(x,y+v*sin(angle),radius-v*cos(angle)),(.057,.044,.124),color,.006,rot=angle)
        # Central hub, brass collars and projecting pin.
        drum(wheel,x,y,radius,[(-.044,.052),(-.038,.071),(.038,.071),(.044,.052)], [amber,brass,gold],10)
        drum(wheel,x,y,radius,[(-.047,.026),(-.042,.043),(.042,.043),(.047,.026)], [gold,amber,brass],8)

mesh=bpy.data.meshes.new("Cart geometry")
mesh.from_pydata(verts,[],faces)
mesh.update()
obj=bpy.data.objects.new("Oak cart",mesh)
scene.collection.objects.link(obj)
for i,name in enumerate(("Cart Paint","Passenger","Tier")):
    mat=bpy.data.materials.new(name)
    mat.use_nodes=True
    nodes=mat.node_tree.nodes
    color=nodes.new("ShaderNodeVertexColor")
    color.layer_name="Paint"
    mat.node_tree.links.new(color.outputs["Color"], nodes["Principled BSDF"].inputs["Base Color"])
    nodes["Principled BSDF"].inputs["Roughness"].default_value=.85
    obj.data.materials.append(mat)
attr=mesh.color_attributes.new(name="Paint",type="BYTE_COLOR",domain="CORNER")
for p,c,slot in zip(mesh.polygons,paints,slots):
    p.material_index=slot
    rgba=tuple(int(c[j:j+2],16)/255 for j in (0,2,4))+(1,)
    for loop in p.loop_indices:
        attr.data[loop].color_srgb=rgba
# Ensure consistent outward normals for the closed islands.
bpy.context.view_layer.objects.active=obj
obj.select_set(True)
bpy.ops.object.mode_set(mode="EDIT")
bpy.ops.mesh.select_all(action="SELECT")
bpy.ops.mesh.normals_make_consistent(inside=False)
bpy.ops.object.mode_set(mode="OBJECT")
obj.select_set(False)
data=bpy.data.armatures.new("Cart bones")
rig=bpy.data.objects.new("Cart rig",data)
scene.collection.objects.link(rig)
bpy.context.view_layer.objects.active=rig
rig.select_set(True)
data.display_type="STICK"
bpy.ops.object.mode_set(mode="EDIT")
for name,(parent,pos) in joints.items():
    bone=data.edit_bones.new(name)
    bone.head=pos
    bone.tail=Vector(pos)+Vector((0,.12,0))
    if parent:
        bone.parent=data.edit_bones[parent]
bpy.ops.object.mode_set(mode="OBJECT")
for name,ids in groups.items():
    if ids:
        obj.vertex_groups.new(name=name).add(ids,1,"REPLACE")
obj.parent=rig
obj.modifiers.new("Skeleton","ARMATURE").object=rig
rig.animation_data_create()
bones=rig.pose.bones
for b in bones:
    b.rotation_mode="XYZ"

def reset():
    for b in bones:
        b.location=(0,0,0)
        b.rotation_euler=(0,0,0)

def key(frame):
    for b in bones:
        b.keyframe_insert("rotation_euler",frame=frame,group=b.name)
        b.keyframe_insert("location",frame=frame,group=b.name)

def action(name):
    result=bpy.data.actions.new(name)
    result.use_fake_user=True
    rig.animation_data.action=result
    return result

idle=action("Idle")
for frame in (0,24):
    reset()
    key(frame)
roll=action("Roll")
for frame in range(0,25,3):
    reset()
    bones[C].location.z=.02*sin(pi*frame/6)**2
    for name in joints:
        if name.startswith("Wheel"):
            bones[name].rotation_euler.x=2*pi*frame/24
    key(frame)
for fcurve in roll.fcurves:
    if "Wheel." in fcurve.data_path:
        for point in fcurve.keyframe_points:
            point.interpolation="LINEAR"
jump=action("Jump")
# Lift and pitch the entire assembly only while airborne, then absorb on the chassis.
for frame,lift,pitch,compression in [(0,0,0,0),(2,0,0,-.035),(4,.08,-6,.012),
                                    (6,.23,-13,0),(7,.25,-8,0),(8,.24,0,0),
                                    (10,.14,10,0),(11,.065,5,0),(12,0,0,-.04),
                                    (14,0,0,.009),(16,0,0,0)]:
    reset()
    bones["Root"].location.z=lift
    bones["Root"].rotation_euler.x=radians(pitch)
    bones[C].location.z=compression
    key(frame)
rig.animation_data.action=idle
scene.frame_start=0
scene.frame_end=24
scene.frame_set(0)
bpy.context.preferences.filepaths.save_version=0
for area in bpy.context.screen.areas:
    if area.type=="VIEW_3D":
        space=area.spaces.active
        space.region_3d.view_distance=2.7
        space.region_3d.view_location=(0,0,.38)
        space.region_3d.view_rotation=Euler((radians(59),0,radians(28))).to_quaternion()
        space.shading.color_type="VERTEX"
        space.overlay.show_overlays=False
bpy.ops.wm.save_as_mainfile(filepath=str(root/"art/cart/source.blend"))
bpy.ops.export_scene.gltf(filepath=str(root/"src/client/models/cart.glb"),export_format="GLB",
                         export_animation_mode="ACTIONS",export_frame_range=False,export_force_sampling=True,
                         export_vertex_color="MATERIAL",export_anim_single_armature=True)
mesh.calc_loop_triangles()
print("Triangles",len(mesh.loop_triangles),"bones",len(joints),"radius",radius, "circumference",2*pi*radius)



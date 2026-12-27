"""Build the hovering Shade; execute in Blender from the repository root."""
from math import cos, sin, pi, radians
from pathlib import Path
import bpy
import bmesh
from mathutils import Vector, Euler

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.fps = 24
root = Path.cwd()
verts, faces, colors, weights = [], [], [], {}
joints = {
    "Root": (None, (0, 0, 0)),
    "Float": ("Root", (0, 0, 1.27)),
    "Head": ("Float", (0, 0, 1.45)),
    "Tail": ("Float", (0, 0.02, 0.9)),
    "Wisp.L": ("Float", (0.62, 0.025, 1.37)),
    "Wisp.R": ("Float", (-0.62, 0.025, 1.37)),
}
weights = {name: [] for name in joints}

def add(bone, points, polys, paint):
    start = len(verts)
    verts.extend(points)
    weights[bone].extend(range(start, len(verts)))
    for f, c in zip(polys, paint):
        faces.append([start + i for i in f])
        colors.append(c)

def loft(bone, rings, palette, count=8):
    points, polys, colors = [], [], []
    for z, x, y, rx, ry in rings:
        points.extend((x + sin((i + .5)*2*pi/count)*rx,
                       y - cos((i + .5)*2*pi/count)*ry, z)
                      for i in range(count))
    polys.append(tuple(reversed(range(count))))
    colors.append(palette[0][0])
    for ring in range(len(rings)-1):
        for i in range(count):
            a = ring*count + i
            b = ring*count + (i+1)%count
            polys.append((a, b, b+count, a+count))
            colors.append(palette[ring][i % len(palette[ring])])
    polys.append(tuple(range(len(points)-count,len(points))))
    colors.append(palette[-1][0])
    add(bone, points, polys, colors)

def crystal(bone, top, mid, bottom, width, depth, palette):
    # Four shoulder points and two tips make eight broad facets.
    x,y,z = mid
    add(bone, [top,(x-width,y,z),(x,y-depth,z),(x+width,y,z),
               (x,y+depth,z),bottom],
         [(0,i,1+i%4) for i in range(1,5)] +
         [(5,1+i%4,i) for i in range(1,5)], palette)

# Aperture rings run from the recessed face out to the brow and swept back.
# The opening is surrounded by a single continuous hood with a trailing point.
outline = [(0,.46),(.29,.30),(.48,.015),(.34,-.29),(.17,-.41),
           (0,-.43),(-.17,-.41),(-.34,-.29),(-.48,.015),(-.29,.30)]
hood_points = []
for sx,sz,y,zc in [(.65,.70,-.34,1.71),(.75,.79,-.445,1.72),
                   (1,1,-.28,1.73),(1.04,1.02,.105,1.73),
                   (.66,.77,.39,1.76),(.36,.43,.45,1.83)]:
    hood_points.extend((x*sx, y + .09*abs(x), zc+z*sz) for x,z in outline)
hood_points.append((0,.63,2.24))
hood_faces, hood_paint = [], []
bands = [
 ["26264f","302b60","221e4a","221c43","211d43"],
 ["5d5da9","4b4891","433d87","393373","282653"],
 ["5857a5","45438f","383379","322c67","29244e"],
 ["42418c","393576","322b69","2c285b","28244d"],
 ["4b4892","3a3778","322b67","2f2a59"],
]
n=len(outline)
for row, band in enumerate(bands):
    for i in range(n):
        j=(i+1)%n
        hood_faces.append((row*n+i,row*n+j,(row+1)*n+j,(row+1)*n+i))
        hood_paint.append(band[min(i,n-1-i)%len(band)])
for i in range(n):
    hood_faces.append((5*n+i,5*n+(i+1)%n,6*n))
    hood_paint.append(["6965b8","5350a0","393879","332e67","29254d"][min(i,n-1-i)])
# Recess closes the aperture at its back; eye crystals stand proud of it.
hood_points.append((0,-.305,1.72))
for i in range(n):
    hood_faces.append((6*n+1,(i+1)%n,i))
    hood_paint.append("111825" if i%2 else "182133")
add("Head",hood_points,hood_faces,hood_paint)
ice = ["d4fbff","a7f5ff","5bcde9","80e5f6","49a5d1","69dcf4","3387ba","4db4d8"]
for side in [-1,1]:
    x=side*.137
    crystal("Head",(x,-.398,1.842),(x,-.414,1.765),
            (x,-.398,1.674),.057,.029,ice)
# Open collar under the hood, shell facets and a tapering robe.
loft("Float",[(.92,0,.03,.20,.16),(1.1,0,.025,.42,.29),
              (1.35,0,.02,.46,.31),(1.51,0,.04,.27,.25)],
     [["4b2770","4a2d77","35264f","332451"],
      ["8653b0","704198","5e368d","50307a"],
      ["53458d","6851a1","4d387e","44316d"]])
# Collar cowl, separate from the head so it follows the chest.
loft("Float",[(1.36,0,.02,.32,.25),(1.42,0,.02,.43,.31),
              (1.53,0,.06,.36,.25)],
     [["413373","58438b","483578","3d3069"],
      ["7165ac","60519b","554685","4c3b75"]])
loft("Tail",[(.23,0,.14,.012,.014),(.51,-.034,.095,.15,.13),
             (.81,0,.035,.28,.22),(1.02,0,.025,.37,.28),(1.17,0,.025,.30,.24)],
     [["442665","422368","31234d","362652"],
      ["63358b","57347d","422767","482963"],
      ["77439d","63388d","55337c","57317d"],["77439d","63388d","55337c","57317d"]])
# A pair of robe-fold facets, deliberately broad.
for side in [-1,1]:
    crystal("Tail",(side*.27,.02,.99),(side*.19,-.17,.77),
            (side*.055,-.02,.48),.086,.024,
            ["8451ad","693d97","59348c","522e80","683693","542f81","442864","4f296b"])
# Ice clasp mounted in a deep indigo diamond.
crystal("Float",(0,-.315,1.43),(0,-.331,1.25),(0,-.274,1.06),
        .175,.055,["312d60"]*8)
crystal("Float",(0,-.365,1.39),(0,-.405,1.275),(0,-.353,1.12),
        .128,.058,ice)
for side, name in [(1,"Wisp.L"),(-1,"Wisp.R")]:
    crystal(name,(side*.62,.025,1.37),(side*.77,.018,1.155),
            (side*.91,.06,.70),.149,.122,
            ["a7f4ff","67dbee","60d4ed","80e7f5","3889b6","53b8d7","327da8","54b5d7"])

mesh=bpy.data.meshes.new("Shade facets")
mesh.from_pydata(verts,[],faces)
mesh.update()
bm=bmesh.new()
bm.from_mesh(mesh)
bmesh.ops.recalc_face_normals(bm,faces=list(bm.faces))
bm.to_mesh(mesh)
bm.free()
obj=bpy.data.objects.new("Shade",mesh)
scene.collection.objects.link(obj)
paint=mesh.color_attributes.new(name="Paint",type="BYTE_COLOR",domain="CORNER")
for face,c in zip(mesh.polygons,colors):
    for i in face.loop_indices:
        paint.data[i].color_srgb=tuple(int(c[j:j+2],16)/255 for j in (0,2,4))+(1,)
mat=bpy.data.materials.new("Shade paint")
mat.use_nodes=True
nodes=mat.node_tree.nodes
vertex=nodes.new("ShaderNodeVertexColor")
vertex.layer_name="Paint"
bsdf=nodes["Principled BSDF"]
bsdf.inputs["Roughness"].default_value=.85
mat.node_tree.links.new(vertex.outputs["Color"],bsdf.inputs["Base Color"])
mesh.materials.append(mat)
data=bpy.data.armatures.new("Shade bones")
rig=bpy.data.objects.new("Shade rig",data)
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

def rotate(name,x=0,y=0,z=0):
    bones[name].rotation_euler=tuple(map(radians,(x,y,z)))

for name,end in [("Idle",30),("Glide",24),("Cast",18)]:
    action=bpy.data.actions.new(name)
    action.use_fake_user=True
    rig.animation_data.action=action
    for frame in range(end+1):
        u=2*pi*frame/end
        for b in bones:
            rotate(b.name)
            b.location=(0,0,0)
        if name=="Idle":
            bones["Float"].location.z=.12*sin(u)
            rotate("Head",2*sin(u),1.5*sin(u),-2*sin(u))
            rotate("Tail",7*sin(u-.58),3*sin(u-.58),0)
            for s, w in [(1,"Wisp.L"),(-1,"Wisp.R")]:
                rotate(w,s*7*sin(u),s*12*sin(u+s*.65),s*4*sin(u))
        elif name=="Glide":
            bones["Float"].location.z=.045*sin(u)+.025
            rotate("Float",12)
            rotate("Head",-5,1.7*sin(u),0)
            rotate("Tail",27+5*sin(u-.6),3*sin(u),0)
            for s,w in [(1,"Wisp.L"),(-1,"Wisp.R")]:
                rotate(w,32+5*sin(u+s*.7),s*9,s*4)
        else:
            # At four frames the wisps draw inward. Eight sends them outward.
            knots=[(0,0,0),(4,1,0),(8,0,1),(12,0,.6),(18,0,0)]
            for a,b in zip(knots,knots[1:]):
                if a[0]<=frame<=b[0]:
                    t=(frame-a[0])/(b[0]-a[0])
                    t=t*t*(3-2*t)
                    pull=a[1]*(1-t)+b[1]*t
                    fan=a[2]*(1-t)+b[2]*t
                    break
            bones["Float"].location.z=.06*pull+.12*fan
            rotate("Float",-7*pull+4*fan)
            rotate("Head",3*pull-4*fan)
            rotate("Tail",5*pull+14*fan)
            for s,w in [(1,"Wisp.L"),(-1,"Wisp.R")]:
                rotate(w,-22*pull+15*fan,s*(30*pull-55*fan),s*17*fan)
                bones[w].location.x=s*(-.11*pull+.19*fan)
                bones[w].location.z=.09*pull+.14*fan
        for b in bones:
            b.keyframe_insert("rotation_euler",frame=frame,group=b.name)
            b.keyframe_insert("location",frame=frame,group=b.name)

rig.animation_data.action=bpy.data.actions["Idle"]
scene.frame_start=0
scene.frame_end=30
scene.frame_set(0)
bpy.context.preferences.filepaths.save_version=0
for area in bpy.context.screen.areas:
    if area.type=="VIEW_3D":
        space=area.spaces.active
        space.region_3d.view_distance=4.5
        space.region_3d.view_location=(0,0,1.15)
        space.region_3d.view_rotation=Euler((radians(77),0,radians(20))).to_quaternion()
        space.shading.color_type="VERTEX"
        space.overlay.show_overlays=False
bpy.ops.wm.save_as_mainfile(filepath=str(root/"art/shade/source.blend"))
bpy.ops.export_scene.gltf(filepath=str(root/"src/client/models/shade.glb"),
    export_format="GLB",export_animation_mode="ACTIONS",export_frame_range=False,
    export_force_sampling=True,export_vertex_color="MATERIAL",export_anim_single_armature=True)
mesh.calc_loop_triangles()
print("Triangles",len(mesh.loop_triangles),"faces",len(mesh.polygons),"bones",len(data.bones))



"""Build the Shaft from the repository root with Blender 4.5."""
from math import cos, sin, pi, radians
from pathlib import Path
import bpy
from mathutils import Vector, Euler

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.fps = 24
scene.frame_start, scene.frame_end = 0, 72
root = Path.cwd()
INK, IRON, STEEL = "203042", "263149", "89969c"
OAK, WOOD, HEART = "b36940", "744632", "4d302a"
BRASS, GOLD, AMBER = "e6a649", "ffdb76", "94602e"
BASE, AXLE, RADIUS, HANDLE, AXLE_Y = .14, .956, .095, .51, .015
parts = {}


def loft(name, rings, colors, caps=True):
    vertices, faces, palette = parts.setdefault(name, ([], [], []))
    start = len(vertices)
    n = len(rings[0])
    vertices.extend(p for ring in rings for p in ring)
    if caps:
        faces.append(tuple(start + j for j in reversed(range(n))))
        palette.append(colors[0])
    for k in range(1, len(rings)):
        for j in range(n):
            a, b = start + (k-1)*n+j, start+(k-1)*n+(j+1)%n
            faces.append((a,b,b+n,a+n))
            c = colors[k-1]
            palette.append(c[j%len(c)] if isinstance(c,tuple) else c)
    if caps:
        end = start+(len(rings)-1)*n
        faces.append(tuple(end+j for j in range(n)))
        palette.append(colors[-1])


def corners(w,d,cut,z):
    return [(-w+cut,-d,z),(w-cut,-d,z),(w,-d+cut,z),(w,d-cut,z),
            (w-cut,d,z),(-w+cut,d,z),(-w,d-cut,z),(-w,-d+cut,z)]


def block(name, color, center, size, angle=(0,0,0), bevel=.009):
    w,d,h = (v/2 for v in size)
    b = min(bevel,w*.25,d*.25,h*.25)
    r = Euler(tuple(map(radians,angle))).to_matrix()
    if min(size)<.045:
        rings = [[(-w,-d,z),(w,-d,z),(w,d,z),(-w,d,z)] for z in (-h,h)]
    elif min(size)<.12 and max(size)<.4:
        rings = [corners(w,d,b,z) for z in (-h,h)]
    else:
        rings = [corners(w-b,d-b,b,-h), corners(w,d,b,-h+b),
                 corners(w,d,b,h-b), corners(w-b,d-b,b,h)]
    loft(name, [[tuple(r@Vector(p)+Vector(center)) for p in row] for row in rings],
         [color]*4)


def round_ring(center, radius, elevation, n=10):
    x,y,z=center
    return [(x+radius*cos(2*pi*j/n),y+radius*sin(2*pi*j/n),z+elevation)
            for j in range(n)]


def cylinder(name, center, levels, colors, n=10, axis="z"):
    rings = [round_ring((0,0,0),r,z,n) for z,r in levels]
    if axis=="x":
        rings = [[(z,x,y) for x,y,z in ring] for ring in rings]
    loft(name, [[tuple(Vector(p)+Vector(center)) for p in row] for row in rings],colors)


def bar(name, color, a, b, width, depth):
    a,b=Vector(a),Vector(b)
    direction=b-a
    rotation=direction.to_track_quat("Z","Y").to_matrix()
    rings=[corners(width/2,depth/2,.006,z) for z in (-direction.length/2,direction.length/2)]
    loft(name, [[tuple(rotation @ Vector(p)+(a+b)*.5) for p in row] for row in rings],
         [color,color])


F,U,S,R,B,T,C = "Foundation","Timbers","Spool","Rope","Bucket","Team","Tier"
# The well is a genuinely recessed opening: a dark floor, inner stone walls
# and a segmented octagonal curb contained inside the square foundation.
block(F,INK,(0,0,.022),(.98,.98,.044),bevel=.014)
outer=corners(.485,.485,.08,0)
inner=corners(.253,.253,.085,0)
stone_colors=["77868d","87959b","9aa6a6","65777f"]
for i in range(8):
    j=(i+1)%8
    quad=[Vector(outer[i]),Vector(outer[j]),Vector(inner[j]),Vector(inner[i])]
    center=sum(quad,Vector())/4
    quad=[center+(p-center)*.974 for p in quad]
    lower=[(p.x,p.y,.04) for p in quad]
    mid=[(p.x,p.y,.114) for p in quad]
    upper=[(p.x*.995,p.y*.995,BASE) for p in quad]
    loft(F,[lower,mid,upper],[stone_colors[i%4],STEEL,"a1aaa8"])
for side in (-1,1):
    block(T,"b7c0c5",(side*.28,-.484,.076),(.19,.018,.062),bevel=.006)
    block(T,"b7c0c5",(side*.484,.28,.076),(.018,.19,.062),bevel=.006)
    # Shoes, robust posts, diagonal braces and forged pin heads.
    block(U,IRON,(side*.356,.015,.190),(.139,.175,.1))
    block(U,WOOD,(side*.356,.015,.643),(.126,.143,.926))
    block(U,OAK,(side*.356,-.061,.648),(.076,.012,.81),bevel=.004)
    bar(U,OAK,(side*.356,.389,BASE),(side*.356,.017,.794),.108,.116)
    block(U,IRON,(side*.356,.365,.182),(.132,.12,.08))
    block(U,IRON,(side*.356,.015,AXLE),(.153,.18,.18))
    block(U,BRASS,(side*.356,-.081,.752),(.04,.023,.04),angle=(0,45,0),bevel=.004)
    block(U,HEART,(side*.356,.015,1.083),(.156,.165,.075))
block(U,OAK,(0,.015,1.145),(.92,.204,.11),bevel=.018)
block(U,WOOD,(0,.015,1.091),(.86,.206,.024),bevel=.004)
for side in (-1,1):
    block(U,IRON,(side*.357,-.091,1.143),(.09,.025,.077))
    block(U,BRASS,(side*.357,-.108,1.143),(.028,.014,.028),angle=(0,45,0),bevel=.003)

# The horizontal axle is rigid, with a wound hemp drum and separately tinted collars.
cylinder(S,(0,AXLE_Y,AXLE),[(-.453,.046),(-.44,.063),(.44,.063),(.453,.046)],
         [IRON,WOOD,IRON,STEEL],10,"x")
for side in (-1,1):
    x=side*.178
    cylinder(C,(x,AXLE_Y,AXLE),[(-.014,.08),(-.009,.105),(.009,.105),(.014,.08)],
             ["828e95","b7c0c5","9ea8ad","b7c0c5"],10,"x")
    cylinder(S,(side*.443,AXLE_Y,AXLE),[(-.011,.053),(.011,.053)], [BRASS,GOLD],8,"x")
for i in range(-2,3):
    cylinder(S,(i*.046,AXLE_Y,AXLE),[(-.022,.080),(-.014,.087),(.014,.087),(.022,.080)],
             ["a97536","dcab62","b78543","e3bc76"],10,"x")
# Rope is modeled from its upper tangent down to the bucket's handle pivot.
rope_y=AXLE_Y-RADIUS
length=AXLE-HANDLE
cylinder(R,(0,rope_y,AXLE),[(-length,.014),(0,.014)],
         [("dcb879","b78e55","cba763","e9cb8b","b78e55","dcb879"),"dcb879"],6)

# Bucket opening has a thick metal hoop, tapered oak staves and broad faceted nuggets.
bucket=(0,rope_y,0)
cylinder(B,bucket,[(.225,.112),(.241,.137),(.36,.176)],
         [HEART,(OAK,WOOD,"985c39",OAK,WOOD,"985c39",OAK,WOOD),WOOD],8)
cylinder(B,bucket,[(.241,.143),(.264,.145),(.273,.143)], [IRON,STEEL,IRON],8)
# A ring top, open above the gold pile.
rings=[round_ring(bucket,r,z,10) for z,r in
       [(.355,.181),(.367,.193),(.391,.193),(.403,.180),(.397,.155),(.359,.155),(.355,.181)]]
loft(B,rings,[IRON,STEEL,IRON,STEEL,INK,INK],caps=False)
for x,y,z,r in [(-.066,-.025,.381,.066),(.068,-.014,.377,.069),
                (.023,.062,.395,.059),(-.015,.007,.416,.073)]:
    cylinder(B,(x,rope_y+y,z),[(-.03,r*.67),(0,r),(.035,r*.7),(.054,r*.21)],
             [AMBER,BRASS,GOLD,"ffedac"],6)
# A stout arched handle, with attachment hardware at the rim.
handle_points=[(-.177,.373),(-.14,.466),(-.077,.50),(0,HANDLE),
               (.077,.50),(.14,.466),(.177,.373)]
for (x1,z1),(x2,z2) in zip(handle_points,handle_points[1:]):
    bar(B,"687984",(x1,rope_y,z1),(x2,rope_y,z2),.024,.028)
for side in (-1,1):
    block(B,BRASS,(side*.179,rope_y,.376),(.028,.04,.05),bevel=.005)


def material(name):
    mat=bpy.data.materials.new(name)
    mat.use_nodes=True
    paint=mat.node_tree.nodes.new("ShaderNodeVertexColor")
    paint.layer_name="Paint"
    bsdf=mat.node_tree.nodes["Principled BSDF"]
    mat.node_tree.links.new(paint.outputs["Color"],bsdf.inputs["Base Color"])
    bsdf.inputs["Roughness"].default_value=.82
    return mat


def empty(name, position, parent=None):
    obj=bpy.data.objects.new(name,None)
    scene.collection.objects.link(obj)
    obj.parent=parent
    obj.location=position
    return obj


shaft=empty("Shaft",(0,0,0))
frame=empty("Frame",(0,0,BASE),shaft)
paint,team,tier=map(material,("Shaft paint","Team","Tier"))
origins={F:(0,0,0),T:(0,0,0),U:(0,0,BASE),S:(0,AXLE_Y,AXLE),
         C:(0,AXLE_Y,AXLE),R:(0,rope_y,AXLE),B:(0,rope_y,HANDLE)}
objects={}
for name,(vertices,faces,colors) in parts.items():
    origin=Vector(origins[name])
    mesh=bpy.data.meshes.new(name)
    mesh.from_pydata([tuple(Vector(p)-origin) for p in vertices],[],faces)
    mesh.update()
    obj=bpy.data.objects.new(name,mesh)
    scene.collection.objects.link(obj)
    objects[name]=obj
    obj.parent=shaft if name in (F,T) else frame
    obj.location=origin if name in (F,T) else origin-Vector((0,0,BASE))
    mesh.materials.append(team if name==T else tier if name==C else paint)
    attribute=mesh.color_attributes.new(name="Paint",type="BYTE_COLOR",domain="CORNER")
    for face,c in zip(mesh.polygons,colors):
        if isinstance(c,tuple):
            c=c[0]
        rgba=tuple(int(c[j:j+2],16)/255 for j in (0,2,4))+(1,)
        for i in face.loop_indices:
            attribute.data[i].color_srgb=rgba
    bpy.context.view_layer.objects.active=obj
    obj.select_set(True)
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.mesh.normals_make_consistent(inside=False)
    bpy.ops.object.mode_set(mode="OBJECT")
    obj.select_set(False)
objects[C].parent=objects[S]
objects[C].location=(0,0,0)
objects[R]["Rest length"]=length
objects[S]["Winding radius"]=RADIUS
frame["Travel"]=.22
frame["Cycle frames"]=72

bpy.context.preferences.filepaths.save_version=0
for area in bpy.context.screen.areas:
    if area.type=="VIEW_3D":
        space=area.spaces.active
        space.region_3d.view_distance=2.8
        space.region_3d.view_location=(0,0,.56)
        space.region_3d.view_rotation=Euler((radians(65),0,radians(28))).to_quaternion()
        space.shading.color_type="VERTEX"
        space.overlay.show_overlays=False
bpy.ops.wm.save_as_mainfile(filepath=str(root/"art/shaft/source.blend"))
bpy.ops.export_scene.gltf(filepath=str(root/"src/client/models/shaft.glb"),
    export_format="GLB",export_animations=False,export_vertex_color="MATERIAL",export_extras=True)

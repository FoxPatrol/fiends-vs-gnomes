"""Build the floating Mote in Blender 4.5 from the repository root."""
from math import cos, sin, pi, radians
from pathlib import Path
import bpy
import bmesh
from mathutils import Quaternion, Vector, Matrix

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.fps = 24
scene.frame_end = 30
root = Path.cwd()

paint = bpy.data.materials.new("Paint")
paint.use_nodes = True
paint.diffuse_color = (.15, .41, .72, 1)
nodes = paint.node_tree.nodes
vertex_color = nodes.new("ShaderNodeVertexColor")
vertex_color.layer_name = "Paint"
bsdf = nodes.get("Principled BSDF")
bsdf.inputs["Roughness"].default_value = .82
paint.node_tree.links.new(vertex_color.outputs["Color"], bsdf.inputs["Base Color"])


class Piece:
    def __init__(self):
        self.verts, self.faces, self.colors = [], [], []

    def face(self, face, color):
        self.faces.append(face)
        self.colors.append(color)

    def loft(self, rings, palette, count=8, axis="z"):
        """Closed faceted profile. Each ring is (height, radius X, radius Y)."""
        start = len(self.verts)
        for h, x, y in rings:
            for j in range(count):
                a = (j + .5) * 2 * pi / count
                u, v = sin(a)*x, -cos(a)*y
                self.verts.append((u, v, h) if axis == "z" else (u, -h, -v))
        self.face(tuple(range(start, start+count))[::-1], palette[0][0])
        for k in range(len(rings)-1):
            for j in range(count):
                a, b = start+k*count+j, start+k*count+(j+1)%count
                self.face((a, b, b+count, a+count), palette[k][j%len(palette[k])])
        end = start+(len(rings)-1)*count
        self.face(tuple(range(end, end+count)), palette[-1][0])

    def jewel(self, rings, palette, axis="z", count=8):
        """Point-ended gemstone with non-degenerate triangles."""
        start = len(self.verts)
        for h, x, y in rings[1:-1]:
            for j in range(count):
                a = (j+.5)*2*pi/count
                u,v = sin(a)*x, -cos(a)*y
                self.verts.append((u,v,h) if axis=="z" else (u,-h,-v))
        lower, upper = len(self.verts), len(self.verts)+1
        self.verts.extend([(0,0,rings[0][0]),(0,0,rings[-1][0])] if axis=="z" else
                          [(0,-rings[0][0],0),(0,-rings[-1][0],0)])
        for j in range(count):
            self.face((lower,start+(j+1)%count,start+j),palette[0][j%len(palette[0])])
        for k in range(len(rings)-3):
            for j in range(count):
                a,b=start+k*count+j,start+k*count+(j+1)%count
                self.face((a,b,b+count,a+count),palette[k+1][j%len(palette[k+1])])
        end=start+(len(rings)-3)*count
        for j in range(count):
            self.face((end+j,end+(j+1)%count,upper),palette[-1][j%len(palette[-1])])

    def object(self, name, parent, pivot=(0,0,0)):
        mesh = bpy.data.meshes.new(name)
        mesh.from_pydata(self.verts, [], self.faces)
        mesh.update()
        attr = mesh.color_attributes.new(name="Paint", type="BYTE_COLOR", domain="CORNER")
        for poly, value in zip(mesh.polygons, self.colors):
            color = tuple(int(value[i:i+2],16)/255 for i in (0,2,4))+(1,)
            for index in poly.loop_indices:
                attr.data[index].color_srgb = color
        bm = bmesh.new()
        bm.from_mesh(mesh)
        bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))
        bm.to_mesh(mesh)
        bm.free()
        mesh.materials.append(paint)
        obj = bpy.data.objects.new(name, mesh)
        scene.collection.objects.link(obj)
        obj.parent = parent
        obj.location = pivot
        obj.rotation_mode = "XYZ"
        return obj


def empty(name, parent=None, location=(0,0,0)):
    obj = bpy.data.objects.new(name, None)
    scene.collection.objects.link(obj)
    obj.parent = parent
    obj.location = location
    obj.empty_display_size = .08
    obj.rotation_mode = "XYZ"
    return obj


base = empty("Root")
floating = empty("Float", base, (0,0,.88))
core_piece = Piece()
# An asymmetrical paint palette gives the upper front a broad blue highlight plane.
lower = ["1d518d","21497f","1b3c70","244b83","204b84","285a9b","3675b5","3267a9"]
upper = ["48a2dc","337fc2","2a66ad","2459a0","2868ad","3b86cd","72c5ed","58b8e4"]
crown = ["9ed8f5","6db8e6","397bbd","3276b8","3978ba","58aae0","9ddcf3","91d8f6"]
core_piece.jewel([(-.60,0,0),(-.32,.16,.145),(-.04,.28,.245),(.12,.25,.23),
                  (.45,.085,.075),(.60,0,0)], [lower,lower,upper,upper,crown])
# Equatorial belt, bevels and recessed dark groove.
core_piece.loft([(-.092,.284,.255),(-.071,.299,.267),(.067,.299,.267),(.092,.276,.25)],
                [["a66a36"],["db9f46","bd8033","a46d31","b27831","bd8033","d98d39","e9ae51","f0ba62"],["fbd176"]])
core_piece.loft([(-.025,.300,.268),(.015,.300,.268)], [["8e5e37","754725"]])
# Forward lens in its own bevelled brass and dark socket, angled diamond window.
lens_start = len(core_piece.verts)
core_piece.loft([(.235,.108,.142),(.268,.134,.159),(.305,.116,.135)],
                [["80512d"],["f5c168","b77b35","e7a847"]], axis="y",count=4)
core_piece.loft([(.305,.100,.119),(.324,.103,.124)],
                [["214d6b"]],axis="y",count=4)
core_piece.jewel([(.322,0,0),(.347,.090,.112),(.403,0,0)],
                 [["a6f6f7","66d9eb","43a6d4","79e9ed"],
                  ["e2ffff","8cebf0","57b7da","b5f9fb"]],axis="y",count=4)
lens_mount = Vector((0,-.235,0))
lens_angle = Matrix.Rotation(radians(-27), 3, "X")
for i in range(lens_start, len(core_piece.verts)):
    core_piece.verts[i] = lens_mount + lens_angle @ (Vector(core_piece.verts[i])-lens_mount)
core = core_piece.object("Core", floating)

# Two pale, swept blades are separated from the body by a clear gap.
fins = []
for sign, name in [(1,"Fin.L"),(-1,"Fin.R")]:
    p = Piece()
    # Local inner tip and chamfered prism polyhedron.
    p.verts = [(0,0,0),(.118*sign,-.074,.042),(.162*sign,-.050,.27),
               (.035*sign,.056,.24),(.025*sign,.064,.125),(.075*sign,-.010,.147)]
    for face, color in [((0,1,5),"5a9fbf"),((1,2,5),"b4edf0"),((2,3,5),"e1ffff"),
                        ((3,4,5),"84cedc"),((4,0,5),"4686af"),((0,4,3,2,1),"62b5cd")]:
        p.face(face,color)
    fins.append(p.object(name,floating,(.31*sign,.035,.01)))

# All tracks in a state share a named NLA track. The exporter merges them into one clip.
def key(obj, frame, location, rotation):
    obj.location = location
    obj.rotation_euler = tuple(radians(angle) for angle in rotation)
    obj.keyframe_insert(data_path="location", frame=frame, group="Pose")
    obj.keyframe_insert(data_path="rotation_euler", frame=frame, group="Pose")

def clip(name, frames):
    # frame, bob, bank, fins opening angle, fins swept back, fin flutter
    for frame, bob, bank, opening, sweep, flutter in frames:
        key(floating,frame,(0,0,.88+bob),(bank,0,0))
        key(core,frame,(0,0,0),(0,0,0))
        for sign, fin in zip((1,-1),fins):
            key(fin,frame,(sign*.31,.035,.01),(flutter,sign*opening,sign*sweep))
    for obj in [floating,core,*fins]:
        action = obj.animation_data.action
        action.name = name + "." + obj.name
        action.use_fake_user = True
        track = obj.animation_data.nla_tracks.new()
        track.name = name
        track.strips.new(name, int(action.frame_range[0]), action)
        obj.animation_data.action = None
        track.mute = True

clip("Idle", [(0,0,0,0,0,0),(4,.1,0,3,-2,4),(8,.15,0,-3,1,-2),
              (15,0,0,0,0,0),(22,-.15,0,3,-1,3),(26,-.1,0,-3,2,-3),(30,0,0,0,0,0)])
clip("Glide", [(0,0,10,7,28,0),(6,.035,11,9,30,4),(12,0,10,7,28,0),
               (18,-.035,9,3,26,-4),(24,0,10,7,28,0)])
clip("Mine", [(0,0,0,0,0,0),(6,.035,0,13,-7,7),(9,-.03,13,11,-4,4),
               (12,-.09,24,12,2,-4),(14,-.045,15,8,7,-4),(16,.07,-8,3,12,0),
              (20,.025,-2,0,0,0),(24,0,0,0,0,0)])
# Enable NLA export while leaving Idle as the source viewport state.
for obj in [floating,core,*fins]:
    for track in obj.animation_data.nla_tracks:
        track.mute = False
    # Export can sample every track separately even with overlapping NLA strips.

scene.frame_set(0)
bpy.ops.object.select_all(action="DESELECT")
base.select_set(True)
bpy.context.view_layer.objects.active = base
for screen in bpy.data.screens:
    for area in screen.areas:
        if area.type == "VIEW_3D":
            area.spaces.active.shading.color_type = "VERTEX"
            r = area.spaces.active.region_3d
            r.view_location = (0,0,.85)
            r.view_distance = 2.7
            r.view_rotation = Quaternion((.83,.43,.16,.3)).normalized()
            r.view_perspective = "ORTHO"
bpy.ops.export_scene.gltf(filepath=str(root/"src/client/models/mote.glb"),
                           export_vertex_color="MATERIAL",export_animation_mode="NLA_TRACKS",
                           export_frame_range=False,export_force_sampling=True)
for obj in [floating,core,*fins]:
    for track in obj.animation_data.nla_tracks:
        track.mute = track.name != "Idle"
scene.frame_set(0)
bpy.context.preferences.filepaths.save_version = 0
bpy.ops.wm.save_as_mainfile(filepath=str(root/"art/mote/source.blend"))

"""Build the Barrier from the repository root in Blender 4.5."""
from math import cos, sin, pi
from pathlib import Path
import bpy
from mathutils import Euler

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.fps = 24
scene.frame_end = 144
root = Path.cwd()

mat = bpy.data.materials.new("Arcane crystal")
mat.diffuse_color = (.25, .48, .65, 1)
mat.use_nodes = True
nodes = mat.node_tree.nodes
surface = nodes["Principled BSDF"]
surface.inputs["Roughness"].default_value = .68
paint = nodes.new("ShaderNodeVertexColor")
paint.layer_name = "Paint"
mat.node_tree.links.new(paint.outputs["Color"], surface.inputs["Base Color"])


class Geometry:
    def __init__(self):
        self.vertices, self.faces, self.colors = [], [], []

    def face(self, ids, color):
        self.faces.append(ids)
        self.colors.append(color)

    def loft(self, rings, colors, tip=None):
        n = len(rings[0])
        base = len(self.vertices)
        self.vertices.extend(v for ring in rings for v in ring)
        self.face(list(reversed(range(base, base+n))), colors[0][0])
        for k in range(1, len(rings)):
            a = base + (k-1)*n
            for j in range(n):
                b = (j+1) % n
                self.face([a+j, a+b, a+n+b, a+n+j], colors[k-1][j])
        a = base + (len(rings)-1)*n
        if tip is None:
            self.face(list(range(a, a+n)), colors[-1][0])
        else:
            t = len(self.vertices)
            self.vertices.append(tip)
            for j in range(n):
                self.face([a+j, a+(j+1)%n, t], colors[-1][j])

    def object(self, name, origin=(0,0,0)):
        mesh = bpy.data.meshes.new(name)
        mesh.from_pydata([tuple(v[i]-origin[i] for i in range(3)) for v in self.vertices],
                         [], self.faces)
        mesh.update()
        mesh.materials.append(mat)
        attr = mesh.color_attributes.new(name="Paint", type="BYTE_COLOR", domain="CORNER")
        for p, color in zip(mesh.polygons, self.colors):
            rgb = tuple(int(color[i:i+2],16)/255 for i in (0,2,4))
            for li in p.loop_indices:
                attr.data[li].color_srgb = (*rgb,1)
        obj = bpy.data.objects.new(name, mesh)
        scene.collection.objects.link(obj)
        obj.location = origin
        return obj


def rectangle(z, width, cut):
    w = width/2
    return [(x,y,z) for x,y in [
        (-w+cut,-w), (w-cut,-w), (w,-w+cut), (w,w-cut),
        (w-cut,w), (-w+cut,w), (-w,w-cut), (-w,-w+cut)]]


seal_geo = Geometry()
seal_geo.loft([
    rectangle(0, 1.97, .035),
    rectangle(.035, 2, .035),
    rectangle(.10, 2, .035),
    rectangle(.145, 1.94, .055),
    rectangle(.17, 1.82, .08),
], [["292138"]*8, ["423055"]*8, ["694297","462b70"]*4,
    ["a680c2","7650a5"]*4, ["523075"]*8])
# Four inlaid diamond-shaped keystones on the perimeter, welded into the visual seal.
for x,y in [(0,-.87),(.87,0),(0,.87),(-.87,0)]:
    long_x = x == 0
    dx,dy = (.145,.035) if long_x else (.035,.145)
    seal_geo.loft([
        [(x,y-dy,.157),(x+dx,y,.157),(x,y+dy,.157),(x-dx,y,.157)],
        [(x,y-dy,.173),(x+dx,y,.173),(x,y+dy,.173),(x-dx,y,.173)],
    ], [["8665b6"]*4,["d6b4ff"]*4])
seal = seal_geo.object("Seal")

palettes = {
    "violet": [
        ["694f9d","423166","302d59","563380","7853a1","9267bf"],
        ["b28be9","7551b5","493576","6a419a","9870cd","d0a6ff"],
        ["a482d9","5e499a","40336d","8257bf","b78bea","e0b7ff"],
    ],
    "ice": [
        ["58afce","31788e","24486b","3e759d","69c7d7","75d6e5"],
        ["a9f7ff","6dccdc","3b799e","579fba","8ee3ee","c7fbff"],
        ["c4fbff","77d8ee","457da4","599db5","a7f2ff","e4ffff"],
    ],
    "plum": [
        ["66508e","403459","322d51","4d3874","79579a","8c66b4"],
        ["a47acb","7659a3","493568","654587","a071c3","bc97ec"],
        ["bc91e4","8761b5","503973","7950a0","af7cce","dbb7fc"],
    ],
}


def blade(geo, x, y, height, width, depth, lean_x, lean_y, turn, palette):
    # A broad shoulder and a slightly twisted pointed upper blade create broad
    # value planes. All geometry begins exactly at the seal's top.
    z = .17
    def ring(frac, size, offset, twist=0):
        points = []
        for j in range(6):
            a = (j+.5)*pi/3 + turn + twist
            points.append((x+lean_x*offset+cos(a)*width*size,
                           y+lean_y*offset+sin(a)*depth*size, z+height*frac))
        return points
    geo.loft([
        ring(0, .66, 0),
        ring(.28, 1, .17),
        ring(.58, .92, .48, .04),
        ring(.76, .64, .77, .05),
    ], [palette[0], palette[1], palette[1], palette[2]],
    tip=(x+lean_x, y+lean_y, z+height))


groups = {name: Geometry() for name in ("Center","Inner","Outer")}
# Front and rear rows interlock across the footprint, with paired heights.
for row in (-1, 1):
    for i in range(-2,3):
        group = ("Center","Inner","Outer")[abs(i)]
        palette = palettes[("violet","ice","plum")[abs(i)]]
        x = i*.365 + row*.045
        y = row*.375
        height = (2.33,1.91,1.49)[abs(i)]
        width = (.31,.30,.19)[abs(i)]
        depth = (.41,.41,.38)[abs(i)]
        # Outward tilts are confined inside the seal.
        blade(groups[group], x,y,height,width,depth, i*.035+row*.025,
              row*.075, row*.12+i*.07, palette)

for name, geo in groups.items():
    child = geo.object(name, (0,0,.17))
    child.parent = seal

for ob in scene.objects:
    ob.select_set(True)
bpy.context.view_layer.objects.active = seal
scene.unit_settings.system = "METRIC"
for screen in bpy.data.screens:
    for area in screen.areas:
        if area.type == "VIEW_3D":
            area.spaces.active.shading.color_type = "VERTEX"
            area.spaces.active.region_3d.view_distance = 5.2
            area.spaces.active.region_3d.view_location = (0,0,1.05)
            area.spaces.active.region_3d.view_rotation = Euler((.84,0,.72),"XYZ").to_quaternion()
bpy.ops.wm.save_as_mainfile(filepath=str(root/"art/barrier/source.blend"))
bpy.ops.export_scene.gltf(filepath=str(root/"src/client/models/barrier.glb"),
    export_format="GLB", export_vertex_color="MATERIAL", export_animations=False)
for obj in scene.objects:
    obj.data.calc_loop_triangles()
    print(obj.name,len(obj.data.loop_triangles),"triangles")

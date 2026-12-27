"""Build the Library with Blender 4.5 from the repository root."""

from collections import Counter
from math import cos, sin, pi, radians
from pathlib import Path
import bpy
from mathutils import Euler, Vector

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.fps = 24
scene.frame_start, scene.frame_end = 0, 24
bpy.context.preferences.filepaths.save_version = 0
root = Path.cwd()

ink, iron, steel = "203042", "263149", "65758a"
granite, stone, cold = "667880", "89969c", "a7b6ba"
deep, teal, mint = "134c4b", "116c67", "4bddab"
bronze, brass, gold = "976124", "e6a649", "ffdb76"



def material(name, color="ffffff", painted=False):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    shader = mat.node_tree.nodes["Principled BSDF"]
    shader.inputs["Roughness"].default_value = 0.84
    rgb = tuple(int(color[i:i+2], 16)/255 for i in (0, 2, 4))
    shader.inputs["Base Color"].default_value = (*rgb, 1)
    mat.diffuse_color = (*rgb, 1)
    if painted:
        attr = mat.node_tree.nodes.new("ShaderNodeVertexColor")
        attr.layer_name = "Paint"
        mat.node_tree.links.new(attr.outputs["Color"], shader.inputs["Base Color"])
    return mat


materials = [material("Forge paint", painted=True), material("Team", "b1b1b1")]


class Mesh:
    def __init__(self):
        self.vertices, self.faces, self.paint, self.slots = [], [], [], []

    def face(self, ids, color, slot=0):
        self.faces.append(ids)
        self.paint.append(color)
        self.slots.append(slot)

    def loft(self, center, rings, colors, n=8, yaw=pi/8, slot=0):
        """Horizontal polygon rings. Each ring specifies z, x/y radii and optional offset."""
        begin = len(self.vertices)
        for k, (z, rx, ry, *offset) in enumerate(rings):
            dx, dy = offset or (0, 0)
            for j in range(n):
                a = yaw + j*2*pi/n
                self.vertices.append((center[0]+dx+cos(a)*rx, center[1]+dy+sin(a)*ry, z))
            first = begin+k*n
            if k == 0:
                self.face(list(reversed(range(first, first+n))), colors[0], slot)
            else:
                color = colors[k-1]
                for j in range(n):
                    a, b = first+j, first+(j+1)%n
                    self.face([a-n, b-n, b, a], color, slot)
        self.face(list(range(first, first+n)), colors[-1], slot)

    def finish(self, name, origin=(0, 0, 0), parent=None):
        # Weld adjoining loft rings and omit both sides of any coincident interior cap.
        unique = {}
        vertices = []
        remap = []
        for vertex in self.vertices:
            key = tuple(round(v, 6) for v in vertex)
            if key not in unique:
                unique[key] = len(vertices)
                vertices.append(Vector(vertex)-Vector(origin))
            remap.append(unique[key])
        faces = [[remap[v] for v in face] for face in self.faces]
        face_keys = [tuple(sorted(face)) for face in faces]
        counts = Counter(face_keys)
        keep = [i for i, key in enumerate(face_keys) if counts[key] == 1]
        mesh = bpy.data.meshes.new(name)
        mesh.from_pydata(vertices, [], [faces[i] for i in keep])
        mesh.update()
        for mat in materials:
            mesh.materials.append(mat)
        attr = mesh.color_attributes.new(name="Paint", type="BYTE_COLOR", domain="CORNER")
        for poly, color, slot in zip(mesh.polygons, [self.paint[i] for i in keep], [self.slots[i] for i in keep]):
            poly.material_index = slot
            rgba = tuple(int(color[i:i+2], 16)/255 for i in (0, 2, 4))+(1,)
            for loop in poly.loop_indices:
                attr.data[loop].color_srgb = rgba
        obj = bpy.data.objects.new(name, mesh)
        scene.collection.objects.link(obj)
        obj.parent = parent
        obj.location = Vector(origin) - (parent.matrix_world.translation if parent else Vector())
        bpy.context.view_layer.update()
        return obj

def box(mesh, x, y, z0, z1, width, depth, color, slot=0):
    mesh.loft((x,y), [(z0,width/2**.5,depth/2**.5),(z1,width/2**.5,depth/2**.5)],
              [color], n=4, yaw=pi/4, slot=slot)


def panel(mesh, cx, cy, width, z0, z1, depth, orientation, color):
    # A five-sided lancet panel with a peaked head. Local outward is -Y.
    start = len(mesh.vertices)
    points = [(-width/2,z0),(width/2,z0),(width/2,z1-width*.35),(0,z1),(-width/2,z1-width*.35)]
    for d in (0,depth):
        for u,z in points:
            mesh.vertices.append((cx+cos(orientation)*u+sin(orientation)*d,
                                  cy+sin(orientation)*u-cos(orientation)*d,z))
    mesh.face([start+i for i in reversed(range(5))], color)
    mesh.face([start+5+i for i in range(5)], color)
    for i in range(5):
        j=(i+1)%5
        mesh.face([start+i,start+j,start+5+j,start+5+i],color)


def slab(mesh, profile, y0, y1, top_color, side_color, end_color):
    # Extrude a CCW x/z profile from front to back.
    start=len(mesh.vertices)
    for y in (y0,y1):
        for x,z in profile:
            mesh.vertices.append((x,y,z))
    n=len(profile)
    mesh.face([start+i for i in range(n)], end_color)
    mesh.face([start+n+i for i in reversed(range(n))], end_color)
    for i in range(n):
        j=(i+1)%n
        color=top_color if profile[i][0]>profile[j][0] else side_color
        mesh.face([start+i,start+i+n,start+j+n,start+j],color)


plum, purple, violet, lavender = "432854","654295","8755b5","b17bd7"
mortar, pale, white_stone = "8d9297","bdc1bb","d8dacf"
wood, warm_wood, oak = "583b31","805749","b36940"
ivory, paper, paper_edge = "fff4ce","fffbe1","d1b582"

base=Mesh()
base.loft((0,0), [(0,2.52,2.52),(.07,2.72,2.72),(.20,2.72,2.72),(.25,2.58,2.58)],
          [ink,iron,steel],n=4,yaw=pi/4)
box(base,0,0,.25,.32,3.54,3.54,warm_wood)
box(base,0,-1.47,.32,.40,1.26,.62,granite)
box(base,0,-1.35,.40,.48,1.17,.44,cold)
foundation=base.finish("Base")
upper=bpy.data.objects.new("Upper",None)
scene.collection.objects.link(upper)
upper.parent=foundation
upper.location=(0,0,.32)
bpy.context.view_layer.update()

body=Mesh()
# A pale masonry reading room under a hipped violet roof.
box(body,0,0,.32,1.94,2.88,2.76,pale)
box(body,0,0,.48,.56,2.96,2.84,mortar)
box(body,0,0,1.76,1.85,3.03,2.89,white_stone)
for x in (-1.38,1.38):
    for y in (-1.30,1.30):
        box(body,x,y,.36,1.83,.20,.20,granite)
for y in (-.79,0,.79):
    for sign in (-1,1):
        angle=sign*pi/2
        panel(body,sign*1.436,y,.54,.77,1.58,.045,angle,wood)
        panel(body,sign*1.481,y,.40,.87,1.46,.025,angle,"d6ad66")
        # Broad lower sill under each recessed window.
        box(body,sign*1.50,y,.77,.84,.13,.61,granite)
for x in (-.70,.70):
    panel(body,x,1.382,.62,.80,1.59,.07,pi,wood)
    panel(body,x,1.452,.46,.91,1.48,.018,pi,"d6ad66")
panel(body,0,-1.381,1.12,.46,1.74,.07,0,granite)
panel(body,0,-1.45,.96,.46,1.62,.06,0,ink)
panel(body,0,-1.51,.83,.47,1.52,.035,0,warm_wood)
box(body,0,-1.557,.48,1.38,.05,.05,wood)
box(body,-.14,-1.58,.94,1.02,.08,.04,brass)
box(body,.14,-1.58,.94,1.02,.08,.04,brass)
# Overhanging stepped eaves and broad faceted hips.
body.loft((0,0),[(1.84,2.48,2.40),(1.92,2.54,2.46),(2.02,2.54,2.46),
                 (2.12,2.35,2.28),(2.42,1.80,1.65),(2.68,.78,.85),(2.72,.72,.80)],
          [plum,purple,violet,purple,violet,lavender],n=4,yaw=pi/4)
# Two cylindrical front turrets. Collar is the sole owner-tinted band.
for x in (-1.26,1.26):
    c=(x,-1.10)
    body.loft(c,[(.32,.42,.42),(.40,.47,.47),(.53,.47,.47),(.60,.38,.38)],
              [granite,mortar,white_stone])
    body.loft(c,[(.60,.38,.38),(1.38,.35,.35),(1.43,.42,.42)],
              [pale,white_stone])
    body.loft(c,[(1.43,.42,.42),(1.50,.44,.44)], [bronze])
    body.loft(c,[(1.50,.44,.44),(1.65,.44,.44)],["ffffff"],slot=1)
    body.loft(c,[(1.65,.44,.44),(1.72,.44,.44),(1.79,.36,.36),(2.47,.34,.34)],
              [brass,mortar,pale])
    body.loft(c,[(2.47,.34,.34),(2.52,.48,.48),(2.62,.49,.49),(2.67,.43,.43),
                 (3.15,.16,.16),(3.36,.025,.025)],
              [plum,violet,purple,violet,purple])
    # Small stone band at low level draws the eye around the turret.
    body.loft(c,[(.92,.375,.375),(.97,.375,.375)], [mortar])
# Book lectern and cover support, kept clear from the spires.
body.loft((0,.03),[(2.70,.47,.53),(2.77,.57,.60),(2.87,.55,.58),(2.91,.43,.48)],
          [bronze,brass,gold])
# Each half has a slight bowed fore edge; all page tops are neutral.
for side in (-1,1):
    def shaped(coords):
        result=[(side*x,z) for x,z in coords]
        return result if side==1 else result[::-1]
    slab(body,shaped([(.015,2.87),(.98,3.12),(.98,3.20),(.56,3.09),(.015,2.96)]),
         -.68,.75,purple,plum,plum)
    slab(body,shaped([(.038,2.955),(.925,3.18),(.925,3.32),(.58,3.27),(.28,3.17),(.038,3.065)]),
         -.64,.71,paper,paper_edge,ivory)
    # Thin stacked page edge with a modest contrasting ruled edge on the fore-edge.
    slab(body,shaped([(.048,2.982),(.925,3.199),(.925,3.218),(.048,3.002)]),
         -.643,-.637,paper_edge,paper_edge,paper_edge)
    for y in (-.65,.72):
        slab(body,shaped([(.74,3.13),(.99,3.19),(.99,3.24),(.74,3.18)]),
             y-.042,y+.042,gold,bronze,brass)
# V-shaped valley stays dark, jewel sits on the back of the spine.
body.loft((0,.50),[(3.04,.12,.12),(3.18,.16,.16),(3.24,.13,.13)], [bronze,gold],n=6)
body.loft((0,.50),[(3.23,.055,.055),(3.43,.17,.17),(3.51,.17,.17),
                    (3.70,.009,.009)], [purple,"b66fe2","9154bf"],n=6,yaw=pi/6)
# Use bright hand-painted facet as an unlock emblem.
for face in range(len(body.paint)-8,len(body.paint)-1):
    body.paint[face]=["6f409f","c794ee","e6c6ff","9b59cc","783dab","ac6fdb","9f60d2"][face-(len(body.paint)-8)]
body.finish("Library",(0,0,.32),upper)

for screen in bpy.data.screens:
    for area in screen.areas:
        if area.type=="VIEW_3D":
            space=area.spaces.active
            space.region_3d.view_distance=8.6
            space.region_3d.view_location=(0,0,1.8)
            space.region_3d.view_rotation=Euler((radians(62),0,radians(28))).to_quaternion()
            space.shading.color_type="VERTEX"
            space.overlay.show_overlays=False

bpy.ops.wm.save_as_mainfile(filepath=str(root/"art/library/source.blend"))
bpy.ops.export_scene.gltf(filepath=str(root/"src/client/models/library.glb"),
    export_format="GLB",export_vertex_color="MATERIAL",export_animations=False)



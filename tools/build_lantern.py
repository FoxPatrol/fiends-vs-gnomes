"""Build the Lantern with Blender 4.5 from the repository root."""

from collections import Counter
from math import cos, sin, pi, radians
from pathlib import Path
import bpy
from mathutils import Euler, Vector

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.fps = 24
scene.frame_start, scene.frame_end = 0, 302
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


def empty(name, origin, parent=None):
    obj = bpy.data.objects.new(name, None)
    scene.collection.objects.link(obj)
    obj.parent = parent
    obj.location = Vector(origin)-(parent.matrix_world.translation if parent else Vector())
    obj.empty_display_size = 0.16
    bpy.context.view_layer.update()
    return obj



base = Mesh()
base.loft((0,0), [(0,1.22,1.22),(.06,1.365,1.365),(.17,1.365,1.365),(.225,1.28,1.28)],
          [ink, iron, steel], n=4, yaw=pi/4)
base.loft((0,0), [(.226,1.255,1.255),(.26,1.255,1.255),(.31,1.17,1.17)],
          [deep,teal], n=4, yaw=pi/4)
foundation = base.finish("Base")
upper = empty("Upper",(0,0,.31), foundation)

body = Mesh()
body.loft((0,0), [(.31,.77,.77),(.37,.84,.84),(.44,.84,.84),(.48,.79,.79)],
          [granite,stone,cold])
# Lower collar carries the only owner-tinted surface.
body.loft((0,0), [(.48,.81,.81),(.53,.87,.87),(.58,.87,.87)],
          [bronze,brass])
body.loft((0,0), [(.58,.86,.86),(.72,.86,.86)],
          ["ffffff"], slot=1)
body.loft((0,0), [(.72,.87,.87),(.77,.87,.87),(.82,.77,.77)],
          [brass,gold])
# Broad taper with a restrained mitred edge and a single front insignia.
body.loft((0,0), [(.81,.75,.75),(1.72,.53,.53),(1.80,.57,.57)],
          [stone,cold])


# The badge is seated against the taper. Its outer rim follows the sloped stone.
def badge():
    first = len(body.vertices)
    for width, height, proud in [(.20,.32,-.008),(.15,.24,.055)]:
        for x,z in [(0,1.27-height),(width,1.27),(0,1.27+height),(-width,1.27)]:
            surface = (.75-(.75-.53)*(z-.81)/(1.72-.81))*cos(pi/8)
            body.vertices.append((x,-surface-proud,z))
    body.vertices.append((0,-.755,1.27))
    for j in range(4):
        k=(j+1)%4
        body.face([first+j,first+k,first+4+k,first+4+j],[bronze,brass,gold,brass][j])
        body.face([first+4+j,first+4+k,first+8],["ae7932","ffe293","ffdb76","dba14d"][j])
    body.face([first+3,first+2,first+1,first], bronze)


badge()# Broad octagonal gallery steps flare above the slender pedestal.
body.loft((0,0), [(1.80,.57,.57),(1.89,.71,.71),(1.95,.80,.80)],
          [bronze,brass])
body.loft((0,0), [(1.95,.80,.80),(2.04,.96,.96),(2.13,.96,.96),(2.19,.89,.89)],
          [deep,teal,"2e847b"])
body.loft((0,0), [(2.19,.89,.89),(2.25,.84,.84),(2.28,.78,.78)],
          [bronze,brass])
body.loft((0,0), [(2.28,.60,.60),(2.32,.56,.56)],
          [ink])
# Four vertical uprights support the roof while allowing free rotation of the lens.
# Upright centre radius .65, outer radius .092, lens maximum radial extent .44.
for j in range(4):
    a=pi/4+j*pi/2
    x,y=.65*cos(a),.65*sin(a)
    body.loft((x,y), [(2.26,.092,.092),(2.33,.092,.092),(2.39,.075,.075)],
              [bronze,brass], n=6, yaw=a)
    body.loft((x,y), [(2.39,.075,.075),(3.36,.075,.075)],
              [iron], n=6, yaw=a)
    body.loft((x,y), [(3.30,.079,.079),(3.35,.092,.092),(3.41,.092,.092)],
              [bronze,brass], n=6, yaw=a)
# A narrow uninterrupted octagonal canopy leaves amber facets readable above.
body.loft((0,0), [(3.37,.68,.68),(3.43,.74,.74),(3.49,.74,.74),(3.53,.70,.70)],
          [ink,deep,"2e847b"])
body.loft((0,0), [(3.53,.70,.70),(3.91,.115,.115),(3.97,.075,.075)],
          [teal,"2e847b"])
body.loft((0,0), [(3.97,.075,.075),(4.00,.035,.035)],
          [brass])
body.finish("Watchlight", (.0,.0,.31), upper)

lens = Mesh()
lens.loft((0,0), [(2.37,.09,.09),(2.55,.40,.40),(2.70,.44,.44),
                  (2.94,.44,.44),(3.14,.30,.30),(3.28,.075,.075)],
          ["ad732b","f3bf52","ffdb76","ffe292","dca348"])
# The broad girdle is painted by facet, maintaining visible procedural rotation.
for i, color in enumerate(lens.paint):
    if i > 0 and i < len(lens.paint)-1:
        facet=(i-1)%8
        scale= [1,.88,1,.97,.79,1,.91,.85][facet]
        lens.paint[i]="".join(f"{round(int(color[k:k+2],16)*scale):02x}" for k in (0,2,4))
lens.finish("Lens",(0,0,2.855),upper)

for screen in bpy.data.screens:
    for area in screen.areas:
        if area.type == "VIEW_3D":
            space=area.spaces.active
            space.region_3d.view_distance=6.9
            space.region_3d.view_location=(0,0,2)
            space.region_3d.view_rotation=Euler((radians(70),0,radians(28))).to_quaternion()
            space.shading.color_type="VERTEX"
            space.overlay.show_overlays=False

bpy.ops.wm.save_as_mainfile(filepath=str(root/"art/lantern/source.blend"))
bpy.ops.export_scene.gltf(filepath=str(root/"src/client/models/lantern.glb"),
    export_format="GLB", export_vertex_color="MATERIAL", export_animations=False)
"""Build the Tower with Blender 4.5 from the repository root."""

from math import cos, sin, pi, radians
from pathlib import Path
import bpy
from mathutils import Euler, Vector

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.fps = 24
scene.frame_start, scene.frame_end = 0, 10
root = Path.cwd()

ink, iron, steel = "203042", "263149", "65758a"
granite, stone, cold = "667880", "89969c", "a7b6ba"
deep, teal, mint = "134c4b", "116c67", "4bddab"
bronze, brass, gold = "976124", "e6a649", "ffdb76"
ice = ["4bb1d3", "7be8f9", "b6f7ff", "66c9e6", "44a0c6", "73deef"]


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


materials = [material("Forge paint", painted=True), material("Team", "b1b1b1"),
             material("Tier", "b1b1b1")]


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

    def ring(self, z0, z1, inner, outer, low, top):
        """An open-ended rim with a continuous cavity, never a hidden cap."""
        begin = len(self.vertices)
        for z, r in [(z0, inner), (z0, outer), (z1, outer), (z1, inner)]:
            for j in range(8):
                a = pi/8+j*pi/4
                self.vertices.append((cos(a)*r, sin(a)*r, z))
        for k, color in enumerate([low, low, top, ink]):
            for j in range(8):
                a, b = begin+k*8+j, begin+k*8+(j+1)%8
                c, d = begin+((k+1)%4)*8+(j+1)%8, begin+((k+1)%4)*8+j
                self.face([a, b, c, d], color)

    def finish(self, name, origin=(0, 0, 0), parent=None):
        mesh = bpy.data.meshes.new(name)
        mesh.from_pydata([Vector(p)-Vector(origin) for p in self.vertices], [], self.faces)
        mesh.update()
        for mat in materials:
            mesh.materials.append(mat)
        attr = mesh.color_attributes.new(name="Paint", type="BYTE_COLOR", domain="CORNER")
        for poly, color, slot in zip(mesh.polygons, self.paint, self.slots):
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
base.loft((0, 0), [(0, 1.235, 1.235), (.07, 1.365, 1.365),
                   (.17, 1.365, 1.365), (.225, 1.28, 1.28)],
          [ink, iron, steel], n=4, yaw=pi/4)
base.loft((0, 0), [(.225, 1.255, 1.255), (.265, 1.255, 1.255),
                   (.30, 1.17, 1.17)], [deep, teal], n=4, yaw=pi/4)
base_node = base.finish("Base")
upper = empty("Upper", (0, 0, .30), base_node)

body = Mesh()
body.loft((0, 0), [(.30, .88, .88), (.40, .88, .88),
                   (.49, .76, .76)], [granite, cold])
body.loft((0, 0), [(.40, .94, .94), (.45, .97, .97),
                   (.52, .97, .97), (.57, .85, .85)], [bronze, brass, gold])
# A recessed service core and four courses of fitted wedge-shaped stone blocks.
body.loft((0, 0), [(.54, .70, .70),(1.83, .46, .46)], [ink])
for row in range(4):
    z0 = .57+row*.315
    z1 = z0+.303
    for j in range(8):
        a = pi/8+j*pi/4+(pi/8 if row%2 else 0)
        # Wedge sections stay tangent to the circular foundation.
        ids = []
        for z, inset in [(z0, .025), (z0+.025, 0), (z1-.025, 0), (z1, .025)]:
            radius = .87-.25*(z-.57)/1.26-inset
            half = pi/8-.012
            ids.append(len(body.vertices))
            for r, b in [(radius-.07, a-half),(radius, a-half),(radius, a+half),(radius-.07,a+half)]:
                body.vertices.append((r*cos(b), r*sin(b), z))
        body.face(list(reversed(range(ids[0], ids[0]+4))), granite)
        for k in range(3):
            for m in range(4):
                f, g = ids[k]+m, ids[k]+(m+1)%4
                color = cold if k == 2 and m == 1 else stone if m == 1 else granite
                body.face([f, g, g+4, f+4], color)
        body.face(list(range(ids[-1], ids[-1]+4)), cold)

# Crown has a recessed dark floor and raised stepped octagonal rim.
body.loft((0, 0), [(1.82, .64, .64), (1.90, .77, .77),
                   (1.99, .86, .86)], [bronze, brass])
body.loft((0, 0), [(1.99, .86, .86), (2.12, 1.035, 1.035),
                   (2.22, 1.035, 1.035), (2.30, .98, .98)],
          [deep, teal, mint])
body.loft((0, 0), [(2.10, 1.055, 1.055), (2.23, 1.055, 1.055)],
          ["ffffff"], slot=1)
body.loft((0, 0), [(2.30, .98, .98), (2.38, .90, .90),
                   (2.43, .87, .87)], [brass, gold])
body.ring(2.43, 2.51, .56, .87, bronze, brass)
body.loft((0, 0), [(2.431, .55, .55), (2.455, .47, .47)], [ink])
for j in range(4):
    a = pi/4+j*pi/2
    x, y = .79*cos(a), .79*sin(a)
    body.loft((x, y), [(2.48, .153, .153), (2.57, .153, .153),
                       (2.70, .12, .12), (2.98, .026, .026, -.06*cos(a), -.06*sin(a))],
              [iron, steel, iron], n=6, yaw=a)
    body.loft((x, y), [(2.56, .157, .157), (2.625, .147, .147)],
              ["ffffff"], n=6, yaw=a, slot=2)

# Front-set crystal echoes the large floating point, in a dark brass ferrule.
body.loft((0, -.68), [(.77, .04, .035), (.98, .22, .09),
                       (1.24, .20, .09), (1.49, .025, .02)], [bronze, brass, gold], n=4, yaw=pi/4)
body.loft((0, -.76), [(.82, .018, .02), (1.08, .195, .10),
                       (1.39, .012, .015)], [ice[0], ice[2]], n=4, yaw=0)
body.finish("Masonry", parent=upper)

socket = empty("SpinSocket", (0, 0, 3.11), upper)
gem = Mesh()
# Genuine pointed silhouette, with a bright uneven girdle and contrasting facets.
for z, r, angle in [(2.72, 0.0, 0), (3.02, .44, 0), (3.17, .44, pi/18), (3.70, 0, 0)]:
    if r == 0:
        gem.vertices.append((0,0,z))
    else:
        gem.vertices.extend((r*cos(angle+j*pi/3), r*sin(angle+j*pi/3), z) for j in range(6))
for j in range(6):
    next_j = (j+1)%6
    gem.face([0, 1+next_j, 1+j], ice[(j+4)%6])
    gem.face([1+j, 1+next_j, 7+next_j], ice[(j+1)%6])
    gem.face([1+j, 7+next_j, 7+j], ice[j])
    gem.face([7+j, 7+next_j, 13], ice[(j+2)%6])
crystal = gem.finish("Crystal", (0, 0, 3.11), socket)
empty("ShotOrigin", (0, 0, 3.11), crystal)
for frame, height in [(0, 0), (2, .08), (4, -.05), (7, .015), (10, 0)]:
    crystal.location.z = height
    crystal.keyframe_insert(data_path="location", index=2, frame=frame)
action = crystal.animation_data.action
action.name = "Fire"
action.use_fake_user = True
scene.frame_set(0)
for screen in bpy.data.screens:
    for area in screen.areas:
        if area.type == "VIEW_3D":
            space = area.spaces.active
            space.region_3d.view_distance = 6.7
            space.region_3d.view_location = (0, 0, 1.85)
            space.region_3d.view_rotation = Euler((radians(70), 0, radians(23))).to_quaternion()
            space.shading.color_type = "VERTEX"
            space.overlay.show_overlays = False
bpy.ops.wm.save_as_mainfile(filepath=str(root/"art/tower/source.blend"))
bpy.ops.export_scene.gltf(filepath=str(root/"src/client/models/tower.glb"), export_format="GLB",
    export_animation_mode="ACTIONS", export_frame_range=False, export_force_sampling=True,
    export_vertex_color="MATERIAL")

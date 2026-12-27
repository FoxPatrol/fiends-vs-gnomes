"""Build the Hearth static structure in Blender 4.5 from the repository root."""
from pathlib import Path
import bpy
from mathutils import Vector

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.fps = 24
ROOT = Path.cwd()

def rgba(hex):
    return tuple(int(hex[i:i + 2], 16) / 255 for i in (0, 2, 4)) + (1.0,)

def material(name):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    nodes = mat.node_tree.nodes
    bsdf = nodes.get("Principled BSDF")
    bsdf.inputs["Roughness"].default_value = 0.88
    vertex = nodes.new("ShaderNodeVertexColor")
    vertex.layer_name = "Paint"
    mat.node_tree.links.new(vertex.outputs["Color"], bsdf.inputs["Base Color"])
    return mat

materials = [material(name) for name in ("Painted Hearth", "Team", "Tier")]

class Mesh:
    def __init__(self):
        self.vertices, self.faces, self.paint, self.slots = [], [], [], []

    def face(self, indices, color, slot=0):
        self.faces.append(indices)
        self.paint.append(color)
        self.slots.append(slot)

    def ring(self, x, y, z, w, d, cut):
        coords = [(-w + cut, -d), (w - cut, -d), (w, -d + cut), (w, d - cut),
                  (w - cut, d), (-w + cut, d), (-w, d - cut), (-w, -d + cut)]
        ids = list(range(len(self.vertices), len(self.vertices) + 8))
        self.vertices.extend([(a + x, b + y, z) for a, b in coords])
        return ids

    def loft(self, x, y, rings, sides, cap=None, slot=0):
        first = self.ring(x, y, *rings[0])
        self.face(first[::-1], sides[0] if isinstance(sides[0], str) else sides[0][0], slot[0] if isinstance(slot, list) else slot)
        for index, (dims, paint) in enumerate(zip(rings[1:], sides)):
            second = self.ring(x, y, *dims)
            for i in range(8):
                j = (i + 1) % 8
                self.face([first[i], first[j], second[j], second[i]],
                          paint if isinstance(paint, str) else paint[i], slot[index] if isinstance(slot, list) else slot)
            first = second
        self.face(first, cap or (sides[-1] if isinstance(sides[-1], str) else sides[-1][0]), slot[-1] if isinstance(slot, list) else slot)

    def box(self, x, y, z, w, d, h, color, edge=0.025, cap=None, slot=0):
        cut = min(edge, w * 0.3, d * 0.3)
        if edge < .035:
            start = len(self.vertices)
            self.vertices.extend([(x + a, y + b, z + c) for c in (0, h)
                                  for a, b in ((-w, -d), (w, -d), (w, d), (-w, d))])
            self.face([start + i for i in (3, 2, 1, 0)], color, slot)
            for i in range(4):
                j = (i + 1) % 4
                self.face([start + k for k in (i, j, j + 4, i + 4)], color, slot)
            self.face([start + i for i in (4, 5, 6, 7)], cap or color, slot)
        else:
            self.loft(x, y, [(z, w, d, cut), (z + h, w, d, cut)], [color], cap, slot)

    def panel(self, corners, y, thick, color):
        start = len(self.vertices)
        self.vertices.extend([(x, y + off, z) for off in (0, thick) for x, z in corners])
        n = len(corners)
        self.face(list(range(start, start + n)), color)
        self.face(list(range(start + n, start + 2 * n))[::-1], color)
        for i in range(n):
            j = (i + 1) % n
            self.face([start + j, start + i, start + i + n, start + j + n], color)

    def build(self, name, pivot):
        mesh = bpy.data.meshes.new(name)
        mesh.from_pydata([(x, y, z - pivot) for x, y, z in self.vertices], [], self.faces)
        mesh.update()
        for mat in materials:
            mesh.materials.append(mat)
        attr = mesh.color_attributes.new(name="Paint", type="BYTE_COLOR", domain="CORNER")
        for p, color, slot in zip(mesh.polygons, self.paint, self.slots):
            p.material_index = slot
            for i in p.loop_indices:
                attr.data[i].color_srgb = rgba(color)
        obj = bpy.data.objects.new(name, mesh)
        bpy.context.collection.objects.link(obj)
        obj.location.z = pivot
        return obj

stone, mortar, light_stone = "87949a", "394650", "acb5ae"
ink, oak, timber, edge = "253340", "733e2d", "a55e37", "c17c48"
plaster, golden, brass = "dfc99e", "ffdb76", "c88b34"
dark_amber = "643a24"
foundation = Mesh()
foundation.loft(0, 0, [(0, 1.83, 1.73, .14), (.07, 1.89, 1.79, .13),
                       (.24, 1.89, 1.79, .13), (.31, 1.80, 1.70, .12)],
                [ink, "48545b", stone], light_stone)
foundation.loft(0, 0, [(.31, 1.73, 1.62, .12), (.42, 1.73, 1.62, .12),
                       (.48, 1.67, 1.56, .10)], [stone, light_stone], "b9c0b5")
# Ownership sill, visible above the masonry on all sides.
foundation.box(0, 0, .39, 1.755, 1.645, .09, "b6bec2", slot=1)
foundation.loft(0, -1.60, [(.10, .78, .36, .08), (.21, .78, .36, .08),
                           (.26, .71, .31, .06)], [mortar, stone], light_stone)
foundation.box(0, -1.54, .26, .62, .28, .10, stone, .05, light_stone)
# Sparse stone blocks break the long sill into masonry courses.
for x in (-1.24, .98):
    foundation.box(x, -1.793, .10, .30, .022, .11, "65777e", .012, "8c9ca2")
for y in (-.68, .80):
    foundation.box(1.892, y, .10, .022, .35, .11, "718087", .012)

upper = Mesh()
# Timber house with an inset door and visible jambs.
upper.box(0, .20, .48, 1.52, 1.22, 1.22, plaster, .07, "c4ae85")
for sign in (-1, 1):
    upper.box(sign * 1.10, -1.29, .48, .43, .29, 1.22, plaster, .05)
    for y in (-1.32, 1.31):
        upper.loft(sign * 1.49, y, [(.48, .135, .135, .04), (.58, .14, .14, .03),
                                   (1.69, .125, .125, .03)], [oak, timber], edge)
    # Timber sill and head beam on both sides.
    upper.box(sign * 1.53, 0, .53, .07, 1.38, .13, oak)
    upper.box(sign * 1.53, 0, 1.49, .08, 1.38, .15, timber, cap=edge)
    for py in (-.86, 0, .86):
        upper.box(sign * 1.54, py, .80, .07, .27, .61, oak, .035)
        upper.box(sign * 1.62, py, .89, .027, .19, .43, dark_amber, .015)
        upper.box(sign * 1.65, py, .93, .020, .145, .33, golden, .012)
        upper.box(sign * 1.68, py, 1.075, .012, .16, .045, brass, .007)
    # Front wall panel and door jamb.
    upper.box(sign * .65, -1.39, .52, .12, .17, 1.04, timber, .035, edge)
    upper.box(sign * 1.12, -1.60, .98, .21, .045, .43, "a94c29", .02)
    upper.box(sign * 1.12, -1.651, 1.04, .135, .021, .31, "df9a4c", .012)
upper.box(0, -1.18, .49, .55, .10, 1.06, "4c2b24", .02)
for x in (-.34, 0, .34):
    upper.box(x, -1.30, .51, .155, .04, 1.01, "784530", .02)
upper.box(0, -1.40, 1.46, .71, .13, .14, brass, .035, golden)
# A golden diamond frame surrounds the door's amber center.
outer = [(0, 1.24), (-.33, 1.00), (0, .76), (.33, 1.00)]
inner = [(0, 1.17), (-.22, 1.00), (0, .83), (.22, 1.00)]
for i in range(4):
    j = (i + 1) % 4
    upper.panel([outer[i], outer[j], inner[j], inner[i]], -1.37, .04,
                [golden, "e5af49", brass, "f3bb52"][i])
upper.panel(inner, -1.35, .03, "5b3224")
upper.box(0, -1.41, .96, .07, .025, .09, golden, .018)
upper.box(0, 1.46, .52, 1.38, .07, .14, oak, .01, edge)
upper.box(0, 1.44, 1.48, 1.38, .09, .16, timber)
# Three hipped, stepped roof courses. Bright and dark fascia bands give a clear top silhouette.
burnt = ["c3562c", "a74626", "b64b24", "964120", "a94a28", "bb5029", "d76a36", "ed8c46"]
for bottom, width, depth, cut, top, tw, td in (
    (1.63, 1.93, 1.78, .13, 2.12, 1.15, 1.05),
    (2.05, 1.31, 1.21, .11, 2.52, .70, .65),
    (2.46, .84, .78, .08, 2.87, .33, .30),
):
    upper.loft(0, 0, [(bottom, width - .06, depth - .06, cut),
                      (bottom + .08, width, depth, cut),
                      (bottom + .15, width - .07, depth - .07, cut),
                      (top, tw, td, .065)],
                ["733323", "c8ba9e", burnt], "d57537", [0, 2, 0])
# Pedestal and oversize gold peak.
upper.loft(0, 0, [(2.87, .34, .31, .075), (2.94, .42, .38, .09),
                  (3.02, .38, .34, .10)], [brass, "efb44b"], golden)
upper.loft(0, 0, [(3.02, .16, .16, .04), (3.15, .41, .38, .12),
                  (3.50, .045, .045, .012)],
           [["b97b31", brass, "ad712e", brass, "b57a32", brass, "e6a543", golden],
            ["ffe49a", golden, "e2ad45", brass, "d59b3c", "f5ca62", "fff0b0", golden]], "fff1b7")
# Offset chimney, broad cap and a real recessed dark mouth.
upper.loft(1.12, .72, [(1.97, .25, .25, .06), (2.99, .27, .25, .045),
                       (3.07, .34, .32, .065)], ["71828b", stone], light_stone)
upper.box(1.12, .72, 2.83, .278, .263, .075, mortar, .04)
upper.box(1.12, .72, 3.065, .32, .30, .025, ink, .04)
for side in (-1, 1):
    upper.box(1.12 + side * .255, .72, 3.09, .085, .33, .14, ink, .025, "596773")
    upper.box(1.12, .72 + side * .245, 3.09, .17, .085, .14, ink, .025, "596773")

base_obj = foundation.build("Foundation", 0)
body_obj = upper.build("Upper", .48)
bpy.context.view_layer.objects.active = body_obj
for obj in (base_obj, body_obj):
    obj.select_set(True)
for screen in bpy.data.screens:
    for area in screen.areas:
        if area.type == "VIEW_3D":
            space = area.spaces.active
            space.region_3d.view_distance = 7.5
            space.region_3d.view_location = Vector((0, 0, 1.62))
            view = Vector((6, -8, 6)).to_track_quat("Z", "Y")
            space.region_3d.view_rotation = view
            space.region_3d.view_perspective = "ORTHO"
            space.shading.color_type = "VERTEX"
scene.world = bpy.data.worlds.new("Hearth World")
scene.world.color = (.3, .3, .3)
bpy.context.preferences.filepaths.save_version = 0
bpy.ops.wm.save_as_mainfile(filepath=str(ROOT / "art/hearth/source.blend"))
bpy.ops.export_scene.gltf(filepath=str(ROOT / "src/client/models/hearth.glb"),
                         export_format="GLB", export_vertex_color="MATERIAL", export_animations=False)
for obj in (base_obj, body_obj):
    obj.data.calc_loop_triangles()
    print(obj.name, len(obj.data.loop_triangles))

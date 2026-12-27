"""Build the Wall asset. Run from the repository root in Blender 4.5."""
from pathlib import Path
import bpy
from mathutils import Euler

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.fps = 24
root = Path.cwd()

def material(name, color, painted=False):
    mat = bpy.data.materials.new(name)
    mat.diffuse_color = (*color, 1)
    mat.use_nodes = True
    nodes = mat.node_tree.nodes
    surface = nodes["Principled BSDF"]
    surface.inputs["Base Color"].default_value = (*color, 1)
    surface.inputs["Roughness"].default_value = .84
    if painted:
        paint = nodes.new("ShaderNodeVertexColor")
        paint.layer_name = "Paint"
        mat.node_tree.links.new(paint.outputs["Color"], surface.inputs["Base Color"])
    return mat

def linear(hexcode):
    rgb = [int(hexcode[j:j+2],16)/255 for j in (0,2,4)]
    return tuple(c/12.92 if c <= .04045 else ((c+.055)/1.055)**2.4 for c in rgb)

materials = [
    material("Masonry", linear("89969c"), True),
    material("Team", linear("116c67")),
    material("Tier", linear("406f70")),
]

class Mesh:
    def __init__(self):
        self.vertices, self.faces, self.paints, self.slots = [], [], [], []

    def face(self, ids, paint, slot):
        self.faces.append(ids)
        self.paints.append(paint)
        self.slots.append(slot)

    def loft(self, loops, colors, slot=0):
        """Connect matching counterclockwise rings, bottom to top."""
        n = len(loops[0])
        base = len(self.vertices)
        self.vertices.extend(v for ring in loops for v in ring)
        self.face(list(reversed(range(base, base+n))), colors[0],slot)
        for k in range(1,len(loops)):
            a = base+(k-1)*n
            for j in range(n):
                b = (j+1)%n
                self.face([a+j,a+b,a+n+b,a+n+j], colors[k],slot)
        self.face(list(range(base+(len(loops)-1)*n,base+len(loops)*n)),colors[-1],slot)

    def block(self, x, y, bottom, top, width, depth, bevel, colors, slot=0):
        """Bevel each upright corner and both horizontal shoulders."""
        def ring(z,w,d,c):
            return [(x+u,y+v,z) for u,v in [
                (-w+c,-d),(w-c,-d),(w,-d+c),(w,d-c),
                (w-c,d),(-w+c,d),(-w,d-c),(-w,-d+c)]]
        a,b = width/2,depth/2
        e=bevel
        self.loft([ring(bottom,a-e,b-e,e*.45),
                   ring(bottom+e,a,b,e),
                   ring(top-e,a,b,e),
                   ring(top,a-e,b-e,e*.45)],colors,slot)

    def shield(self, side, outline, depths, colors, slot=0):
        # The ring axis points outward. Front and back retain outward normals.
        loops=[]
        for depth,scale in depths:
            points=[(x*scale,side*depth,1.15+z*scale) for x,z in outline]
            loops.append(points if side < 0 else list(reversed(points)))
        self.loft(loops,colors,slot)

    def object(self, name, origin):
        mesh=bpy.data.meshes.new(name)
        mesh.from_pydata([(x,y,z-origin) for x,y,z in self.vertices], [], self.faces)
        mesh.update()
        for mat in materials: mesh.materials.append(mat)
        attr=mesh.color_attributes.new(name="Paint",type="BYTE_COLOR",domain="CORNER")
        for polygon,hexcode,slot in zip(mesh.polygons,self.paints,self.slots):
            polygon.material_index=slot
            rgb=tuple(int(hexcode[i:i+2],16)/255 for i in (0,2,4))
            for li in polygon.loop_indices:
                attr.data[li].color_srgb=(*rgb,1)
        obj=bpy.data.objects.new(name,mesh)
        scene.collection.objects.link(obj)
        obj.location.z=origin
        obj.select_set(True)
        return obj

foundation=Mesh()
foundation.block(0,0,0,.18,1.96,1.96,.035,["1e2b3c","465866","263149","52626f"])
foundation.block(0,0,.183,.245,1.89,1.89,.02,["243643","71838a","536873","a3b2b1"])
base=foundation.object("Foundation",0)

body=Mesh()
# Continuous recessed mortar core. Separate dressed blocks define the courses.
body.block(0,0,.247,1.485,1.785,1.785,.028,["24343e","39494f","354651","41535b"])
palettes=[
    ["576976","819299","72848c","a0adb0"],
    ["637481","93a1a5","849399","b0bcb9"],
    ["526576","768991","637681","98aaae"],
    ["566d7a","899da1","798d96","a9b9bb"]
]
for level,(bottom,top,x_edges,y_edges) in enumerate([
    (.253,.635,[-.93,0,.93],[-.93,0,.93]),
    (.652,1.034,[-.93,-.33,.33,.93],[-.93,-.33,.33,.93]),
    (1.051,1.433,[-.93,0,.93],[-.93,0,.93]),
]):
    for i,(l,r) in enumerate(zip(x_edges,x_edges[1:])):
        for j,(f,b) in enumerate(zip(y_edges,y_edges[1:])):
            if level == 1 and i == 1 and j == 1:
                continue
            # Slightly more pronounced gaps at the internal joints.
            color=palettes[(i*3+j+level*2)%len(palettes)]
            body.block((l+r)/2,(f+b)/2,bottom,top,r-l-.018,b-f-.018,.029,color)

# Coping: iron shadow, tinted reinforcement strip and cool raised edge.
body.block(0,0,1.439,1.510,1.91,1.91,.018,["273c47","637981","3b505b","75888c"])
body.block(0,0,1.512,1.617,1.96,1.96,.022,["ffffff"]*4,2)
body.block(0,0,1.619,1.655,1.91,1.91,.009,["213e45","59777a","3b535b","41555f"])
# Four square corner merlons, with a dark coping surface between them.
for x in [-.69,.69]:
    for y in [-.69,.69]:
        body.block(x,y,1.657,1.953,.52,.52,.035,["526572","88999f","72868d","a6b5b7"])
        body.block(x,y,1.955,2,.53,.53,.012,["63747f","b1bdbe","a0afb4","c3ceca"])

# Thick, shaped shields on the front and back with a central raised brass boss.
shield_outline=[(-.27,.23),(-.28,-.10),(-.20,-.26),(0,-.37),(.20,-.26),(.28,-.10),(.27,.23)]
# First ring sits just outside the stone, within the 1.96 unit footprint.
for side in [-1,1]:
    body.shield(side,shield_outline,[(.918,.96),(.934,1)],["263149","526771"])
    body.shield(side,shield_outline,[(.935,.84),(.950,.79)],["ffffff","ffffff"],1)
    diamond=[(0,.15),(-.105,0),(0,-.15),(.105,0)]
    body.shield(side,diamond,[(.951,.96),(.976,.40),(.98,.06)],["b96b27","e6a649","ffdb76"])

upper=body.object("WallBody",.245)
upper.parent=base
bpy.context.view_layer.objects.active=upper

for screen in bpy.data.screens:
    for area in screen.areas:
        if area.type == "VIEW_3D":
            area.spaces.active.shading.color_type="VERTEX"
            area.spaces.active.region_3d.view_distance=5.8
            area.spaces.active.region_3d.view_location=(0,0,.85)
            area.spaces.active.region_3d.view_rotation=Euler((.84,0,.72),"XYZ").to_quaternion()
scene.unit_settings.system="METRIC"
bpy.ops.wm.save_as_mainfile(filepath=str(root/"art/wall/source.blend"))
bpy.ops.export_scene.gltf(
    filepath=str(root/"src/client/models/wall.glb"),export_format="GLB",
    export_vertex_color="MATERIAL",export_animations=False
)
for obj in (base,upper):
    obj.data.calc_loop_triangles()
    print(obj.name,len(obj.data.polygons),"faces",len(obj.data.loop_triangles),"triangles")



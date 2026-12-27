"""Build the static, vertex-painted Granary with a fixed base and compressible body."""
from math import cos, sin, pi
from pathlib import Path
import bpy
import bmesh
from mathutils import Euler

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.context.scene.render.fps = 24
ROOT = Path.cwd()

def material(name, painted):
    mat = bpy.data.materials.new(name)
    mat.diffuse_color = (.8, .8, .8, 1)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Roughness"].default_value = .88
    if painted:
        paint = mat.node_tree.nodes.new("ShaderNodeVertexColor")
        paint.layer_name = "Paint"
        mat.node_tree.links.new(paint.outputs["Color"], bsdf.inputs["Base Color"])
    else:
        bsdf.inputs["Base Color"].default_value = (.78, .78, .78, 1)
    return mat

paint = material("Painted oak and straw", True)
team = material("Team", False)

class Geometry:
    def __init__(self):
        self.vertices, self.faces, self.colors, self.slots = [], [], [], []

    def face(self, points, color, slot=0):
        indices = []
        for point in points:
            indices.append(len(self.vertices))
            self.vertices.append(point)
        self.faces.append(indices)
        self.colors.append(color)
        self.slots.append(slot)

    def loft(self, rings, palette, count=16, slot=0, angle=0, center=(0, 0), stagger=False):
        rows = []
        for k, (radius, z) in enumerate(rings):
            rows.append([
                (center[0]+radius*sin(i*2*pi/count+angle),
                 center[1]-radius*cos(i*2*pi/count+angle),
                 z + (0.025 * ((i*7)%5-2)/2 if stagger and k < len(rings)-1 else 0))
                for i in range(count)
            ])
        self.face(rows[0][::-1], palette[0][0], slot)
        for k in range(len(rows)-1):
            for i in range(count):
                j = (i+1)%count
                shades = palette[k%len(palette)]
                self.face([rows[k][i], rows[k][j], rows[k+1][j], rows[k+1][i]],
                          shades[i%len(shades)], slot)
        self.face(rows[-1], palette[-1][0], slot)

    def box(self, x, y, z, width, depth, height, color, accent=None):
        x0, x1 = x-width/2, x+width/2
        y0, y1 = y-depth/2, y+depth/2
        z0, z1 = z-height/2, z+height/2
        p = [(x0,y0,z0),(x1,y0,z0),(x1,y1,z0),(x0,y1,z0),
             (x0,y0,z1),(x1,y0,z1),(x1,y1,z1),(x0,y1,z1)]
        for i, ids in enumerate([(3,2,1,0),(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7),(4,5,6,7)]):
            self.face([p[j] for j in ids], accent if i==5 and accent else color)

    def build(self, name, origin_z):
        mesh = bpy.data.meshes.new(name)
        mesh.from_pydata([(x,y,z-origin_z) for x,y,z in self.vertices], [], self.faces)
        mesh.materials.append(paint)
        if 1 in self.slots:
            mesh.materials.append(team)
        mesh.update()
        attr = mesh.color_attributes.new(name="Paint", type="BYTE_COLOR", domain="CORNER")
        for poly, color, slot in zip(mesh.polygons, self.colors, self.slots):
            rgba = tuple(int(color[i:i+2],16)/255 for i in (0,2,4))+(1,)
            poly.material_index = slot
            for loop in poly.loop_indices:
                attr.data[loop].color_srgb = rgba
        # Merge face corners while retaining separate face colors and flat shading.
        bm = bmesh.new()
        bm.from_mesh(mesh)
        bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=0.00001)
        bm.to_mesh(mesh)
        bm.free()
        obj = bpy.data.objects.new(name, mesh)
        bpy.context.collection.objects.link(obj)
        obj.location.z = origin_z
        return obj

base = Geometry()
# Square stone footing with a narrow owner band and warm timber sill.
base.loft([(1.23,0),(1.32,.055),(1.32,.14),(1.27,.18)],
          [["344454","293644"],["253447"],["56606A"]],4,angle=pi/4)
base.loft([(1.275,.182),(1.275,.235)],
          [["FFFFFF"]],4,slot=1,angle=pi/4)
base.loft([(1.29,.237),(1.29,.265),(1.20,.30)],
          [["85513a","98613d"],["b97c4b","a5633a"]],4,angle=pi/4)
base_obj = base.build("Granary Foundation", 0)

body = Geometry()
# Continuous stave shell. The opening is cut from the face rings and lined below.
n=16
rings=[(.67,.30),(.70,.40),(.73,.48),(.75,1.08),(.735,1.22),(.70,1.52),(.69,1.65)]
wood=["a06138","b46f40","8c4f30","b87244","985430","c47a48","a65e34","b0683b"]
rows=[[(r*sin(i*2*pi/n),-r*cos(i*2*pi/n),z) for i in range(n)] for r,z in rings]
body.face(rows[0][::-1],"73432f")
for k in range(len(rows)-1):
    for i in range(n):
        j=(i+1)%n
        if k==2 and i in (0,n-1):
            continue
        body.face([rows[k][i],rows[k][j],rows[k+1][j],rows[k+1][i]],wood[i%len(wood)])
body.face(rows[-1],"71452f")

# Recess, jamb and splayed opening: the door sits behind the barrel surface.
left0, mid0, right0=rows[2][-1],rows[2][0],rows[2][1]
left1, mid1, right1=rows[3][-1],rows[3][0],rows[3][1]
inner=[(-.235,-.619,.50),(.235,-.619,.50),(.235,-.619,1.06),(-.235,-.619,1.06)]
body.face([left0,inner[0],inner[3],left1],"593b2d")
body.face([right0,right1,inner[2],inner[1]],"573729")
body.face([left0,mid0,right0,inner[1],inner[0]],"b27b48")
body.face([left1,inner[3],inner[2],right1,mid1],"55382a")
body.face(inner,"352824")
for i in range(3):
    body.box((i-1)*.153,-.624,.78,.146,.012,.52,["69412e","815034","75452c"][i])
# Solid chunky threshold and jamb rails give a strong hatch silhouette.
body.box(0,-.726,.455,.59,.14,.08,"9b6340","bd9056")
for x in (-.277,.277):
    body.box(x,-.703,.795,.08,.105,.69,"623d2c","b77a48")
body.box(0,-.714,1.126,.63,.115,.10,"70452e","a46c3c")
body.box(0,-.653,.64,.105,.035,.075,"d3a650","f5c780")

# Three iron hoops: shallow tapered edge bands sit outside the shell.
for z,r in [(.365,.711),(1.405,.735),(1.565,.713)]:
    body.loft([(r-.023,z-.048),(r+.023,z-.035),(r+.023,z+.035),(r-.018,z+.048)],
              [["444149"],["3b3333","463939"],["6c5642"]],n)
    for i in (2,6,10,14):
        a=(i+.5)*2*pi/n
        body.loft([(0.027,z-.025),(0.027,z+.026)],
                  [["bd8a4c"]],4,center=((r+.005)*sin(a),-(r+.005)*cos(a)),angle=pi/4)

# Two broad straw skirts with dark overhangs, narrow edge facets, and a pointed cap.
body.loft([(.72,1.59),(.95,1.665),(.96,1.72),(.79,1.84),(.43,2.185),(.40,2.21)],
          [["8b562c"],["c38a35","b4772d"],["dc9d3e","ebb14c","dca143","e3a442"],
           ["e0a03d","edb54e","d59138","eeb24c"],["ad702b"]],n,stagger=True)
body.loft([(.37,2.125),(.55,2.16),(.54,2.205),(.32,2.43),(.12,2.63),(.043,2.70)],
          [["9f692d"],["dca23d","c99032"],["f2be56","e4aa43","f5c665","dfaa42"],
           ["f4c767","edb54a","f9d477","e7ac48"],["ffdc80","ffd172"]],n,stagger=True)

# Faceted wheat kernels, three enlarged forms fanning from one clasp.
def kernel(x, z, lean, length):
    direction=(sin(lean),cos(lean))
    side=(cos(lean),-sin(lean))
    bottom=(x,z)
    tip=(x+direction[0]*length,z+direction[1]*length)
    middle=(x+direction[0]*length*.48,z+direction[1]*length*.48)
    left=(middle[0]-side[0]*.072,middle[1]-side[1]*.072)
    right=(middle[0]+side[0]*.072,middle[1]+side[1]*.072)
    p=[(bottom[0],-.779,bottom[1]),(left[0],-.786,left[1]),
       (tip[0],-.785,tip[1]),(right[0],-.786,right[1]),(middle[0],-.86,middle[1])]
    for i,c in enumerate(["d19b35","ffe280","ffcd5b","f2b84f"]):
        body.face([p[(i+1)%4],p[i],p[4]],c)
    body.face(p[:4],"b88832")

for x,lean,length in [(-.039,-.54,.32),(.039,.54,.32),(0,0,.37)]:
    kernel(x,.79,lean,length)
upper = body.build("Granary Upper", .30)

bpy.context.preferences.filepaths.save_version=0
bpy.ops.object.select_all(action="DESELECT")
upper.select_set(True)
bpy.context.view_layer.objects.active=upper
for area in bpy.context.screen.areas:
    if area.type=="VIEW_3D":
        space=area.spaces.active
        space.region_3d.view_distance=4.8
        space.region_3d.view_location=(0,0,1.32)
        space.region_3d.view_rotation=Euler((1.12,0,.52)).to_quaternion()
        space.shading.color_type="VERTEX"
        space.overlay.show_overlays=False
bpy.ops.wm.save_as_mainfile(filepath=str(ROOT/"art/granary/source.blend"))
bpy.ops.export_scene.gltf(filepath=str(ROOT/"src/client/models/granary.glb"),
                          export_format="GLB",export_vertex_color="MATERIAL",export_animations=False)
for obj in (base_obj,upper):
    obj.data.calc_loop_triangles()
    print(obj.name,len(obj.data.polygons),"polygons",len(obj.data.loop_triangles),"triangles")


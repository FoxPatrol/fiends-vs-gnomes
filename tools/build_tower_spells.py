"""Blender 4.5: run from repo root. +X is downrange, in tiles.
Rows are elements, columns are cast, travel and hit. Each action spans one
normalized second, retimed by the client to the shot's actual distance.
"""
import bpy
from math import cos, sin, tau
from mathutils import Vector
from pathlib import Path
from random import Random

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.fps = 24
scene.frame_start, scene.frame_end = 0, 24
out = Path.cwd() / 'art/tower-spells'
out.mkdir(parents=True, exist_ok=True)
rng = Random(4712)
verts, faces, colors = [], [], []
mat = bpy.data.materials.new('Spell light')
mat.use_nodes = True
nodes = mat.node_tree.nodes
rgb = nodes.new('ShaderNodeVertexColor')
rgb.layer_name = 'Light'
mat.node_tree.links.new(rgb.outputs[0], nodes.get('Principled BSDF').inputs['Base Color'])

def strand(points, widths, palette):
    """Faceted spine with a bright ridge and contrasting undersides."""
    pts = list(map(Vector, points))
    for i, (p, width) in enumerate(zip(pts, widths)):
        tangent = (pts[min(i+1, len(pts)-1)] - pts[max(0, i-1)]).normalized()
        side = Vector((-tangent.y, tangent.x, 0)).normalized()
        normal = tangent.cross(side)
        start = len(verts)
        for v in (side, normal, -side, -normal):
            verts.append(p + v * width)
        if i:
            for j in range(4):
                a, b = start+j, start+(j+1)%4
                faces.append((a-4, b-4, b, a))
                colors.append(palette[j])

def arc(start, sweep, radius, width, palette, tilt=0):
    ts = [i/16 for i in range(17)]
    strand([(radius*cos(start+sweep*t), radius*sin(start+sweep*t), tilt*sin(t*tau)) for t in ts],
           [width*sin(t*tau/2)**.7+.001 for t in ts], palette)

def bolt(a, b, width, steps=7):
    points = [Vector(a).lerp(Vector(b), i/steps) for i in range(steps+1)]
    for i,p in enumerate(points[1:-1]):
        p.y += (-1)**i * rng.uniform(.10,.24)
        p.z += rng.uniform(-.085,.085)
    strand(points, [width]*(steps)+[.002], violet)
    return points

def shard(a, b, size, palette):
    strand([a, Vector(a).lerp(Vector(b), .28), b], [.001,size,.001], palette)

def save(element, phase, rotation):
    name = element+phase
    m = bpy.data.meshes.new(name)
    m.from_pydata(verts, [], faces)
    m.materials.append(mat)
    layer = m.color_attributes.new(name='Light', type='BYTE_COLOR', domain='CORNER')
    for poly, color in zip(m.polygons, colors):
        for i in poly.loop_indices:
            layer.data[i].color_srgb = [int(color[k:k+2],16)/255 for k in (0,2,4)] + [1]
    obj = bpy.data.objects.new(name, m)
    scene.collection.objects.link(obj)
    obj.location = (['Cast','Flight','Hit'].index(phase)*4, -['Gale','Fork','Ice'].index(element)*3, 0)
    curve = {'Cast':[(0,.55),(7,1),(17,1.15),(24,.01)],
             'Flight':[(0,.45),(4,1),(19,1),(24,.72)],
             'Hit':[(0,.18),(5,.94),(12,1.12),(24,1.32)]}[phase]
    if name == 'ForkFlight':
        curve = [(0,1.36),(6,1),(18,.62),(24,.05)]
    for f, size in curve:
        obj.scale = (1 if name=='ForkFlight' else size,size,size)
        obj.rotation_euler[0 if phase=='Flight' else 2] = rotation*f/24
        for key in ('scale','rotation_euler'):
            obj.keyframe_insert(data_path=key, frame=f)
    obj.animation_data.action.name = name+'Motion'
    print(name, len(faces)*2, 'triangles')
    verts.clear()
    faces.clear()
    colors.clear()

mint = ('f3ffef','64ffbd','15bd91','a1ffdb')
leaf = ('ddff74','84ed49','15bf80','62ec85')
violet = ('ffffff','cc78ff','8330ff','b767ff')
ice = ('ecffff','56eaff','1485e8','2ac3ff')
for i in range(2):
    arc(i*tau/2, 2.85, .79, .085, mint, .14)
save('Gale','Cast',4)
for i in range(3):
    ts = [j/18 for j in range(19)]
    strand([(.46-i*.28-(t-.5)**2*4.9,(t-.5)*(1.72-i*.24),i*.05) for t in ts],
           [(.155 if not i else .046)*sin(t*tau/2)+.001 for t in ts], mint)
for i in range(5):
    y = rng.uniform(-.58,.58)
    x = rng.uniform(-1.65,-.6)
    shard((x,y,0),(x+.28,y+.09,.08),.065,leaf)
save('Gale','Flight',.52)
for i in range(2):
    arc(i*tau/2,2.55,.92,.106,mint,.32)
for i in range(7):
    a = tau*i/7
    shard((cos(a),sin(a),0),(1.28*cos(a+.2),1.28*sin(a+.2),.2),.072,leaf)
save('Gale','Hit',2.4)

for i in range(6):
    a = tau*i/6
    bolt((0,0,0),(.96*cos(a),.96*sin(a),.22),.055,4)
save('Fork','Cast',1.2)
# One link. The client joins these end to end as the discharge advances.
strand([(0,0,0),(.08,0,0),(.92,0,0),(1,0,0)], [.002,.082,.082,.002],
       ('ffffff','e4caff','a652ff','e4caff'))
save('Fork','Flight',.32)
for i in range(11):
    a = tau*i/11
    bolt((0,0,0),(cos(a)*1.16,sin(a)*1.16,rng.uniform(-.4,.6)),.082,4)
save('Fork','Hit',.48)

for i in range(8):
    a = tau*i/8
    shard((.58*cos(a),.58*sin(a),-.32),(.84*cos(a),.84*sin(a),.48),.126,ice)
save('Ice','Cast',1.55)
shard((-.96,0,0),(.94,0,0),.31,ice)
for i in range(5):
    a = tau*i/5
    shard((-1.52,.38*cos(a),.38*sin(a)),(-.36,.18*cos(a),.18*sin(a)),.055,ice)
save('Ice','Flight',4.6)
for i in range(14):
    a = tau*i/14
    r = rng.uniform(.75,1.36)
    shard((.22*cos(a),.22*sin(a),0),(r*cos(a),r*sin(a),rng.uniform(-.48,.88)),rng.uniform(.09,.18),ice)
save('Ice','Hit',.22)
scene.frame_set(7)
bpy.context.preferences.filepaths.save_version = 0
bpy.ops.wm.save_as_mainfile(filepath=str(out/'source.blend'))
bpy.ops.export_scene.gltf(filepath=str(Path.cwd()/'src/client/models/tower-spells.glb'),
    export_animation_mode='ACTIONS', export_frame_range=True, export_vertex_color='ACTIVE',
    export_force_sampling=True, export_yup=True)

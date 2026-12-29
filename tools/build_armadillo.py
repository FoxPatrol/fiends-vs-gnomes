"""Draft 02. The saddle carries the winch for the first Shaft."""
import sys
from math import cos, sin, pi, tau
from shutil import copyfile

import bpy
from mathutils import Vector

sys.path.insert(0, "tools")
from asset_pipeline import ROOT, start, bone, paint, uneven, finish

start()
palette = ["#ae5131", "#eb8850", "#ffcb87", "#38212a", "#ffbc36", "#42deb3"]
oak, shell, cream, dark, brass, team = palette
bones = {
    "Root": (None, (0, 0, 0)),
    "Body": ("Root", (0, 0, .32)),
    "Head": ("Body", (0, -.26, .34)),
    "Tail": ("Body", (0, .32, .27)),
    "Tip": ("Tail", (0, .54, .16)),
    "Hook": ("Body", (0, -.085, .82)),
}


def part(joint, color, size, rotation=(0, 0, 0)):
    obj = bpy.context.object
    obj.scale = size
    obj.rotation_euler = rotation
    bone(obj, joint)
    paint(obj, color, "Team" if color == team else None)
    return obj


def oval(joint, color, center, size, rotation=(0, 0, 0)):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=10, ring_count=5 if joint.startswith(("Fore", "Hind")) else 6, location=center)
    return part(joint, color, size, rotation)


def box(color, center, size, rotation=(0, 0, 0)):
    bpy.ops.mesh.primitive_cube_add(size=1, location=center)
    return part("Body", color, size, rotation)


def rod(joint, color, a, b, radius, tip=None):
    v = Vector(b) - Vector(a)
    bpy.ops.mesh.primitive_cone_add(vertices=10, radius1=radius,
        radius2=radius if tip is None else tip, depth=v.length,
        location=Vector(a) + v / 2)
    return part(joint, color, (1, 1, 1), v.to_track_quat("Z", "Y").to_euler())


def band(joint, color, rings):
    # Cross sections from nose to tail. The lower edge hugs the belly.
    n = 14
    verts = [(w*cos(tau*i/n), y, z+h*sin(tau*i/n))
             for y, z, w, h in rings for i in range(n)]
    faces = [list(range(n)), list(range(len(verts)-n, len(verts)))]
    for j in range(len(rings)-1):
        for i in range(n):
            a, b = j*n+i, j*n+(i+1)%n
            faces.append((a, b, b+n, a+n))
    mesh = bpy.data.meshes.new(joint)
    mesh.from_pydata(verts, [], faces)
    obj = bpy.data.objects.new(joint, mesh)
    bpy.context.collection.objects.link(obj)
    bpy.context.view_layer.objects.active = obj
    part(joint, color, (1, 1, 1))


oval("Body", oak, (0, .018, .342), (.29, .414, .264))
for i, (y, w) in enumerate([(-.30, .208), (-.21, .28), (-.12, .312),
                            (-.03, .323), (.06, .326), (.15, .31),
                            (.24, .278), (.33, .21)]):
    band("Body", shell if i % 2 == 0 else oak, [
        (y+d, .36, r, .88*r) for d, r in
        [(-.06, w*.84), (-.038, w), (.031, w), (.06, w*.84)]])
band("Head", cream, [(-.659,.26,.055,.048), (-.554,.291,.127,.098),
                     (-.426,.349,.197,.173), (-.31,.36,.19,.175), (-.24,.354,.12,.12)])
oval("Head", shell, (0,-.372,.47), (.173,.153,.083), (.32,0,0))
oval("Head", oak, (0,-.661,.26), (.065,.042,.044))
oval("Head", dark, (.028,-.698,.265), (.011,.007,.012))
oval("Head", dark, (.145,-.503,.376), (.036,.033,.048))
oval("Head", cream, (.158,-.529,.396), (.011,.009,.012))
rod("Head", oak, (.073,-.628,.235), (.12,-.54,.257), .006, .009)
for i in range(3):
    oval("Head", oak, (0,-.494+i*.056,.485+i*.037), (.068,.051,.026), (.5,0,0))

# Mirror the ears, feet and their skin weights together.
for sign, side in [(1,".L"), (-1,".R")]:
    bones["Ear"+side] = ("Head", (.107*sign,-.337,.49))
    for label, y in [("Fore",-.206), ("Hind",.229)]:
        bones[label+side] = ("Root", (.19*sign,y,.245))
oval("Ear.L", shell, (.144,-.31,.602), (.078,.043,.164), (-.32,.37,0))
oval("Ear.L", oak, (.148,-.345,.615), (.047,.018,.112), (-.32,.37,0))
for leg, y in [("Fore.L",-.206), ("Hind.L",.229)]:
    oval(leg, oak, (.187,y,.167), (.109,.105,.148))
    oval(leg, shell, (.192,y-.033,.069), (.105,.132,.069))
    for x in [.138,.192,.246]:
        rod(leg, cream, (x,y-.124,.063), (x,y-.197,.018), .032,.006)

for i in range(7):
    y = .323 + .058*i
    z = .27 - .032*i + .002*i*i
    r = .109 - .013*i
    rod("Tail" if i < 4 else "Tip", shell if i%2 else oak,
        (0,y,z), (0,y+.078,z-.036+.005*i), r, r*.62)

# Leather girth, brass buckle and the seat-colored blanket.
def wrap(color, y, width, radius):
    band("Body", color, [(d, .36, radius, radius*.9) for d in (y-width/2, y+width/2)])


wrap(dark, .035, .084, .337)
box(brass, (.333,.035,.337), (.023,.112,.104))
box(dark, (.346,.035,.337), (.01,.064,.055))
for color, length, z in [(cream,.304,.562), (team,.275,.577)]:
    box(color, (.237,.04,z), (.226,length,.046), (0,.81,0))
    box(color, (0,.04,z+.088), (.338,length,.045))
box(oak, (0,.04,.706), (.468,.166,.06))
box(oak, (.186,.04,.8), (.065,.086,.206))
box(dark, (.186,.04,.874), (.088,.115,.084))
rod("Body", brass, (-.252,.04,.87), (.252,.04,.87), .032)
for i in range(4):
    x = .036*i
    rod("Body", brass, (x-.018,.04,.87), (x+.018,.04,.87), .079)
    rod("Body", oak, (x+.015,.04,.87), (x+.02,.04,.87), .08)
uneven(box(brass, (.246,.04,.813), (.033,.036,.129)))
uneven(rod("Body", brass, (.24,.04,.76), (.328,.04,.76), .022))
rod("Hook", brass, (0,-.03,.86), (0,-.092,.776), .013)
for i in range(7):
    def link(k):
        a = k*pi/4
        return (-.032*sin(a), -.094, .743+.032*cos(a))
    uneven(rod("Hook", dark, link(i), link(i+1), .011))


def animate(pose, t, walking):
    a = tau*t
    breath = sin(a*2)
    pose("Body", y=2*sin(a), move=(0,0,.009*breath))
    pose("Head", x=4*breath, z=3*sin(a) if walking else 14*sin(a)**5)
    pose("Tail", z=10*sin(a), x=4*cos(a))
    pose("Tip", z=12*sin(a-.8))
    pose("Hook", y=14*sin(a-.6))
    for side, sign in [(".L",1), (".R",-1)]:
        pose("Ear"+side, x=6*breath, y=sign*12*max(0,sin(a*3))**8)
        if walking:
            for leg, phase in [("Fore",sign), ("Hind",-sign)]:
                # Half a cycle planted. At 1.7x playback the ground travels .327 tiles.
                lift = max(0,phase*sin(a))
                pose(leg+side, move=(0,.1634*phase*cos(a),.079*lift))


# Small clods start inside the shell and fly independently of the diving root.
clods = {}
for i in range(8):
    name = f"Clod{i}"
    center = (.04*(-1)**i, (i-4)*.03, .31)
    bones[name] = (None, center)
    clods[name] = center
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=1, location=center)
    uneven(part(name, oak if i%3 else dark, (.068,.054,.06)))


def dig(pose, t):
    # Brace, rake with alternating paws, then pitch the nose down into the hole.
    frame = t*36
    def ease(start, end):
        u = min(1, max(0, (frame-start)/(end-start)))
        return u*u*(3-2*u)

    stroke = tau*frame/8
    effort = ease(0,4)*(1-ease(20,30))
    dive = ease(10,34)
    pose("Root", x=64*ease(8,28), move=(0,-.52*dive,-1.22*dive))
    pose("Body", y=8*sin(stroke)*effort, move=(0,0,-.045*effort))
    pose("Head", x=(22-9*cos(stroke))*effort)
    pose("Tail", x=22*effort, z=17*sin(stroke)*effort)
    pose("Tip", x=-24*effort, z=24*sin(stroke-.9)*effort)
    pose("Hook", x=42*dive, y=12*sin(stroke)*effort)
    for side, sign in [(".L",1), (".R",-1)]:
        pose("Ear"+side, x=-38*effort)
        phase = stroke + (pi if sign < 0 else 0)
        pose("Fore"+side, x=32*sin(phase)*effort,
             move=(0, -.16*cos(phase)*effort, .1*max(0,-sin(phase))*effort))
        pose("Hind"+side, move=(0,.095*sin(phase)*effort,.05*max(0,cos(phase))*effort))

    for i, (name, center) in enumerate(clods.items()):
        u = min(1, max(0, (frame-4-3*i)/10))
        if frame:
            side = (-1)**i
            at = (side*(.14+u*(.42+.1*(i%3))), -.34+.86*u,
                  (.42+.1*(i%3))*4*u*(1-u)-.14)
            pose(name, x=290*u, z=side*190*u, move=Vector(at)-Vector(center))


finish("armadillo", palette, bones=bones, clips={
    "Idle": (96, lambda pose, t: animate(pose,t,False)),
    "Dig": (36, dig),
    "Walk": (8, lambda pose, t: animate(pose,t,True)),
})
copyfile(ROOT/"art/armadillo/model.glb", ROOT/"src/client/models/armadillo.glb")

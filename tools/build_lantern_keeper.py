"""Lantern Keeper, column B of the Spirit sheet. Coordinates are in tiles."""
import sys
sys.path.insert(0, "tools")
from math import cos, sin, pi, radians
import bpy
from mathutils import Euler, Vector
from asset_pipeline import ROOT, start, bake, bone, paint, clean, merge_objects, skeleton, triangles, uneven

PLUM, PURPLE, HAT, EDGE = "#432355", "#723387", "#a74ab0", "#ca64c1"
INK, BELT, BRASS, GOLD, LIGHT = "#13162a", "#572836", "#ad5921", "#ffae25", "#ffda69"
BEARD, CREAM, ROSE = "#e2bdb2", "#fff1dc", "#ff9590"
GLASS, SKY, JADE, MINT = "#29526c", "#8ce1f6", "#12b68f", "#85ffdd"
palette = [PLUM, PURPLE, HAT, EDGE, INK, BELT, BRASS, GOLD, LIGHT, BEARD, CREAM, ROSE, GLASS, SKY, JADE, MINT]

# Same faceted construction as the Workshop Gnome.
def solid(name, owner, color, points, faces, bevel=0, slot=None):
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata([Vector(p) for p in points], [], faces)
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    if bevel:
        made = obj.modifiers.new("Bevel", "BEVEL")
        made.width, made.segments, made.limit_method = bevel, 1, "ANGLE"
    return bone(paint(obj, color, slot), owner)


def skin(name, owner, color, rings, slot=None):
    """Closed solid from rings of points, all with the same count."""
    n = len(rings[0])
    faces = [
        (k * n + j, k * n + (j + 1) % n, (k + 1) * n + (j + 1) % n, (k + 1) * n + j)
        for k in range(len(rings) - 1)
        for j in range(n)
    ]
    faces += [tuple(reversed(range(n))), tuple(range((len(rings) - 1) * n, len(rings) * n))]
    return solid(name, owner, color, [p for r in rings for p in r], faces, slot=slot)


def mass(name, owner, color, rings, n=10, x=0, y=0):
    """Upright mass. Rings: (z, half width, half depth, y shift). A flat side faces front."""
    turn = [(j + 0.5) / n * 2 * pi for j in range(n)]
    return skin(
        name, owner, color, [[(x + sin(a) * w, y + dy - cos(a) * d, z) for a in turn] for z, w, d, dy in rings]
    )


def tube(name, owner, color, points, n=8, slot=None):
    """Bent limb. Points: (x, y, z, radius) or (x, y, z, side radius, front radius)."""
    at = [Vector(p[:3]) for p in points]
    front = Vector((0, -1, 0))
    rings = []
    for k, p in enumerate(points):
        along = (at[min(k + 1, len(at) - 1)] - at[max(k - 1, 0)]).normalized()
        front = (front - along * front.dot(along)).normalized()
        side = along.cross(front)
        turn = [(j + 0.5) / n * 2 * pi for j in range(n)]
        rings.append([at[k] + side * sin(a) * p[3] + front * cos(a) * p[-1] for a in turn])
    return skin(name, owner, color, rings, slot)


def ball(name, owner, color, at, size, n=8, turn=(0, 0, 0)):
    """Faceted ball with four rings, so it stays cheap and crisp."""
    spin = Euler([radians(a) for a in turn]).to_matrix()
    rings = []
    for z, r in ((-1, 0.36), (-0.36, 1), (0.43, 0.98), (1, 0.36)):
        rings.append(
            [
                Vector(at) + spin @ Vector((sin(a) * r * size[0], -cos(a) * r * size[1], z * size[2]))
                for a in ((j + 0.5) / n * 2 * pi for j in range(n))
            ]
        )
    return skin(name, owner, color, rings)



start()
bones = {
    "Float": (None, (0, 0, 1.16)),
    "Head": ("Float", (0, 0, 1.31)),
    "Tip": ("Head", (0, .13, 2.03)),
    "Cloak": ("Float", (0, .02, 1.23)),
    "Mantle": ("Float", (0, .04, 1.32)),
    "Handle": ("Float", (0, -.62, .96)),
    "Lamp": ("Handle", (0, -.62, .96)),
    "Free": ("Handle", (-.118, -.62, .96)),
    "Fingers": ("Free", (-.118, -.68, .99)),
}

# Layered scalloped cloak. The front opening clears the swinging lamp.
def cape(owner, color, rows):
    rings = []
    for z, w, d, y, tear in rows:
        ring = []
        for j in range(20):
            a = j * pi / 10
            drop = tear * (.45 + .55 * (j % 2)) * (1 - .72 * max(0, cos(a)))
            ring.append((w*sin(a), y-d*cos(a), z-drop))
        rings.append(ring)
    # Keep the underside recessed so the toothed hem never spans an open notch.
    inner = [(x*.83, y*.83, z+.04) for x,y,z in rings[0]]
    skin(owner, owner, color, [[(x*.6,y*.6,rows[0][0]+.02) for x,y,z in inner],inner,*rings])


mass("Collar", "Float", PLUM, [(.85,.31,.25,0),(1.2,.43,.32,0),(1.42,.28,.24,0)])
cape("Cloak", PLUM, [(.65,.46,.34,.31,.38),(.88,.45,.32,.14,0),(1.28,.32,.24,0,0)])
hem = (.84,.61,.45,.18,.27)
cape("Mantle", GOLD, [(hem[0]-.055,.615,.455,.182,.27),hem,(.95,.49,.33,.13,0)])
cape("Mantle", PURPLE, [(.842,.62,.46,.18,.27),(1.14,.496,.36,.045,0),(1.34,.34,.28,.02,0)])
cape("Float", HAT, [(1.2,.48,.36,0,.065),(1.31,.445,.34,0,0),(1.4,.31,.25,0,0)])

mass("Hood", "Head", INK, [(1.28,.24,.22,0),(1.4,.365,.325,0),(1.62,.39,.36,0),(1.78,.31,.29,0)], 14)
for s in (-1, 1):
    ball("Eye","Head",MINT,(s*.133,-.33,1.55),(.051,.042,.085),10)
    ball("Clasp","Float",GOLD,(s*.343,-.253,1.215),(.074,.05,.074))
    ball("Stud","Float",LIGHT,(s*.345,-.289,1.23),(.04,.023,.04))
    tube("Whisker","Head",BEARD,[(s*.07,-.325,1.4,.094),(s*.15,-.34,1.30,.096),(s*.138,-.365,1.19,.012)])
    tube("Curl","Head",CREAM,[(0,-.415,1.425,.049),(s*.106,-.426,1.397,.088),
         (s*.212,-.398,1.384,.078),(s*.305,-.355,1.405,.047),(s*.384,-.31,1.474,.005)])
tube("Beard","Head",CREAM,[(0,-.335,1.39,.135),(0,-.367,1.282,.136),(0,-.407,1.117,.009)])
ball("Nose","Head",ROSE,(0,-.45,1.462),(.082,.069,.056))

# Broad upturned brim, creased crown and a separately rigged floppy point.
def brim(color, rows, slot=None):
    skin("Hat","Head",color,[
        [(w*sin(a),y-d*cos(a),z+.14*d*cos(a)+.045*sin(a)*sin(a)) for a in (i*pi/9 for i in range(18))]
        for z,w,d,y in rows],slot)


brim(PLUM,[(1.644,.535,.487,.024),(1.661,.574,.524,.024),(1.7,.45,.43,.02)])
brim(EDGE,[(1.66,.575,.525,.024),(1.686,.576,.525,.024),(1.711,.44,.41,.018)])
brim(HAT,[(1.68,.56,.511,.024),(1.739,.427,.4,.02),(1.81,.393,.36,.045)],"Team")
tube("Crown","Head",HAT,[(0,.025,1.722,.438,.399),(0,.045,1.855,.403,.36),
     (.035,.092,2.025,.314,.28),(.092,.153,2.153,.209,.198)],12,"Team")
tube("Tip","Tip",HAT,[(.054,.114,2.051,.246),(.143,.205,2.197,.172),
     (.288,.36,2.213,.124),(.418,.54,2.039,.061),(.566,.68,2.064,.008)],10,"Team")
brim(BELT,[(1.745,.442,.41,.023),(1.85,.419,.379,.043)])
for s in (-1,1):
    x = s*.17
    ball("Rivet","Head",GOLD,(s*.407,-.075,1.819),(.026,.034,.034))
    def lens(color, profile):
        skin("Goggle","Head",color,[
            [(x+r*sin(a),y+s*.29*r*sin(a)+.24*r*cos(a),1.894+r*cos(a))
             for a in ((i+.5)*pi/6 for i in range(12))]
            for y,r in profile])
    lens(BRASS,[(-.292,.12),(-.361,.15),(-.409,.141)])
    lens(GOLD,[(-.393,.152),(-.436,.134),(-.44,.107)])
    lens(GLASS,[(-.432,.107),(-.452,.097),(-.472,.064)])
    ball("Glint","Head",SKY,(x-.026,-.462-s*.008,1.937),(.032,.014,.025),6)
ball("Bridge","Head",BRASS,(0,-.385,1.889),(.074,.042,.031))

# Two hands share the handle until the right hand lets go to cast.
for s, grip in ((1,"Handle"),(-1,"Free")):
    x = s*.118
    sleeve = "Sleeve.L" if s == 1 else "Sleeve.R"
    bones[sleeve] = ("Float",(s*.324,-.15,1.094))
    tube("Sleeve",sleeve,PLUM,[(s*.324,-.15,1.094,.129),(s*.307,-.335,.967,.119),(s*.174,-.538,.955,.087)])
    ball("Cuff",grip,BRASS,(s*.186,-.535,.964),(.11,.07,.095))
    ball("Glove",grip,GOLD,(x,-.607,.986),(.111,.104,.096))
    for j in range(3):
        ball("Finger",grip if s == 1 else "Fingers",GOLD,(x+s*(j-1)*.063,-.696,.948),(.041,.045,.072),6)
    ball("Thumb",grip,BRASS,(s*.045,-.631,.932),(.045,.054,.047),6)
tube("Bail","Lamp",BRASS,[(-.181,-.62,.762,.025),(-.181,-.62,.903,.028),
     (-.137,-.62,.96,.03),(.137,-.62,.96,.03),(.181,-.62,.903,.028),(.181,-.62,.762,.025)])


def lamp(color, rows, n=8):
    mass("Lamp","Lamp",color,[(z,r,r,0) for z,r in rows],n,y=-.62)


lamp(BRASS,[(.187,.012),(.27,.118),(.304,.285),(.357,.285)])
lamp(GOLD,[(.209,.027),(.279,.107),(.318,.309),(.363,.309),(.383,.267)])
lamp(JADE,[(.36,.253),(.506,.266),(.66,.253)])
lamp(BRASS,[(.641,.293),(.695,.307),(.762,.142),(.789,.127)])
lamp(GOLD,[(.664,.314),(.701,.309),(.748,.196),(.774,.145)])
lamp(LIGHT,[(.745,.179),(.765,.161),(.79,.106)])
for i in range(8):
    a = (i+.5)*pi/4
    x,y = .265*sin(a),-.62-.265*cos(a)
    mass("Bar","Lamp",BRASS,[(.355,.032,.032,0),(.683,.032,.032,0)],6,x,y)
    ball("Pin","Lamp",LIGHT,(x,-.62-.3*cos(a),.341),(.026,.026,.026),6)
    a = i*pi/4
    tube("Jewel","Lamp",MINT,[(r*sin(a),-.62-r*cos(a),z,w,d)
        for r,z,w,d in [(.246,.383,.005,.005),(.256,.513,.092,.057),(.246,.64,.005,.005)]],4)
lamp(GOLD,[(.768,.099),(.823,.073),(.84,.038)])


def animate(pose, wave, lean, lift, swing, look, reach=0, gather=0):
    pose("Float", lean, move=(0,0,lift))
    pose("Head", -lean*.84-6*reach-5, -3*wave, look)
    pose("Tip", 4*wave+lean*.4, 3*wave)
    pose("Cloak", 12+lean*1.14+9*wave+17*reach, 6*wave)
    pose("Mantle", 4+lean*.93+6*wave+14*reach, 4*wave)
    # Counter the body's pitch so the lamp always hangs below the grip.
    offset = Vector((.53*reach, .062*reach+.06*gather, .535*reach-.071*gather+.018*wave+.004*lean))
    pose("Handle", move=offset)
    pose("Lamp", swing-lean, -9*reach+4*wave)
    free = Vector((-.555*reach,.147*reach,.032*reach))
    pose("Free", -35*reach, -23*reach, -54*reach, move=free-offset*reach)
    pose("Fingers", -83*reach)
    for s, sleeve in ((1,"Sleeve.L"),(-1,"Sleeve.R")):
        arm = Vector((-.15*s,-.388,-.139))
        delta = offset if s == 1 else free+offset*(1-reach)
        rot = arm.rotation_difference(arm+delta).to_euler()
        pose(sleeve, *(a*180/pi for a in rot), move=delta*.12)


def idle(pose,t):
    a = 2*pi*t
    animate(pose,sin(2*a-.7),0,.068*sin(2*a),6*sin(2*a-1),15*sin(a)**3)


def glide(pose,t):
    a = 2*pi*t
    animate(pose,sin(a-.83),22+2*sin(a),.124+.046*sin(a),12+6*sin(a-.55),2*sin(a))


def cast(pose,t):
    def ease(start,end):
        k = min(1,max(0,(t-start)/(end-start)))
        return k*k*(3-2*k)
    gather = ease(0,.25)-ease(.25,.55)
    reach = ease(.21,.89)
    animate(pose,sin(2*pi*t-.7),7*gather-6*reach,.108*reach-.056*gather,
            -5-16*sin(2*pi*t)*reach, -10*gather+12*reach,reach,gather)


clips = {"Idle":(144,idle),"Glide":(32,glide),"Cast":(24,cast)}
# The hat bends to one side and the grip bones differ between hands.
for part in bpy.context.scene.objects:
    uneven(part)
    part["node"] = part["bone"].replace(".","_")
    if part.name.startswith(("Eye","Jewel")):
        paint(part,MINT,"Soul")
# Clean each joint separately. Welding the gloves to the bail stretches
# the handle across the body when the free hand lets go.
parts = bake(bones,{name.replace(".","_") for name in bones})
for part in parts.values():
    clean(part,palette,triangles(part.data),mirror=False)
obj = merge_objects(list(parts.values()))
obj.name = obj.data.name = "lantern-keeper"
for face in obj.data.polygons:
    face.use_smooth = False
    if obj.data.materials[face.material_index].name in ("Team","Soul"):
        for i in face.loop_indices:
            obj.data.color_attributes["Paint"].data[i].color_srgb = (1,1,1,1)
shader = bpy.data.materials["Soul"].node_tree.nodes["Principled BSDF"]
shader.inputs["Emission Color"].default_value = (.14,1,.71,1)
shader.inputs["Emission Strength"].default_value = .68
skeleton([obj],bones,clips)
assert not obj.data.validate()
obj.parent.animation_data.action = bpy.data.actions["Idle"]
scene = bpy.context.scene
scene.frame_start,scene.frame_end = 0,144
scene.frame_set(0)
folder = ROOT / "art" / "lantern-keeper"
bpy.context.preferences.filepaths.save_version = 0
bpy.ops.wm.save_as_mainfile(filepath=str(folder / "source.blend"))
bpy.ops.export_scene.gltf(filepath=str(folder / "model.glb"),export_format="GLB",
    export_vertex_color="MATERIAL",export_animation_mode="ACTIONS",export_frame_range=False,
    export_force_sampling=True,export_anim_single_armature=True)
print("Keeper",triangles(obj.data),list(obj.data.materials.keys()))

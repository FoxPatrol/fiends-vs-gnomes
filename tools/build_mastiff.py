"""Mastiff Hound: art/mastiff/draft.png as a rigged asset.

Shapes use the draft's own axes and units (tools/hound-drafts.mjs, mastiff()): x right, y up, z to the viewer.
P() turns them into Blender's, scaled to tiles. Pairs are modeled on +X only.
"""

import sys

sys.path.insert(0, "tools")
from math import acos, atan2, cos, degrees, hypot, pi, radians, sin

import bpy
from mathutils import Euler, Matrix, Vector
from asset_pipeline import bone, finish, start, uneven

RED, DEEP, IRON = "#b94350", "#6f2239", "#272d44"
STEEL, IVORY, GLOW = "#8595a3", "#f7e2b8", "#ffe04f"
SCALE, BACK = 0.83, 0.2  # draft units to tiles; the body moves back so that it centers on the origin


def P(x, y, z):
    return Vector((x, BACK - z, y)) * SCALE


def skin(name, owner, rings, colors):
    """Closed solid from rings of points. A ring of one point is a tip.

    colors: one color, a list with one for each section, or a function of (section, side).
    """
    pick = colors if callable(colors) else lambda k, j: colors if isinstance(colors, str) else colors[min(k, len(colors) - 1)]
    points, index = [], []
    for ring in rings:
        index.append(range(len(points), len(points) + len(ring)))
        points += [P(*p) for p in ring]
    faces = []
    for k, (a, b) in enumerate(zip(index, index[1:])):
        n = max(len(a), len(b))
        for j in range(n):
            i = (j + 1) % n
            face = [a[j % len(a)], a[i % len(a)], b[i % len(b)], b[j % len(b)]]
            faces.append((list(dict.fromkeys(face)), pick(k, j)))
    for ring, k in ((index[0], 0), (index[-1], len(rings) - 2)):
        if len(ring) > 2:
            faces.append((list(ring), pick(k, 0)))
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(points, [], [f for f, _ in faces])
    used = list(dict.fromkeys(c for _, c in faces))
    for c in used:
        mesh.materials.append(bpy.data.materials.get(c) or bpy.data.materials.new(c))
    for polygon, (_, c) in zip(mesh.polygons, faces):
        polygon.material_index = used.index(c)
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    return bone(obj, owner)


def mass(name, owner, rings, colors, n=10, x=0, z=0):
    """Upright mass. Rings: (y, half width, half depth, z shift, x shift)."""

    def ring(y, w, d, dz=0, dx=0):
        turn = [(j + 0.5) / n * 2 * pi for j in range(n)]
        return [(x + dx + sin(a) * w, y, z + dz + cos(a) * d) for a in turn]

    return skin(name, owner, [ring(*r) for r in rings], colors)


def tube(name, owner, points, colors, n=7):
    """Limb, claw, horn or tail. Points: (x, y, z, radius) or (x, y, z, side radius, up radius). Radius 0 is a tip."""
    at = [Vector(p[:3]) for p in points]
    whole = at[-1] - at[0]
    side = (Vector((0, 0, 1)) if abs(whole.y) > abs(whole.z) else Vector((0, 1, 0))).cross(whole)
    rings = []
    for k, p in enumerate(points):
        along = (at[min(k + 1, len(at) - 1)] - at[max(k - 1, 0)]).normalized()
        # Carry the side axis along the curve, so hooks don't twist.
        side = (side - along * side.dot(along)).normalized()
        up = along.cross(side)
        turn = [(j + 0.5) / n * 2 * pi for j in range(n)] if p[3] else [0]
        rings.append([at[k] + side * cos(a) * p[3] + up * sin(a) * p[-1] for a in turn])
    return skin(name, owner, rings, colors)


def trunk(name, owner, rings, colors, n=10):
    """Mass lying along z. Rings: (z, half width, half height, y)."""
    turn = [(j + 0.5) / n * 2 * pi for j in range(n)]
    return skin(name, owner, [[(sin(a) * w, y + cos(a) * h, z) for a in turn] for z, w, h, y in rings], colors)


def spike(name, owner, base, tip, r, n=6):
    """Steel spike on a short, wider foot."""
    a, b = Vector(base), Vector(tip)
    at = lambda f, k: (*a.lerp(b, f), k * r)
    return tube(name, owner, [at(0, 1.35), at(0.16, 1.35), at(0.2, 0.95), at(1, 0)], [IRON, IRON, STEEL], n)


def paw(owner, x, z, k, long):
    """Broad paw with three thick toes. Each toe has one hooked claw that ends on the ground."""
    mass("Paw", owner, [(0, 0.22 * k, 0.24 * k), (0.13 * k, 0.26 * k, 0.27 * k), (0.33 * k, 0.17 * k, 0.17 * k, -0.05 * k)], RED, 8, x, z)
    for i in (-1, 0, 1):
        at = lambda f, h, r: (x + (i * 0.17 + i * f * 0.2) * k, h * k, z + (0.12 + f + (0.03 if i == 0 else 0)) * k, r * k)
        tube("Toe", owner, [at(0, 0.13, 0.115), at(0.17, 0.17, 0.12), at(0.29, 0.13, 0.095)], RED, 6)
        tube("Claw", owner, [at(0.2, 0.15, 0.088), at(0.24 + 0.14 * long, 0.185, 0.08), at(0.24 + 0.29 * long, 0.12, 0.052), at(0.24 + 0.38 * long, 0.01, 0)], IVORY, 5)


start()

# ---- Trunk: rump and chest overlap under the girth strap.
RUMP = [(-0.88, 0.24, 0.22, 1.0), (-0.66, 0.46, 0.39, 1.0), (-0.3, 0.5, 0.4, 1.05), (0.0, 0.52, 0.4, 1.09)]
CHEST = [(-0.34, 0.45, 0.36, 1.05), (-0.13, 0.54, 0.43, 1.07), (0.3, 0.76, 0.58, 1.16), (0.7, 0.78, 0.58, 1.2), (1.02, 0.5, 0.44, 1.26)]
trunk("Rump", "Pelvis", RUMP, RED)
trunk("Chest", "Spine", CHEST, RED)
trunk("Strap", "Spine", [(-0.24, 0.53, 0.43, 1.06), (-0.22, 0.56, 0.46, 1.06), (-0.08, 0.61, 0.5, 1.08), (-0.06, 0.58, 0.47, 1.08)], IRON)
skin("Buckle", "Spine", [[(-w, y, -0.27), (w, y, -0.27), (w, y + 0.04, -0.03), (-w, y + 0.04, -0.03)] for y, w in ((1.44, 0.14), (1.54, 0.14), (1.56, 0.12))], STEEL)
skin("BucklePin", "Spine", [[(-w, y, -0.21), (w, y, -0.21), (w, y + 0.02, -0.09), (-w, y + 0.02, -0.09)] for y, w in ((1.5, 0.075), (1.595, 0.075))], IRON)
tube("Tail", "Tail", [(0, 1.08, -0.74, 0.17), (0, 1.22, -0.94, 0.13), (0, 1.36, -1.0, 0.1), (0, 1.6, -1.02, 0)], [RED, RED, DEEP], 6)

# ---- Collar
tube("Collar", "Neck", [(0, 1.32, 0.76, 0.54), (0, 1.43, 1.0, 0.54)], IRON, 10)
for y, z in ((1.31, 0.74), (1.42, 0.98)):
    tube("CollarRim", "Neck", [(0, y, z, 0.57), (0, y + 0.024, z + 0.052, 0.57)], STEEL, 10)
for a in (0, 38, 76):
    x, y = sin(radians(a)), cos(radians(a))
    spike("CollarSpike", "Neck", (x * 0.5, 1.38 + y * 0.48, 0.88 - y * 0.05), (x * 0.84, 1.38 + y * 0.82, 0.82 - y * 0.2), 0.095)

# ---- Head, in the draft's head space.
H = lambda x, y, z: (x * 1.4, 1.46 + y * 1.4, 1.15 + z * 1.4)


def head_trunk(name, owner, rings, colors, n=10):
    return trunk(name, owner, [(H(0, 0, z)[2], w * 1.4, h * 1.4, H(0, y, 0)[1]) for z, w, h, y in rings], colors, n)


head_tube = lambda name, owner, points, colors, n: tube(name, owner, [(*H(*p[:3]), *(r * 1.4 for r in p[3:])) for p in points], colors, n)
head_skin = lambda name, owner, rings, color: skin(name, owner, [[H(*p) for p in r] for r in rings], color)

head_trunk("Skull", "Head", [(-0.38, 0.27, 0.2, 0.02), (-0.13, 0.48, 0.33, 0.04), (0.16, 0.46, 0.3, 0.03), (0.36, 0.3, 0.18, -0.03)], RED)
head_trunk("Muzzle", "Head", [(0.15, 0.35, 0.14, -0.09), (0.44, 0.27, 0.135, -0.085), (0.56, 0.18, 0.1, -0.06)], RED, 8)
head_trunk("Throat", "Head", [(0.0, 0.27, 0.12, -0.2), (0.46, 0.17, 0.07, -0.21)], IRON, 8)
head_skin("Nose", "Head", [[(-w, y - h, z), (w, y - h, z), (w * 1.25, y + h, z), (-w * 1.25, y + h, z)] for z, w, h, y in ((0.42, 0.09, 0.06, 0.03), (0.585, 0.09, 0.06, 0.03), (0.615, 0.06, 0.035, 0.035))], IRON)


def eye(grow, front, color):
    """Slanted slit. Its inner end is low."""
    def end(q, dy, hh, dz):
        z = 0.4 + dz + front
        return [(q, 0.12 + dy + v * hh, z + d) for v, d in ((-1, -0.16), (-1, 0), (1, 0), (1, -0.16))]
    a, b = 0.12 - grow, 0.4 + grow
    head_skin("Eye", "Head", [end(a, -0.055, 0.035 + grow, 0), end(0.26, 0, 0.056 + grow, -0.05), end(b, 0.055, 0.035 + grow, -0.18)], color)


eye(0.035, 0, IRON)
eye(0, 0.03, GLOW)
# One heavy V, from ear to ear.
BROW = [(0.47, 0.3, 0.1, 0.09), (0.4, 0.255, 0.27, 0.13), (0.22, 0.185, 0.45, 0.15), (0, 0.12, 0.505, 0.15)]
BROW += [(-x, *rest) for x, *rest in reversed(BROW[:-1])]
head_skin("Brow", "Head", [[(x, y, z - 0.27), (x, y, z), (x, y + 0.6 * h, z + 0.02), (x, y + h, z - 0.07), (x, y + h, z - 0.27)] for x, y, z, h in BROW], DEEP)
head_tube("Ear", "Head", [(0.36, 0.24, -0.08, 0.15, 0.1), (0.52, 0.37, -0.12, 0.14, 0.075), (0.64, 0.36, -0.05, 0.1, 0.055), (0.72, 0.2, 0.05, 0)], DEEP, 6)

head_trunk("Jaw", "Jaw", [(-0.1, 0.28, 0.11, -0.22), (0.25, 0.31, 0.1, -0.32), (0.56, 0.25, 0.095, -0.34), (0.68, 0.16, 0.06, -0.32)], RED, 8)
head_tube("Tusk", "Jaw", [(0.15, -0.32, 0.59, 0.075), (0.185, -0.17, 0.63, 0.074), (0.2, -0.04, 0.63, 0.052), (0.185, 0.09, 0.6, 0)], IVORY, 6)
head_tube("SmallTusk", "Jaw", [(0.245, -0.28, 0.42, 0.055), (0.29, -0.17, 0.43, 0.045), (0.29, -0.06, 0.42, 0)], IVORY, 5)

# ---- Front leg
mass("ShoulderMass", "Shoulder.L", [(0.78, 0.24, 0.29), (1.12, 0.37, 0.42), (1.36, 0.33, 0.38), (1.56, 0.18, 0.22)], RED, 8, 0.64, 0.48)
tube("UpperLeg", "Shoulder.L", [(0.7, 1.12, 0.48, 0.36), (0.8, 0.8, 0.42, 0.31), (0.81, 0.6, 0.45, 0.22)], RED, 8)
tube("Foreleg", "Elbow.L", [(0.8, 0.9, 0.41, 0.2), (0.81, 0.7, 0.44, 0.27), (0.84, 0.44, 0.56, 0.225), (0.84, 0.18, 0.64, 0.225)], RED, 8)
paw("Grip.L", 0.83, 0.7, 1.42, 0.95)

# ---- Hind leg
tube("Thigh", "Hip.L", [(0.4, 1.12, -0.58, 0.28), (0.46, 0.9, -0.56, 0.4), (0.53, 0.62, -0.42, 0.31), (0.53, 0.46, -0.44, 0.2)], RED, 8)
tube("Shank", "Knee.L", [(0.53, 0.7, -0.42, 0.22), (0.54, 0.4, -0.75, 0.18), (0.54, 0.16, -0.64, 0.17)], RED, 8)
paw("Foot.L", 0.54, -0.58, 1.12, 0.7)

# ---- One iron shoulder, on its left only.
uneven(tube("Plate", "Shoulder.L", [(0.42, 1.76, 0.44, 0.22), (0.66, 1.64, 0.44, 0.43), (0.86, 1.4, 0.44, 0.5), (0.95, 1.23, 0.44, 0.49)], [STEEL, IRON], 8))
uneven(tube("PlateRim", "Shoulder.L", [(0.895, 1.34, 0.44, 0.52), (0.905, 1.32, 0.44, 0.55), (0.985, 1.18, 0.44, 0.54), (0.995, 1.16, 0.44, 0.5)], STEEL, 8))
for a in (-45, 0, 45):  # rivets on the faces of the rim
    out = Vector((0.894 * cos(radians(a)), 0.447 * cos(radians(a)), sin(radians(a))))
    at = Vector((0.945, 1.25, 0.44)) + out * 0.5
    uneven(tube("Rivet", "Shoulder.L", [(*(at - out * 0.03), 0.055), (*(at + out * 0.02), 0.055), (*(at + out * 0.04), 0.03)], IRON, 5))
for base, tip, r in (((0.66, 1.98, 0.3), (0.76, 2.24, 0.24), 0.11), ((1.05, 1.76, 0.42), (1.25, 1.99, 0.4), 0.11), ((0.84, 1.84, 0.68), (0.98, 2.1, 0.82), 0.08)):
    uneven(spike("PlateSpike", "Shoulder.L", Vector(base).lerp(Vector(tip), -0.15), tip, r))

# ---- Skeleton
BONES = {
    "Pelvis": (None, P(0, 1.0, -0.6)),
    "Spine": ("Pelvis", P(0, 1.05, -0.15)),
    "Neck": ("Spine", P(0, 1.28, 0.66)),
    "Head": ("Neck", P(0, 1.42, 0.98)),
    "Jaw": ("Head", P(0, 1.2, 1.2)),
    "Tail": ("Pelvis", P(0, 1.1, -0.78)),
}
FRONT, HIND = ("Shoulder", "Elbow", "Grip"), ("Hip", "Knee", "Foot")
JOINTS = {"Shoulder": ("Spine", (0.68, 1.22, 0.48)), "Elbow": ("Shoulder", (0.8, 0.76, 0.42)), "Grip": ("Elbow", (0.84, 0.26, 0.64)),
          "Hip": ("Pelvis", (0.46, 0.96, -0.58)), "Knee": ("Hip", (0.53, 0.6, -0.42)), "Foot": ("Knee", (0.54, 0.22, -0.66))}
for name, (parent, at) in JOINTS.items():
    for side, s in ((".L", 1), (".R", -1)):
        BONES[name + side] = (parent + side if parent in JOINTS else parent, P(s * at[0], *at[1:]))


# ---- Motion
class Body:
    """Sets the trunk first, then solves each leg so that its paw stays exactly where it should, in tiles."""

    def __init__(self, pose):
        self.pose, self.world = pose, {}

    def turn(self, name, x=0, y=0, z=0, move=(0, 0, 0)):
        self.pose(name, x, y, z, move=move)
        parent, head = BONES[name]
        shift = Matrix.Translation(head - (BONES[parent][1] if parent else Vector()) + Vector(move))
        self.world[name] = (self.world[parent] if parent else Matrix()) @ shift @ Euler([radians(a) for a in (x, y, z)]).to_matrix().to_4x4()

    def leg(self, joints, side, offset=(0, 0, 0), pitch=0, yaw=0):
        top, mid, end = (n + side for n in joints)
        a, b, c = (BONES[n][1] for n in (top, mid, end))
        parent = BONES[top][0]
        base = self.world[parent] @ Matrix.Translation(a - BONES[parent][1])
        d = base.inverted() @ (c + Vector(offset))
        # Tilt sideways until the target lies in the leg's own plane.
        wide = c.x - a.x
        down = (d.x**2 + d.z**2 - wide**2) ** 0.5
        tilt = atan2(d.x, -d.z) - atan2(wide, down)
        l1, l2 = hypot(a.y - b.y, a.z - b.z), hypot(b.y - c.y, b.z - c.z)
        reach = hypot(d.y, down)
        assert reach < l1 + l2, f"{top} too short: {reach:.3f} of {l1 + l2:.3f}"
        # Angles from straight down, positive to the back. Elbow bends to the back, knee to the front.
        way = 1 if joints is FRONT else -1
        upper = atan2(d.y, down) + way * acos((l1**2 + reach**2 - l2**2) / (2 * l1 * reach))
        lower = atan2(d.y - l1 * sin(upper), down - l1 * cos(upper))
        upper0, lower0 = atan2(b.y - a.y, a.z - b.z), atan2(c.y - b.y, b.z - c.z)
        self.turn(top, degrees(upper - upper0), degrees(-tilt))
        self.turn(mid, degrees(lower - lower0 - upper + upper0))
        flat = self.world[mid].to_3x3().inverted() @ Euler((radians(pitch), 0, radians(yaw))).to_matrix()
        self.turn(end, *(degrees(v) for v in flat.to_euler()))
        assert (self.world[end].translation - c - Vector(offset)).length < 0.001, f"{end} is off its target"


def idle(pose, t):
    body, breath, late = Body(pose), sin(2 * pi * t), sin(2 * pi * t - 0.9)
    body.turn("Pelvis", 0.8 * breath, move=(0, 0, -0.03 + 0.012 * breath))
    body.turn("Spine", -2.4 * breath)
    body.turn("Neck", 2 + 1.5 * late)
    body.turn("Head", 1 + 3 * late, 0, 5 * sin(2 * pi * t + 0.6))
    body.turn("Jaw", 5 + 4 * late)
    body.turn("Tail", 4 * breath, 0, 14 * late)
    for side in (".L", ".R"):
        body.leg(FRONT, side)
        body.leg(HIND, side)


STEP = 0.16  # a planted paw goes from this far in front to this far behind: 0.64 tiles a loop, like the Imp


def walk(pose, t):
    body, u = Body(pose), 2 * pi * t
    body.turn("Pelvis", 2.5 * sin(2 * u), 3 * sin(u), 4 * cos(u), move=(0, 0, -0.065 - 0.03 * cos(2 * u - 0.5)))
    body.turn("Spine", -3 * sin(2 * u), -5 * sin(u), -8 * cos(u))
    body.turn("Neck", 4 + 3 * sin(2 * u - 0.6))
    body.turn("Head", 3 * sin(2 * u - 1.2), 2 * sin(u), 4 * cos(u))
    body.turn("Jaw", 6 + 4 * sin(2 * u - 1.6))
    body.turn("Tail", 8 * sin(2 * u - 1), 0, 16 * cos(u))
    for joints, side, phase in ((FRONT, ".L", t), (HIND, ".R", t), (FRONT, ".R", (t + 0.5) % 1), (HIND, ".L", (t + 0.5) % 1)):
        if phase <= 0.5:
            body.leg(joints, side, (0, STEP * (4 * phase - 1), 0))
        else:
            f = 2 * phase - 1
            body.leg(joints, side, (0, STEP * cos(pi * f), 0.2 * sin(pi * f)), pitch=13 * sin(2 * pi * f) * sin(pi * f))


HIT = {  # bone: angles at rest, load, contact, follow through
    "Pelvis": ((0, 0, 0), (-2, 0, -6), (3, 0, 8), (3, 0, 10)),
    "Spine": ((0, 0, 0), (-6, 3, -10), (2, -4, 15), (3, -5, 20)),
    "Neck": ((0, 0, 0), (-6, 0, 4), (0, 0, 2), (2, 0, 2)),
    "Head": ((0, 0, 0), (-10, 0, 10), (-2, 0, 0), (2, 0, -4)),
    "Jaw": ((0, 0, 0), (30, 0, 0), (-2, 0, 0), (0, 0, 0)),
    "Tail": ((0, 0, 0), (-14, 0, 14), (16, 0, -20), (12, 0, -26)),
}
HIT_MOVE = ((0, 0, 0), (0, 0.06, -0.1), (0, -0.2, -0.08), (0, -0.2, -0.1))
SWIPE = ((0, 0, 0), (-0.3, -0.12, 0.62), (0.18, -0.72, 0.3), (0.5, -0.7, 0.2))  # the right paw, from its rest place
SWIPE_TURN = ((0, 0), (-50, -30), (8, 22), (6, 45))  # pitch, yaw
HIT_TIMES = (0, 4 / 16, 8 / 16, 10 / 16, 1)


def hit(pose, t):
    k = max(i for i in range(4) if t >= HIT_TIMES[i])
    f = (t - HIT_TIMES[k]) / (HIT_TIMES[k + 1] - HIT_TIMES[k])
    f = f * f * (3 - 2 * f)
    blend = lambda keys: Vector(keys[k]).lerp(Vector(keys[(k + 1) % 4]), f)
    body = Body(pose)
    for name, keys in HIT.items():
        body.turn(name, *blend(keys), move=blend(HIT_MOVE) if name == "Pelvis" else (0, 0, 0))
    # The left paw hops a little and turns with the chest as the body lunges.
    body.leg(FRONT, ".L", (0, 0, 0.09 * sin(pi * f) if k == 1 else 0), yaw=0.6 * blend(HIT["Spine"]).z)
    body.leg(HIND, ".L")
    body.leg(HIND, ".R")
    # The strike swings wide and high, and the way back arcs over the ground.
    lift = Vector({1: (-0.16, -0.12, 0.2), 3: (0, 0, 0.12)}.get(k, (0, 0, 0))) * sin(pi * f)
    body.leg(FRONT, ".R", blend(SWIPE) + lift, *blend(SWIPE_TURN))


finish("mastiff", [RED, DEEP, IRON, STEEL, IVORY, GLOW], max_triangles=3000, bones=BONES,
       clips={"Idle": (48, idle), "Walk": (24, walk), "Hit": (16, hit)})

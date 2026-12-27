"""Hellhound: art/hellhound/draft.png (Hound look A) as a rigged asset.

Shapes use the draft's own axes (tools/hound-drafts.mjs, hellhound()): x right, y up, z to the nose.
P() turns them into Blender's. Pairs are modeled on +X only.
"""

import sys

sys.path.insert(0, "tools")
from math import acos, atan2, cos, degrees, hypot, pi, sin, sqrt

import bpy
from mathutils import Euler, Matrix, Vector
from asset_pipeline import bone, finish, start, uneven

RED, LIGHT, DEEP = "#9c3650", "#b84c63", "#54203a"
COAL, EMBER, PALE = "#2f1f2e", "#ff9a3c", "#ffdf7a"
FRAME = Matrix()  # The space parts are modeled in. The head has its own.


def P(x, y, z):
    return Vector((x, -z, y))


def skin(name, owner, rings, colors):
    """Closed solid from rings of points. A ring of one point is a tip.

    colors: one color, a list with one for each section, or a function of (section, side).
    """
    pick = colors if callable(colors) else lambda k, j: colors if isinstance(colors, str) else colors[min(k, len(colors) - 1)]
    points, index = [], []
    for ring in rings:
        index.append(range(len(points), len(points) + len(ring)))
        points += [P(*(FRAME @ Vector(p))) for p in ring]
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


def bend(points, steps):
    """Smooth curve through the points (Catmull-Rom), radius included."""
    p = [Vector(q) for q in points]
    p = [p[0] * 2 - p[1], *p, p[-1] * 2 - p[-2]]
    out = []
    for i in range(1, len(p) - 2):
        for s in range(steps):
            t = s / steps
            a, b, c, d = p[i - 1 : i + 3]
            out.append(tuple(0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t**2 + (3 * b - a - 3 * c + d) * t**3)))
    return [*out, tuple(points[-1])]


def trunk(name, owner, rings, colors, n=10, flat=False):
    """Mass lying along z. Rings: (z, half width, half height, y). flat: a face on top, not a ridge."""
    turn = [(j + flat / 2) / n * 2 * pi for j in range(n)]
    return skin(name, owner, [[(sin(a) * w, y + cos(a) * h, z) for a in turn] for z, w, h, y in rings], colors)


start()

# ---- Trunk: hips and chest overlap at the waist, where the spine bends.
trunk("Hips", "Pelvis", [(-0.86, 0.13, 0.14, 0.93), (-0.76, 0.25, 0.23, 0.92), (-0.55, 0.32, 0.28, 0.91), (-0.3, 0.27, 0.235, 0.94), (-0.05, 0.2, 0.17, 0.96)], RED, 8)
trunk("Chest", "Spine", [(-0.36, 0.2, 0.17, 0.95), (-0.24, 0.29, 0.255, 0.95), (0.08, 0.38, 0.35, 0.96), (0.38, 0.49, 0.42, 1.0), (0.62, 0.42, 0.37, 1.05), (0.8, 0.22, 0.22, 1.14)], [RED, RED, RED, LIGHT, RED])
tube("Neck", "Neck", [(0, 1.08, 0.36, 0.41), (0, 1.27, 0.62, 0.35), (0, 1.37, 0.84, 0.27)], RED, 10)

# ---- Head, in its own space from the middle of the skull.
SKULL = (0, 1.42, 0.86)
FRAME = Matrix.Translation(SKULL) @ Matrix.Rotation(0.12, 4, "X") @ Matrix.Scale(0.92, 4)
TIP = 0.72
trunk("Skull", "Head", [(-0.36, 0.2, 0.19, 0.02), (-0.14, 0.4, 0.32, 0.04), (0.14, 0.39, 0.29, 0.03), (0.33, 0.27, 0.2, -0.02), (0.42, 0.21, 0.15, -0.06), (TIP - 0.1, 0.18, 0.125, -0.08), (TIP, 0.11, 0.08, -0.07)], [RED, LIGHT, RED, RED, LIGHT, RED], flat=True)
trunk("Nose", "Head", [(TIP - 0.1, 0.09, 0.05, -0.01), (TIP + 0.02, 0.1, 0.065, -0.025), (TIP + 0.06, 0.07, 0.045, -0.03)], COAL, 6, flat=True)
trunk("Throat", "Head", [(0.0, 0.21, 0.12, -0.2), (TIP - 0.16, 0.12, 0.08, -0.22)], COAL, 8, flat=True)
bar = lambda name, ends, color: skin(name, "Head", ends, color)


def eye(x, y, z, w, h, slant, turn):
    """Slanted glowing slit in a dark rim. The inner end is low."""
    for name, grow, front, color in (("Eye rim", 0.035, 0, COAL), ("Eye", 0, 0.03, PALE)):
        a, b = x - w / 2 - grow, x + w / 2 + grow
        end = lambda q, dy, hh, dz: [(q, y + dy - hh, z + dz - 0.1), (q, y + dy - hh, z + dz + front), (q, y + dy + hh, z + dz + front), (q, y + dy + hh, z + dz - 0.1)]
        bar(name, [end(a, -slant / 2, h * 0.35 + grow, 0), end((a + b) / 2, 0, h / 2 + grow, -w * turn * 0.4), end(b, slant / 2, h * 0.3 + grow, -w * turn)], color)


eye(0.22, 0.1, 0.36, 0.24, 0.115, 0.1, 0.4)
bar("Brow", [[(x, y, z - 0.25), (x, y, z), (x, y + t, z - 0.05), (x, y + t, z - 0.27)]
             for x, y, z, t in ((-0.02, 0.05, 0.43, 0.15), (0.2, 0.17, 0.405, 0.12), (0.4, 0.27, 0.2, 0.08))], DEEP)
HORN = bend([(0.2, 0.2, -0.04, 0.125), (0.44, 0.34, -0.14, 0.115), (0.6, 0.55, -0.24, 0.085), (0.6, 0.74, -0.22, 0.055)], 4)
HORN = [(*p[:3], p[3] + (0.036 if k in (2, 4) else 0)) for k, p in enumerate(HORN) if k not in (7, 9, 11)]  # two raised rings at the root
tube("Horn", "Head", HORN, COAL, 7)
tube("Horn tip", "Head", [(0.605, 0.68, -0.23, 0.082), (0.585, 0.81, -0.195, 0.058), (0.5, 0.94, -0.11, 0)], EMBER, 7)
tube("Ear", "Head", [(0.3, 0.1, -0.12, 0.06, 0.13), (0.55, 0.17, -0.32, 0.045, 0.1), (0.8, 0.27, -0.5, 0)], RED, 6)
fang = lambda name, owner, x, y, z, h, r: tube(name, owner, [(x, y, z, r), (x, y + h * 0.5, z + 0.015, r * 0.75), (x, y + h, z + 0.03, 0)], PALE, 5)
fang("Fang", "Head", 0.155, -0.12, TIP - 0.14, -0.28, 0.058)
fang("Back fang", "Head", 0.185, -0.15, 0.4, -0.16, 0.045)

LOW = lambda z: -0.26 - (z - 0.05) * 0.44
trunk("Jaw", "Jaw", [(-0.12, 0.22, 0.12, -0.2), (0.2, 0.225, 0.095, LOW(0.2) - 0.04), (0.5, 0.16, 0.08, LOW(0.5) - 0.02), (0.68, 0.1, 0.055, LOW(0.66) - 0.005)], DEEP, 8, flat=True)
fang("Lower fang", "Jaw", 0.08, LOW(0.6) + 0.02, 0.6, 0.19, 0.042)
HINGE = FRAME @ Vector((0, -0.2, 0.0))
FRAME = Matrix()


# ---- Legs.
def paw(owner, x, z, k, long):
    mass("Paw", owner, [(0, 0.23 * k, 0.24 * k), (0.14 * k, 0.25 * k, 0.26 * k), (0.32 * k, 0.17 * k, 0.17 * k, -0.05 * k)], COAL, 8, x, z)
    for i in (-1, 0, 1):
        at = lambda f, h, r: (x + (i * 0.17 + i * f * 0.22) * k, h * k, z + (0.12 + f) * k, r * k)
        tube("Toe", owner, [at(0, 0.14, 0.11), at(0.16, 0.17, 0.115), at(0.27, 0.13, 0.09)], COAL, 6)
        tube("Claw", owner, [at(0.2, 0.15, 0.085), at(0.24 + 0.14 * long, 0.19, 0.078), at(0.24 + 0.3 * long, 0.12, 0.05), at(0.24 + 0.4 * long, 0.01, 0)], EMBER, 5)


SHOULDER, ELBOW, WRIST = (0.46, 1.04, 0.38), (0.57, 0.66, 0.26), (0.66, 0.27, 0.4)
mass("Foreleg", "Shoulder.L", [(0.56, 0.12, 0.13, -0.11, 0.13), (0.79, 0.175, 0.2, -0.07, 0.085), (0.92, 0.215, 0.255, -0.02, 0.04), (1.08, 0.24, 0.29, 0.01, 0), (1.27, 0.14, 0.17, 0, -0.06)], [DEEP, RED, RED, LIGHT], 8, 0.46, 0.38)
tube("Lower foreleg", "Elbow.L", [(0.57, 0.74, 0.23, 0.1), (0.575, 0.64, 0.25, 0.16), (0.62, 0.45, 0.33, 0.135), (0.66, 0.2, 0.42, 0.125)], COAL, 8)
paw("Grip.L", 0.66, 0.45, 0.88, 1.2)

HIP, KNEE, HOCK = (0.32, 0.86, -0.58), (0.37, 0.6, -0.4), (0.39, 0.38, -0.78)
mass("Haunch", "Hip.L", [(0.48, 0.1, 0.11, 0.13, 0.05), (0.62, 0.15, 0.18, 0.14, 0.04), (0.84, 0.2, 0.26, 0.02, 0.01), (1.04, 0.13, 0.18, -0.02, -0.05)], [RED, RED, LIGHT], 8, 0.32, -0.58)
tube("Shin", "Knee.L", [(0.37, 0.64, -0.42, 0.08), (0.375, 0.53, -0.56, 0.115), (0.39, 0.36, -0.8, 0.075)], DEEP, 7)
tube("Hock", "Foot.L", [(0.39, 0.47, -0.86, 0.05), (0.39, 0.37, -0.79, 0.1), (0.4, 0.12, -0.66, 0.105)], COAL, 7)
paw("Foot.L", 0.4, -0.6, 0.72, 0.85)

# ---- Spine spikes and tail.
for owner, y, z, h in (("Neck", 1.53, 0.52, 0.29), ("Neck", 1.42, 0.27, 0.32), ("Spine", 1.25, 0.08, 0.3), ("Spine", 1.15, -0.18, 0.26), ("Pelvis", 1.13, -0.46, 0.23)):
    tube("Spike", owner, [(0, y - 0.09, z + 0.04, 0.095), (0, y + h * 0.3, z - h * 0.28, 0.07), (0, y + h * 0.72, z - h, 0)], EMBER, 6)
uneven(tube("Tail", "Tail", bend([(0, 0.94, -0.74, 0.12), (0.05, 0.92, -1.0, 0.085), (0.17, 1.1, -1.2, 0.06), (0.21, 1.4, -1.22, 0.045)], 2), [RED, RED, DEEP, DEEP, COAL], 7))
uneven(tube("Tail blade", "Tail", [(0.21, 1.33, -1.22, 0.03), (0.21, 1.46, -1.22, 0.15, 0.1), (0.21, 1.76, -1.18, 0)], EMBER, 4))

# ---- Skeleton.
BONES = {
    "Pelvis": (None, P(0, 0.92, -0.55)),
    "Spine": ("Pelvis", P(0, 0.96, -0.2)),
    "Neck": ("Spine", P(0, 1.1, 0.48)),
    "Head": ("Neck", P(0, 1.36, 0.76)),
    "Jaw": ("Head", P(*HINGE)),
    "Tail": ("Pelvis", P(0, 0.94, -0.78)),
}
FORE, HIND = ("Spine", "Shoulder", "Elbow", "Grip"), ("Pelvis", "Hip", "Knee", "Foot")
for (root, *leg), joints in ((FORE, (SHOULDER, ELBOW, WRIST)), (HIND, (HIP, KNEE, HOCK))):
    for side, s in ((".L", 1), (".R", -1)):
        above = root
        for name, (x, y, z) in zip(leg, joints):
            BONES[name + side] = (above, P(s * x, y, z))
            above = name + side


# ---- Motion.
class Body:
    """Sets a pose and knows where each bone went, so that legs can reach for the ground."""

    def __init__(self, pose):
        self.pose, self.at = pose, {}

    def set(self, name, x=0, y=0, z=0, move=(0, 0, 0)):
        self.pose(name, x, y, z, move=move)
        parent, head = BONES[name]
        turn = Euler([v * pi / 180 for v in (x, y, z)]).to_matrix().to_4x4()
        self.at[name] = (self.at[parent] if parent else Matrix()) @ Matrix.Translation(head + Vector(move)) @ turn @ Matrix.Translation(-head)

    def reach(self, leg, side, move=(0, 0, 0), turn=(0, 0, 0)):
        """Bend a leg so that its foot stands `move` tiles from its rest place, turned by `turn` degrees."""
        root, upper, lower, foot = leg[0], *(name + side for name in leg[1:])
        top, mid, end = (BONES[name][1] for name in (upper, lower, foot))
        want = self.at[root].inverted() @ (end + Vector(move)) - top
        # Tilt sideways first, then solve the two lengths in the leg's own plane.
        out = end.x - top.x
        down = sqrt(want.x**2 + want.z**2 - out**2)
        a, b = hypot(mid.y - top.y, mid.z - top.z), hypot(end.y - mid.y, end.z - mid.z)
        far = hypot(want.y, down)
        assert far < a + b, f"{upper} too short: {far:.3f} of {a + b:.3f}"
        # Elbows point back, stifles point forward.
        bend = acos((a**2 + far**2 - b**2) / (2 * a * far)) * (1 if leg is FORE else -1)
        first = atan2(want.y, down) + bend
        second = atan2(want.y - a * sin(first), down - a * cos(first))
        rest = lambda p, q: atan2(q.y - p.y, p.z - q.z)
        first, second = first - rest(top, mid), second - rest(mid, end)
        self.set(upper, degrees(first), degrees(atan2(out, down) - atan2(want.x, -want.z)))
        self.set(lower, degrees(second - first))
        flat = Euler([v * pi / 180 for v in turn]).to_matrix()
        self.set(foot, *(degrees(v) for v in (self.at[lower].to_3x3().inverted() @ flat).to_euler()))


def idle(pose, t):
    body, breath, late = Body(pose), sin(2 * pi * t), sin(2 * pi * t - 0.9)
    body.set("Pelvis", move=(0, 0, -0.03 - 0.01 * breath))
    body.set("Spine", 1.5 + 1.8 * breath)
    body.set("Neck", 2 * late)
    body.set("Head", 1.5 * late, 0, 5 * late)
    body.set("Jaw", 3 + 3 * breath)
    body.set("Tail", 4 * late, 0, 13 * breath)
    for leg in (FORE, HIND):
        for side in (".L", ".R"):
            body.reach(leg, side)


def walk(pose, t):
    # 0.64 tiles a loop, like the Imp: a planted paw goes back in a straight, even line.
    body, u = Body(pose), 2 * pi * t
    body.set("Pelvis", 0, 3 * cos(u), 4 * cos(u), move=(0, 0, -0.07 + 0.02 * cos(2 * u)))
    body.set("Spine", 4 + 1.5 * cos(2 * u), -4 * cos(u), -8 * cos(u))
    body.set("Neck", 4 - 3 * cos(2 * u + 0.6))
    body.set("Head", -5 + 2 * cos(2 * u), 0, 5 * cos(u))
    body.set("Jaw", 4 + 3 * cos(2 * u))
    body.set("Tail", 6 * cos(2 * u), 0, 16 * sin(u))
    for leg, side, phase in ((FORE, ".L", t), (HIND, ".R", t), (FORE, ".R", (t + 0.5) % 1), (HIND, ".L", (t + 0.5) % 1)):
        if phase <= 0.5:
            body.reach(leg, side, (0, -0.16 + 0.64 * phase, 0))
        else:
            f = 2 * phase - 1
            body.reach(leg, side, (0, 0.16 - 0.32 * f, 0.22 * sin(pi * f)), (14 * sin(pi * f) ** 2, 0, 0))


# Rest, load, contact, follow through. Angles; the first row moves the hips, the paw rows move and turn the right paw.
HIT = {
    "Move": ((0, 0, 0), (0, 0.07, -0.15), (0, -0.2, -0.06), (0, -0.22, -0.08)),
    "Pelvis": ((0, 0, 0), (-2, 0, 0), (4, 0, 0), (5, 0, 0)),
    "Spine": ((0, 0, 0), (-7, 0, -14), (4, 0, 14), (9, 0, 17)),
    "Neck": ((0, 0, 0), (-12, 0, 6), (6, 0, -2), (10, 0, -6)),
    "Head": ((0, 0, 0), (-4, 0, 8), (-6, 0, -8), (-4, 0, -9)),
    "Jaw": ((0, 0, 0), (22, 0, 0), (-14, 0, 0), (-10, 0, 0)),
    "Tail": ((0, 0, 0), (-14, 0, 14), (16, 0, -18), (10, 0, -22)),
    "Paw move": ((0, 0, 0), (-0.22, -0.05, 0.62), (0.0, -0.62, 0.55), (0.42, -0.46, 0.2)),
    "Paw turn": ((0, 0, 0), (-55, 0, -25), (-22, 0, 15), (8, 0, 35)),
}
HIT_TIMES = (0, 4 / 16, 8 / 16, 10 / 16, 1)


def hit(pose, t):
    k = max(i for i in range(4) if t >= HIT_TIMES[i])
    f = (t - HIT_TIMES[k]) / (HIT_TIMES[k + 1] - HIT_TIMES[k])
    f = f * f * (3 - 2 * f)
    now = {name: (1 - f) * Vector(keys[k]) + f * Vector(keys[(k + 1) % 4]) for name, keys in HIT.items()}
    body = Body(pose)
    body.set("Pelvis", *now["Pelvis"], move=now["Move"])
    for name in ("Spine", "Neck", "Head", "Jaw", "Tail"):
        body.set(name, *now[name])
    for leg, side in ((FORE, ".L"), (HIND, ".L"), (HIND, ".R")):
        body.reach(leg, side)
    body.reach(FORE, ".R", now["Paw move"], now["Paw turn"])


finish("hellhound", [RED, LIGHT, DEEP, COAL, EMBER, PALE], max_triangles=3000, bones=BONES,
       clips={"Idle": (48, idle), "Walk": (24, walk), "Hit": (16, hit)})

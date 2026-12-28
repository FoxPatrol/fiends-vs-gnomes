"""Demon Imp: art/imp-demon/draft.png as a rigged asset.

Shapes use the draft's own axes (tools/imp-drafts.mjs, demon()): x right, y up, z to the viewer.
P() turns them into Blender's. Pairs are modeled on +X only.
"""

import sys

sys.path.insert(0, "tools")
from math import acos, atan2, cos, degrees, hypot, pi, sin

import bpy
from mathutils import Vector
from asset_pipeline import bone, finish, start, uneven

RED, LIGHT, DEEP = "#9c3650", "#b84c63", "#54203a"
COAL, EMBER, PALE = "#2f1f2e", "#ff9a3c", "#ffdf7a"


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


def box(name, owner, x, y, z, w, h, d, color):
    corners = [(-1, -1), (1, -1), (1, 1), (-1, 1)]
    return skin(name, owner, [[(x + i * w / 2, y + j * h / 2, q) for i, j in corners] for q in (z - d / 2, z + d / 2)], color)


start()

# ---- Torso: one loft. Its front columns carry chest and belly, so no plate is stuck on.
TURN = [0, 27, 58, 92, 128, 158, 180]  # degrees from the front to the spine
PEC = 1.57
TORSO = [  # y, half width, half depth, z shift, push for each angle
    (0.90, 0.25, 0.20, -0.02, (1, 1, 1, 1, 1, 1, 1)),
    (1.08, 0.29, 0.23, 0.00, (0.94, 1.05, 1, 1, 1, 1.05, 0.95)),
    (1.25, 0.37, 0.28, 0.05, (0.80, 1.12, 0.98, 1, 1, 1.05, 0.9)),
    (1.37, 0.44, 0.33, 0.09, (0.84, 1.24, 1.10, 1, 1, 1.05, 0.9)),
    (1.50, 0.54, 0.33, 0.10, (0.80, 0.98, 0.93, 1, 1, 1.06, 0.88)),
    (PEC, 0.59, 0.41, 0.12, (0.74, 1.16, 1.10, 1, 1, 1.06, 0.88)),
    (1.77, 0.66, 0.38, 0.12, (0.70, 1.08, 1.05, 1, 1.05, 1.08, 0.88)),
    (1.97, 0.50, 0.32, 0.10, (0.92, 1, 1, 1, 1.05, 1.08, 0.95)),
    (2.09, 0.25, 0.20, 0.14, (1, 1, 1, 1, 1, 1, 1)),
]


def torso_ring(y, w, d, dz, push):
    # The lower edge of the chest rises to the middle and to the armpits.
    rise = (0.05, 0, 0.05, 0.03, 0, 0, 0) if y == PEC else [0] * 7
    half = [(sin(a * pi / 180) * w * m, y + up, dz + cos(a * pi / 180) * d * m) for a, m, up in zip(TURN, push, rise)]
    return half + [(-x, h, z) for x, h, z in half[-2:0:-1]]


def torso_color(k, j):
    column = min(j, 11 - j)
    if k == 0:
        return DEEP
    if (k in (3, 5) and column < 2) or (k == 2 and column < 1) or (k == 6 and column in (2, 3)):
        return LIGHT
    return RED


skin("Torso", "Spine", [torso_ring(*r) for r in TORSO], torso_color)
tube("Neck", "Spine", [(0, 1.86, 0.1, 0.27, 0.24), (0, 2.02, 0.3, 0.23, 0.2), (0, 2.08, 0.46, 0.2, 0.17)], RED, 7)
for y, z, l in ((1.99, -0.2, 0.26), (1.77, -0.24, 0.32), (1.52, -0.2, 0.28), (1.29, -0.17, 0.2)):
    tube("Back spike", "Spine", [(0, y, z + 0.08, 0.1), (0, y + 0.13, z - l, 0)], EMBER, 5)

# ---- Hips and what he wears.
mass("Hips", "Pelvis", [(0.68, 0.15, 0.13), (0.8, 0.29, 0.23), (1.0, 0.3, 0.25)], DEEP, 8, 0, -0.02)
mass("Belt", "Pelvis", [(0.86, 0.35, 0.29), (0.89, 0.385, 0.32), (1.0, 0.385, 0.32), (1.04, 0.34, 0.275)], COAL, 10, 0, -0.01)
box("Buckle frame", "Pelvis", 0, 0.94, 0.31, 0.25, 0.22, 0.09, COAL)
box("Buckle", "Pelvis", 0, 0.94, 0.34, 0.16, 0.14, 0.09, EMBER)
for z, d in ((0.29, 0.03), (-0.31, -0.03)):
    skin("Loincloth", "Pelvis", [
        [(-w, y, z + o), (w, y, z + o), (w, y, z + o + d), (-w, y, z + o + d)]
        for y, w, o in ((0.92, 0.19, 0), (0.66, 0.15, d), (0.4, 0.075, d / 2))
    ], DEEP)
tube("Stud", "Pelvis", [(0.205, 0.945, 0.215, 0.06), (0.24, 0.945, 0.275, 0.05), (0.258, 0.945, 0.305, 0)], EMBER, 4)

# ---- Head: wedge skull, jaw, four teeth, slit eyes under one heavy brow.
mass("Skull", "Head", [(1.8, 0.14, 0.13, 0.15), (1.91, 0.3, 0.27, 0.07), (2.1, 0.385, 0.355), (2.32, 0.345, 0.325, -0.04), (2.45, 0.17, 0.17, -0.07)], [DEEP, RED, RED, LIGHT], 10, 0, 0.56)
mass("Jaw", "Head", [(1.77, 0.15, 0.1), (1.87, 0.27, 0.18), (1.995, 0.23, 0.155, -0.02)], [DEEP, RED], 8, 0, 0.82)
box("Mouth", "Head", 0, 1.925, 0.975, 0.37, 0.06, 0.07, COAL)
for x in (0.047, 0.137):
    tube("Tooth", "Head", [(x, 1.955, 0.995, 0.04), (x, 1.85, 1.015, 0)], PALE, 4)


def eye(name, color, grow, front):
    x, y, z, w, h, slant = 0.175, 2.135, 0.935, 0.215, 0.095, 0.12

    def end(q, dy, half, dz):
        return [(q, y + dy - half, z + dz + front - 0.1), (q, y + dy - half, z + dz + front),
                (q, y + dy + half, z + dz + front - 0.02), (q, y + dy + half, z + dz + front - 0.12)]

    a, b = x - w / 2 - grow, x + w / 2 + grow
    skin(name, "Head", [end(a, -slant / 2, h * 0.35 + grow, 0), end((a + b) / 2, 0, h / 2 + grow, -0.035),
                        end(b, slant / 2, h * 0.3 + grow, -0.14)], color)


eye("Socket", COAL, 0.035, 0)
eye("Eye", PALE, 0, 0.025)
skin("Brow", "Head", [
    [(x, y, z - 0.25), (x, y, z), (x, y + t, z - 0.05), (x, y + t, z - 0.27)]
    for x, y, z, t in ((-0.03, 2.12, 0.975, 0.13), (0.2, 2.215, 0.925, 0.115), (0.35, 2.29, 0.71, 0.08))
], DEEP)
HORN = bend([(0.2, 2.3, 0.52, 0.13), (0.5, 2.44, 0.45, 0.115), (0.69, 2.67, 0.36, 0.085), (0.705, 2.92, 0.35, 0.05), (0.58, 3.12, 0.43, 0.001)], 2)
# Two carved bands near the root: swell, notch, swell, notch.
root = [tuple(Vector(HORN[0]).lerp(Vector(HORN[2]), t)[:3]) + (r,) for t, r in ((0, 0.135), (0.32, 0.152), (0.46, 0.112), (0.62, 0.146), (0.76, 0.11))]
HORN = [*root, *HORN[2:-1], (*HORN[-1][:3], 0)]
tube("Horn", "Head", HORN, lambda k, j: EMBER if k >= len(HORN) - 3 else COAL, 7)
tube("Ear", "Head", [(0.3, 2.09, 0.5, 0.07, 0.1), (0.55, 2.14, 0.37, 0.035, 0.065), (0.76, 2.21, 0.24, 0)], [RED, RED], 5)

# ---- Arm: shoulder and upper arm in one loft, forearm thick at the elbow and slim at the wrist.
tube("Upper arm", "Shoulder.L", [
    (0.47, 1.87, 0.1, 0.15), (0.6, 1.86, 0.1, 0.25), (0.75, 1.75, 0.09, 0.265), (0.8, 1.61, 0.07, 0.185),
    (0.845, 1.45, 0.04, 0.185), (0.888, 1.2, 0.0, 0.135)], [LIGHT, LIGHT, RED, RED, DEEP], 8)
tube("Forearm", "Elbow.L", [
    (0.89, 1.27, -0.06, 0.1), (0.895, 1.19, 0.0, 0.17), (0.885, 1.04, 0.12, 0.205), (0.855, 0.89, 0.27, 0.15), (0.827, 0.76, 0.43, 0.115)], COAL, 8)
tube("Elbow spike", "Elbow.L", [(0.9, 1.18, -0.04, 0.095), (0.95, 1.29, -0.3, 0)], COAL, 5)

# ---- Hand: broad palm, three fingers and a thumb, each a knuckle with a thick hooked claw.
HX, HY, HZ = 0.815, 0.69, 0.53
tube("Palm", "Grip.L", [
    (HX + 0.01, HY + 0.09, HZ - 0.16, 0.12, 0.11), (HX, HY + 0.05, HZ - 0.03, 0.22, 0.15),
    (HX, HY + 0.01, HZ + 0.12, 0.265, 0.13), (HX, HY - 0.01, HZ + 0.2, 0.22, 0.09)], COAL, 8)


def finger(ox, oz, lean, size, drop=0):
    def at(f, h, r):
        return (HX + ox + lean * f, HY + h - drop, HZ + oz + f, r * size) if r else (HX + ox + lean * f, HY + h - drop, HZ + oz + f, 0)

    tube("Finger", "Grip.L", [at(0, 0.02, 0.09), at(0.15, 0.06, 0.125), at(0.3, -0.03, 0.1)], COAL, 6)
    tube("Claw", "Grip.L", [at(0.23, 0.01, 0.09), at(0.33, -0.035, 0.112), at(0.5, -0.115, 0.092), at(0.62, -0.27, 0.058), at(0.635, -0.47, 0)], EMBER, 5)


finger(-0.18, 0.12, -0.16, 1)
finger(0, 0.15, 0.03, 1.05)
finger(0.18, 0.12, 0.22, 1)
finger(-0.2, -0.06, -0.3, 0.85, 0.05)

# ---- Goat leg: thick thigh, knee forward, hock back, clawed foot.
tube("Thigh", "Thigh.L", [(0.17, 0.98, -0.02, 0.13), (0.23, 0.87, 0.02, 0.235), (0.275, 0.72, 0.1, 0.225), (0.302, 0.55, 0.165, 0.135)], [RED, RED, DEEP, DEEP], 8)
tube("Shin", "Shin.L", [(0.3, 0.64, 0.19, 0.1), (0.305, 0.55, 0.13, 0.145), (0.315, 0.42, -0.03, 0.125), (0.32, 0.32, -0.14, 0.11), (0.325, 0.2, -0.09, 0.09), (0.33, 0.1, -0.02, 0.1)], COAL, 7)
FX, FZ = 0.33, 0.04
mass("Foot", "Boot.L", [(0, 0.185, 0.23), (0.09, 0.2, 0.245), (0.23, 0.12, 0.14, -0.06)], COAL, 8, FX, FZ)
for i in (-1, 0, 1):
    q = FX + i * 0.122
    tube("Toe", "Boot.L", [(q, 0.08, FZ + 0.1, 0.08), (q + i * 0.03, 0.085, FZ + 0.29, 0.078)], COAL, 5)
    tube("Toe claw", "Boot.L", [(q + i * 0.03, 0.09, FZ + 0.25, 0.06), (q + i * 0.045, 0.085, FZ + 0.38, 0.052), (q + i * 0.055, 0.015, FZ + 0.56, 0)], EMBER, 5)

# ---- Tail, to his left only.
uneven(tube("Tail root", "Tail1", [(0, 0.96, -0.2, 0.13), (0.03, 0.8, -0.36, 0.105), (0.12, 0.63, -0.54, 0.088), (0.335, 0.495, -0.795, 0.068)], [RED, RED, DEEP], 6))
uneven(tube("Tail end", "Tail2", [(0.3, 0.505, -0.76, 0.076), (0.47, 0.56, -0.88, 0.064), (0.58, 0.72, -0.93, 0.055), (0.62, 0.96, -0.92, 0.042)], COAL, 6))
uneven(tube("Tail blade", "Tail2", [(0.62, 0.9, -0.92, 0.03), (0.62, 1.03, -0.92, 0.14, 0.09), (0.62, 1.32, -0.9, 0)], EMBER, 4))

# ---- Skeleton.
HIP, KNEE, ANKLE = (0.21, 0.9, 0.0), (0.302, 0.56, 0.15), (0.33, 0.12, -0.02)
BONES = {
    "Pelvis": (None, P(0, 0.94, -0.02)),
    "Spine": ("Pelvis", P(0, 1.02, 0)),
    "Head": ("Spine", P(0, 2.02, 0.32)),
    "Tail1": ("Pelvis", P(0, 0.92, -0.2)),
    "Tail2": ("Tail1", P(0.32, 0.5, -0.78)),
}
for name, parent, at in (("Shoulder", "Spine", (0.62, 1.8, 0.09)), ("Elbow", "Shoulder", (0.89, 1.2, 0)), ("Grip", "Elbow", (0.825, 0.77, 0.42)),
                         ("Thigh", "Pelvis", HIP), ("Shin", "Thigh", KNEE), ("Boot", "Shin", ANKLE)):
    for side, s in ((".L", 1), (".R", -1)):
        BONES[name + side] = (parent + side if parent + ".L" in BONES else parent, P(s * at[0], *at[1:]))

# ---- Motion. Leg angles are measured from straight down, positive to the back, like pose() turns them.
swing_of = lambda a, b: atan2(a[2] - b[2], a[1] - b[1])
THIGH, SHIN = hypot(HIP[1] - KNEE[1], HIP[2] - KNEE[2]), hypot(KNEE[1] - ANKLE[1], KNEE[2] - ANKLE[2])
THIGH0, SHIN0 = swing_of(HIP, KNEE), swing_of(KNEE, ANKLE)


def plant(pose, side, back=0.0, lift=0.0, sink=0.0, pitch=0.0):
    """Put a foot `back` tiles behind its rest place and `lift` above it, with the hips `sink` lower."""
    y, down = HIP[2] - ANKLE[2] + back, HIP[1] - ANKLE[1] - sink - lift
    reach = hypot(y, down)
    assert reach < THIGH + SHIN, f"Leg too short: {reach:.3f}"
    thigh = atan2(y, down) - acos((THIGH**2 + reach**2 - SHIN**2) / (2 * THIGH * reach))
    shin = atan2(y - THIGH * sin(thigh), down - THIGH * cos(thigh))
    pose("Thigh" + side, degrees(thigh - THIGH0))
    pose("Shin" + side, degrees(shin - SHIN0 - thigh + THIGH0))
    pose("Boot" + side, pitch - degrees(shin - SHIN0))


def idle(pose, t):
    breath, late = sin(2 * pi * t), sin(2 * pi * t - 0.9)
    sink = 0.02 + 0.012 * breath
    pose("Pelvis", move=(0, 0, -sink))
    pose("Spine", 3 + 2.2 * breath)
    pose("Head", -2 - 2.6 * late)
    for side, s in ((".L", 1), (".R", -1)):
        pose("Shoulder" + side, -3 - 2 * late, s * -2.5 * breath)
        # Forearms a little up, so that the longest War Claws stay above the ground.
        pose("Elbow" + side, -7 - 3 * late)
        pose("Grip" + side, 5 * sin(2 * pi * t - 1.6 + 0.5 * s), 0, s * 3 * late)
        plant(pose, side, sink=sink)
    pose("Tail1", 0, 0, 5 * breath)
    pose("Tail2", 0, 12 * late, 10 * late)


def walk(pose, t):
    # 0.64 tiles a loop, like the Thrall: the planted foot goes back in a straight, even line.
    u = 2 * pi * t
    sink = 0.075 + 0.02 * cos(2 * u)
    pose("Pelvis", move=(0, 0, -sink))
    pose("Spine", 9, 0, 7 * cos(u))
    pose("Head", -7, 0, -6 * cos(u))
    for side, s, phase in ((".L", 1, t), (".R", -1, (t + 0.5) % 1)):
        if phase <= 0.5:
            plant(pose, side, back=-0.16 + 0.64 * phase, sink=sink)
        else:
            f = 2 * phase - 1
            plant(pose, side, back=0.16 - 0.32 * f, lift=0.15 * sin(pi * f), sink=sink, pitch=14 * sin(pi * f) ** 2)
        # Arm back when its leg is in front.
        pose("Shoulder" + side, s * 17 * cos(u) - 12, s * -4)
        pose("Elbow" + side, -9 - s * 13 * cos(u))
        pose("Grip" + side, s * 8 * sin(u))
    pose("Tail1", 0, 0, -9 * cos(u))
    pose("Tail2", 0, 0, -14 * cos(u - 0.8))


HIT = {  # bone: angles at rest, load, contact, follow through
    "Spine": ((0, 0, 0), (-6, 0, -26), (12, 0, 22), (13, 0, 30)),
    "Head": ((0, 0, 0), (4, 0, 22), (-9, 0, -18), (-9, 0, -24)),
    "Shoulder.R": ((0, 0, 0), (-26, 84, -38), (-72, 22, 0), (-52, 10, 26)),
    "Elbow.R": ((0, 0, 0), (-50, 0, -10), (18, 0, 0), (10, 0, 0)),
    "Grip.R": ((0, 0, 0), (-20, 0, 0), (5, 0, 8), (24, 0, 14)),
    "Shoulder.L": ((0, 0, 0), (-18, -8, 0), (18, -34, 0), (22, -38, 0)),
    "Elbow.L": ((0, 0, 0), (-14, 0, 0), (-38, 0, 0), (-42, 0, 0)),
    "Tail1": ((0, 0, 0), (0, 0, 12), (0, 0, -14), (0, 0, -16)),
    "Tail2": ((0, 0, 0), (0, 0, 8), (0, 0, -16), (0, 0, -22)),
}
HIT_SINK = (0, 0.03, 0.09, 0.09)
HIT_TIMES = (0, 4 / 16, 8 / 16, 10 / 16, 1)


def hit(pose, t):
    k = max(i for i in range(4) if t >= HIT_TIMES[i])
    f = (t - HIT_TIMES[k]) / (HIT_TIMES[k + 1] - HIT_TIMES[k])
    f = f * f * (3 - 2 * f)
    blend = lambda keys: (1 - f) * Vector(keys[k]) + f * Vector(keys[(k + 1) % 4])
    for name, keys in HIT.items():
        pose(name, *blend(keys))
    sink = blend([(s, 0) for s in HIT_SINK])[0]
    pose("Pelvis", move=(0, 0, -sink))
    for side in (".L", ".R"):
        plant(pose, side, sink=sink)


# tools/build_fiend.py imports the parts and the motion above.
if __name__ == "__main__":
    finish("imp-demon", [RED, LIGHT, DEEP, COAL, EMBER, PALE], max_triangles=3000, bones=BONES,
           clips={"Idle": (48, idle), "Walk": (24, walk), "Hit": (16, hit)})

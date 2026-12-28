"""Gnome: art/gnome/draft.png as a rigged builder. Pairs are modeled on +X only.

He holds the wrench in his own right hand (-X), so it and the pouch swap sides with the draft.
"""

import sys

sys.path.insert(0, "tools")
from math import cos, pi, radians, sin

import bpy
from mathutils import Euler, Vector
from asset_pipeline import bone, finish, paint, start, uneven

HAT, TUNIC, BEARD = "#4bddab", "#1f6e60", "#f0d9a2"
SKIN, LEATHER, BRASS = "#f0b07c", "#54301f", "#dc9f3e"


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
    return skin(name, owner, color, [
        [(x + sin(a) * w, y + dy - cos(a) * d, z) for a in turn] for z, w, d, dy in rings
    ])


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
    """Faceted ball with five rings, so it stays cheap and crisp."""
    spin = Euler([radians(a) for a in turn]).to_matrix()
    rings = []
    for z, r in ((-1, 0.35), (-0.6, 0.85), (0.1, 1), (0.7, 0.75), (1, 0.3)):
        rings.append([
            Vector(at) + spin @ Vector((sin(a) * r * size[0], -cos(a) * r * size[1], z * size[2]))
            for a in ((j + 0.5) / n * 2 * pi for j in range(n))
        ])
    return skin(name, owner, color, rings)


def plate(name, owner, color, outline, at, depth, turn=(0, 0, 0), bevel=0.012):
    """Outline in (x, z), pushed out along y to both sides of its place."""
    spin = Euler([radians(a) for a in turn]).to_matrix()
    n = len(outline)
    points = [Vector(at) + spin @ Vector((x, y, z)) for y in (-depth / 2, depth / 2) for x, z in outline]
    faces = [(j, (j + 1) % n, (j + 1) % n + n, j + n) for j in range(n)]
    faces += [tuple(reversed(range(n))), tuple(range(n, 2 * n))]
    return solid(name, owner, color, points, faces, bevel)


def held(obj):
    """Lean a wrench part forward around the fist, so the jaw clears the hat brim."""
    lean = Euler((radians(11), 0, radians(-6))).to_matrix()
    grip = Vector((X, Y, 0.405))
    for v in obj.data.vertices:
        v.co = grip + lean @ (v.co - grip)
    return uneven(obj)


def rect(w, h, cut=0.0):
    """Upright rectangle of half sizes, with its corners cut."""
    if not cut:
        return [(-w, -h), (w, -h), (w, h), (-w, h)]
    return [(-w + cut, -h), (w - cut, -h), (w, -h + cut), (w, h - cut),
            (w - cut, h), (-w + cut, h), (-w, h - cut), (-w, -h + cut)]


start()

# Boots and legs
tube("Leg", "Hip.L", TUNIC, [(0.145, 0.01, 0.36, 0.1), (0.15, 0.01, 0.17, 0.095)])
mass("Boot shaft", "Boot.L", LEATHER, [(0.05, 0.12, 0.13, 0), (0.17, 0.112, 0.12, 0.01)], 8, 0.155, 0.01)
mass("Boot cuff", "Boot.L", LEATHER, [(0.155, 0.125, 0.135, 0), (0.17, 0.14, 0.15, 0), (0.215, 0.14, 0.15, 0), (0.225, 0.12, 0.13, 0)], 8, 0.155, 0.02)
mass("Boot toe", "Boot.L", LEATHER, [(0.03, 0.125, 0.15, 0), (0.09, 0.125, 0.15, 0), (0.145, 0.085, 0.1, 0.03)], 8, 0.16, -0.12)
mass("Sole", "Boot.L", BRASS, [(0, 0.128, 0.205, 0), (0.035, 0.135, 0.212, 0)], 8, 0.16, -0.075)

# Tunic, belt, buckle
mass("Skirt", "Pelvis", TUNIC, [(0.2, 0.3, 0.25, 0), (0.215, 0.325, 0.275, 0), (0.25, 0.322, 0.272, 0), (0.42, 0.29, 0.245, 0)])
mass("Belt", "Pelvis", LEATHER, [(0.345, 0.305, 0.26, 0), (0.355, 0.33, 0.285, 0), (0.425, 0.325, 0.28, 0), (0.435, 0.29, 0.25, 0)])
mass("Torso", "Spine", TUNIC, [(0.38, 0.28, 0.235, 0), (0.56, 0.295, 0.25, 0), (0.76, 0.15, 0.13, 0.02)])
uneven(plate("Patch", "Spine", LEATHER, rect(0.075, 0.065, 0.02), (0.0, 0.24, 0.56), 0.08, (0, 14, 0)))
plate("Buckle", "Pelvis", BRASS, rect(0.085, 0.07, 0.02), (0, -0.29, 0.385), 0.06)
plate("Buckle hole", "Pelvis", LEATHER, rect(0.048, 0.034), (0, -0.31, 0.385), 0.05, bevel=0)

# Pouch, on his left hip
POUCH = (0.185, -0.27, 0.325)
uneven(plate("Pouch", "Pelvis", LEATHER, [(-0.055, -0.07), (0.055, -0.07), (0.07, -0.03), (0.062, 0.08), (-0.062, 0.08), (-0.07, -0.03)], POUCH, 0.12, (0, 0, 28), 0.02))
uneven(plate("Flap", "Pelvis", LEATHER, [(-0.045, -0.01), (0.045, -0.01), (0.078, 0.03), (0.074, 0.095), (-0.074, 0.095), (-0.078, 0.03)], (0.189, -0.278, 0.325), 0.145, (0, 0, 28), 0.012))
uneven(ball("Stud", "Pelvis", BRASS, (0.225, -0.35, 0.34), (0.03, 0.025, 0.03), 6))

# Arms and hands
tube("Sleeve", "Shoulder.L", TUNIC, [(0.2, 0.01, 0.72, 0.07), (0.265, 0.01, 0.69, 0.115), (0.335, 0, 0.6, 0.12), (0.365, -0.01, 0.5, 0.1), (0.365, -0.02, 0.45, 0.06)])
tube("Forearm", "Elbow.L", TUNIC, [(0.362, 0.04, 0.525, 0.07), (0.365, -0.02, 0.49, 0.09), (0.365, -0.13, 0.44, 0.085)])
tube("Cuff", "Elbow.L", LEATHER, [(0.365, -0.105, 0.45, 0.09), (0.365, -0.115, 0.446, 0.102), (0.365, -0.155, 0.429, 0.102), (0.365, -0.165, 0.425, 0.085)])
ball("Hand", "Elbow.L", SKIN, (0.365, -0.225, 0.405), (0.085, 0.09, 0.085))
ball("Thumb", "Elbow.L", SKIN, (0.295, -0.245, 0.45), (0.035, 0.05, 0.04), 6)

# Wrench, in his right hand
X, Y = -0.375, -0.235
held(plate("Shaft", "Grip.R", BRASS, rect(0.035, 0.39), (X, Y, 0.53), 0.06))
held(plate("Collar", "Grip.R", LEATHER, rect(0.05, 0.03), (X, Y, 0.85), 0.085))
held(plate("Pommel", "Grip.R", BRASS, rect(0.06, 0.045, 0.02), (X, Y, 0.16), 0.09))
half = [(0.04, -0.13), (0.115, -0.06), (0.125, 0.04), (0.1, 0.125), (0.05, 0.14), (0.052, 0.035), (0.028, 0)]
held(plate("Jaw", "Grip.R", BRASS, half + [(-x, z) for x, z in reversed(half)], (X, Y, 1.0), 0.1, bevel=0.01))

# Head and face
mass("Head", "Head", SKIN, [(0.7, 0.16, 0.15, 0), (0.78, 0.24, 0.22, 0), (0.92, 0.265, 0.245, 0), (1.06, 0.25, 0.235, 0)])
ball("Ear", "Head", SKIN, (0.275, 0.0, 0.89), (0.05, 0.05, 0.065), 6)
ball("Eye", "Head", LEATHER, (0.115, -0.235, 0.955), (0.046, 0.034, 0.056), 8, (0, 0, 12))
ball("Glint", "Head", BEARD, (0.131, -0.261, 0.978), (0.017, 0.01, 0.018), 5)
ball("Nose", "Head", SKIN, (0, -0.31, 0.875), (0.072, 0.075, 0.066))
mass("Beard", "Head", BEARD, [(0.43, 0.05, 0.05, -0.06), (0.64, 0.205, 0.15, -0.01), (0.8, 0.245, 0.15, 0.01), (0.87, 0.225, 0.11, 0.03)], 8, 0, -0.19)
tube("Moustache", "Head", BEARD, [(-0.02, -0.33, 0.8, 0.045), (0.08, -0.34, 0.785, 0.056), (0.175, -0.31, 0.81, 0.046), (0.245, -0.255, 0.885, 0.012)], 6)

# Hat, leaning back so the face shows from above
TILT = Euler((radians(-11), 0, 0)).to_matrix()


def hat(name, rings, n=10):
    """Rings: (x, z, radius, lean to +X in degrees), in the tilted space of the hat."""
    rows = []
    for x, z, r, lean in rings:
        spin = Euler((0, radians(lean), 0)).to_matrix()
        turn = [(j + 0.5) / n * 2 * pi for j in range(n)]
        rows.append([Vector((0, 0.03, 1.015)) + TILT @ (Vector((x, 0, z)) + spin @ Vector((sin(a) * r, -cos(a) * r * 0.94, 0))) for a in turn])
    uneven(skin(name, "Head", HAT, rows, "Team"))


hat("Brim", [(0, -0.02, 0.3, 0), (0, -0.005, 0.365, 0), (0, 0.065, 0.35, 0), (0, 0.08, 0.28, 0)])
hat("Cone", [(0, 0, 0.28, 0), (0, 0.07, 0.3, 0), (0.01, 0.36, 0.175, 6), (0.015, 0.385, 0.15, 10)])
hat("Tip", [(0.0, 0.35, 0.15, 10), (0.015, 0.385, 0.158, 14), (0.075, 0.53, 0.1, 38), (0.155, 0.61, 0.062, 62), (0.29, 0.675, 0.01, 75)])

BONES = {
    "Pelvis": (None, (0, 0, 0.36)),
    "Spine": ("Pelvis", (0, 0, 0.42)),
    "Head": ("Spine", (0, 0.02, 0.74)),
}
for side, s in (("L", 1), ("R", -1)):
    BONES[f"Shoulder.{side}"] = ("Spine", (0.25 * s, 0.01, 0.67))
    BONES[f"Elbow.{side}"] = (f"Shoulder.{side}", (0.365 * s, -0.01, 0.5))
    BONES[f"Hip.{side}"] = ("Pelvis", (0.15 * s, 0.01, 0.33))
    BONES[f"Boot.{side}"] = (f"Hip.{side}", (0.155 * s, 0.01, 0.13))
BONES["Grip.R"] = ("Elbow.R", (X, Y, 0.405))


def along(t, *keys):
    """Ease through (time, value) keys, resting at each one."""
    for (a, v), (b, w) in zip(keys, keys[1:]):
        if t <= b:
            s = (t - a) / (b - a)
            return v + (w - v) * s * s * (3 - 2 * s)


def idle(pose, t):
    a = sin(2 * pi * t)
    b = sin(2 * pi * t - 0.8) + sin(0.8)
    pose("Spine", 1.5 * a, move=(0, 0, 0.008 * a))
    pose("Head", -2 * b, 0, 5 * a)
    pose("Shoulder.L", 3 * b, -3 * a)
    pose("Shoulder.R", 2 * b, 3 * a)
    pose("Grip.R", -2 * b)


def walk(pose, t):
    # Two full strides a second. The phase starts at the widest step.
    a, b = cos(4 * pi * t), sin(4 * pi * t)
    pose("Pelvis", 4, 5 * b, 6 * a, move=(0, 0, 0.012 - 0.015 * a * a))
    pose("Spine", 4, -3 * b, -10 * a)
    pose("Head", -6, -5 * b, 4 * a)
    for side, s in (("L", 1), ("R", -1)):
        swing, lift = 34 * a * s, max(0, b * s)
        pose(f"Hip.{side}", swing - 4, move=(0, 0, 0.05 * lift))
        pose(f"Boot.{side}", -0.85 * swing + 10 * lift)
    pose("Shoulder.L", -30 * a, -8)
    pose("Elbow.L", -15 - 10 * a)
    pose("Shoulder.R", 16 * a, 6)
    pose("Grip.R", 4 - 8 * a)


def build(pose, t):
    def key(rest_up, up, tap):
        return along(t, (0, 0), (0.3, up), (0.5, tap), (0.6, tap + rest_up), (1, 0))

    pose("Pelvis", 0, 0, key(0, -8, 8), move=(0, 0, key(0, 0.01, -0.02)))
    for hip in ("Hip.L", "Hip.R"):  # the boots stay planted while the hips dip
        pose(hip, move=(0, 0, key(0, -0.01, 0.02)))
    pose("Spine", key(-3, -7, 16), 0, key(0, -10, 10))
    pose("Head", key(0, 4, -4), 0, key(0, 8, -8))
    pose("Shoulder.R", key(-12, -80, -40), key(0, -14, 4), key(0, -28, 0))
    pose("Elbow.R", key(-5, -30, -5))
    pose("Grip.R", key(-10, 74, 101))
    pose("Shoulder.L", key(0, 18, -25), key(0, -14, -6))
    pose("Elbow.L", key(0, -20, -25))


def cast(pose, t):
    def key(dip, high):
        return along(t, (0, 0), (0.18, dip), (0.42, high), (0.72, high), (1, 0))

    shake = sin(pi * min(1, max(0, (t - 0.42) / 0.3))) * sin(6 * pi * t)
    pose("Pelvis", 0, 0, key(-4, 8), move=(0, 0, key(-0.03, 0.0)))
    for hip in ("Hip.L", "Hip.R"):
        pose(hip, move=(0, 0, key(0.03, 0)))
    pose("Spine", key(8, -7), 0, key(-6, 8))
    pose("Head", key(4, -10), 0, key(0, -6))
    pose("Shoulder.R", key(15, -128), key(0, -24), move=(0, 0, key(0, 0.05)))
    pose("Elbow.R", key(-10, -5))
    pose("Grip.R", key(0, 124) + 6 * shake, key(0, 8))
    pose("Shoulder.L", key(10, -35), key(0, -45))
    pose("Elbow.L", key(0, -30))


finish(
    "gnome",
    [HAT, TUNIC, BEARD, SKIN, LEATHER, BRASS],
    max_triangles=2500,
    bones=BONES,
    clips={"Idle": (48, idle), "Walk": (24, walk), "Build": (20, build), "Cast": (24, cast)},
)

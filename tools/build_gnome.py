"""Workshop Gnome. Model paired parts on +X and keep the wrench on his left."""

import sys

sys.path.insert(0, "tools")
from math import acos, atan2, hypot, cos, degrees, pi, radians, sin

import bpy
from mathutils import Euler, Vector
from asset_pipeline import ROOT, bake, bone, clean, merge_objects, paint, skeleton, start, triangles, uneven

TEAL, SHADE, TRIM = "#116564", "#103e45", "#238380"
SKIN, PEACH, ROSE = "#ffb17a", "#ff9969", "#f47750"
DARK, LEATHER, TAN = "#43241e", "#703920", "#a9552c"
CREAM, IVORY, INK = "#f4d1a0", "#fff1d2", "#2c1919"
GOLD, OCHRE, STEEL = "#ffb72c", "#b46519", "#9aa6ad"
GLASS, SKY = "#527e95", "#afe6ef"
palette = [
    TEAL,
    SHADE,
    TRIM,
    SKIN,
    PEACH,
    ROSE,
    DARK,
    LEATHER,
    TAN,
    CREAM,
    IVORY,
    INK,
    GOLD,
    OCHRE,
    STEEL,
    GLASS,
    SKY,
]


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


def plate(name, owner, color, outline, at, depth, turn=(0, 0, 0), bevel=0):
    """Outline in (x, z), pushed out along y to both sides of its place."""
    spin = Euler([radians(a) for a in turn]).to_matrix()
    n = len(outline)
    points = [Vector(at) + spin @ Vector((x, y, z)) for y in (-depth / 2, depth / 2) for x, z in outline]
    faces = [(j, (j + 1) % n, (j + 1) % n + n, j + n) for j in range(n)]
    faces += [tuple(reversed(range(n))), tuple(range(n, 2 * n))]
    return solid(name, owner, color, points, faces, bevel)


def rect(w, h, cut=0.0):
    """Upright rectangle of half sizes, with its corners cut."""
    if not cut:
        return [(-w, -h), (w, -h), (w, h), (-w, h)]
    return [
        (-w + cut, -h),
        (w - cut, -h),
        (w, -h + cut),
        (w, h - cut),
        (w - cut, h),
        (-w + cut, h),
        (-w, h - cut),
        (-w, -h + cut),
    ]


start()

# Rounded soles, brass toe caps and tucked trousers.
mass(
    "Sole",
    "Boot.L",
    DARK,
    [(0, 0.143, 0.198, 0), (0.025, 0.153, 0.211, 0), (0.056, 0.15, 0.21, 0)],
    10,
    0.164,
    -0.055,
)
mass(
    "Boot",
    "Boot.L",
    LEATHER,
    [(0.038, 0.15, 0.205, 0), (0.115, 0.145, 0.2, 0), (0.167, 0.121, 0.155, 0.037), (0.23, 0.115, 0.123, 0.064)],
    10,
    0.164,
    -0.055,
)
mass(
    "Toe",
    "Boot.L",
    GOLD,
    [(0.094, 0.085, 0.064, 0), (0.129, 0.088, 0.062, 0.007), (0.154, 0.055, 0.046, 0.032)],
    8,
    0.164,
    -0.199,
)
mass("Boot top", "Boot.L", DARK, [(0.182, 0.13, 0.138, 0), (0.225, 0.135, 0.14, 0)], 8, 0.164)
tube(
    "Trousers",
    "Hip.L",
    SHADE,
    [(0.16, 0, 0.108, 0.088), (0.16, 0, 0.242, 0.111), (0.16, 0, 0.30, 0.137), (0.145, 0, 0.48, 0.134)],
)
mass("Coat", "Pelvis", TEAL, [(0.307, 0.332, 0.238, 0), (0.34, 0.339, 0.245, 0), (0.51, 0.28, 0.213, 0)])
mass(
    "Chest",
    "Spine",
    TEAL,
    [(0.435, 0.268, 0.206, 0), (0.67, 0.309, 0.225, 0), (0.801, 0.278, 0.194, 0), (0.89, 0.16, 0.13, 0)],
    12,
)
mass("Belt", "Pelvis", DARK, [(0.452, 0.313, 0.248, 0), (0.553, 0.31, 0.248, 0)], 12)
plate("Buckle", "Pelvis", GOLD, rect(0.091, 0.069, 0.012), (0, -0.256, 0.502), 0.05)
plate("Inset", "Pelvis", LEATHER, rect(0.053, 0.038), (0, -0.284, 0.502), 0.012, bevel=0)
plate(
    "Apron",
    "Pelvis",
    TAN,
    [(-0.253, -0.08), (0, -0.11), (0.253, -0.08), (0.20, 0.096), (-0.20, 0.096)],
    (0, -0.226, 0.394),
    0.062,
    (10, 0, 0),
)
plate(
    "Bib",
    "Spine",
    TAN,
    [(-0.186, -0.094), (0.186, -0.094), (0.218, 0.099), (-0.218, 0.099)],
    (0, -0.202, 0.639),
    0.064,
)
tube(
    "Strap",
    "Spine",
    LEATHER,
    [
        (0.178, -0.214, 0.70, 0.033),
        (0.212, -0.12, 0.844, 0.035),
        (0.20, 0.086, 0.847, 0.035),
        (0.146, 0.166, 0.79, 0.035),
        (0, 0.239, 0.649, 0.036),
        (-0.01, 0.24, 0.64, 0.035),
    ],
    6,
)
tube("Cross strap", "Spine", LEATHER, [(-0.012, 0.238, 0.66, 0.036), (0.162, 0.207, 0.538, 0.036)], 6)
ball("Rivet", "Spine", GOLD, (0.168, -0.238, 0.694), (0.034, 0.015, 0.034), 6)

# Asymmetric pouch with steel tools.
for name, color, at, shape in [
    ("Satchel", TAN, (-0.269, -0.203, 0.432), rect(0.106, 0.098, 0.025)),
    ("Flap", LEATHER, (-0.293, -0.246, 0.469), rect(0.11, 0.05, 0.016)),
    ("Catch", GOLD, (-0.32, -0.292, 0.463), rect(0.026, 0.025, 0.01)),
]:
    uneven(plate(name, "Pelvis", color, shape, at, 0.114 if name == "Satchel" else 0.053, (0, 0, -32), 0.008))
for x, lean in [(-0.295, -0.024), (-0.233, 0.024)]:
    uneven(tube("Tool", "Pelvis", STEEL, [(x, -0.217, 0.51, 0.018), (x + lean, -0.23, 0.61, 0.022)], 6))
uneven(plate("Hammer", "Pelvis", STEEL, rect(0.052, 0.025), (-0.317, -0.228, 0.61), 0.051, (0, -12, 0), 0.005))

# Rolled sleeves, leather gauntlets and fingers.
tube(
    "Sleeve",
    "Shoulder.L",
    TEAL,
    [(0.204, 0, 0.845, 0.084), (0.295, 0, 0.798, 0.132), (0.356, 0, 0.718, 0.131), (0.371, 0, 0.674, 0.103)],
    10,
)
tube("Fold", "Shoulder.L", TRIM, [(0.35, 0, 0.734, 0.133), (0.368, 0, 0.684, 0.135), (0.37, 0, 0.672, 0.114)])
tube("Arm", "Shoulder.L", SKIN, [(0.356, 0, 0.724, 0.093), (0.381, 0, 0.609, 0.098), (0.384, 0, 0.562, 0.06)])
tube(
    "Wrist", "Elbow.L", SKIN, [(0.38, 0.043, 0.632, 0.075), (0.39, -0.07, 0.59, 0.096), (0.39, -0.148, 0.55, 0.08)]
)
tube(
    "Cuff",
    "Elbow.L",
    GOLD,
    [
        (0.39, -0.06, 0.59, 0.107),
        (0.39, -0.078, 0.583, 0.119),
        (0.39, -0.145, 0.553, 0.116),
        (0.39, -0.157, 0.55, 0.093),
    ],
)
ball("Glove", "Elbow.L", OCHRE, (0.39, -0.218, 0.534), (0.099, 0.104, 0.114))
for i in range(3):
    ball("Finger", "Elbow.L", GOLD, (0.396, -0.284, 0.48 + 0.055 * i), (0.084, 0.047, 0.038), 6, (0, 8, 0))
ball("Thumb", "Elbow.L", GOLD, (0.321, -0.26, 0.587), (0.05, 0.06, 0.073), 6, (20, -24, 0))
X, Y = 0.39, -0.223
half = [
    (0.039, -0.118),
    (0.118, -0.048),
    (0.124, 0.035),
    (0.084, 0.111),
    (0.062, 0.111),
    (0.062, 0.006),
    (0.031, -0.018),
]
uneven(plate("Handle", "Grip.L", GOLD, rect(0.041, 0.211, 0.014), (X, Y, 0.602), 0.072))
uneven(plate("Jaw", "Grip.L", GOLD, half + [(-x, z) for x, z in reversed(half)], (X, Y, 0.91), 0.089, bevel=0.012))

# Framed face, blinking eyes, forked beard and swept moustache.
mass(
    "Face",
    "Head",
    SKIN,
    [(0.883, 0.204, 0.186, 0), (1.008, 0.281, 0.237, 0), (1.127, 0.299, 0.259, 0), (1.31, 0.269, 0.239, 0)],
    14,
)
ball("Ear", "Head", SKIN, (0.293, 0, 1.043), (0.083, 0.065, 0.09))
ball("Inside ear", "Head", ROSE, (0.316, -0.051, 1.043), (0.042, 0.02, 0.046), 6)
ball("Hair", "Head", CREAM, (0, 0.127, 1.081), (0.311, 0.168, 0.199), 12)
ball("Sideburn", "Head", CREAM, (0.255, -0.106, 1.072), (0.055, 0.058, 0.131), 6, (0, 0, 16))
ball("Cheek", "Head", PEACH, (0.159, -0.183, 1.044), (0.109, 0.064, 0.076))
ball("White", "Eyes", IVORY, (0.119, -0.237, 1.123), (0.062, 0.034, 0.055), 8, (0, 0, 17))
ball("Eye", "Eyes", INK, (0.111, -0.263, 1.12), (0.04, 0.022, 0.045), 8, (0, 0, 16))
ball("Catchlight", "Eyes", IVORY, (0.098, -0.285, 1.137), (0.012, 0.008, 0.014), 5)
tube(
    "Brow",
    "Head",
    IVORY,
    [
        (0.043, -0.277, 1.166, 0.014),
        (0.116, -0.268, 1.204, 0.036),
        (0.18, -0.232, 1.196, 0.029),
        (0.211, -0.183, 1.184, 0.007),
    ],
    6,
)
ball("Nose", "Head", ROSE, (0, -0.285, 1.055), (0.097, 0.092, 0.073), 10)
ball("Beard", "Head", CREAM, (0, -0.136, 0.944), (0.276, 0.164, 0.149), 12)
tube(
    "Fork",
    "Head",
    IVORY,
    [
        (0.105, -0.259, 0.704, 0.006),
        (0.084, -0.249, 0.86, 0.108, 0.087),
        (0.079, -0.226, 0.958, 0.128, 0.097),
        (0.093, -0.206, 1.005, 0.098),
    ],
    8,
)
ball("Smile", "Head", DARK, (0, -0.321, 0.964), (0.039, 0.017, 0.01))
tube(
    "Whiskers",
    "Head",
    IVORY,
    [
        (0.006, -0.331, 1.015, 0.031),
        (0.081, -0.326, 1.012, 0.056),
        (0.167, -0.295, 0.991, 0.047),
        (0.232, -0.253, 1.004, 0.027),
        (0.268, -0.215, 1.036, 0.003),
    ],
    8,
)

# Paneled workshop cap, visor, leather goggle band and inset glass.
tube(
    "Cap",
    "Head",
    TEAL,
    [
        (0, 0, 1.227, 0.305, 0.278),
        (0, 0.009, 1.292, 0.37, 0.325),
        (0, 0.021, 1.411, 0.391, 0.349),
        (0, 0.026, 1.512, 0.337, 0.307),
        (0, 0.029, 1.604, 0.19, 0.173),
        (0, 0.029, 1.632, 0.069, 0.067),
    ],
    16,
    "Team",
)
for angle in (pi / 4, 3 * pi / 4):
    tube(
        "Seam",
        "Head",
        SHADE,
        [
            (sin(angle) * w, y - cos(angle) * d, z, 0.009)
            for z, y, w, d in [
                (1.31, 0.01, 0.367, 0.328),
                (1.41, 0.021, 0.386, 0.345),
                (1.512, 0.026, 0.334, 0.303),
                (1.603, 0.029, 0.189, 0.172),
                (1.632, 0.029, 0.064, 0.061),
            ]
        ],
        4,
    )
ball("Button", "Head", SHADE, (0, 0.028, 1.633), (0.068, 0.063, 0.029))
mass(
    "Band",
    "Head",
    LEATHER,
    [(1.236, 0.345, 0.317, 0), (1.253, 0.37, 0.342, 0), (1.312, 0.384, 0.35, 0), (1.326, 0.369, 0.343, 0)],
    16,
)
mass(
    "Visor",
    "Head",
    TAN,
    [(1.246, 0.297, 0.149, 0), (1.264, 0.33, 0.173, 0), (1.28, 0.296, 0.147, 0.014)],
    16,
    0,
    -0.226,
)
plate("Bridge", "Head", LEATHER, rect(0.071, 0.032), (0, -0.353, 1.366), 0.063)
for name, color, radius, depth, offset in [
    ("Rim", GOLD, 0.119, 0.087, 0),
    ("Lining", OCHRE, 0.091, 0.012, 0.046),
    ("Lens", GLASS, 0.079, 0.014, 0.055),
]:
    outline = [(radius * sin(j * pi / 5), radius * cos(j * pi / 5)) for j in range(10)]
    plate(
        name,
        "Head",
        color,
        outline,
        (0.14 + 0.32 * offset, -0.324 - 0.95 * offset, 1.37),
        depth,
        (0, 0, 19),
        0.011 if name == "Rim" else 0,
    )
plate(
    "Reflection",
    "Head",
    SKY,
    [(-0.037, -0.029), (-0.028, 0.03), (0.019, 0.055)],
    (0.151, -0.393, 1.381),
    0.008,
    (0, 0, 19),
    0,
)

BONES = {
    "Pelvis": (None, (0, 0, 0.44)),
    "Spine": ("Pelvis", (0, 0, 0.512)),
    "Head": ("Spine", (0, 0, 0.887)),
    "Eyes": ("Head", (0, -0.24, 1.135)),
}
for side, s in (("L", 1), ("R", -1)):
    BONES[f"Shoulder.{side}"] = ("Spine", (0.28 * s, 0, 0.80))
    BONES[f"Elbow.{side}"] = (f"Shoulder.{side}", (0.382 * s, 0, 0.613))
    BONES[f"Hip.{side}"] = ("Pelvis", (0.16 * s, 0, 0.42))
    BONES[f"Boot.{side}"] = (f"Hip.{side}", (0.164 * s, 0, 0.135))
BONES["Grip.L"] = ("Elbow.L", (X, Y, 0.534))


def along(t, *keys):
    for (a, v), (b, w) in zip(keys, keys[1:]):
        if t <= b:
            u = (t - a) / (b - a)
            return v + (w - v) * u * u * (3 - 2 * u)


def idle(pose, t):
    # One glance over the shoulder in an otherwise quiet eight-second loop.
    look = along(t, (0, 0), (0.49, 0), (0.59, 1), (0.70, 1), (0.81, 0), (1, 0))
    breath = sin(6 * pi * t)
    pose("Spine", 1.1 * breath, 0, -37 * look, move=(0, 0, 0.007 * breath))
    pose("Head", -3 * look - breath, 4 * look, -79 * look)
    for side, sign in (("L", 1), ("R", -1)):
        pose("Shoulder." + side, -4 + sign * (2 * breath + 12 * look), (-3 + 2 * look) * sign)
        pose("Elbow." + side, 66 - 3 * look)
    pose("Grip.L", 60 - 10 * look)
    blink = max(0, 1 - min(abs(t * 192 - f) for f in (54, 98, 152)) / 3)
    pose("Eyes", move=(0, 0.081 * blink, 0))


def walk(pose, t):
    # Two strides per clip at the client’s 1.7 playback rate and 3 tiles/s.
    t = (2 * t) % 1
    half_step = 3 / (1.7 * 8)
    wave, sway = cos(2 * pi * t), sin(2 * pi * t)
    bounce = 0.029 * sway * sway
    pose("Pelvis", move=(0.01 * sway, 0, bounce))
    pose("Spine", 5, -2 * sway, 6 * wave)
    pose("Head", -4, 2 * sway, -5 * wave)
    for side, s in (("L", 1), ("R", -1)):
        phase = (t + (0.5 if s < 0 else 0)) % 1
        lift = max(0, -sin(2 * pi * phase))
        # Constant contact speed, then a short high step on the return.
        reach = half_step * (1 - 4 * phase) if phase < 0.5 else half_step * cos(2 * pi * phase)
        angle = -38 * wave * s
        pose("Hip." + side, angle)
        # Solve the ankle in the thigh's local axes to plant each foot.
        offset = Vector((-0.01 * sway, -reach, -0.285 - bounce + 0.118 * lift + 0.008 * abs(wave) * lift))
        local = Euler((radians(-angle), 0, 0)).to_matrix() @ offset
        pose("Boot." + side, -angle + 6 * lift, move=local + Vector((0, 0, 0.285)))
    # Each arm goes back as the leg on that side comes forward.
    for side, sign in (("L", 1), ("R", -1)):
        pose("Shoulder." + side, -8 + 28 * wave * sign, -1 * sign)
        pose("Elbow." + side, 65 + 4 * wave * sign)
    pose("Grip.L", 54 - 25 * wave, 0, -10 * wave)


def build(pose, t):
    # Place the open jaw on a bolt and turn about its axis. Solve the
    # shoulder and elbow in the sagittal plane to keep the jaw stationary.
    reach = along(t, (0, 0), (0.25, 1), (0.80, 1), (1, 0))
    twist = along(t, (0, -21), (0.25, -21), (0.53, 24), (0.64, 24), (0.80, -12), (1, -12))
    wrench = Euler((0, radians(-90 + twist), 0)).to_matrix()
    hand = Vector((-0.059, -0.344, 0.732)) - wrench @ Vector((0, 0, 0.412))
    upper, lower = 0.187, hypot(0.223, 0.079)
    down = 0.80 - hand.z
    distance = hypot(hand.y, down)
    bend = acos((distance**2 - upper**2 - lower**2) / (2 * upper * lower))
    shoulder = atan2(lower * sin(bend), upper + lower * cos(bend)) - atan2(-hand.y, down)
    elbow = atan2(0.223, 0.079) - bend
    pose(
        "Shoulder.L", -4 + (degrees(shoulder) + 4) * reach, -3 * (1 - reach), move=((hand.x - 0.339) * reach, 0, 0)
    )
    pose("Elbow.L", 66 + (degrees(elbow) - 66) * reach)
    local = Euler((-shoulder - elbow, 0, 0)).to_matrix() @ wrench
    grip = Euler((radians(60), 0, 0)).to_quaternion().slerp(local.to_quaternion(), reach)
    pose("Grip.L", *(degrees(a) for a in grip.to_euler()))
    pose("Head", 10 * reach, -4 * reach, -5 * reach)
    pose("Shoulder.R", -4 + 12 * reach, 3 + 7 * reach)
    pose("Elbow.R", 66 - 11 * reach)


def cast(pose, t):
    lift = along(t, (0, 0), (0.32, 1), (0.81, 1), (1, 0))
    turn = 2 * pi * min(1, max(0, (t - 0.30) / 0.5))
    # Circle with the wrist while the raised elbow follows a smaller arc.
    pose("Spine", -6 * lift)
    pose("Head", -16 * lift, 0, 23 * lift)
    pose("Shoulder.L", -4 - 126 * lift, -3 + (23 + 5 * sin(turn)) * lift, move=(0, 0, 0.045 * lift))
    pose("Elbow.L", 66 + 5 * cos(turn) * lift)
    # Tilt the circle forward so the loop reads from above and in profile.
    circle = Euler((radians(27 * cos(turn)), radians(24 * sin(turn)), 0)).to_matrix()
    aim = Euler((radians(88), 0, 0)).to_matrix() @ circle
    grip = Euler((radians(60), 0, 0)).to_quaternion().slerp(aim.to_quaternion(), lift)
    pose("Grip.L", *(degrees(a) for a in grip.to_euler()))
    pose("Shoulder.R", -4 + 11 * lift, 3 + 45 * lift)
    pose("Elbow.R", 66 - 29 * lift)


clips = {
    "Idle": (192, idle),
    "Walk": (24, walk),
    "Build": (20, build),
    "Cast": (24, cast),
}

# Keep the separate face, glass and leather colors during cleanup.
# Tuck elbows in for one-tile lanes, keeping the head and boot widths.
for part in bpy.context.scene.objects:
    if part.get("bone") in ("Shoulder.L", "Elbow.L", "Grip.L"):
        for v in part.data.vertices:
            v.co.x -= 0.051
for name, (parent, (x, y, z)) in BONES.items():
    if name.startswith(("Shoulder", "Elbow", "Grip")):
        BONES[name] = (parent, (x - (0.051 if x > 0 else -0.051), y, z))
parts = bake(BONES, {})
for (_, asymmetric), part in parts.items():
    clean(part, palette, triangles(part.data), mirror=not asymmetric)
obj = merge_objects(list(parts.values()))
obj.name = obj.data.name = "gnome"
for face in obj.data.polygons:
    face.use_smooth = False
    if obj.data.materials[face.material_index].name == "Team":
        for i in face.loop_indices:
            obj.data.color_attributes["Paint"].data[i].color_srgb = (1, 1, 1, 1)
skeleton([obj], BONES, clips)
rig = obj.parent
# Key the quick motions every frame and keep wrist rotations continuous.
for clip in ("Walk", "Build", "Cast"):
    frames, sample = clips[clip]
    rig.animation_data.action = bpy.data.actions[clip]
    previous = {}

    def key_pose(name, x=0, y=0, z=0, move=(0, 0, 0)):
        joint = rig.pose.bones[name]
        angles = Euler((radians(x), radians(y), radians(z)))
        if name in previous:
            angles.make_compatible(previous[name])
        previous[name] = angles
        joint.rotation_euler = angles
        joint.location = move
        for channel in ("rotation_euler", "location"):
            joint.keyframe_insert(channel, frame=frame)

    for frame in range(frames + 1):
        sample(key_pose, frame / frames)
assert not obj.data.validate(), "Invalid mesh"
rig.animation_data.action = bpy.data.actions["Idle"]
scene = bpy.context.scene
scene.frame_start, scene.frame_end = 0, 192
scene.frame_set(0)
for area in bpy.context.screen.areas:
    if area.type == "VIEW_3D":
        view = area.spaces.active
        view.shading.type = "MATERIAL"
        view.overlay.show_overlays = False
        view.region_3d.view_distance = 3
        view.region_3d.view_location = (0, 0, 0.83)
        view.region_3d.view_rotation = Euler((radians(77), 0, radians(24))).to_quaternion()
folder = ROOT / "art" / "gnome"
bpy.context.preferences.filepaths.save_version = 0
bpy.ops.wm.save_as_mainfile(filepath=str(folder / "source.blend"))
bpy.ops.export_scene.gltf(
    filepath=str(folder / "model.glb"),
    export_format="GLB",
    export_vertex_color="MATERIAL",
    export_animation_mode="ACTIONS",
    export_frame_range=False,
    export_force_sampling=True,
    export_anim_single_armature=True,
)
print("Gnome", triangles(obj.data), list(obj.data.materials.keys()))

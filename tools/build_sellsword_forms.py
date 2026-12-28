"""Sellsword: the soldier (form 1, levels 1-6) and the champion (form 2, levels 7-11).

Run in Blender with the form number after "--". Shapes, bones and clip curves follow
the old Sellsword model (in git history). Rank<n> holds the n lit studs of a level: the game shows one.
"""

import sys

sys.path.insert(0, "tools")
from math import acos, atan2, cos, degrees, hypot, pi, radians, sin

import bpy
from mathutils import Euler, Vector
from asset_pipeline import bone, finish, node, paint, start, uneven

FORM = int(sys.argv[sys.argv.index("--") + 1])
assert FORM in (1, 2), "Give the form after --: 1 or 2"
CHAMPION = FORM == 2
LEVELS = 5 if CHAMPION else 6

PALE, INK, GOLD = "#d6d8c6", "#2d3a4a", "#f2be55"
LEATHER, RED, TEAM = "#7d4a35", "#d24a45", "#116c67"


def solid(name, owner, color, points, faces, bevel=0):
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata([Vector(p) for p in points], [], faces)
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    if bevel:
        made = obj.modifiers.new("Bevel", "BEVEL")
        made.width, made.segments, made.limit_method = bevel, 1, "ANGLE"
    return bone(paint(obj, color, "Team" if color == TEAM else None), owner)


def skin(name, owner, color, rings, bevel=0):
    """Closed solid from rings of points, all with the same count."""
    n = len(rings[0])
    faces = [
        (k * n + j, k * n + (j + 1) % n, (k + 1) * n + (j + 1) % n, (k + 1) * n + j)
        for k in range(len(rings) - 1)
        for j in range(n)
    ]
    faces += [tuple(reversed(range(n))), tuple(range((len(rings) - 1) * n, len(rings) * n))]
    return solid(name, owner, color, [p for r in rings for p in r], faces, bevel)


def loft(name, owner, color, at, rings, n=8, turn=(0, 0, 0), bevel=0, phase=0.5):
    """Rings: (z, half width, half depth, x shift, y shift), turned in degrees around `at`. Phase 0 puts a corner in front."""
    spin = Euler([radians(a) for a in turn]).to_matrix()
    rows = []
    for ring in rings:
        z, w, d, dx, dy = (*ring, 0, 0)[:5]
        rows.append([
            Vector(at) + spin @ Vector((dx + sin(a) * w, dy - cos(a) * d, z))
            for a in ((j + phase) / n * 2 * pi for j in range(n))
        ])
    return skin(name, owner, color, rows, bevel)


def oval(name, owner, color, at, w, d, h, n=8, turn=(0, 0, 0)):
    return loft(name, owner, color, at, [
        (-h, 0.46 * w, 0.46 * d), (-0.34 * h, w, d), (0.4 * h, w, d), (h, 0.52 * w, 0.52 * d)], n, turn)


def band(name, owner, color, at, w, d, h, n=8, turn=(0, 0, 0), lip=0.015):
    """A belt or rim with a slanted edge."""
    return loft(name, owner, color, at, [
        (-h / 2, w, d), (h / 4, w, d), (h / 2, w - lip, d - lip)], n, turn)


def block(name, owner, color, at, w, d, h, turn=(0, 0, 0), bevel=0):
    r = 0.7071
    return loft(name, owner, color, at, [(-h / 2, w * r, d * r), (h / 2, w * r, d * r)], 4, turn, bevel)


def disc(name, color, rings, n, front):
    """A shield part: rings run toward the front."""
    return uneven(loft(name, "Shield", color, (-0.52, -front, 1.245), rings, n, (90, 0, 0)))


def rod(name, color, rings, n=8):
    return uneven(loft(name, "Staff", color, (0.52, -0.31, 1.245), rings, n))


start()

# Body, split coat, straps, belt
loft("Torso", "Spine", TEAM, (0, 0, 0), [
    (0.98, 0.28, 0.22), (1.13, 0.31, 0.25), (1.35, 0.39, 0.25), (1.43, 0.34, 0.23), (1.49, 0.18, 0.15)], 10)
SKIRT = [(0.60, 0.40, 0.40), (0.68, 0.385, 0.375), (0.83, 0.34, 0.32), (1.04, 0.285, 0.23)]
loft("Skirt", "Pelvis", TEAM, (0, 0, 0), [(0.56, 0.37, 0.37), *SKIRT], 10)
band("Hem", "Pelvis", GOLD, (0, 0, 0.605), 0.418, 0.418, 0.06, 10)
band("Belt", "Pelvis", LEATHER, (0, 0, 0.985), 0.325, 0.265, 0.115, 10)
loft("Buckle", "Pelvis", GOLD, (0, -0.24, 0.985), [(0, 0.105, 0.105), (0.05, 0.105, 0.105), (0.075, 0.08, 0.08)], 4, (90, 0, 0), phase=0)
loft("Buckle gem", "Pelvis", RED, (0, -0.30, 0.985), [(0, 0.055, 0.055), (0.035, 0.03, 0.03)], 4, (90, 0, 0), phase=0)
block("Strap", "Spine", INK, (0.17, -0.235, 1.30), 0.085, 0.06, 0.29, (0, -28, 0))
block("Strap end", "Spine", GOLD, (0.232, -0.25, 1.18), 0.09, 0.06, 0.07, (0, -28, 0))
band("Collar", "Spine", INK, (0, 0, 1.463), 0.24, 0.22, 0.08, 10)

if not CHAMPION:
    uneven(block("Pouch", "Pelvis", LEATHER, (-0.1, 0.27, 0.93), 0.2, 0.13, 0.17, (0, 0, 14), 0.02))
    uneven(block("Pouch clasp", "Pelvis", GOLD, (-0.115, 0.335, 0.92), 0.06, 0.04, 0.07, (0, 0, 14)))

# Helmet, visor, eyes, ears
HELM = GOLD if CHAMPION else PALE
loft("Head", "Head", PALE, (0, -0.018, 0), [
    (1.44, 0.245, 0.21), (1.54, 0.34, 0.29), (1.76, 0.38, 0.32), (1.82, 0.36, 0.3)], 10)
loft("Dome", "Head", HELM, (0, -0.018, 0), [
    (1.785, 0.43, 0.37), (1.90, 0.40, 0.345), (2.035, 0.265, 0.235), (2.10, 0.12, 0.11)])
loft("Visor", "Head", INK, (0, -0.243, 0), [
    (1.48, 0.15, 0.09), (1.57, 0.27, 0.125), (1.74, 0.295, 0.14), (1.84, 0.27, 0.10)], 8)
block("Brow", "Head", INK, (0.125, -0.345, 1.785), 0.235, 0.1, 0.075, (0, -12, 20))
block("Eye", "Head", GOLD, (0.135, -0.375, 1.705), 0.16, 0.05, 0.066, (0, -12, 15))
block("Cheek guard", "Head", PALE, (0.285, -0.235, 1.63), 0.09, 0.11, 0.25, (0, 14, 28))
loft("Ear", "Head", PALE, (0.33, 0.03, 1.67), [
    (0, 0.085, 0.06), (0.07, 0.062, 0.045, 0.075, 0.01), (0.15, 0.008, 0.008, 0.23, 0.025)], 6)
if CHAMPION:
    # A tall comb of five blades on a rail, front to back over the crown.
    for k, (y, z, h, lean) in enumerate([(-0.245, 1.98, 0.29, -20), (-0.135, 2.045, 0.35, -9), (0, 2.07, 0.38, 2),
                                         (0.125, 2.03, 0.36, 14), (0.235, 1.95, 0.32, 28)]):
        loft(f"Blade {k}", "Head", RED, (0, y - 0.018, z), [
            (-0.05, 0.08, 0.105), (0.4 * h, 0.066, 0.09), (h, 0.008, 0.01, 0, 0.03)], 4, (-lean, 0, 0))
    skin("Rail", "Head", RED, [
        [(x * w, y - 0.018, z + dz) for x, dz in ((-1, -0.05), (1, -0.05), (0.8, 0.045), (-0.8, 0.045))]
        for y, z, w in [(-0.36, 1.87, 0.05), (-0.295, 1.97, 0.07), (-0.2, 2.05, 0.075), (0, 2.1, 0.08),
                        (0.2, 2.05, 0.075), (0.295, 1.965, 0.07), (0.36, 1.86, 0.05)]])
else:
    loft("Badge", "Head", GOLD, (0, -0.30, 1.915), [
        (0, 0.095, 0.095), (0.06, 0.095, 0.095), (0.085, 0.06, 0.06)], 4, (65, 0, 0), phase=0)
    skin("Plume", "Head", RED, [
        [(x * w, y, z + dz * h) for x, dz in ((-0.7, -1), (0.7, -1), (1, 0.1), (0.55, 1), (-0.55, 1), (-1, 0.1))]
        for y, z, w, h in [(-0.16, 2.10, 0.05, 0.05), (-0.09, 2.14, 0.10, 0.09), (0.05, 2.13, 0.115, 0.10),
                           (0.2, 2.06, 0.105, 0.10), (0.31, 1.94, 0.08, 0.09), (0.36, 1.82, 0.03, 0.045)]])
    band("Plume socket", "Head", GOLD, (0, -0.03, 2.075), 0.15, 0.15, 0.06, 8)

# Legs and boots
oval("Thigh", "Thigh.L", LEATHER, (0.175, -0.025, 0.66), 0.12, 0.13, 0.205)
loft("Greave", "Shin.L", PALE, (0.175, -0.07, 0), [
    (0.17, 0.11, 0.11), (0.22, 0.138, 0.142), (0.42, 0.155, 0.14), (0.50, 0.12, 0.13)])
loft("Boot", "Boot.L", LEATHER, (0.175, -0.057, 0), [
    (0.03, 0.15, 0.23), (0.09, 0.155, 0.235), (0.16, 0.14, 0.2, 0, 0.02), (0.245, 0.12, 0.135, 0, 0.025)])
band("Boot cuff", "Boot.L", GOLD, (0.175, -0.035, 0.225), 0.145, 0.158, 0.055)
loft("Sole", "Boot.L", INK, (0.175, -0.057, 0), [(0.005, 0.155, 0.238), (0.045, 0.165, 0.25)])
oval("Toe cap", "Boot.L", INK, (0.175, -0.205, 0.105), 0.148, 0.112, 0.078)

# Shoulder plates, arms, gloves
OUT = (0.366, -0.01, 0)
PLATE = INK if CHAMPION else PALE
loft("Upper arm", "Shoulder.L", TEAM, (0.408, -0.03, 1.255), [(-0.2, 0.07, 0.07), (-0.07, 0.14, 0.15), (0.1, 0.14, 0.15)], 8, (0, -17, 0))
grow = 1.12 if CHAMPION else 1
loft("Shoulder plate", "Shoulder.L", PLATE, OUT, [
    (1.31, 0.236 * grow, 0.25 * grow), (1.385, 0.236 * grow, 0.245 * grow),
    (1.475, 0.175 * grow, 0.19 * grow), (1.525, 0.09, 0.11)])
loft("Lower plate", "Shoulder.L", PALE if CHAMPION else INK, (0.45, -0.012, 0), [
    (1.19, 0.12, 0.16), (1.22, 0.165, 0.195), (1.33, 0.175, 0.2)])
if not CHAMPION:
    oval("Shoulder stud", "Shoulder.L", GOLD, (0.40, -0.245, 1.372), 0.05, 0.045, 0.05, 5)
else:
    band("Plate rim", "Shoulder.L", GOLD, (0.366, -0.01, 1.325), 0.282, 0.298, 0.05)
oval("Sleeve", "Elbow.L", TEAM, (0.486, -0.17, 1.182), 0.13, 0.143, 0.19, 8, (66, 0, -11))
oval("Bracer", "Elbow.L", INK, (0.503, -0.245, 1.218), 0.135, 0.12, 0.14, 8, (65, 0, -10))
band("Bracer rim", "Elbow.L", GOLD, (0.50, -0.215, 1.205), 0.15, 0.142, 0.05, 8, (66, 0, 0))
oval("Fist", "Grip.L", LEATHER, (0.52, -0.31, 1.245), 0.12, 0.125, 0.13)
block("Knuckles", "Grip.L", LEATHER, (0.52, -0.405, 1.24), 0.18, 0.085, 0.13)
oval("Thumb", "Grip.L", LEATHER, (0.43, -0.359, 1.30), 0.058, 0.068, 0.066, 5)

# Shield on his right arm, facing the line of fire
disc("Shield back", INK, [(-0.038, 0.255, 0.255), (0.02, 0.335, 0.335)], 12, 0.37)
disc("Shield rim", GOLD, [(0.012, 0.345, 0.345), (0.055, 0.352, 0.352), (0.09, 0.325, 0.325), (0.098, 0.27, 0.27)], 12, 0.37)
disc("Shield field", LEATHER, [(0.0, 0.29, 0.29), (0.115, 0.285, 0.285)], 12, 0.37)
disc("Boss ring", GOLD, [(0.10, 0.22, 0.22), (0.155, 0.2, 0.2)], 12, 0.37)
disc("Boss", RED, [(0.12, 0.178, 0.178), (0.18, 0.178, 0.178), (0.265, 0.03, 0.03)], 8, 0.37)
for j in range(8):
    a = (j + 0.5) * pi / 4
    disc_at = (-0.52 + 0.25 * sin(a), -0.475, 1.245 + 0.25 * cos(a))
    uneven(loft(f"Rivet {j}", "Shield", GOLD, disc_at, [(0, 0.034, 0.034), (0.04, 0.02, 0.02)], 5, (90, 0, 0)))

# Casting rod in his left hand
rod("Shaft", LEATHER, [(-0.41, 0.056, 0.056), (0.56, 0.056, 0.056)], 6)
for j, z in enumerate((-0.385, -0.17, 0.17, 0.39, 0.55)):
    uneven(band(f"Rod ring {j}", "Staff", GOLD, (0.52, -0.31, 1.245 + z), 0.084, 0.084, 0.06, 6))
rod("Rod head", GOLD, [(0.55, 0.062, 0.062), (0.65, 0.13, 0.13), (0.72, 0.108, 0.108), (0.79, 0.055, 0.055)], 6)
rod("Rod tip", PALE, [(0.77, 0.042, 0.042), (0.81, 0.04, 0.04), (0.88, 0.008, 0.008)], 6)

if CHAMPION:
    # Rows from shoulders to hem: (z, y, half width, fold depth). Seven folds across, thin and closed.
    rows = []
    for z, y, w, fold in [(1.47, 0.2, 0.24, 0.005), (1.40, 0.27, 0.33, 0.012), (1.05, 0.40, 0.42, 0.028),
                          (0.50, 0.545, 0.55, 0.046)]:
        line = [(w * (j / 4 - 1), y + (fold if j % 2 else -fold) - 0.09 * (j / 4 - 1) ** 2) for j in range(9)]
        rows.append([(x, d - 0.018, z) for x, d in line] + [(x, d + 0.018, z) for x, d in reversed(line)])
    skin("Cape", "Cape", RED, rows)
    skin("Cape collar", "Spine", GOLD, [
        [(s * x, y + dy, z + dz) for dy, dz in ((-0.03, -0.035), (0.045, -0.035), (0.045, 0.025), (-0.02, 0.035))]
        for s, x, y, z in [(-1, 0.31, 0.1, 1.44), (-1, 0.2, 0.2, 1.475), (1, 0.2, 0.2, 1.475), (1, 0.31, 0.1, 1.44)]])

# Level studs in a row over the hem, filled from his right. Dark ones always show, a lit one covers its dark one.


def stud(name, k, color, size):
    turn = (k - (LEVELS - 1) / 2) * radians(17.5)
    z = 0.715
    (z0, w0, d0), (z1, w1, d1) = SKIRT[1:3]
    t = (z - z0) / (z1 - z0)
    side = (turn + pi / 10) % (pi / 5) - pi / 10
    r = cos(pi / 10) / cos(side)
    at = Vector((sin(turn) * (w0 + (w1 - w0) * t) * r, -cos(turn) * (d0 + (d1 - d0) * t) * r, z))
    out = Vector((sin(turn), -cos(turn), 0.25)).normalized()
    across = Vector((cos(turn), sin(turn), 0))
    up = across.cross(out) * -1 if across.cross(out).z < 0 else across.cross(out)
    points = [at + out * size * 0.75, *(at + v * size for v in (across, up * 1.2, -across, -up * 1.2)), at - out * 0.03]
    faces = [f for i in range(4) for f in ((0, 1 + i, 1 + (i + 1) % 4), (5, 1 + (i + 1) % 4, 1 + i))]
    return uneven(solid(name, "Pelvis", color, points, faces))


for k in range(LEVELS):
    stud(f"Dark stud {k}", k, INK, 0.043)
    for level in range(k + 1, LEVELS + 1):
        node(stud(f"Stud {k} at {level}", k, GOLD, 0.055), f"Rank{level}")

BONES = {"Pelvis": (None, (0, 0, 0.87)), "Spine": ("Pelvis", (0, 0, 1.03)), "Head": ("Spine", (0, 0, 1.45))}
for side, s in (("L", 1), ("R", -1)):
    BONES[f"Thigh.{side}"] = ("Pelvis", (0.175 * s, 0, 0.83))
    BONES[f"Shin.{side}"] = (f"Thigh.{side}", (0.175 * s, -0.075, 0.49))
    BONES[f"Boot.{side}"] = (f"Shin.{side}", (0.175 * s, 0, 0.15))
    BONES[f"Shoulder.{side}"] = ("Spine", (0.34 * s, 0, 1.355))
    BONES[f"Elbow.{side}"] = (f"Shoulder.{side}", (0.455 * s, -0.065, 1.13))
    BONES[f"Grip.{side}"] = (f"Elbow.{side}", (0.52 * s, -0.31, 1.245))
BONES["Shield"] = ("Grip.R", (-0.52, -0.36, 1.245))
BONES["Staff"] = ("Grip.L", (0.52, -0.31, 1.245))
if CHAMPION:
    BONES["Cape"] = ("Spine", (0, 0.2, 1.45))


def guard(pose, cape=0):
    pose("Staff", 32)
    pose("Shield", 0, 0, -5)
    if CHAMPION:
        pose("Cape", cape)


def idle(pose, t):
    wave = sin(2 * pi * t)
    guard(pose, 2 + 2 * sin(2 * pi * t - 0.7))
    pose("Spine", 1.4 * wave, 0, 1.5 * wave)
    pose("Head", -1.4 * wave, 0, -1.5 * wave)
    pose("Shoulder.L", -2 * wave)
    pose("Shoulder.R", 1.3 * wave)


def march(pose, side, step, lift, hip):
    """Two equal bones reach the foot, knee forward, ankle level."""
    drop = 0.68 + hip - lift
    bend = acos(min(1, hypot(step, drop) / (2 * hypot(0.075, 0.34))))
    rest = atan2(0.075, 0.34)
    thigh, shin = -(atan2(step, drop) + bend - rest), 2 * (bend - rest)
    pose(f"Thigh.{side}", degrees(thigh))
    pose(f"Shin.{side}", degrees(shin))
    pose(f"Boot.{side}", degrees(-thigh - shin))


def walk(pose, t):
    beat = cos(2 * pi * t)
    hip = -0.065 - 0.018 * cos(4 * pi * t)
    guard(pose, 13 + 4 * sin(4 * pi * t))
    pose("Pelvis", move=(0, 0, hip))
    pose("Spine", 5, 0, 3 * beat)
    pose("Head", -5, 0, -3 * beat)
    pose("Shoulder.L", -5 * beat)
    pose("Shoulder.R", 2 * beat)
    pose("Staff", 34, -13)
    for side, offset in (("L", 0), ("R", 0.5)):
        phase = (t + offset) % 1 * 2
        if phase <= 1:
            march(pose, side, 0.225 - 0.45 * phase, 0, hip)
        else:
            march(pose, side, -0.225 + 0.45 * (phase - 1), 0.10 * sin(pi * (phase - 1)), hip)


FIRE = {  # Every second frame: aim, thrust, recoil, back to guard.
    "arm": (-44, -60, -45, -30, -17, -6, 0),
    "elbow": (16, 45, -10, 0, 6, 2, 0),
    "staff": (117, 111, 120, 96, 63, 43, 32),
    "lean": (-2, -6, 4, 2, 0, 0, 0),
}


def fire(pose, t):
    k = round(t * 6)
    arm, elbow, staff, lean = (FIRE[row][k] for row in ("arm", "elbow", "staff", "lean"))
    turn = 2 if k < 3 else 0
    guard(pose, max(0, 2 * lean))
    pose("Spine", lean, 0, turn)
    pose("Head", -lean, 0, -turn)
    pose("Shoulder.L", arm)
    pose("Elbow.L", elbow)
    pose("Staff", staff)
    pose("Shoulder.R", -lean)


finish(
    f"sellsword-{FORM}",
    [PALE, INK, GOLD, LEATHER, RED, TEAM],
    max_triangles=3700,
    bones=BONES,
    clips={"Idle": (48, idle), "Walk": (24, walk), "Fire": (12, fire)},
    nodes={f"Rank{n}": (None, (0, 0, 0)) for n in range(1, LEVELS + 1)},
)

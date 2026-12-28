"""The Gnomes' Mole: art/mole (body, skeleton, clips) and art/mole-helmets (Helmet1 to Helmet8).

The helmets are a second asset because one pipeline run holds 6 colors. They take two runs, joined at the end.
Every helmet has its origin at the joint of the bone Head, so in the game it hangs on that bone at (0, 0, 0).
"""

import sys

sys.path.insert(0, "tools")
import shutil
from math import cos, pi, radians, sin

import bpy
from mathutils import Matrix, Vector
from asset_pipeline import ROOT, bone, finish, node, paint, start

FUR, NIGHT, PINK, CLAW, OAK, CRYSTAL = "#665059", "#1c1a2b", "#ff9d9a", "#f8e4c4", "#b9703f", "#c8d2d8"
CLOTH, BRASS, LAMP, STEEL, DARK, BROWN = "#ffe6b3", "#e6a649", "#fff59a", "#a9bac1", "#2a394b", "#8a4a35"
RED, ORANGE, GREEN, GOLD = "#d64545", "#ff8424", "#54e07a", "#ffd45c"

BONES = {
    "Root": (None, (0, 0, 0)),
    "Body": ("Root", (0, 0.1, 0.2)),
    "Head": ("Body", (0, 0, 0.34)),
    "Claw.L": ("Body", (0.29, -0.1, 0.27)),
    "Claw.R": ("Body", (-0.29, -0.1, 0.27)),
    "Foot.L": ("Root", (0.25, 0.27, 0.14)),
    "Foot.R": ("Root", (-0.25, 0.27, 0.14)),
}
HEAD = BONES["Head"][1]
X, Y, Z = Vector((1, 0, 0)), Vector((0, 1, 0)), Vector((0, 0, 1))
owner = None  # what new parts hang on: a bone, or a helmet node


def solid(name, color, points, faces, at=Matrix()):
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata([at @ Vector(p) for p in points], [], faces)
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    (bone if owner in BONES else node)(obj, owner)
    return paint(obj, color)


def loft(name, color, rings, n=10, u=X, v=Y, turn=0.5, at=Matrix(), hollow=False):
    """Closed solid through rings (x, y, z, half width along u, half width along v). Width 0 is a tip.
    hollow joins the last ring to the first, which makes a band."""
    points, index, faces = [], [], []
    for x, y, z, a, b in rings:
        count = n if a else 1
        index.append(range(len(points), len(points) + count))
        for j in range(count):
            angle = 2 * pi * (j + turn) / n
            points.append(Vector((x, y, z)) + u * a * sin(angle) + v * b * cos(angle))
    for p, q in zip(index, index[1:] + index[:1] if hollow else index[1:]):
        for j in range(n):
            k = (j + 1) % n
            faces.append(list(dict.fromkeys((p[j % len(p)], p[k % len(p)], q[k % len(q)], q[j % len(q)]))))
    if not hollow:
        faces += [list(r) for r in (index[0], index[-1]) if len(r) > 1]
    return solid(name, color, points, faces, at)


def ball(name, color, x, y, z, r, n=8, at=Matrix(), squash=1):
    return loft(name, color, [(x, y, z - r * squash, 0, 0), (x, y, z - r * 0.55 * squash, r * 0.8, r * 0.8),
                              (x, y, z + r * 0.35 * squash, r * 0.92, r * 0.92), (x, y, z + r * squash, r * 0.35, r * 0.35)], n, at=at)


def gem(name, color, x, y, z, r, low, high, lean=(0, 0), n=5, at=Matrix(), turn=0.5):
    """Crystal: a tip, a shoulder at 0, a point at the top that leans."""
    return loft(name, color, [(x, y, z - low, 0, 0), (x, y, z, r, r), (x + lean[0], y + lean[1], z + high, 0, 0)], n, at=at, turn=turn)


def around(center, axis, angle):
    return Matrix.Translation(center) @ Matrix.Rotation(radians(angle), 4, axis) @ Matrix.Translation(-Vector(center))


# ---------- Body ----------
def body():
    global owner
    owner = "Body"
    trunk = [(0.48, 0.26, 0.14, 0.12), (0.41, 0.265, 0.28, 0.2), (0.26, 0.29, 0.375, 0.245),
             (-0.06, 0.305, 0.375, 0.28), (-0.25, 0.27, 0.2, 0.16)]
    loft("Trunk", FUR, [(0, y, z, a, b) for y, z, a, b in trunk], 10, v=Z, turn=0)
    # The girth strap follows the trunk and carries the basket.
    loft("Strap", OAK, [(0, 0.43, 0.262, 0.23, 0.16), (0, 0.43, 0.262, 0.29, 0.212), (0, 0.36, 0.272, 0.35, 0.24),
                        (0, 0.36, 0.272, 0.29, 0.19)], 10, v=Z, turn=0, hollow=True)
    # Low, so it clears the widest helmet.
    tilt = around((0, 0.52, 0.3), "X", -6)
    loft("Basket", OAK, [(0, 0.53, 0.17, 0.12, 0.085), (0, 0.53, 0.42, 0.18, 0.125)], 8, at=tilt, turn=0)
    loft("Basket hoop", CRYSTAL, [(0, 0.53, 0.265, 0.172, 0.127), (0, 0.53, 0.315, 0.185, 0.14)], 8, at=tilt, turn=0)
    loft("Basket rim", OAK, [(0, 0.53, 0.385, 0.16, 0.11), (0, 0.53, 0.39, 0.21, 0.155), (0, 0.53, 0.45, 0.21, 0.155),
                             (0, 0.53, 0.45, 0.15, 0.1)], 8, at=tilt, turn=0, hollow=True)
    for x, high, r, n in ((0, 0.6, 0.075, 6), (0.105, 0.53, 0.062, 5)):
        loft("Crystal", CRYSTAL, [(x, 0.54, 0.38, r * 0.8, r * 0.8), (x * 1.2, 0.55, high - 0.06, r, r), (x * 1.35, 0.56, high + 0.06, 0, 0)], n, at=tilt)

    owner = "Head"
    head = [(0.22, 0.42, 0.2, 0.17), (0.1, 0.42, 0.31, 0.26), (-0.1, 0.41, 0.345, 0.275), (-0.26, 0.38, 0.305, 0.235),
            (-0.37, 0.345, 0.205, 0.155), (-0.48, 0.33, 0.1, 0.085)]
    loft("Head", FUR, [(0, y, z, a, b) for y, z, a, b in head], 10, v=Z)
    loft("Nose", PINK, [(0, -0.44, 0.345, 0.05, 0.05), (0, -0.48, 0.35, 0.09, 0.08), (0, -0.545, 0.355, 0.082, 0.072),
                        (0, -0.58, 0.36, 0.04, 0.035)], 8, v=Z, turn=0)
    look = Matrix.Translation((0.165, -0.335, 0.41)) @ Matrix.Rotation(radians(32), 4, "Z")
    loft("Eye", NIGHT, [(0, 0.05, 0, 0.066, 0.072), (0, -0.03, 0, 0.066, 0.072), (0, -0.055, 0, 0.044, 0.05)], 8, v=Z, at=look)
    loft("Glint", CLAW, [(-0.012, -0.04, 0.016, 0.022, 0.024), (-0.012, -0.072, 0.016, 0.02, 0.022)], 6, v=Z, at=look)

    owner = "Claw.L"
    loft("Arm", FUR, [(0.25, -0.05, 0.3, 0.1, 0.1), (0.31, -0.12, 0.25, 0.125, 0.125), (0.345, -0.2, 0.17, 0.115, 0.11),
                      (0.35, -0.26, 0.12, 0.08, 0.07)], 8, v=(Z - Y).normalized())
    paw = Matrix.Translation((0.35, -0.28, 0.122)) @ Matrix.Rotation(radians(10), 4, "Z")
    loft("Paw", FUR, [(0, 0.1, 0, 0.07, 0.06), (0, 0.04, 0.01, 0.13, 0.105), (0, -0.06, 0.005, 0.15, 0.1),
                      (0, -0.13, -0.01, 0.125, 0.065)], 8, v=Z, at=paw)
    for i in (-1, 0, 1):
        claw = paw @ Matrix.Translation((i * 0.093, -0.08, 0.01)) @ Matrix.Rotation(radians(i * 10), 4, "Z")
        long = 1.1 if i == 0 else 1
        loft("Digging claw", CLAW, [(0, 0, 0, 0.05, 0.045), (0, -0.14 * long, 0.004, 0.056, 0.05), (0, -0.27 * long, -0.105, 0, 0)], 6, v=Z, at=claw)

    owner = "Foot.L"
    foot = Matrix.Translation((0.27, 0.22, -0.006)) @ Matrix.Rotation(radians(14), 4, "Z")
    loft("Foot", FUR, [(0, 0.14, 0.085, 0.075, 0.07), (0, -0.03, 0.08, 0.12, 0.08), (0, -0.15, 0.05, 0.08, 0.045)], 8, v=Z, at=foot)
    for side in (-0.05, 0.05):
        loft("Toe", CLAW, [(side, -0.12, 0.042, 0.036, 0.034), (side, -0.21, 0.012, 0, 0)], 5, v=Z, at=foot)


# ---------- Helmets ----------
# Modeled around their own rim center, then set on the crown with the front a little up, to free the eyes.
SEAT = Matrix.Translation((0, -0.05, 0.545)) @ Matrix.Rotation(radians(-4), 4, "X")


def turned(name, color, profile, n=10, hollow=False, turn=0):
    """Around the helmet's axis: (height, radius)."""
    return loft(name, color, [(0, 0, z, r, r) for z, r in profile], n, at=SEAT, hollow=hollow, turn=turn)


def dome(color, top=0.3, n=8):
    return turned("Dome", color, [(-0.01, 0.37), (0.1, 0.36), (top * 0.72, 0.25), (top, 0.1)], n)


def ridge(name, color, top):
    """A band over a dome, front to back. Thicker where it is steep."""
    path = [(-0.37, 0.05, 0.1), (-0.265, 0.23, 0.06), (0, top, 0.035), (0.265, 0.23, 0.06), (0.37, 0.05, 0.1)]
    return loft(name, color, [(0, y, z, 0.075, h) for y, z, h in path], 4, v=Z, at=SEAT)


def spin(angle):
    return SEAT @ Matrix.Rotation(radians(angle), 4, "Z")


def rivets(color, radius, z, angles, size=0.035):
    for a in angles:
        loft("Rivet", color, [(0, -radius + 0.03, z, size, size), (0, -radius - 0.025, z, size * 0.7, size * 0.7)],
             5, v=Z, at=spin(a))


def knotted_cloth():
    turned("Cloth", CLOTH, [(-0.01, 0.36), (0.06, 0.375), (0.16, 0.3), (0.235, 0.12)], 8)
    turned("Hem", CLOTH, [(-0.035, 0.39), (0.035, 0.41), (0.06, 0.37)], 8)
    for a in (45, 135):
        at = spin(a)
        loft("Knot", CLOTH, [(0, -0.37, 0.02, 0.05, 0.05), (0, -0.42, 0.03, 0.08, 0.08), (0, -0.5, 0.045, 0, 0)], 5, v=Z, at=at)
        for s in (-1, 1):
            loft("Knot ear", CLOTH, [(s * 0.02, -0.41, 0.05, 0.05, 0.05), (s * 0.085, -0.45, 0.085, 0.075, 0.055), (s * 0.15, -0.48, 0.13, 0, 0)], 4, v=Z, at=at)


def miner():
    dome(BRASS, 0.31)
    turned("Brim", BRASS, [(-0.03, 0.42), (0.02, 0.43), (0.05, 0.36)])
    ridge("Ridge", BRASS, 0.35)
    loft("Lamp housing", DARK, [(0, -0.24, 0.17, 0.1, 0.1), (0, -0.41, 0.17, 0.13, 0.13)], 8, v=Z, at=SEAT)
    loft("Lamp", LAMP, [(0, -0.4, 0.17, 0.09, 0.09), (0, -0.46, 0.17, 0.055, 0.055)], 8, v=Z, at=SEAT)
    rivets(DARK, 0.35, 0.09, (100,))


def kettle_hat():
    turned("Brim", STEEL, [(-0.05, 0.485), (-0.015, 0.495), (0.05, 0.36)], 12)
    turned("Dome", STEEL, [(-0.01, 0.35), (0.12, 0.34), (0.21, 0.24), (0.265, 0.1)], 8)
    turned("Band", DARK, [(0.02, 0.375), (0.085, 0.365)])
    turned("Knob", STEEL, [(0.25, 0.05), (0.29, 0.065), (0.33, 0.03)], 6)
    rivets(STEEL, 0.365, 0.055, (36, 108), 0.03)


def horned():
    dome(BROWN, 0.32)
    turned("Rim", DARK, [(-0.03, 0.39), (0.06, 0.385)])
    ridge("Crest strap", DARK, 0.36)
    side = Vector((-0.3, 0, 0.95))
    loft("Horn collar", DARK, [(0.27, 0, 0.13, 0.125, 0.125), (0.4, 0, 0.17, 0.125, 0.125)], 6, u=side, v=Y, at=SEAT)
    path = [((0.36, 0, 0.158), 0.08, (0.3, 0, -0.95)), ((0.47, 0, 0.19), 0.085, (0.5, 0, -0.87)), ((0.57, -0.01, 0.27), 0.07, (0.85, 0, -0.5)),
            ((0.61, -0.02, 0.39), 0.045, (1, 0, 0))]
    points = [Vector(c) + Vector(u) * r * sin(2 * pi * j / 6) + Y * r * cos(2 * pi * j / 6) for c, r, u in path for j in range(6)]
    points.append(Vector((0.59, -0.03, 0.55)))
    faces = [[k * 6 + j, k * 6 + (j + 1) % 6, k * 6 + 6 + (j + 1) % 6, k * 6 + 6 + j] for k in range(3) for j in range(6)]
    faces += [[18 + j, 18 + (j + 1) % 6, 24] for j in range(6)] + [list(range(6))]
    solid("Horn", CLOTH, points, faces, SEAT)


def knight():
    dome(DARK, 0.32)
    turned("Rim", STEEL, [(-0.03, 0.395), (0.045, 0.4), (0.07, 0.36)])
    loft("Nose guard", STEEL, [(0, -0.4, -0.09, 0.03, 0.02), (0, -0.4, 0.02, 0.045, 0.03), (0, -0.35, 0.17, 0.05, 0.035), (0, -0.27, 0.23, 0.03, 0.03)], 4, at=SEAT)
    # One comb with a wavy top, front to back.
    for i, (y, z, r) in enumerate([(-0.29, 0.28, 0.1), (-0.15, 0.38, 0.13), (0.02, 0.41, 0.14), (0.19, 0.35, 0.13), (0.33, 0.22, 0.11)]):
        loft("Plume", RED, [(0, y - r * 0.85, z + 0.01, 0.045, r * 0.6), (0, y, z, 0.075, r * 1.15), (0, y + r * 1.3, z - 0.02, 0, 0)], 6, v=Z, at=SEAT, turn=0)


def drill():
    turned("Base", DARK, [(-0.03, 0.42), (0.06, 0.405), (0.09, 0.34)])
    z, r = 0.07, 0.36
    for i in range(4):
        # Each ring is turned a little further, so the steps read as a thread.
        turned("Ring", (ORANGE, STEEL)[i % 2], [(z, r - 0.06), (z + 0.02, r), (z + 0.15, r - 0.105)], 8)
        z, r = z + 0.13, r - 0.075
    turned("Point", STEEL, [(z - 0.02, 0.075), (z + 0.02, 0.085), (z + 0.21, 0)], 6)
    rivets(STEEL, 0.4, 0.02, (90,), 0.045)


def emerald():
    dome(DARK, 0.27)
    turned("Rim", DARK, [(-0.03, 0.41), (0.05, 0.395)])
    for i, a in enumerate((30, 90, 150)):
        gem("Emerald", GREEN, 0, -0.33, 0.2, 0.095, 0.13, 0.22 + 0.03 * (i % 2), (0, -0.07), 5, spin(a))
        loft("Claw setting", STEEL, [(0, -0.33, 0.03, 0.075, 0.07), (0, -0.345, 0.13, 0.095, 0.085)], 5, at=spin(a))
    gem("Great emerald", GREEN, 0, 0, 0.36, 0.14, 0.14, 0.28, n=6, at=SEAT)


def crown():
    turned("Cap", RED, [(0, 0.34), (0.13, 0.37), (0.27, 0.3), (0.35, 0.14)])
    turned("Band", GOLD, [(-0.035, 0.41), (0.1, 0.43), (0.125, 0.4)])
    for a in (30, 90, 150):
        loft("Point", GOLD, [(0, -0.375, 0.08, 0.145, 0.05), (0, -0.46, 0.36, 0, 0)], 4, at=spin(a), turn=0)
    for u, v in ((X, Y), (Y, X)):
        arch = [(-0.38, 0.08), (-0.27, 0.3), (0, 0.4), (0.27, 0.3), (0.38, 0.08)]
        loft("Arch", GOLD, [((v * s).x, (v * s).y, z, 0.055, 0.04) for s, z in arch], 4, u=u, v=Z, at=SEAT, turn=0)
    ball("Orb", GOLD, 0, 0, 0.47, 0.1, 8, SEAT)


HELMETS = [knotted_cloth, miner, kettle_hat, horned, knight, drill, emerald, crown]


# ---------- Clips ----------
def ease(t, keys):
    """Smooth value at t from [(frame of 24, value), ...]."""
    f = t * 24
    for (a, p), (b, q) in zip(keys, keys[1:]):
        if f <= b:
            k = (f - a) / (b - a)
            return p + (q - p) * k * k * (3 - 2 * k)


def idle(pose, t):
    a = 2 * pi * t
    up = 0.012 * sin(a)
    pose("Body", 1.5 * sin(a), move=(0, 0, up))
    # Sniffs around: a slow look from side to side, with two quick nods.
    pose("Head", 3.5 * sin(2 * a), 0, 7 * sin(a))
    pose("Claw.L", -4 * sin(a), move=(0, 0, -up))
    pose("Claw.R", -4 * sin(a), move=(0, 0, -up))


def walk(pose, t):
    a = 4 * pi * t + 0.9  # two quick waddles a second
    s, c = sin(a), cos(a)
    pose("Body", 0, -6 * c, 6 * s, move=(-0.02 * c, 0, 0.02 * abs(c)))
    pose("Head", 2.5 * cos(2 * a), 4 * c, -5 * s)
    # A limb slides back flat on the ground and comes forward lifted. Claw and foot of one side alternate.
    for side, i in (("L", 1), ("R", -1)):
        up, down = max(0, i * c), max(0, -i * c)
        pose("Claw." + side, -26 * up, move=(0, -0.07 * i * s, 0.04 * up + 0.03 * down))
        pose("Foot." + side, 18 * down, move=(0, 0.06 * i * s, 0.06 * down))


def mine(pose, t):
    # Left claw strikes at frame 8, right claw at frame 16: lift, hit in front, then rake back.
    lifts = {"L": [(0, 0), (5, 1), (6, 1), (8, 0.1), (11, 0), (24, 0)], "R": [(0, 0), (8, 0), (13, 1), (14, 1), (16, 0.1), (19, 0), (24, 0)]}
    reaches = {"L": [(0, 0), (6, -0.3), (8, 1), (12, -0.4), (18, 0), (24, 0)], "R": [(0, 0), (8, 0), (14, -0.3), (16, 1), (20, -0.4), (24, 0)]}
    lunge = ease(t, [(0, 0), (6, -0.6), (8, 1), (14, -0.6), (16, 1), (24, 0)])
    twist = ease(t, [(0, 0), (6, 1), (8, -1), (14, -1.1), (16, 1), (24, 0)])
    pose("Body", 4 * lunge, 0, 9 * twist, move=(0, -0.05 * lunge, 0))
    pose("Head", 7 * lunge, 0, -5 * twist)
    for side, i in (("L", 1), ("R", -1)):
        lift, reach = ease(t, lifts[side]), ease(t, reaches[side])
        # Out to the side while lifted, clear of the helmet.
        pose("Claw." + side, -66 * lift - 4 * lunge, 0, 24 * i * lift, move=(0, -0.1 * reach, 0.05 * lift + 0.03 * max(lunge, 0)))


CLIPS = {"Idle": (30, idle), "Walk": (24, walk), "Mine": (24, mine)}


def helmets(numbers, palette):
    global owner
    start()
    for i in numbers:
        owner = f"Helmet{i}"
        HELMETS[i - 1]()
    finish(f"mole-helmets/{numbers[0]}", palette, max_triangles=300 * len(numbers), ground=False,
           nodes={f"Helmet{i}": (None, HEAD) for i in numbers})


start()
body()
finish("mole", [FUR, NIGHT, PINK, CLAW, OAK, CRYSTAL], max_triangles=1200, bones=BONES, clips=CLIPS)
settled = bpy.data.objects["Rig"].data.bones["Head"].head_local
assert (settled - Vector(HEAD)).length < 0.001, f"The body moved to the ground, so the helmets miss the head: {settled}"

helmets((1, 2, 3, 4), [CLOTH, BRASS, LAMP, STEEL, DARK, BROWN])
helmets((5, 6, 7, 8), [DARK, STEEL, RED, ORANGE, GREEN, GOLD])

# Join the two runs into one file.
folder = ROOT / "art" / "mole-helmets"
with bpy.data.libraries.load(str(folder / "1" / "source.blend")) as (there, here):
    here.objects = there.objects
for obj in here.objects:
    bpy.context.collection.objects.link(obj)
    obj.data.materials[0] = bpy.data.materials["Flat paint"]
bpy.data.orphans_purge(do_recursive=True)
found = {o.name: sum(len(p.vertices) - 2 for p in o.data.polygons) for o in bpy.data.objects}
assert sorted(found) == [f"Helmet{i}" for i in range(1, 9)], found
assert max(found.values()) <= 300, found
bpy.ops.wm.save_as_mainfile(filepath=str(folder / "source.blend"))
bpy.ops.export_scene.gltf(filepath=str(folder / "model.glb"), export_format="GLB", export_vertex_color="MATERIAL", export_animations=False)
for run in "15":
    shutil.rmtree(folder / run)
print("ASSET helmets", dict(sorted(found.items())))

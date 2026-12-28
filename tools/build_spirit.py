"""Spirit: a dead Gnome. Hat, beard and face follow tools/build_gnome.py, the body, bones and clips the old Shade model (in git history)."""

import sys

sys.path.insert(0, "tools")
from math import cos, pi, radians, sin

import bpy
from mathutils import Euler, Vector
from asset_pipeline import bone, finish, paint, start, uneven

HAT, ROBE, COWL = "#a45fd0", "#844fa8", "#4a468f"
FACE, BEARD, ICE = "#182133", "#c3b0ea", "#86eef8"


def solid(name, owner, color, points, faces):
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata([Vector(p) for p in points], [], faces)
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    return bone(paint(obj, color), owner)


def skin(name, owner, color, rings):
    """Closed solid from rings of points, all with the same count."""
    n = len(rings[0])
    faces = [
        (k * n + j, k * n + (j + 1) % n, (k + 1) * n + (j + 1) % n, (k + 1) * n + j)
        for k in range(len(rings) - 1)
        for j in range(n)
    ]
    faces += [tuple(reversed(range(n))), tuple(range((len(rings) - 1) * n, len(rings) * n))]
    return solid(name, owner, color, [p for r in rings for p in r], faces)


def mass(name, owner, color, rings, n=8):
    """Upright mass. Rings: (z, half width, half depth, y, x). A flat side faces front."""
    rows = []
    for ring in rings:
        z, w, d, y, x = (*ring, 0)[:5]
        rows.append([(x + sin(a) * w, y - cos(a) * d, z) for a in ((j + 0.5) / n * 2 * pi for j in range(n))])
    return skin(name, owner, color, rows)


def tube(name, owner, color, points, n=6):
    """Bent limb. Points: (x, y, z, radius)."""
    at = [Vector(p[:3]) for p in points]
    front = Vector((0, -1, 0))
    rings = []
    for k, p in enumerate(points):
        along = (at[min(k + 1, len(at) - 1)] - at[max(k - 1, 0)]).normalized()
        front = (front - along * front.dot(along)).normalized()
        side = along.cross(front)
        rings.append([at[k] + (side * sin(a) + front * cos(a)) * p[3] for a in ((j + 0.5) / n * 2 * pi for j in range(n))])
    return skin(name, owner, color, rings)


def crystal(name, owner, color, top, mid, bottom, width, depth):
    """Two tips and four shoulder points: eight broad facets."""
    x, y, z = mid
    points = [top, (x - width, y, z), (x, y - depth, z), (x + width, y, z), (x, y + depth, z), bottom]
    faces = [f for i in range(1, 5) for f in ((0, i, 1 + i % 4), (5, 1 + i % 4, i))]
    return solid(name, owner, color, points, faces)


start()

# Robe: chest over a tapering tail
mass("Chest", "Float", ROBE, [(0.90, 0.22, 0.18, 0.03), (1.06, 0.40, 0.29, 0.025), (1.28, 0.44, 0.31, 0.02), (1.42, 0.26, 0.24, 0.04)])
mass("Tail", "Tail", ROBE, [
    (0.238, 0.012, 0.014, 0.17), (0.50, 0.15, 0.13, 0.095), (0.80, 0.28, 0.22, 0.035), (0.99, 0.36, 0.28, 0.025), (1.05, 0.30, 0.24, 0.025)])
mass("Cowl", "Float", COWL, [(1.27, 0.40, 0.29, 0.02), (1.33, 0.49, 0.36, 0.02), (1.42, 0.45, 0.33, 0.04), (1.48, 0.32, 0.25, 0.05)])
crystal("Robe fold", "Tail", HAT, (0.25, 0.0, 0.93), (0.17, -0.11, 0.70), (0.06, 0.06, 0.42), 0.09, 0.07)
crystal("Shard setting", "Float", COWL, (0, -0.24, 1.18), (0, -0.265, 1.0), (0, -0.17, 0.78), 0.16, 0.06)
crystal("Shard", "Float", ICE, (0, -0.28, 1.13), (0, -0.33, 1.0), (0, -0.23, 0.84), 0.105, 0.07)

# Torn hem: every second point of the lowest ring hangs down over the tail
TURN = [(j + 0.5) / 12 * 2 * pi for j in range(12)]
skin("Torn hem", "Float", ROBE, [
    [(sin(a) * w, 0.03 - cos(a) * d, z - tear * (j % 2)) for j, a in enumerate(TURN)]
    for z, w, d, tear in [(0.97, 0.41, 0.31, 0.2), (1.08, 0.40, 0.30, 0), (1.16, 0.36, 0.26, 0)]])

# Head and face
mass("Head", "Head", COWL, [(1.36, 0.24, 0.22, 0.02), (1.47, 0.36, 0.32, 0.02), (1.66, 0.40, 0.36, 0.02), (1.84, 0.35, 0.31, 0.03)], 10)
mass("Face", "Head", FACE, [(1.42, 0.20, 0.07, -0.24), (1.52, 0.29, 0.13, -0.24), (1.68, 0.31, 0.15, -0.24), (1.80, 0.26, 0.10, -0.24)])
crystal("Eye", "Head", ICE, (0.150, -0.36, 1.735), (0.145, -0.385, 1.645), (0.135, -0.36, 1.555), 0.08, 0.05)
mass("Beard", "Head", BEARD, [(1.10, 0.05, 0.045, -0.39), (1.30, 0.20, 0.12, -0.34), (1.45, 0.27, 0.13, -0.29), (1.53, 0.245, 0.10, -0.27)])
tube("Moustache", "Head", BEARD, [(-0.02, -0.425, 1.485, 0.05), (0.09, -0.425, 1.465, 0.06), (0.20, -0.38, 1.50, 0.05), (0.29, -0.30, 1.59, 0.012)])
mass("Nose", "Head", HAT, [(1.475, 0.03, 0.03, -0.45), (1.50, 0.07, 0.07, -0.45), (1.56, 0.075, 0.075, -0.445), (1.605, 0.03, 0.03, -0.43)], 6)

# The Gnome's hat, leaning back so the face shows from above
TILT = Euler((radians(-11), 0, 0)).to_matrix()


def hat(name, rings, n=10):
    """Rings: (x, z, radius, lean to +X in degrees), in the tilted space of the hat."""
    rows = []
    for x, z, r, lean in rings:
        spin = Euler((0, radians(lean), 0)).to_matrix()
        rows.append([
            Vector((0, 0.03, 1.79)) + TILT @ (Vector((x, 0, z)) + spin @ Vector((sin(a) * r, -cos(a) * r * 0.94, 0)))
            for a in ((j + 0.5) / n * 2 * pi for j in range(n))
        ])
    uneven(skin(name, "Head", HAT, rows))


hat("Brim", [(0, -0.02, 0.38, 0), (0, 0, 0.485, 0), (0, 0.085, 0.465, 0), (0, 0.105, 0.36, 0)])
hat("Cone", [(0, 0.03, 0.36, 0), (0, 0.09, 0.385, 0), (0.012, 0.47, 0.215, 6), (0.02, 0.50, 0.18, 10)])
hat("Tip", [(0.0, 0.45, 0.18, 10), (0.02, 0.495, 0.195, 14), (0.09, 0.665, 0.125, 38), (0.19, 0.765, 0.078, 62), (0.355, 0.835, 0.012, 75)])

crystal("Wisp", "Wisp.L", ICE, (0.62, 0.025, 1.37), (0.77, 0.018, 1.155), (0.91, 0.06, 0.70), 0.149, 0.122)

BONES = {
    "Root": (None, (0, 0, 0)),
    "Float": ("Root", (0, 0, 1.27)),
    "Head": ("Float", (0, 0, 1.40)),
    "Tail": ("Float", (0, 0.02, 0.9)),
    "Wisp.L": ("Float", (0.62, 0.025, 1.37)),
    "Wisp.R": ("Float", (-0.62, 0.025, 1.37)),
}
WISPS = ((1, "Wisp.L"), (-1, "Wisp.R"))


def idle(pose, t):
    u = 2 * pi * t
    pose("Float", move=(0, 0, 0.12 * sin(u)))
    pose("Head", 2 * sin(u), 1.5 * sin(u), -2 * sin(u))
    pose("Tail", 7 * sin(u - 0.58), 3 * sin(u - 0.58))
    for s, wisp in WISPS:
        pose(wisp, s * 7 * sin(u), s * 12 * sin(u + s * 0.65), s * 4 * sin(u))


def glide(pose, t):
    u = 2 * pi * t
    pose("Float", 12, move=(0, 0, 0.045 * sin(u) + 0.025))
    pose("Head", -5, 1.7 * sin(u))
    pose("Tail", 27 + 5 * sin(u - 0.6), 3 * sin(u))
    for s, wisp in WISPS:
        pose(wisp, 32 + 5 * sin(u + s * 0.7), s * 9, s * 4)


def cast(pose, t):
    # The wisps pull in until frame 4, fly out at frame 8, then settle.
    frame = t * 18
    knots = [(0, 0, 0), (4, 1, 0), (8, 0, 1), (12, 0, 0.6), (18, 0, 0)]
    (a, pull0, fan0), (b, pull1, fan1) = next(p for p in zip(knots, knots[1:]) if frame <= p[1][0] + 1e-6)
    k = (frame - a) / (b - a)
    k = k * k * (3 - 2 * k)
    pull, fan = pull0 + (pull1 - pull0) * k, fan0 + (fan1 - fan0) * k
    pose("Float", -7 * pull + 4 * fan, move=(0, 0, 0.06 * pull + 0.12 * fan))
    pose("Head", 3 * pull - 4 * fan)
    pose("Tail", 5 * pull + 14 * fan)
    for s, wisp in WISPS:
        pose(wisp, -22 * pull + 15 * fan, s * (30 * pull - 55 * fan), s * 17 * fan,
             move=(s * (-0.11 * pull + 0.19 * fan), 0, 0.09 * pull + 0.14 * fan))


finish(
    "spirit",
    [HAT, ROBE, COWL, FACE, BEARD, ICE],
    max_triangles=1200,
    ground=False,
    bones=BONES,
    clips={"Idle": (30, idle), "Glide": (24, glide), "Cast": (18, cast)},
)

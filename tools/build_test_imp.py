"""Horned imp brute, still model. Draft: art/thrall/draft.png (front, side, diagonal).

Sizes are in draft shares: 1.0 share is the full height, and K tiles make one share.
Front is -Y. Paired parts are modeled on +X only; the pipeline mirrors them.
"""

import random
import sys
from math import cos, pi, radians, sin

sys.path.insert(0, "tools")
import bmesh
import bpy
from mathutils import Euler, Matrix, Vector
from asset_pipeline import finish, paint, start

K = 2.0  # tiles per share: the draft is 2 tiles tall
CRIMSON = "#b13d5e"  # body, head, muzzle, arms, fists
DEEP = "#5c1d33"  # legs, skirt, boots, mouth, nostrils
SLATE = "#2e3a48"  # shoulder pads, belt, boot soles, pupils
STEEL = "#9aa6b3"  # spikes, claws, rivets, studs
GOLD = "#ecb04e"  # horn, brows, eyes, bracers, buckle
BONE = "#f3e0b6"  # fangs
RNG = random.Random(1)
SEG = 16


def ring_angles(seg):
    return [2 * pi * i / seg for i in range(seg)]


def quads(bm, low, high):
    n = len(low)
    for i in range(n):
        j = (i + 1) % n
        bm.faces.new((low[i], low[j], high[j], high[i]))


def fan(bm, apex, ring):
    n = len(ring)
    for i in range(n):
        bm.faces.new((apex, ring[i], ring[(i + 1) % n]))


def solid(name, bm, color):
    bm.normal_update()
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    return paint(obj, color)


def place(bm, at, rot=(0, 0, 0)):
    """Turn a shape built at the origin (degrees) and move it to `at` (shares)."""
    turn = Euler([radians(a) for a in rot]).to_matrix().to_4x4()
    bmesh.ops.transform(bm, matrix=Matrix.Translation(Vector(at) * K) @ turn, verts=bm.verts)


def loft(name, rings, color, seg=SEG):
    """Closed tube through rings (z, cx, cy, rx, ry), bottom to top, in shares."""
    bm = bmesh.new()
    rows = [
        [bm.verts.new(((cx + rx * cos(a)) * K, (cy + ry * sin(a)) * K, z * K)) for a in ring_angles(seg)]
        for z, cx, cy, rx, ry in rings
    ]
    for low, high in zip(rows, rows[1:]):
        quads(bm, low, high)
    bm.faces.new(rows[0][::-1])
    bm.faces.new(rows[-1])
    return solid(name, bm, color)


def blob(name, at, radii, color, rot=(0, 0, 0), seg=12, rings=5):
    """Ellipsoid lump centered on `at`, radii in shares."""
    bm = bmesh.new()
    rx, ry, rz = (r * K for r in radii)
    top = bm.verts.new((0, 0, rz))
    bottom = bm.verts.new((0, 0, -rz))
    rows = [
        [bm.verts.new((rx * sin(t) * cos(a), ry * sin(t) * sin(a), rz * cos(t))) for a in ring_angles(seg)]
        for t in (pi * i / rings for i in range(1, rings))
    ]
    fan(bm, top, rows[0])
    for low, high in zip(rows, rows[1:]):
        quads(bm, low, high)
    fan(bm, bottom, rows[-1])
    place(bm, at, rot)
    return solid(name, bm, color)


def box(name, at, size, color, rot=(0, 0, 0), bevel=0.012):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.scale(bm, vec=[s * K for s in size], verts=bm.verts)
    bmesh.ops.bevel(bm, geom=list(bm.edges), offset=bevel * K, profile=0.5, segments=3, affect="EDGES")
    place(bm, at, rot)
    return solid(name, bm, color)


def spike(name, base, tip, radius, color, seg=8):
    """Tapered point from a round base (radius) to a tip, all in shares."""
    bm = bmesh.new()
    d = Vector(tip) - Vector(base)
    ring = [bm.verts.new((radius * K * cos(a), radius * K * sin(a), 0)) for a in ring_angles(seg)]
    apex = bm.verts.new((0, 0, d.length * K))
    bm.faces.new(ring)
    fan(bm, apex, ring)
    turn = Vector((0, 0, 1)).rotation_difference(d.normalized()).to_matrix().to_4x4()
    bmesh.ops.transform(bm, matrix=Matrix.Translation(Vector(base) * K) @ turn, verts=bm.verts)
    return solid(name, bm, color)


def rivet(name, at, size=0.014):
    s = size * RNG.uniform(0.9, 1.1)
    return blob(name, at, (s, s, s), STEEL, seg=8, rings=3)


start()

# Legs and boot soles. Paired: +X only.
loft(
    "Leg",
    [(0.02, 0.13, 0.0, 0.115, 0.15), (0.06, 0.13, 0.0, 0.11, 0.14), (0.10, 0.13, 0.0, 0.105, 0.135),
     (0.20, 0.13, 0.0, 0.115, 0.145), (0.34, 0.13, 0.0, 0.12, 0.15)],
    DEEP,
    seg=10,
)
loft("Boot sole", [(0.0, 0.13, -0.01, 0.125, 0.165), (0.028, 0.13, -0.01, 0.122, 0.16)], SLATE)
loft("Boot top", [(0.02, 0.13, -0.02, 0.13, 0.165), (0.09, 0.13, -0.02, 0.135, 0.17),
                  (0.11, 0.13, 0.0, 0.11, 0.14)], DEEP)
for x in (0.08, 0.13, 0.18):
    spike(f"Toe claw {x}", (x, -0.135, 0.035), (x, -0.20, 0.012), 0.014, STEEL)

# Layered skirt: one body, a front tab, two side tabs, studs on the tab hem.
loft(
    "Skirt",
    [(0.17, 0, 0, 0.225, 0.14), (0.26, 0, 0, 0.235, 0.15), (0.37, 0, 0, 0.23, 0.16)],
    DEEP,
)
box("Skirt tab", (0, -0.15, 0.23), (0.12, 0.05, 0.13), DEEP)
box("Skirt tab side", (0.17, -0.135, 0.225), (0.10, 0.05, 0.12), DEEP)
rivet("Tab stud", (0.035, -0.178, 0.168), 0.012)

# Belt: rim rings follow the torso outline. End rings sit inside the torso.
loft(
    "Belt",
    [(0.355, 0, 0.08, 0.19, 0.19), (0.368, 0, 0.08, 0.24, 0.23),
     (0.402, 0, 0.08, 0.24, 0.23), (0.415, 0, 0.08, 0.19, 0.19)],
    SLATE,
)
box("Buckle frame", (0, -0.16, 0.385), (0.13, 0.05, 0.05), GOLD)
box("Buckle plate", (0, -0.195, 0.385), (0.07, 0.03, 0.026), SLATE)
rivet("Buckle rivet top", (0.052, -0.192, 0.37))
rivet("Buckle rivet low", (0.052, -0.192, 0.40))
for a in (-60, -30, 30, 60):
    rad = radians(a)
    rivet(f"Belt rivet {a}", (0.24 * cos(rad), 0.08 + 0.23 * sin(rad), 0.385))

# Torso: a hunched barrel. Front ring at the chest, deep back.
loft(
    "Torso",
    [(0.24, 0, 0.09, 0.19, 0.20), (0.32, 0, 0.09, 0.20, 0.21), (0.42, 0, 0.09, 0.21, 0.21),
     (0.50, 0, 0.08, 0.215, 0.22), (0.58, 0, 0.02, 0.20, 0.27), (0.645, 0, -0.01, 0.175, 0.26),
     (0.70, 0, -0.02, 0.10, 0.14)],
    CRIMSON,
    seg=12,
)
blob("Back hump", (0, 0.20, 0.60), (0.17, 0.12, 0.10), CRIMSON)

# Head: its own mass, pushed forward and low.
loft(
    "Head",
    [(0.56, 0, -0.14, 0.15, 0.16), (0.62, 0, -0.13, 0.185, 0.18), (0.68, 0, -0.12, 0.205, 0.19),
     (0.74, 0, -0.12, 0.19, 0.19), (0.79, 0, -0.12, 0.14, 0.19), (0.83, 0, -0.12, 0.10, 0.17),
     (0.86, 0, -0.11, 0.06, 0.12)],
    CRIMSON,
    seg=10,
)
blob("Brow ridge", (0, -0.23, 0.745), (0.15, 0.055, 0.03), CRIMSON)
blob("Muzzle", (0, -0.24, 0.62), (0.15, 0.08, 0.075), CRIMSON)
blob("Lower jaw", (0, -0.25, 0.55), (0.13, 0.07, 0.04), CRIMSON)
blob("Lower lip", (0, -0.29, 0.585), (0.12, 0.04, 0.025), CRIMSON)
blob("Upper lip", (0, -0.28, 0.645), (0.13, 0.05, 0.03), CRIMSON)
blob("Mouth", (0, -0.29, 0.612), (0.105, 0.05, 0.02), DEEP)
blob("Nostril", (0.045, -0.30, 0.685), (0.02, 0.022, 0.014), DEEP, seg=8, rings=3)
spike("Fang", (0.085, -0.265, 0.575), (0.10, -0.315, 0.68), 0.022, BONE)
blob("Eye", (0.065, -0.28, 0.715), (0.03, 0.028, 0.016), GOLD, seg=10)
blob("Pupil", (0.068, -0.305, 0.715), (0.011, 0.011, 0.011), SLATE, seg=8, rings=3)
box("Brow", (0.065, -0.275, 0.752), (0.10, 0.05, 0.03), GOLD, rot=(0, -20, 0), bevel=0.01)

# The one big horn, centered on top.
loft(
    "Horn",
    [(0.80, 0, -0.04, 0.065, 0.065), (0.86, 0, -0.045, 0.055, 0.055), (0.92, 0, -0.05, 0.04, 0.04),
     (0.96, 0, -0.05, 0.025, 0.025), (0.99, 0, -0.05, 0.01, 0.01), (1.0, 0, -0.05, 0.004, 0.004)],
    GOLD,
)

# Shoulder pad: rimmed, riveted, two spikes. Paired: +X only.
loft("Pad rim", [(0.53, 0.31, 0.06, 0.15, 0.165), (0.56, 0.31, 0.06, 0.17, 0.185)], SLATE)
blob("Shoulder pad", (0.31, 0.06, 0.63), (0.16, 0.18, 0.105), SLATE, seg=8, rings=5)
for a in (-150, -90, -30, 30, 90, 150):
    rad = radians(a)
    rivet(f"Pad rivet {a}", (0.31 + 0.155 * cos(rad), 0.06 + 0.16 * sin(rad), 0.565))
spike("Pad spike front", (0.31, -0.02, 0.69), (0.315, -0.03, 0.79), 0.024, STEEL)
spike("Pad spike back", (0.31, 0.14, 0.69), (0.315, 0.15, 0.785), 0.024, STEEL)

# Arm, gold bracer, fist with fingers, claws and thumb. Paired: +X only.
loft(
    "Arm",
    [(0.30, 0.33, -0.03, 0.10, 0.10), (0.34, 0.33, -0.03, 0.095, 0.095), (0.40, 0.33, -0.02, 0.10, 0.10),
     (0.46, 0.33, -0.01, 0.11, 0.11), (0.52, 0.31, 0.02, 0.12, 0.12), (0.58, 0.29, 0.03, 0.12, 0.13)],
    CRIMSON,
    seg=10,
)
loft(
    "Bracer",
    [(0.365, 0.33, -0.03, 0.095, 0.095), (0.38, 0.33, -0.03, 0.118, 0.118),
     (0.42, 0.33, -0.02, 0.12, 0.12), (0.435, 0.33, -0.02, 0.095, 0.095)],
    GOLD,
)
blob("Bicep", (0.33, -0.01, 0.50), (0.125, 0.125, 0.09), CRIMSON)
for a in (-120, -90, -60):
    rad = radians(a)
    rivet(f"Bracer rivet {a}", (0.33 + 0.12 * cos(rad), -0.02 + 0.12 * sin(rad), 0.40))
blob("Fist", (0.33, -0.02, 0.27), (0.13, 0.13, 0.12), CRIMSON, seg=14, rings=6)
for x in (0.27, 0.33, 0.39):
    blob(f"Finger {x}", (x, -0.135, 0.245), (0.03, 0.035, 0.05), CRIMSON, seg=10, rings=4)
    spike(f"Finger claw {x}", (x, -0.16, 0.205), (x, -0.20, 0.175), 0.013, STEEL)
blob("Thumb", (0.19, -0.10, 0.29), (0.035, 0.045, 0.06), CRIMSON, seg=10, rings=4)

finish("test-imp", [CRIMSON, DEEP, SLATE, STEEL, GOLD, BONE])

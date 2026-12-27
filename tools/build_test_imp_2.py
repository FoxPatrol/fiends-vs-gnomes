import sys
sys.path.insert(0, "tools")
from math import pi, sin, cos, radians
import bpy
import bmesh
from mathutils import Matrix, Vector
from asset_pipeline import start, paint, finish

CRIMSON, DARK, GOLD, STEEL, GLOW, IVORY = "#a93658", "#2d3844", "#e8b24e", "#98a4b0", "#ffd84a", "#f2e6c8"
HY = -0.14  # head pushed forward, over the chest front

start()


def mesh_obj(name, bm):
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    return obj


def loft(name, rings, n=10):
    """Closed solid from horizontal rings (z, cx, cy, rx, ry), n sides, flat caps."""
    bm = bmesh.new()
    loops = [
        [bm.verts.new((cx + rx * cos(2 * pi * i / n), cy + ry * sin(2 * pi * i / n), z)) for i in range(n)]
        for z, cx, cy, rx, ry in rings
    ]
    for a, b in zip(loops, loops[1:]):
        for i in range(n):
            j = (i + 1) % n
            bm.faces.new((a[i], a[j], b[j], b[i]))
    bm.faces.new(loops[0][::-1])
    bm.faces.new(loops[-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    return mesh_obj(name, bm)


def ellipsoid(name, c, r, n=10, m=5):
    cx, cy, cz = c
    rx, ry, rz = r
    rings = []
    for k in range(m):
        t = -pi / 2 + 0.25 + (pi - 0.5) * k / (m - 1)
        rings.append((cz + rz * sin(t), cx, cy, rx * cos(t), ry * cos(t)))
    return loft(name, rings, n)


def box(name, c, s):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    for v in bm.verts:
        v.co = Vector((c[0] + v.co.x * s[0], c[1] + v.co.y * s[1], c[2] + v.co.z * s[2]))
    return mesh_obj(name, bm)


def tilt(obj, deg, pivot):
    """Turn a part around the Y axis through pivot, by moving its mesh."""
    p = Vector(pivot)
    obj.data.transform(Matrix.Translation(p) @ Matrix.Rotation(radians(deg), 4, "Y") @ Matrix.Translation(-p))
    return obj


def bevel(obj, width=0.02):
    mod = obj.modifiers.new("Bevel", "BEVEL")
    mod.width = width
    mod.segments = 3
    return obj


# Big masses: wide chest over a narrow waist, low head pushed forward.
head = loft("Head", [
    (1.08, 0, HY, 0.43, 0.34),
    (1.24, 0, HY, 0.50, 0.40),
    (1.42, 0, HY, 0.48, 0.40),
    (1.60, 0, HY, 0.40, 0.35),
    (1.74, 0, HY, 0.22, 0.20),
])
paint(head, CRIMSON)

torso = loft("Torso", [
    (0.76, 0, 0, 0.40, 0.32),
    (0.92, 0, 0, 0.54, 0.38),
    (1.10, 0, 0, 0.64, 0.44),
    (1.28, 0, 0, 0.70, 0.46),
    (1.44, 0, 0, 0.60, 0.42),
    (1.56, 0, -0.02, 0.40, 0.36),
])
paint(torso, CRIMSON)

clothes = loft("Clothes", [
    (0.36, 0, 0, 0.44, 0.36),
    (0.52, 0, 0, 0.42, 0.36),
    (0.68, 0, 0, 0.38, 0.33),
])
paint(clothes, DARK)

belt = bevel(loft("Belt", [
    (0.64, 0, 0, 0.44, 0.38),
    (0.82, 0, 0, 0.46, 0.40),
]))
paint(belt, DARK)

# Centered face and gear.
paint(bevel(box("Buckle", (0, -0.40, 0.73), (0.16, 0.06, 0.12))), GOLD)
paint(box("Mouth", (0, HY - 0.34, 1.11), (0.40, 0.08, 0.05)), DARK)

horn = loft("Horn", [
    (1.60, 0, HY, 0.16, 0.16),
    (1.76, 0, HY, 0.13, 0.13),
    (1.88, 0, HY - 0.01, 0.08, 0.08),
    (2.00, 0, HY - 0.02, 0.012, 0.012),
], n=8)
paint(horn, GOLD)

# Paired parts: +X side only, the mirror makes the other.
legs = loft("Leg", [
    (0.00, 0.25, -0.04, 0.20, 0.22),
    (0.12, 0.25, -0.04, 0.21, 0.23),
    (0.24, 0.25, -0.01, 0.18, 0.19),
    (0.44, 0.25, 0.00, 0.20, 0.20),
])
paint(legs, DARK)

pad = ellipsoid("Pad", (0.66, 0, 1.30), (0.30, 0.32, 0.22))
paint(pad, DARK)
paint(loft("PadSpike", [
    (1.42, 0.66, -0.02, 0.10, 0.10),
    (1.56, 0.68, -0.02, 0.06, 0.06),
    (1.70, 0.70, -0.02, 0.02, 0.02),
], n=8), STEEL)
paint(loft("PadSpike", [
    (1.34, 0.80, -0.02, 0.10, 0.10),
    (1.42, 0.88, -0.02, 0.06, 0.06),
    (1.50, 0.95, -0.02, 0.02, 0.02),
], n=8), STEEL)

arm = loft("Arm", [
    (0.56, 0.70, -0.08, 0.22, 0.22),
    (0.80, 0.70, -0.06, 0.22, 0.22),
    (1.00, 0.70, -0.03, 0.24, 0.24),
    (1.26, 0.66, 0.00, 0.26, 0.26),
])
paint(arm, CRIMSON)
paint(bevel(loft("Bracer", [
    (0.74, 0.70, -0.06, 0.25, 0.25),
    (0.84, 0.70, -0.05, 0.25, 0.25),
])), GOLD)
paint(ellipsoid("Fist", (0.70, -0.10, 0.40), (0.27, 0.29, 0.30)), CRIMSON)

eye_c = (0.19, HY - 0.34, 1.37)
paint(tilt(ellipsoid("Eye", eye_c, (0.12, 0.06, 0.075), n=8, m=4), -16, eye_c), GLOW)
brow_c = (0.19, HY - 0.32, 1.55)
paint(tilt(box("Brow", brow_c, (0.36, 0.12, 0.11)), -16, brow_c), DARK)
paint(loft("Tusk", [
    (1.12, 0.24, HY - 0.30, 0.08, 0.08),
    (1.20, 0.25, HY - 0.32, 0.065, 0.065),
    (1.27, 0.30, HY - 0.36, 0.02, 0.02),
], n=8), IVORY)

finish("test-imp-2", [CRIMSON, DARK, GOLD, STEEL, GLOW, IVORY], max_triangles=3000)

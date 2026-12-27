import math
import random
import sys
sys.path.insert(0, "tools")
import bmesh
import bpy
from mathutils import Vector
from asset_pipeline import start, paint, finish

# Lit tones, one flat color per material. The draft's maroon, brown, navy, gold, red.
BODY, LID, IRON, GOLD, GEM = "#742c42", "#925440", "#2c394b", "#f0b450", "#e0484c"
rng = random.Random(1)
AXES = {"x": ((0, 1, 0), (0, 0, 1), (1, 0, 0)), "y": ((1, 0, 0), (0, 0, 1), (0, 1, 0)), "z": ((1, 0, 0), (0, 1, 0), (0, 0, 1))}
GAP = 0.012  # groove between planks
COURSES = ((0.0, 0.19), (0.19, 0.39), (0.39, 0.59))
# Lid outline in (y, z), from the draft: shoulders, then a rounded top. Front and back are the ends.
ARCH = [(-0.345, 0.56), (-0.345, 0.58), (-0.30, 0.71), (-0.255, 0.835), (-0.13, 0.905), (0.0, 0.94),
        (0.13, 0.905), (0.255, 0.835), (0.30, 0.71), (0.345, 0.58), (0.345, 0.56)]


def commit(name, color, bm):
    """Turn a bmesh into one named object with one flat color."""
    obj = bpy.data.objects.new(name, bpy.data.meshes.new(name))
    bpy.context.collection.objects.link(obj)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    bm.to_mesh(obj.data)
    bm.free()
    return paint(obj, color)


def cube(bm, x0, x1, y0, y1, z0, z1, bevel=0.008):
    """Closed box with beveled edges. Thin boxes get a smaller bevel."""
    before = set(bm.verts)
    bmesh.ops.create_cube(bm, size=1.0)
    new = [v for v in bm.verts if v not in before]
    for v in new:
        x, y, z = v.co
        v.co = (x0 + (x + 0.5) * (x1 - x0), y0 + (y + 0.5) * (y1 - y0), z0 + (z + 0.5) * (z1 - z0))
    width = min(bevel, 0.4 * min(x1 - x0, y1 - y0, z1 - z0))
    if width > 0:
        edges = [e for e in bm.edges if e.verts[0] in new]
        bmesh.ops.bevel(bm, geom=edges, offset=width, profile=0.5, segments=3, affect="EDGES")


def circle(c, axis, ru, rv, n, d, phase=0.0):
    """n points on an ellipse across `axis`, moved d along it from c."""
    u, v, a = (Vector(t) for t in AXES[axis])
    origin = Vector(c) + a * d
    return [origin + u * (ru * math.cos(phase + 2 * math.pi * i / n)) + v * (rv * math.sin(phase + 2 * math.pi * i / n))
            for i in range(n)]


def loop(bm, pts):
    return [bm.verts.new(p) for p in pts]


def strip(bm, a, b):
    """Quads joining two loops of equal length."""
    for i in range(len(a)):
        j = (i + 1) % len(a)
        bm.faces.new((a[i], a[j], b[j], b[i]))


def cylinder(bm, c, axis, r, d0, d1, n=10):
    a = loop(bm, circle(c, axis, r, r, n, d0))
    b = loop(bm, circle(c, axis, r, r, n, d1))
    strip(bm, a, b)
    bm.faces.new(a)
    bm.faces.new(b)


def ring(bm, c, axis, outer, inner, d0, d1, n=16):
    """Hollow elliptical frame across `axis`, from depth d0 to d1."""
    o0 = loop(bm, circle(c, axis, outer[0], outer[1], n, d0))
    o1 = loop(bm, circle(c, axis, outer[0], outer[1], n, d1))
    i0 = loop(bm, circle(c, axis, inner[0], inner[1], n, d0))
    i1 = loop(bm, circle(c, axis, inner[0], inner[1], n, d1))
    strip(bm, o0, o1)
    strip(bm, i0, i1)
    strip(bm, o0, i0)
    strip(bm, o1, i1)


def rivet(bm, c, r=0.018):
    out = bmesh.ops.create_uvsphere(bm, u_segments=8, v_segments=4, radius=r * (1 + rng.uniform(-0.05, 0.05)))
    for v in out["verts"]:
        v.co = v.co + Vector(c)


def arch_z(y):
    for (y0, z0), (y1, z1) in zip(ARCH, ARCH[1:]):
        if y0 != y1 and min(y0, y1) <= y <= max(y0, y1):
            return z0 + (z1 - z0) * (y - y0) / (y1 - y0)
    raise ValueError(y)


def arch_strip(bm, x0, x1, ya, yb, top, under=None):
    """Prism along x under the lid arch, from y=ya to yb. Top is the arch lifted by `top`.
    Underside is the arch lowered by `under`, or a flat floor at z=0.5 so it sinks into the body."""
    ys = [ya] + [y for y, _ in ARCH if ya < y < yb] + [yb]
    outer = [(y, arch_z(y) + top) for y in ys]
    if under is None:
        inner = [(yb, 0.5), (ya, 0.5)]
    else:
        inner = [(y, arch_z(y) + under) for y in reversed(ys)]
    profile = outer + inner
    a = loop(bm, [(x0, y, z) for y, z in profile])
    b = loop(bm, [(x1, y, z) for y, z in profile])
    strip(bm, a, b)
    bm.faces.new(a)
    bm.faces.new(b)


def facet_ring(bm, y, ru, rv, n, phase):
    """Uneven ring of gem facets, at depth y."""
    pts = []
    for i in range(n):
        t = phase + 2 * math.pi * i / n
        k = 1 + rng.uniform(-0.08, 0.08)
        pts.append((ru * k * math.cos(t), y, 0.5 + rv * k * math.sin(t)))
    return loop(bm, pts)


def fan(bm, apex, ring_loop):
    for i in range(len(ring_loop)):
        bm.faces.new((apex, ring_loop[i], ring_loop[(i + 1) % len(ring_loop)]))


start()

# Body: solid core, then three courses of planks on every wall.
bm = bmesh.new()
cube(bm, -0.47, 0.47, -0.34, 0.34, 0.0, 0.59, bevel=0)
commit("body core", BODY, bm)

bm = bmesh.new()
for i, (z0, z1) in enumerate(COURSES):
    lo = z0 + (GAP / 2 if i else 0)
    hi = z1 - (GAP / 2 if i < 2 else 0)
    cube(bm, -0.49, 0.49, -0.36, -0.34, lo, hi, 0.006)  # front
    cube(bm, -0.49, 0.49, 0.34, 0.36, lo, hi, 0.006)  # back
    cube(bm, 0.47, 0.49, -0.34, 0.34, lo, hi, 0.006)  # +X end
    cube(bm, -0.49, -0.47, -0.34, 0.34, lo, hi, 0.006)  # -X end
commit("body planks", BODY, bm)

# Lid: four arch planks, grooved along the length.
bm = bmesh.new()
bounds = (-0.335, -0.17, 0.0, 0.17, 0.335)
for i in range(4):
    ya = bounds[i] + (GAP / 2 if i else 0)
    yb = bounds[i + 1] - (GAP / 2 if i < 3 else 0)
    arch_strip(bm, -0.478, 0.478, ya, yb, 0.0)
commit("lid planks", LID, bm)

# Paired parts: +X only. The mirror makes the -X side.
bm = bmesh.new()
arch_strip(bm, 0.31, 0.42, -0.335, 0.335, 0.035, under=-0.005)
commit("lid band", GOLD, bm)

bm = bmesh.new()
for y in (-0.24, -0.08, 0.08, 0.24):
    rivet(bm, (0.365, y, arch_z(y) + 0.03), 0.02)
commit("lid band rivets", IRON, bm)

bm = bmesh.new()
cube(bm, 0.31, 0.42, -0.38, -0.33, 0.06, 0.63)
cube(bm, 0.31, 0.42, 0.33, 0.38, 0.06, 0.63)
commit("wall straps", IRON, bm)

bm = bmesh.new()
for y in (-0.38, 0.38):
    for z in (0.14, 0.34, 0.54):
        rivet(bm, (0.365, y, z + rng.uniform(-0.01, 0.01)))
commit("strap rivets", GOLD, bm)

bm = bmesh.new()
rivets = bmesh.new()
for sy in (-1, 1):
    for z0, z1 in ((0.0, 0.07), (0.52, 0.62)):
        ya, yb = sorted((sy * 0.33, sy * 0.39))
        cube(bm, 0.45, 0.52, ya, yb, z0, z1, bevel=0.012)
        rivet(rivets, (0.485, sy * 0.39, (z0 + z1) / 2), 0.014)
commit("corner caps", IRON, bm)
commit("corner rivets", GOLD, rivets)

# Plinth band around the bottom.
bm = bmesh.new()
cube(bm, -0.505, 0.505, -0.375, -0.34, 0.0, 0.06)
cube(bm, -0.505, 0.505, 0.34, 0.375, 0.0, 0.06)
cube(bm, -0.505, -0.48, -0.34, 0.34, 0.0, 0.06)
cube(bm, 0.48, 0.505, -0.34, 0.34, 0.0, 0.06)
commit("plinth band", IRON, bm)

# Back hinges: three knuckles on the rear top edge, each with a leaf down the back.
bm = bmesh.new()
for x in (-0.22, 0.0, 0.22):
    cylinder(bm, (x, 0.37, 0.6), "x", 0.026, -0.06, 0.06)
    cube(bm, x - 0.06, x + 0.06, 0.345, 0.375, 0.53, 0.6, bevel=0.006)
commit("back hinges", IRON, bm)

# Side handle: +X only, a ring on two posts.
bm = bmesh.new()
ring(bm, (0.5, 0, 0.22), "x", (0.1125, 0.1125), (0.0875, 0.0875), 0.0, 0.025)
for sy in (-1, 1):
    ya, yb = sorted((sy * 0.085, sy * 0.115))
    cube(bm, 0.478, 0.51, ya, yb, 0.16, 0.28, bevel=0.006)
commit("side handle", IRON, bm)

# Lock: gold plate with a raised frame, a gem bezel and four prongs.
bm = bmesh.new()
cube(bm, -0.13, 0.13, -0.40, -0.345, 0.36, 0.66, bevel=0.01)
cube(bm, -0.13, 0.13, -0.415, -0.395, 0.63, 0.66)
cube(bm, -0.13, 0.13, -0.415, -0.395, 0.36, 0.39)
cube(bm, -0.13, -0.11, -0.415, -0.395, 0.36, 0.66)
cube(bm, 0.11, 0.13, -0.415, -0.395, 0.36, 0.66)
ring(bm, (0, -0.40, 0.5), "y", (0.13, 0.145), (0.105, 0.12), 0.0, -0.02)
for sx in (-1, 1):
    for sz in (-1, 1):
        px, pz = sx * 0.083, 0.5 + sz * 0.094
        cube(bm, px - 0.02, px + 0.02, -0.45, -0.415, pz - 0.02, pz + 0.02, bevel=0.006)
commit("lock plate", GOLD, bm)

# Gem: faceted, crown, girdle and pavilion.
bm = bmesh.new()
front = bm.verts.new((0, -0.50, 0.5))
crown = facet_ring(bm, -0.45, 0.06, 0.075, 8, math.pi / 8)
girdle = facet_ring(bm, -0.41, 0.09, 0.115, 8, 0)
pavilion = facet_ring(bm, -0.37, 0.045, 0.055, 8, math.pi / 8)
back = bm.verts.new((0, -0.34, 0.5))
fan(bm, front, crown)
strip(bm, crown, girdle)
strip(bm, girdle, pavilion)
fan(bm, back, pavilion)
commit("gem", GEM, bm)

finish("test-chest", [BODY, LID, IRON, GOLD, GEM])

import random
import sys
from math import cos, pi, radians, sin, tan

sys.path.insert(0, "tools")
import bmesh
import bpy
from asset_pipeline import start, paint, finish
from mathutils import Matrix, Vector

DARK, TEAL, GOLD = "#263446", "#2f8074", "#e6a84c"
STONE_LIT, STONE_DEEP, CRYSTAL = "#b0b9bd", "#959ea3", "#78e4f2"
TAU = 2 * pi
HALF_OCT = radians(22.5)  # octagon flats sit half a step past the corners
RNG = random.Random(1)


def done(name, color, bm):
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    return paint(obj, color)


def loft(name, color, rings, n=8, turn=0.0, jitter=0.0, sy=1.0):
    """Closed solid through (x, y, z, radius) rings, bottom up. Radius 0 makes a point.
    sy squashes the ring along Y, so a flat bezel can sit under a gem."""
    bm = bmesh.new()
    loops = []
    for x, y, z, r in rings:
        if not r:
            loops.append([bm.verts.new((x, y, z))])
            continue
        loop = []
        for k in range(n):
            a = turn + TAU * k / n
            s = r * (1 + RNG.uniform(-jitter, jitter)) if jitter else r
            loop.append(bm.verts.new((x + s * cos(a), y + s * sin(a) * sy, z)))
        loops.append(loop)
    for a, b in zip(loops, loops[1:]):
        if len(a) == 1 and len(b) == 1:
            continue
        if len(a) == 1 or len(b) == 1:
            point, ring = (a, b) if len(a) == 1 else (b, a)
            for k in range(n):
                bm.faces.new([point[0], ring[k], ring[(k + 1) % n]])
        else:
            for k in range(n):
                bm.faces.new([a[k], a[(k + 1) % n], b[(k + 1) % n], b[k]])
    for ring in (loops[0], loops[-1]):
        if len(ring) > 1:
            bm.faces.new(ring)
    return done(name, color, bm)


def block(name, color, c, size, rot=0.0, bevel=0.02, seg=2):
    """Beveled box centered at c, turned by rot around Z. size is (x, y, z)."""
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    m = Matrix.Rotation(rot, 3, "Z")
    for v in bm.verts:
        v.co = m @ Vector((v.co.x * size[0], v.co.y * size[1], v.co.z * size[2])) + Vector(c)
    bmesh.ops.bevel(bm, geom=list(bm.edges), offset=bevel, profile=0.5, segments=3, affect="EDGES", clamp_overlap=True)
    return done(name, color, bm)


def rivet(p, d, r=0.055, h=0.05, seg=8):
    """Short prism standing on p, sticking out along the unit vector d."""
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=seg, radius1=r, radius2=r, depth=h)
    m = Vector((0, 0, 1)).rotation_difference(Vector(d)).to_matrix().to_4x4()
    m.translation = Vector(p) + Vector(d) * (h / 2 - 0.01)
    bmesh.ops.transform(bm, matrix=m, verts=list(bm.verts))
    return done("rivet", GOLD, bm)


def rivets(z, radius):
    """Eight rivets on the flats of an octagon ring of corner radius `radius`."""
    for k in range(8):
        phi = HALF_OCT + TAU * k / 8
        apothem = radius * cos(HALF_OCT)
        rivet((apothem * cos(phi), apothem * sin(phi), z), (cos(phi), sin(phi), 0))


def body_radius(z):
    """Octagon radius of the stone body at height z, from the draft's taper."""
    return 0.77 - 0.23 * (z - 0.6)


start()

# Base: a paved square with four corner stones.
block("plinth", DARK, (0, 0, 0.13), (1.94, 1.94, 0.26), seg=1)
block("base-band", TEAL, (0, 0, 0.275), (1.92, 1.92, 0.07), seg=1)
for sx in (-1, 1):
    for sy in (-1, 1):
        block("corner-stone", STONE_LIT, (sx * 0.86, sy * 0.86, 0.30), (0.26, 0.26, 0.20),
              rot=RNG.uniform(-0.05, 0.05), bevel=0.04)
for t in (-0.5, 0.0, 0.5):
    for s in (-1, 1):
        block("paver", STONE_DEEP, (t, s * 0.96, 0.15), (0.44, 0.08, 0.24), bevel=0.02)
        block("paver", STONE_DEEP, (s * 0.96, t, 0.15), (0.08, 0.44, 0.24), bevel=0.02)

# Gold ring on the base, then the stone body built from courses of blocks.
loft("gold-low", GOLD, [(0, 0, 0.29, 0.80), (0, 0, 0.34, 0.88), (0, 0, 0.54, 0.88), (0, 0, 0.60, 0.80)])
rivets(0.44, 0.88)
loft("body-core", STONE_DEEP, [(0, 0, 0.58, body_radius(0.58)), (0, 0, 1.56, body_radius(1.56))])
courses = [0.6, 0.85, 1.1, 1.33, 1.56]
for ci, (z0, z1) in enumerate(zip(courses, courses[1:])):
    zc = (z0 + z1) / 2
    apothem = body_radius(zc) * cos(HALF_OCT)
    width = 2 * apothem * tan(HALF_OCT) - 0.05
    for k in range(8):
        phi = HALF_OCT + TAU * k / 8
        depth = 0.08 + (0.05 if RNG.random() < 0.2 else 0.0)  # a few stand out
        thick = depth + 0.04  # sinks 0.04 into the body
        radial = apothem - 0.04 + thick / 2
        c = (radial * cos(phi), radial * sin(phi), zc + RNG.uniform(-0.01, 0.01))
        height = z1 - z0 - 0.04 + RNG.uniform(-0.02, 0.0)
        worn = 0.035 if RNG.random() < 0.4 else 0.02
        tint = STONE_LIT if (k + ci) % 2 else STONE_DEEP
        block("stone-block", tint, c, (width, thick, height),
              rot=phi - radians(90) + RNG.uniform(-0.03, 0.03), bevel=worn)

# Gold mid ring, teal flare, gold top ring, each with a raised rim.
loft("gold-mid", GOLD, [(0, 0, 1.52, 0.56), (0, 0, 1.58, 0.68), (0, 0, 1.74, 0.72), (0, 0, 1.80, 0.62)])
rivets(1.66, 0.70)
loft("teal-flare", TEAL, [(0, 0, 1.78, 0.86), (0, 0, 1.84, 0.92), (0, 0, 1.96, 0.92), (0, 0, 2.02, 0.86)])
rivets(1.90, 0.92)
loft("gold-top", GOLD, [(0, 0, 1.98, 0.70), (0, 0, 2.03, 0.80), (0, 0, 2.18, 0.80), (0, 0, 2.23, 0.72)])
rivets(2.11, 0.80)

# Claws hold the crystal. Paired parts: +X only, the mirror makes the rest.
for sy in (0.53, -0.53):
    loft("claw", DARK, [(0.53, sy, 2.0, 0.10), (0.55, sy * 1.03, 2.2, 0.085),
                        (0.56, sy * 1.03, 2.45, 0.065), (0.52, sy * 0.9, 2.66, 0.045),
                        (0.45, sy * 0.85, 2.84, 0)], n=5)

# Crystal: one closed diamond, an edge to the front as in the draft, with a narrow cut at the waist.
loft("crystal", CRYSTAL, [(0, 0, 2.16, 0.24), (0, 0, 2.66, 0.52), (0, 0, 2.74, 0.52), (0, 0, 3.53, 0)],
     n=6, turn=radians(90))


def shard(angle):
    """Small crystal shard at the crystal's foot, leaning out from the axis."""
    near, far = 0.62, 0.74
    loft("shard", CRYSTAL, [(near * cos(angle), near * sin(angle), 2.16, 0.07),
                            ((near + 0.04) * cos(angle), (near + 0.04) * sin(angle), 2.30, 0.05),
                            (far * cos(angle), far * sin(angle), 2.46, 0)], n=4, turn=angle)


shard(0)  # +X only, the mirror makes -X
shard(radians(90))
shard(radians(270))

# Front gem in a gold setting, and a plain small gem on the back.
loft("gem-setting", GOLD, [(0, -0.78, 0.68, 0), (0, -0.78, 1.05, 0.24), (0, -0.78, 1.42, 0)], n=4, sy=0.45)
loft("gem", CRYSTAL, [(0, -0.86, 0.79, 0), (0, -0.86, 1.05, 0.15), (0, -0.86, 1.31, 0)], n=4)
loft("gem-back", CRYSTAL, [(0, 0.76, 0.92, 0), (0, 0.76, 1.02, 0.09), (0, 0.76, 1.12, 0.12),
                           (0, 0.76, 1.22, 0.09), (0, 0.76, 1.32, 0)], n=4)

finish("test-tower", [DARK, TEAL, GOLD, STONE_LIT, STONE_DEEP, CRYSTAL])

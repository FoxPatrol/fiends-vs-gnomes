"""Build one form of the Deep Shaft: 1 timber hoist (levels 1-6, one tile), 2 deep mine (levels 7-8, four tiles).

blender -b --factory-startup --disable-autoexec --python-exit-code 1 --python tools/build_shaft_forms.py -- <form>

The game moves Bucket, Rope and Spool with the numbers of form 1, so K scales the hoist of form 2 as a whole.
"""
import sys
sys.path.insert(0, "tools")
from math import cos, sin, pi
from random import Random
import bpy
from mathutils import Vector
from asset_pipeline import start, paint, finish, node, uneven

FORM = int(sys.argv[sys.argv.index("--") + 1])
TEAL, TIER = "#116c67", "#b8c5c6"
OAK, STONE, INK, GOLD = "#b86c40", "#a0aba7", "#2c394c", "#ffcb5c"
SLOTS = {"Team": TEAL, "Tier": TIER}
VISIBLE = 2500
K = (1, 2.5)[FORM - 1]
ROPE, RADIUS, LIFT = .446 * K, .095 * K, .22 * K  # rope length, winding radius, bucket travel
home = None  # node that new parts go to; None is the foundation
rng = Random(1)
start()


def loft(name, rings, color, caps=True):
    """Closed solid through rings of equal size. A ring of one point is a tip. No caps when the last ring meets the first."""
    points, faces, at = [], [], []
    for ring in rings:
        at.append(range(len(points), len(points) + len(ring)))
        points += ring
    for a, b in zip(at, at[1:]):
        n = max(len(a), len(b))
        for i in range(n):
            j = (i + 1) % n
            faces.append(list(dict.fromkeys([a[i % len(a)], a[j % len(a)], b[j % len(b)], b[i % len(b)]])))
    faces += [list(r) for r in (at[0][::-1], at[-1]) if len(r) > 2 and caps]
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(points, [], faces)
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    paint(obj, SLOTS.get(color, color), slot=color if color in SLOTS else None)
    return node(obj, home) if home else obj


def eight(x, y, rings, name, color):
    """Rectangular solid with cut corners, from (z, half width, half depth, cut) rings."""
    return loft(name, [[(x + a, y + b, z) for a, b in ((c - w, -d), (w - c, -d), (w, c - d), (w, d - c),
                                                       (w - c, d), (c - w, d), (-w, d - c), (-w, c - d))]
                       for z, w, d, c in rings], color)


def block(name, x, y, z0, z1, w, d, color, b=.03):
    """Box with a chamfered top. w and d are full sizes."""
    ring = lambda z, i: [(x + u * (w / 2 - i), y + v * (d / 2 - i), z) for u, v in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
    return loft(name, [ring(z0, 0), ring(z1 - b, 0), ring(z1, b)] if b else [ring(z0, 0), ring(z1, 0)], color)


def spin(name, x, y, rings, n, color, turn=None):
    """Round solid from (z, radius) rings. Radius 0 is a tip."""
    turn = pi / n if turn is None else turn
    return loft(name, [[(x + r * cos(turn + 2 * pi * i / n), y + r * sin(turn + 2 * pi * i / n), z) for i in range(n)]
                       if r else [(x, y, z)] for z, r in rings], color)


def beam(name, a, b, w, d, color, side=(0, 1, 0)):
    """Bar from a to b. d runs along side."""
    a, b = Vector(a), Vector(b)
    along = (b - a).normalized()
    v = (Vector(side) - along * along.dot(Vector(side))).normalized()
    u = along.cross(v)
    return loft(name, [[tuple(p + u * i * w / 2 + v * j * d / 2) for i, j in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
                       for p in (a, b)], color)


def turned(name, x, y, z, rings, n, color):
    """Round solid along x, from (x, radius) rings."""
    return loft(name, [[(x + u, y + r * cos((i + .5) * 2 * pi / n), z + r * sin((i + .5) * 2 * pi / n)) for i in range(n)]
                       for u, r in rings], color)


def stud(x, y, z, r, front=True):
    """Diamond bolt head, facing -Y or +X."""
    ring = lambda k, out: [((x + a * k, y - out, z + b * k) if front else (x + out, y + a * k, z + b * k)) for a, b in ((0, -r), (r, 0), (0, r), (-r, 0))]
    return loft("Bolt", [ring(1, -.3 * r), ring(1, .4 * r), ring(.5, .7 * r)], GOLD)


def curb(outer, inner, cut, z0, z1, slope):
    """Eight fitted stones around the pit. The mirror makes the -X ones."""
    corners = lambda w, c: [(-w + c, -w), (w - c, -w), (w, -w + c), (w, w - c), (w - c, w), (-w + c, w), (-w, w - c), (-w, -w + c)]
    a, b = corners(outer, cut), corners(inner, inner * .336)
    top = corners(outer - slope, cut - slope * .4)
    for i in range(5):
        j = (i + 1) % 8
        def fit(ring, z):
            c = sum((Vector(p) for p in ring), Vector((0, 0))) / 4
            return [(*(c + (Vector(p) - c) * .972), z) for p in ring]
        low, high = [a[i], a[j], b[j], b[i]], [top[i], top[j], b[j], b[i]]
        z = z1 + rng.uniform(-.06, 0) * (z1 - z0)
        loft("Curb stone", [fit(low, z0), fit(low, z - (z1 - z0) * .3), fit(high, z)], STONE)


def bucket(x, y, z, heap):
    """Bucket that hangs with its handle top at z."""
    at = lambda rings: [(z + h * K, r * K) for h, r in rings]
    spin("Staves", x, y, at([(-.285, .112), (-.27, .137), (-.14, .176)]), 8, OAK)
    spin("Low hoop", x, y, at([(-.262, .152), (-.225, .162)]), 8, INK)
    rings = [[(x + r * K * cos((i + .5) * pi / 5), y + r * K * sin((i + .5) * pi / 5), z + h * K) for i in range(10)]
             for h, r in ((-.155, .178), (-.143, .196), (-.112, .193), (-.108, .156), (-.155, .150), (-.155, .178))]
    loft("Rim", rings, STONE, caps=False)
    for dx, dy, h, r in heap:
        nugget(x + dx * K, y + dy * K, z + h * K, r * K, home)
    arch = [(-.177, -.137), (-.14, -.044), (-.077, -.01), (0, 0), (.077, -.01), (.14, -.044), (.177, -.137)]
    rings = []
    for i, (u, h) in enumerate(arch):
        p, q = arch[max(i - 1, 0)], arch[min(i + 1, 6)]
        t = Vector((q[0] - p[0], q[1] - p[1])).normalized() * .013
        rings.append([(x + (u - t.y * s) * K, y + d * K, z + (h + t.x * s) * K) for s, d in ((-1, -.015), (1, -.015), (1, .015), (-1, .015))])
    loft("Handle", rings, INK)
    if FORM == 1:  # one centered bucket: the mirror makes the other lug
        block("Handle lug", .186, y, z - .165, z - .115, .03, .05, GOLD, 0)


def nugget(x, y, z, r, to):
    """Lump of gold resting at about z - r / 2, in node to."""
    global home
    keep, home = home, to
    turn = rng.uniform(0, 1)
    rings = [(z - r * .55, .74), (z + r * .05, 1), (z + r * .62, .62)][to == "Bucket":]  # a heap hides the undersides
    obj = loft("Nugget", [[(x + r * k * w * cos(turn + i * pi / 3), y + r * k * w * sin(turn + i * pi / 3), h)
                           for i, w in enumerate(shape)] for shape in [[rng.uniform(.9, 1.08) for _ in range(6)]] for h, k in rings], GOLD)
    home = keep
    return uneven(obj) if to != "Bucket" or FORM == 1 else obj


def hoist():
    global home
    # Measured on the first shaft model: same pit, posts, beam, spool and bucket.
    base, axle, y0 = .14, .956, .015
    block("Slab", 0, 0, 0, .05, .98, .98, INK, .012)
    curb(.485, .253, .08, .04, base, .012)
    for y in (-.484, .484):
        block("Team plate", .27, y, .05, .108, .24, .018, "Team", 0)
    for y in (-.27, .27):
        block("Team plate", .484, y, .05, .108, .018, .24, "Team", 0)

    home = "Frame"
    x = .356
    block("Post", x, y0, .13, 1.09, .126, .143, OAK, 0)
    block("Post face", x, -.061, .25, 1.05, .076, .024, OAK, .01)
    block("Post shoe", x, y0, .12, .245, .150, .180, INK, .015)
    beam("Brace", (x, .389, base), (x, .017, .80), .108, .116, OAK)
    block("Brace shoe", x, .382, .12, .235, .122, .140, INK, .015)
    block("Bearing", x, y0, axle - .09, axle + .09, .155, .185, INK, .015)
    stud(x, -.078, .752, .032)
    # Beam ends are cut back a little, with an iron strap and the owner's cloth across the middle.
    loft("Crossbeam", [[(u, y0 + a * w, 1.145 + b * h) for a, b in ((-1, -.7), (-.8, -1), (.8, -1), (1, -.7), (1, .7), (.8, 1), (-.8, 1), (-1, .7))]
                       for u, w, h in ((-.46, .088, .042), (-.445, .102, .055), (.445, .102, .055), (.46, .088, .042))], OAK)
    block("Beam strap", x, y0, 1.075, 1.212, .085, .232, INK, .012)
    stud(x, -.100, 1.143, .026)
    block("Owner cloth", 0, y0, 1.08, 1.214, .28, .236, "Team", .012)
    loft("Cloth tail", [[(u, d, z) for u, d in ((-w, -.108), (w, -.108), (w, -.088), (-w, -.088))] for w, z in ((.02, 1.055), (.14, 1.09), (.14, 1.11))], "Team")
    block("Cloth hem", .145, y0, 1.075, 1.219, .022, .244, "Tier", 0)

    home = "Spool"
    turned("Axle", 0, y0, axle, [(-.453, .046), (-.44, .063), (.44, .063), (.453, .046)], 10, OAK)
    turned("Axle cap", .443, y0, axle, [(-.011, .050), (.011, .050)], 8, GOLD)
    turned("Collar", .178, y0, axle, [(-.014, .08), (-.009, .105), (.009, .105), (.014, .08)], 10, "Tier")
    turned("Windings", 0, y0, axle, [(i * .023, (.087, .074)[i % 2]) for i in range(-6, 7)], 8, GOLD)
    home = "Rope"
    spin("Rope", 0, y0 - RADIUS, [(axle - ROPE, .015), (axle, .015)], 6, GOLD)
    home = "Bucket"
    bucket(0, y0 - RADIUS, axle - ROPE, [(-.070, -.025, -.125, .070), (.070, -.014, -.128, .072), (.023, .065, -.115, .064), (-.012, 0, -.080, .070)])
    # Rank n keeps the gold of the ranks below it.
    for n in range(1, 7):
        for i, (gx, gy, r) in enumerate([(-.40, -.395, .082), (-.205, -.375, .076), (-.01, -.395, .084), (.19, -.375, .078), (.395, -.395, .082)][:n - 1]):
            nugget(gx, gy, base + r * .5, r, f"Rank{n}")
    return y0, axle, base


def deep_mine():
    global home
    base, axle, y0 = .50, 3.10, 0
    eight(0, 0, [(0, 1.93, 1.93, .06), (.05, 1.96, 1.96, .06), (.22, 1.96, 1.96, .06), (.26, 1.92, 1.92, .06)], "Slab", INK)
    curb(1.74, 1.16, .62, .24, base, .16)
    for y in (-1, 1):  # the owner's plates fill the corners of the slab
        w = 1.90
        loft("Corner plate", [[(p, y * q, z) for p, q in ((w - a, w), (w, w), (w, w - a), (w - .06, w - a))] for z, a in ((.24, .82), (.30, .82), (.32, .78))], "Team")
    # Gold in the floor of the pit.
    for x, y, r in ((.55, .60, .17), (-.70, .30, .14)):
        nugget(x, y, .27, r, None)

    home = "Frame"
    x = 1.45
    for s in (-1, 1):
        beam("Leg", (x, s * 1.34, .28), (x, s * .12, 3.30), .28, .26, INK, (1, 0, 0))
        block("Foot", x, s * 1.33, .29, .52, .50, .50, INK, .05)
        block("Foot band", x, s * 1.30, .50, .60, .40, .40, GOLD, 0)
        stud(x + .14, s * .92, 1.32, .09, front=False)
    beam("Tie", (x, -1.0, 1.32), (x, 1.0, 1.32), .16, .22, OAK, (0, 0, 1))
    eight(x, y0, [(2.84, .20, .34, .05), (2.90, .24, .39, .06), (3.56, .24, .39, .06), (3.62, .19, .34, .05)], "Bearing", GOLD)
    turned("Bearing ring", x + .23, y0, axle, [(-.03, .23), (.04, .21)], 8, "Tier")
    # The sign hangs on a fixed rail, because the axle below it turns.
    beam("Rail", (-1.40, .16, 3.50), (1.40, .16, 3.50), .15, .17, INK)
    lean = lambda u, h, out: (u, .06 + h * .42 - out * .92, 3.40 + h * .92 - out * .42 + .1)
    plate = lambda w, h0, h1, out: [lean(-w, h0, out), lean(w, h0, out), lean(w, h1, out), lean(-w, h1, out)]
    loft("Sign back", [plate(.58, -.06, .62, -.05), plate(.58, -.06, .62, .05), plate(.55, -.03, .59, .07)], "Tier")
    loft("Sign", [plate(.51, .01, .55, .04), plate(.51, .01, .55, .10), plate(.48, .04, .52, .12)], "Team")
    loft("Sign rear", [plate(.46, .30, .54, out) for out in (-.03, -.07)], "Team")
    # A pick on the owner's sign.
    mark = lambda pts: [[lean(u, h, o) for u, h in pts] for o in (.10, .155)]
    loft("Pick head", mark([(-.30, .24), (-.12, .35), (.12, .35), (.30, .24), (.13, .47), (-.13, .47)]), GOLD)
    loft("Pick shaft", mark([(-.04, .08), (.04, .08), (.04, .38), (-.04, .38)]), GOLD)

    home = "Spool"
    turned("Axle", 0, y0, axle, [(-1.56, .19), (1.56, .19)], 10, OAK)
    turned("Axle end", 1.60, y0, axle, [(-.09, .13), (.08, .13)], 6, INK)
    turned("Windings", .6, y0, axle, [(i * .052, (.2375, .20)[i % 2]) for i in range(-3, 4)], 8, GOLD)
    for u in (.36, .84):
        turned("Collar", u, y0, axle, [(-.045, .33), (.045, .33)], 8, "Tier")
    home = "Rope"
    spin("Rope", .6, y0 - RADIUS, [(axle - ROPE, .038), (axle, .038)], 6, GOLD)
    home = "Bucket"
    bucket(.6, y0 - RADIUS, axle - ROPE, [(-.075, -.05, -.110, .096), (.078, -.045, -.113, .099), (.01, .075, -.105, .098), (0, -.005, -.058, .088)])
    gold = [(-1.00, -1.52, .28), (-.52, -1.40, .25), (.02, -1.54, .29), (.62, -1.42, .27), (1.00, -1.57, .24)]
    more = [(-.70, -1.68, .22), (-.24, -1.36, .23), (.40, -1.68, .22), (.30, -1.30, .21), (1.60, -.62, .27), (-1.60, -.50, .28)]
    for n, lumps in ((1, gold), (2, gold + more)):
        for gx, gy, r in lumps:
            nugget(gx, gy, base + r * .35 - .05, r, f"Rank{n}")
    home = "Rank2"
    y = .28
    ring = lambda z, r, t: [(r * cos(t + i * pi / 2), y + r * sin(t + i * pi / 2), z) for i in range(4)]
    loft("Gold peak", [[(0, y, 3.98)], ring(4.42, .34, 0), [(0, y, 5.05)]], GOLD)
    loft("Peak seat", [ring(3.94, .15, 0), ring(4.15, .20, 0)], "Tier")
    return y0, axle, base


y0, axle, base = (hoist, deep_mine)[FORM - 1]()
slug = f"shaft-{FORM}"
rope_y = y0 - RADIUS
ranks = [f"Rank{n}" for n in range(1, (7, 3)[FORM - 1])]
finish(slug, [OAK, STONE, INK, GOLD, TEAL, TIER], max_triangles=20000,
       nodes={"Frame": (None, (0, 0, base)), "Bucket": ("Frame", (0, rope_y, axle - ROPE)),
              "Rope": ("Frame", (0, rope_y, axle)), "Spool": ("Frame", (0, y0, axle))}
       | {name: (None, (0, 0, 0)) for name in ranks})

meshes = {o.name: o for o in bpy.data.objects if o.type == "MESH"}
size = {name: sum(len(p.vertices) - 2 for p in o.data.polygons) for name, o in meshes.items()}
body = sum(n for name, n in size.items() if not name.startswith("Rank"))
seen = [body + size.get(name, 0) for name in ranks]
reach = max(abs(c) for o in meshes.values() for v in o.data.vertices for c in v.co[:2])
rope = [v.co.z for v in meshes["Rope"].data.vertices]
print("ASSET visible per rank", seen, "main", size[slug], "reach", round(reach, 3), "rope", round(min(rope), 4), round(max(rope), 4))
assert reach <= .493 * (1, 4)[FORM - 1] + .001, "Sticks out of the footprint"
assert abs(min(rope) + ROPE) < .001 and abs(max(rope)) < .001, "The game scales the rope from its top"
assert max(seen) <= VISIBLE, "Too many triangles"

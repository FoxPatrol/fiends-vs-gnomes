"""Build one form of the Tower: 1 timber watch post (levels 1-6), 2 round crystal tower (7-12), 3 storm spire (13).

blender -b --factory-startup --disable-autoexec --python-exit-code 1 --python tools/build_tower_forms.py -- <form>
"""
import sys
sys.path.insert(0, "tools")
from math import cos, sin, pi
from random import Random
import bpy
from mathutils import Vector
from asset_pipeline import start, paint, finish, node, uneven

FORM = int(sys.argv[sys.argv.index("--") + 1])
TEAL, TIER = "#116c67", "#b8c5c6"  # the Tier color also paints pale stone, to stay within 6 colors
GOLD, ICE, INK = "#ffc857", "#8cf2ff", "#34435a"
SLOTS = {"Team": TEAL, "Tier": TIER}
RANKS = range(1, 7 if FORM < 3 else 2)
VISIBLE = 2000  # triangles on screen: main mesh, body, crystal and one rank
EDGE = .965  # half the footprint, as in the first tower model
home = None  # node that new parts go to; None is the base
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
            face = [a[i % len(a)], a[j % len(a)], b[j % len(b)], b[i % len(b)]]
            faces.append(list(dict.fromkeys(face)))
    faces += [list(r) for r in (at[0][::-1], at[-1]) if len(r) > 2 and caps]
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(points, [], faces)
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    paint(obj, SLOTS.get(color, color), slot=color if color in SLOTS else None)
    return node(obj, home) if home else obj


def block(name, x, y, z0, z1, w, d, color, b=.025):
    """Box with a chamfered top."""
    ring = lambda z, i: [(x + u * (w / 2 - i), y + v * (d / 2 - i), z) for u, v in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
    return loft(name, [ring(z0, 0), ring(z1 - b, 0), ring(z1, b)], color)


def spin(name, x, y, rings, n, color, turn=None, squash=1):
    """Round or faceted solid from (z, radius) rings. Radius 0 is a tip."""
    turn = pi / n if turn is None else turn
    return loft(name, [[(x + r * cos(turn + 2 * pi * i / n), y + squash * r * sin(turn + 2 * pi * i / n), z)
                        for i in range(n)] if r else [(x, y, z)] for z, r in rings], color)


def beam(name, stops, color, side=(0, 1, 0)):
    """Bar through (point, width, depth) stops. Depth runs along side. Width 0 is a tip."""
    along = (Vector(stops[-1][0]) - Vector(stops[0][0])).normalized()
    v = (Vector(side) - along * along.dot(Vector(side))).normalized()
    u = along.cross(v)
    return loft(name, [[tuple(Vector(p) + u * i * w / 2 + v * j * d / 2) for i, j in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
                       if w else [p] for p, w, d in stops], color)


def hoop(name, z, r, t, n, color):
    """Closed ring with a diamond profile."""
    ring = lambda q, h: [(q * cos(2 * pi * i / n), q * sin(2 * pi * i / n), z + h) for i in range(n)]
    walls = [ring(r + t, 0), ring(r, t), ring(r - t, 0), ring(r, -t), ring(r + t, 0)]
    return loft(name, walls, color, caps=False)  # step 1 merges the first and last ring


def crystal(name, x, y, z, r, low, high, color=ICE, n=6, girdle=.12):
    """Pointed crystal around z. The two girdle rings are turned, so the facets are uneven."""
    return loft(name, [[(x, y, z - low)],
                       *[[(x + r * k * cos(t + 2 * pi * i / n), y + r * k * sin(t + 2 * pi * i / n), z + h) for i in range(n)]
                         for h, k, t in ((-girdle, .92, 0), (girdle * .6, 1, .16))],
                       [(x, y, z + high)]], color)


def wall_gem(side, y, z, w, h, out, lean):
    """Crystal in a gold diamond setting, on the front (-1) or back (1). lean follows the slope of the wall."""
    for name, s, a, b, color in (("Setting", 1.35, -.12, .03, GOLD), ("Wall crystal", 1, .04, None, ICE)):
        ring = lambda d, k: [(u * w * k, side * (y + d - v * h * k * lean), z + v * h * k) for u, v in ((0, -1), (1, -.1), (0, 1), (-1, -.1))]
        loft(name, [ring(a, s), ring(b, s), ring(b + .02, s * .9)] if b else [ring(a, s), [(0, side * out, z)]], color)


STUDS = (.12, .36, .60)


def sockets(y, z, r, color):
    for x in STUDS:
        spin("Socket", x, y, [(z - r, 0), (z, r), (z + r, 0)], 4, color, turn=0)


def studs(n, y, z, r):
    """Lit studs, left to right as seen from the front."""
    for x in sorted([-x for x in STUDS] + list(STUDS))[:n]:
        uneven(spin("Stud", x, y, [(z - r, 0), (z, r), (z + r, 0)], 4, GOLD, turn=0, squash=min(1, (EDGE + y) / r)))


def watch_post():
    global home
    WOOD, DECK = "#a9623a", 1.60
    # Sill beams around a plank floor.
    block("Earth", 0, 0, 0, .13, 1.8, 1.8, WOOD)
    for x, w in ((0, .40), (.42, .40), (.75, .22)):
        block("Floor plank", x, 0, .1, .16 + rng.uniform(0, .015), w, 1.6, WOOD, .015)
    for s in (-1, 1):
        block("Sill", 0, s * .84, 0, .20, 1.88, .19, WOOD)
    block("Sill", .84, 0, 0, .185, .19, 1.5, WOOD)

    home = "Upper"
    for s in (-1, 1):
        leg = lambda t: (.75 - .17 * t, s * (.75 - .17 * t))  # the legs lean in
        rings = []
        for z, r in ((.14, .125), (DECK - .1, .105)):
            x, y = leg(z / DECK)
            rings.append([(x + r * cos(pi / 6 + pi * i / 3), y + r * sin(pi / 6 + pi * i / 3), z) for i in range(6)])
        loft("Leg", rings, WOOD)
        rings = []
        for z, r in ((.17, .16), (.40, .155), (.43, .13)):
            x, y = leg(z / DECK)
            rings.append([(x + r * cos(pi / 6 + pi * i / 3), y + r * sin(pi / 6 + pi * i / 3), z) for i in range(6)])
        loft("Leg shoe", rings, INK)
        # Crossed braces on every side, one a little in front of the other.
        for k, d in ((-1, .0), (1, .055)):
            y0, y1 = s * (.755 - d), s * (.625 - d)
            uneven(beam("Brace", [((-k * .72, y0, .42), .11, .06), ((k * .62, y1, 1.38), .11, .06)], WOOD))
        spin("Brace bolt", 0, s * .70, [(.83, 0), (.90, .07), (.97, 0)], 6, INK)
    for k, d in ((-1, .0), (1, .055)):
        beam("Brace", [((.755 - d, -k * .72, .42), .11, .06), ((.625 - d, k * .62, 1.38), .11, .06)], WOOD, side=(1, 0, 0))
    spin("Brace bolt", .70, 0, [(.83, 0), (.90, .07), (.97, 0)], 6, INK)

    # Owner's skirt around the deck, with trim on its corners. Its top ledge shows from above.
    block("Skirt", 0, 0, DECK - .19, DECK, 1.78, 1.76, "Team", .02)
    for s in (-1, 1):
        block("Corner clamp", .84, s * .84, DECK - .22, DECK + .03, .19, .19, "Tier")
        block("Joist", 0, s * .42, DECK - .30, DECK - .15, 1.5, .13, WOOD)
    for i in range(4):  # -X half is mirrored
        block("Deck plank", .0 if i == 0 else .215 * i, 0, DECK - .05, DECK + .055 + rng.uniform(-.012, .012),
              .20, 1.50 + rng.uniform(-.05, .02), WOOD, .015)
    sockets(-.88, DECK - .095, .065, INK)
    spin("Pedestal", 0, 0, [(DECK, .36), (DECK + .13, .33), (DECK + .30, .22), (DECK + .32, .19)], 8, WOOD)
    spin("Pedestal band", 0, 0, [(DECK + .12, .33), (DECK + .13, .355), (DECK + .19, .325), (DECK + .20, .29)], 8, INK)
    for i in range(4):
        c, s = cos(pi / 4 + i * pi / 2), sin(pi / 4 + i * pi / 2)
        if c > 0:
            beam("Claw", [((c * .20, s * .20, DECK + .20), .09, .08), ((c * .26, s * .26, DECK + .40), .08, .06),
                          ((c * .175, s * .175, DECK + .56), 0, 0)], GOLD, side=(c, s, 0))
    home = "SpinSocket"
    crystal("Crystal", 0, 0, 2.42, .28, .52, .52)

    for n in RANKS:
        home = f"Rank{n}"
        studs(n, -.88, DECK - .095, .085)
        for s in (-1, 1):
            top = DECK + .22 + .06 * n
            spin("Post", .62, s * .62, [(DECK, .085), (top, .075)], 6, WOOD)
            spin("Post cap", .62, s * .62, [(top - .06, .10), (top + .01, .10), (top + .08, .03)], 6, INK if n >= 5 else WOOD)
        if n >= 3:
            for x, w in ((0, .60), (.635, .635)):
                for y in (-.635, 0, .635):
                    block("Base stone", x, y, .004, .25 + rng.uniform(-.02, .02), w, .60 if y == 0 else .635, TIER, .03)
        if n >= 5:
            for s in (-1, 1):
                block("Deck plate", .385, s * .385, DECK, DECK + .10, .75, .75, INK, .02)
                for x, y in ((.12, .66), (.66, .12)):
                    spin("Rivet", x, s * y, [(DECK + .08, .055), (DECK + .13, .035)], 5, TIER)
    return [WOOD, INK, ICE, GOLD], .16, 2.42


def crystal_tower():
    global home
    STONE = "#8b999f"
    square = lambda name, rings, color: spin(name, 0, 0, [(z, r * 2 ** .5) for z, r in rings], 4, color)
    square("Plinth", [(0, .88), (.06, .965), (.17, .965), (.215, .92)], INK)
    square("Owner plinth", [(.19, .90), (.27, .90), (.30, .87)], "Team")

    home = "Upper"
    spin("Footing", 0, 0, [(.28, .87), (.41, .87), (.49, .79)], 8, GOLD)
    spin("Core", 0, 0, [(.40, .69), (1.86, .46)], 8, INK)
    rows, h = 4, .336
    for row in range(rows):
        for j in range(8):
            a = (j + row % 2 / 2) * pi / 4
            z0, out = .47 + row * h, rng.choice((0, 0, 0, .03))
            z1 = z0 + h - .015
            rings = []
            for z, inset in ((z0, 0), (z1 - .035, 0), (z1, .035)):
                r = .82 - .25 * (z - .47) / 1.36 + out - inset
                half = pi / 8 - .016
                rings.append([(q * cos(b), q * sin(b), z) for q, b in
                              ((r - .13, a - half), (r, a - half), (r, a + half), (r - .13, a + half))])
            uneven(loft("Stone", rings, TIER if rng.random() < .12 else STONE))
    spin("Neck", 0, 0, [(1.80, .60), (1.84, .67), (1.92, .67), (1.96, .62)], 8, GOLD)
    spin("Corbel", 0, 0, [(1.94, .62), (2.06, 1.0), (2.09, 1.04), (2.15, 1.04), (2.17, 1.02)], 8, TIER)
    spin("Owner band", 0, 0, [(2.13, 1.01), (2.27, 1.01), (2.30, .98)], 8, "Team")
    spin("Rim", 0, 0, [(2.26, .90), (2.42, .90), (2.48, .87), (2.48, .60), (2.40, .55)], 8, GOLD)
    spin("Floor", 0, 0, [(2.38, .56), (2.425, .56)], 8, INK)
    spin("Socket stone", 0, 0, [(2.41, .30), (2.52, .27), (2.60, .18)], 8, STONE)
    for i in (0, 1, 2, 3):
        a = pi / 4 + i * pi / 2
        x, y = .74 * cos(a), .74 * sin(a)
        if x < 0:
            continue
        pin = lambda name, rings, color: loft(name, [
            [(x + cos(a) * d + r * cos(a + pi * k / 3), y + sin(a) * d + r * sin(a + pi * k / 3), z) for k in range(6)] if r
            else [(x + cos(a) * d, y + sin(a) * d, z)] for z, r, d in rings], color)
        pin("Pinnacle", [(2.44, .16, 0), (2.57, .16, 0), (2.74, .125, 0), (3.02, 0, -.05)], INK)
        pin("Pinnacle collar", [(2.56, .18, 0), (2.64, .175, 0), (2.67, .15, 0)], "Tier")
    wall_gem(-1, .70, 1.02, .19, .33, .89, .18)
    # Back: a barred window.
    block("Window frame", 0, .64, .86, 1.36, .36, .20, TIER)
    block("Window", 0, .74, .93, 1.28, .22, .03, INK, .01)
    sockets(-.865, .32, .068, INK)
    home = "SpinSocket"
    crystal("Crystal", 0, 0, 3.11, .44, .55, .59)

    for n in RANKS:
        home = f"Rank{n}"
        studs(n, -.868, .34, .09)
        if n >= 3:
            for x, y in ((0, -.76), (0, .76), (.76, 0)):
                spin("Shard cup", x, y, [(2.46, .13), (2.56, .11)], 6, INK)
                crystal("Shard", x, y, 2.80, .125, .33, .36, n=4, girdle=.05)
        if n >= 5:
            hoop("Gold ring", 2.80, .70, .05, 12, GOLD)
    return [STONE, INK, GOLD, ICE], .30, 3.11


def storm_spire():
    global home
    IRON = "#566880"
    INK = "#2b3850"
    square = lambda name, rings, color: spin(name, 0, 0, [(z, r * 2 ** .5) for z, r in rings], 4, color)
    square("Plinth", [(0, .89), (.05, .945), (.20, .945), (.25, .91)], INK)
    square("Owner plinth", [(.23, .89), (.34, .89), (.37, .86)], "Team")
    for s in (-1, 1):
        block("Corner cap", .845, s * .845, .10, .41, .24, .24, "Tier")
        spin("Corner rivet", .845, s * .845, [(.39, .06), (.45, .04)], 6, GOLD)

    home = "Upper"
    side = [(.35, .84), (.62, .76), (1.0, .57), (1.55, .46), (2.34, .40)]
    spin("Spire", 0, 0, side, 8, INK)
    for i in range(8):
        a = pi / 8 + i * pi / 4
        c, s = cos(a), sin(a)
        if c > 0:
            # Ribs along the edges.
            loft("Rib", [[(c * (r + p) - s * q, s * (r + p) + c * q, z) for p, q in
                          ((-.05, -.045), (.035, -.035), (.035, .035), (-.05, .045))] for z, r in side], IRON)
    for z, r, h in ((.60, .80, .085), (1.52, .495, .07), (2.10, .455, .06)):
        spin("Band", 0, 0, [(z - h, r), (z - h * .6, r + .045), (z + h * .6, r + .03), (z + h, r - .02)], 8, GOLD)
    for s in (-1, 1):
        wall_gem(s, .51, 1.05, .17, .29, .73, .34)
    spin("Crown", 0, 0, [(2.28, .42), (2.42, .62), (2.56, .80), (2.72, .80), (2.76, .77), (2.76, .64), (2.66, .58)], 8, GOLD)
    spin("Crown floor", 0, 0, [(2.64, .60), (2.69, .60)], 8, INK)
    spin("Crown trim", 0, 0, [(2.545, .81), (2.57, .84), (2.63, .84), (2.655, .81)], 8, "Tier")
    home = "SpinSocket"
    crystal("Crystal", 0, 0, 3.60, .48, .94, .95, girdle=.16)
    hoop("Ring", 3.62, .72, .055, 16, GOLD)
    for x, y in ((0, -.76), (0, .76), (.76, 0)):
        crystal("Shard", x, y, 3.70, .125, .30, .36, n=4, girdle=.05)

    home = "Rank1"  # the only level of this form, so no studs to count
    for i in range(8):
        a = i * pi / 4
        c, s = cos(a), sin(a)
        if c < -.1:
            continue
        w, z, r = (.26, 3.34, .88) if i % 2 else (.20, 3.04, .82)
        beam("Crown point", [((c * .69, s * .69, 2.68), w, .11), ((c * (.70 + r) / 2, s * (.70 + r) / 2, (2.72 + z) / 2), w * .62, .09),
                             ((c * r, s * r, z), 0, 0)], GOLD, side=(c, s, 0))
    return [INK, IRON, GOLD, ICE], .37, 3.60


palette, foot, shot = {1: watch_post, 2: crystal_tower, 3: storm_spire}[FORM]()
slug = f"tower-{FORM}"
top, up = (0, 0, shot), (0, 0, foot)
finish(slug, palette + [TEAL, TIER], max_triangles=20000,
       nodes={"Upper": (None, up), "SpinSocket": ("Upper", top), "ShotOrigin": ("Upper", top)}
       | {f"Rank{n}": ("Upper", up) for n in RANKS})

meshes = [o for o in bpy.data.objects if o.type == "MESH"]
size = {o.name: sum(len(p.vertices) - 2 for p in o.data.polygons) for o in meshes}
body = size[slug] + size["Upper"] + size["SpinSocket"]
seen = [body + size[f"Rank{n}"] for n in RANKS]
reach = max(abs(c) for o in meshes for v in o.data.vertices for c in v.co[:2])
swing = max(v.co.xy.length for v in bpy.data.objects["SpinSocket"].data.vertices)
print("ASSET visible per rank", seen, "body", body, "reach", round(reach, 3), "crystal swing", round(swing, 3))
assert max(reach, swing) <= EDGE + .001, "Sticks out of the footprint"
assert max(seen) <= VISIBLE, "Too many triangles"

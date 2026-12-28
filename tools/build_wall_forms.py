"""Build one form of the Wall: 1 wood (levels 1-6), 2 stone (7-12), 3 iron fortress (13-18).

blender -b --factory-startup --disable-autoexec --python-exit-code 1 --python tools/build_wall_forms.py -- <form>
"""
import sys
sys.path.insert(0, "tools")
from math import cos, sin, pi
from random import Random
import bpy
from asset_pipeline import start, paint, finish, node, uneven

FORM = int(sys.argv[sys.argv.index("--") + 1])
TEAL, TIER = "#116c67", "#b8c5c6"  # the Tier color also paints pale stone, to stay within 6 colors
SLOTS = {"Team": TEAL, "Tier": TIER}
RANKS = range(1, 7)
VISIBLE = 2000  # triangles on screen: main mesh, body and one rank
EDGE = .98  # half the footprint
home = None  # node that new parts go to; None is the foundation
rng = Random(1)
start()


def loft(name, rings, color):
    """Closed solid through rings of equal size. A ring of one point is a tip."""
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
    faces += [list(r) for r in (at[0][::-1], at[-1]) if len(r) > 2]
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(points, [], faces)
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    paint(obj, SLOTS.get(color, color), slot=color if color in SLOTS else None)
    return node(obj, home) if home else obj


def block(name, x, y, z0, z1, w, d, color, b=.03, cut=0, low=True, to=None):
    """Box with chamfered top (and bottom, if low). cut trims the upright corners, to=(x, y, w, d) is its top."""
    def ring(z, t, inset):
        cx, cy, a, c = (p + (q - p) * t for p, q in zip((x, y, w, d), to or (x, y, w, d)))
        a, c = a / 2 - inset, c / 2 - inset
        k = max(cut - inset, .005)
        flat = [(-a + k, -c), (a - k, -c), (a, -c + k), (a, c - k), (a - k, c), (-a + k, c), (-a, c - k), (-a, -c + k)] \
            if cut else [(-a, -c), (a, -c), (a, c), (-a, c)]
        return [(cx + u, cy + v, z) for u, v in flat]
    rings = [ring(z0, 0, b), ring(z0 + b, 0, 0)] if low else [ring(z0, 0, 0)]
    return loft(name, rings + [ring(z1 - b, 1, 0), ring(z1, 1, b)], color)


def spin(name, x, y, rings, n, color, squash=1, turn=0):
    """Round or faceted solid from (z, radius) rings. Radius 0 is a tip."""
    return loft(name, [[(x + r * cos(turn + 2 * pi * i / n), y + squash * r * sin(turn + 2 * pi * i / n), z)
                        for i in range(n)] if r else [(x, y, z)] for z, r in rings], color)


def panel(name, side, outline, layers, color):
    """Plate on the front (-1) or back (1). Layers are (distance from the center, inset scale around the middle)."""
    middle = sum(z for _, z in outline) / len(outline)
    return loft(name, [[(x * s, side * y, middle + (z - middle) * s) for x, z in outline] for y, s in layers], color)


def gem(name, side, z, w, h, y, out, color):
    """Four-facet diamond that stands out from a plate."""
    return loft(name, [[(0, side * y, z - h), (w, side * y, z), (0, side * y, z + h), (-w, side * y, z)],
                       [(0, side * out, z)]], color)


def sockets(xs, y, z, r, color):
    for x in xs:
        spin("Socket", x, y, [(z - r, 0), (z, r), (z + r, 0)], 4, color, squash=.3)


def studs(n, xs, y, z, r, color):
    """Lit studs, left to right as seen from the front."""
    for x in sorted([-x for x in xs] + list(xs))[:n]:
        uneven(spin("Stud", x, y, [(z - r, 0), (z, r), (z + r, 0)], 4, color, squash=(EDGE + y) / r))


def strips(name, z0, z1, inner, outer, color, b=.012):
    """Square frame: long bars in front and back, short ones between them."""
    w, m = outer - inner, (outer + inner) / 2
    for s in (-1, 1):
        block(name, 0, s * m, z0, z1, 2 * outer, w, color, b, low=False)
    block(name, m, 0, z0, z1, w, 2 * inner + .01, color, b, low=False)


def owner_plate(z):
    """Teal hatch in the deck, so the owner shows from straight above too."""
    block("Hatch rim", 0, 0, z - .03, z + .03, .72, .72, "Tier", .02, low=False)
    block("Hatch", 0, 0, z, z + .05, .56, .56, "Team", .02, low=False)


def wood():
    global home
    WOOD, DARK, CREAM, IRON = "#a8602f", "#68412c", "#ffe6a4", "#3d495c"
    # Sill beams around packed earth.
    block("Earth", 0, 0, .0, .22, 1.8, 1.8, DARK, .02, low=False)
    for s in (-1, 1):
        block("Sill", 0, s * .855, .0, .24, 1.91, .2, DARK, .03, low=False)
    block("Sill", .855, 0, .0, .215, .2, 1.56, DARK, .03, low=False)

    home = "WallBody"
    block("Mound", 0, 0, .2, 1.05, 1.42, 1.42, DARK, .05, low=False)
    logs = [(.36 * i, s * .72) for i in range(3) for s in (-1, 1)] + [(.72, .36 * i) for i in (-1, 0, 1)]
    logs = [(x, y, WOOD if (round(x / .36) + round(y / .36)) % 2 == 0 else DARK,
             rng.uniform(-.035, .035), 0 if x == 0 else rng.uniform(0, 1)) for x, y in logs]
    for x, y, color, _, turn in logs:
        spin("Log", x, y, [(.2, .175), (.98, .165)], 7, color, turn=turn + pi / 2)
    owner_plate(1.05)
    xs, y, z = (.13, .39, .65), -.915, .87
    sockets(xs, y, z, .12, IRON)
    for s in (-1, 1):
        block("Clamp", .875, s * .875, .77, .98, .19, .19, "Tier", .025)
        shield = [(-.34, .74), (-.34, .46), (0, .27), (.34, .46), (.34, .74)]
        panel("Plate rim", s, shield, [(.8, 1), (.915, 1), (.93, .95)], "Tier")
        panel("Plate", s, shield, [(.88, .82), (.945, .82), (.955, .76)], "Team")

    for n in RANKS:
        home = f"Rank{n}"
        for x, y0, color, lift, turn in logs:
            top = 1.05 + .07 * n + lift
            spin("Log top", x, y0, [(.98, .165), (top, .165)], 7, color, turn=turn + pi / 2)
            spin("Log tip", x, y0, [(top, .175), (top + .25, 0)], 7, CREAM, turn=turn + pi / 2)
        strips("Band", .80, .94, .82, .92, IRON if n >= 5 else WOOD, .012)
        if n >= 3:
            for s in (-1, 1):
                block("Footing", 0, s * .885, .004, .29, .62, .19, TIER, .03, low=False)
                block("Footing", .653, s * .885, .004, .28, .654, .19, TIER, .03, low=False)
                block("Footing", .885, s * .393, .004, .285, .19, .766, TIER, .03, low=False)
        studs(n, xs, y, z, .1, CREAM)
    return [WOOD, DARK, CREAM, IRON]


def stone():
    global home
    STONE, DECK, INK, GOLD = "#9aabb1", "#4f6267", "#2a3344", "#f0b040"
    block("Base", 0, 0, 0, .18, 1.96, 1.96, INK, .035, cut=.05)
    block("Plinth", 0, 0, .17, .245, 1.90, 1.90, STONE, .02, low=False)

    home = "WallBody"
    block("Core", 0, 0, .24, 1.5, 1.74, 1.74, DECK, .02, low=False)
    # Three courses in running bond, like the first Wall. Only the corner stones get trimmed corners.
    for low, high, xs in [(.253, .640, (.011, .89)), (.652, 1.034, (.341, .89)), (1.046, 1.433, (.011, .89))]:
        w, m = xs[1] - xs[0], (xs[0] + xs[1]) / 2
        for s in (-1, 1):
            block("Corner stone", m, s * m, low, high, w, w, STONE, .03, cut=.03, low=False)
            if xs[0] > .3:
                block("Stone", 0, s * m, low, high, .66, w, STONE, .03, low=False)
        if xs[0] > .3:
            block("Stone", m, 0, low, high, w, .66, STONE, .03, low=False)
    block("Coping", 0, 0, 1.42, 1.52, 1.81, 1.81, DECK, .018, low=False)
    block("Rim", 0, 0, 1.505, 1.62, 1.83, 1.83, "Tier", .024, cut=.03)
    block("Deck", 0, 0, 1.60, 1.655, 1.80, 1.80, DECK, .01, low=False)
    for s in (-1, 1):
        block("Merlon", .665, s * .665, 1.64, 1.94, .52, .52, STONE, .035, low=False)
        block("Merlon cap", .665, s * .665, 1.925, 2.0, .55, .55, TIER, .02)
        shield = [(-.34, 1.41), (-.35, 1.02), (-.23, .82), (0, .68), (.23, .82), (.35, 1.02), (.34, 1.41)]
        panel("Shield rim", s, shield, [(.86, 1), (.91, 1), (.92, .96)], INK)
        panel("Shield", s, shield, [(.90, .85), (.928, .85), (.938, .80)], "Team")
        gem("Boss", s, 1.09, .12, .17, .93, .98, GOLD)
    owner_plate(1.655)
    xs, y, z = (.15, .45, .75), -.91, 1.565
    sockets(xs, y, z, .12, INK)

    for n in RANKS:
        home = f"Rank{n}"
        if n >= 3:
            strips("Brass bead", 1.60, 1.685, .85, .91, GOLD)
        if n >= 5:
            for s in (-1, 1):
                block("Support", .80, s * .80, .19, 1.50, .355, .355, STONE, .03, to=(.83, s * .83, .24, .24))
                block("Finial plate", .665, s * .665, 1.99, 2.03, .34, .34, GOLD, .012, low=False)
                spin("Finial", .665, s * .665, [(2.02, .17), (2.15, 0)], 4, GOLD, turn=pi / 4)
        studs(n, xs, y, z, .1, GOLD)
    return [STONE, DECK, INK, GOLD]


def fortress():
    global home
    IRON, INK, GOLD, ICE = "#4a5970", "#262f3d", "#f0b040", "#78ecfa"
    block("Base", 0, 0, 0, .25, 1.96, 1.96, INK, .035, cut=.05)

    home = "WallBody"
    block("Plinth", 0, 0, .24, .62, 1.92, 1.92, INK, .02, cut=.05, low=False, to=(0, 0, 1.78, 1.78))
    block("Core", 0, 0, .6, 2.0, 1.66, 1.66, INK, .02, low=False)
    # Overlapping armor plates: each course leans out at its foot.
    for low in (.60, 1.05, 1.50):
        for s in (-1, 1):
            block("Armor", .4525, s * .4525, low, low + .375, .885, .885, IRON, .03, low=False,
                  to=(.4275, s * .4275, .835, .835))
    block("Trim", 0, 0, 1.89, 2.0, 1.83, 1.83, "Tier", .02)
    block("Rim", 0, 0, 1.985, 2.16, 1.80, 1.80, GOLD, .03, cut=.03)
    block("Deck", 0, 0, 2.14, 2.2, 1.64, 1.64, IRON, .015, low=False)
    for s in (-1, 1):
        block("Merlon", .66, s * .66, 2.14, 2.66, .52, .52, IRON, .03, low=False)
        block("Merlon neck", .66, s * .66, 2.54, 2.63, .55, .55, INK, .015)
        block("Merlon cap", .66, s * .66, 2.62, 2.73, .59, .59, GOLD, .025)
        # Banner on a rod, with a gold hem behind the cloth.
        cloth = [(-.37, 1.80), (-.37, .72), (0, .50), (.37, .72), (.37, 1.80)]
        panel("Banner hem", s, cloth, [(.84, 1), (.912, 1)], GOLD)
        panel("Banner", s, [(x * .87, .56 + (z - .5) * .97) for x, z in cloth], [(.9, 1), (.922, 1), (.932, .97)], "Team")
        gem("Banner gem", s, 1.24, .19, .33, .925, .98, GOLD)
        block("Banner rod", 0, s * .925, 1.76, 1.86, .92, .1, "Tier", .025)
    owner_plate(2.2)
    xs, y, z = (.15, .45, .75), -.9, 2.075
    sockets(xs, y, z, .125, INK)

    for n in RANKS:
        home = f"Rank{n}"
        for s in (-1, 1):
            if n >= 3:
                spin("Ice", .66, s * .66, [(2.70, .10), (2.93, .19), (3.28, 0)], 5, ICE, turn=.5)
                spin("Ice collar", .66, s * .66, [(2.71, .2), (2.80, .14)], 6, INK)
            if n >= 5:
                block("Support", .82, s * .82, .245, 1.99, .3, .3, GOLD, .02, low=False, to=(.84, s * .84, .22, .22))
                block("Support shoe", .82, s * .82, .40, .54, .32, .32, INK, .02)
        if n == 6:
            crown(GOLD)
        studs(n, xs, y, z, .1, GOLD)
    return [IRON, INK, GOLD, ICE]


def crown(color):
    spin("Spire", 0, 0, [(2.18, .12), (2.80, .33), (3.55, 0)], 4, color, turn=0)
    n = 8
    ring = lambda r, z: [(r * cos(2 * pi * (i + .5) / n), r * sin(2 * pi * (i + .5) / n), z) for i in range(n)]
    # The hoop is a closed tube: outside, top, inside, bottom.
    walls = [ring(.44, 2.52), ring(.48, 2.66), ring(.40, 2.66), ring(.36, 2.52)]
    points = [p for r in walls for p in r]
    faces = [[k * n + i, k * n + (i + 1) % n, (k + 1) % 4 * n + (i + 1) % n, (k + 1) % 4 * n + i]
             for k in range(4) for i in range(n)]
    mesh = bpy.data.meshes.new("Hoop")
    mesh.from_pydata(points, [], faces)
    hoop = bpy.data.objects.new("Hoop", mesh)
    bpy.context.collection.objects.link(hoop)
    node(paint(hoop, color), home)
    for turn in (0, pi / 2, -pi / 2):
        c, s = cos(turn), sin(turn)
        rings = []
        for r, z, w, t in ((.30, 2.18, .07, .05), (.44, 2.50, .07, .05), (.47, 2.72, .08, .04)):
            rings.append([(c * (r + a) - s * b, s * (r + a) + c * b, z) for a, b in ((-t, -w), (t, -w), (t, w), (-t, w))])
        loft("Prong", rings + [[(c * .42, s * .42, 2.96)]], color)


build, foot = {1: (wood, .2), 2: (stone, .24), 3: (fortress, .24)}[FORM]
slug = f"wall-{FORM}"
palette = build() + [TEAL, TIER]
finish(slug, palette, max_triangles=20000,
       nodes={"WallBody": (None, (0, 0, foot))} | {f"Rank{n}": ("WallBody", (0, 0, foot)) for n in RANKS})

size = {o.name: sum(len(p.vertices) - 2 for p in o.data.polygons) for o in bpy.data.objects if o.type == "MESH"}
reach = max(abs(c) for o in bpy.data.objects if o.type == "MESH" for v in o.data.vertices for c in v.co[:2])
print("ASSET visible per rank", [size[slug] + size["WallBody"] + size[f"Rank{n}"] for n in RANKS],
      "foundation", size[slug], "reach", round(reach, 3))
assert reach <= EDGE + .001, f"Sticks out of the footprint: {reach}"
assert max(size[slug] + size["WallBody"] + size[f"Rank{n}"] for n in RANKS) <= VISIBLE, "Too many triangles"

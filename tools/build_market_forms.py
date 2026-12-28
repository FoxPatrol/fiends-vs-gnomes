"""Build one form of the Market: 1 stall, 2 market house, 3 grand bazaar.

blender -b --factory-startup --disable-autoexec --python-exit-code 1 --python tools/build_market_forms.py -- <form>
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
RED, PALE = "#e04e3a", "#ffdf8c" if FORM == 3 else "#ffe7a4"  # the dome needs a deeper gold
WOOD, DARK, STONE = "#b06a3e", "#7a4632", "#9aa7a6"
SLOTS = {"Team": TEAL, "Tier": TIER}
VISIBLE = 2500
EDGE = 1.972  # half the footprint, as in the first market model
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
            faces.append(list(dict.fromkeys([a[i % len(a)], a[j % len(a)], b[j % len(b)], b[i % len(b)]])))
    faces += [list(r) for r in (at[0][::-1], at[-1]) if len(r) > 2]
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


def awning(half, count, profile, drop, thick=.06):
    """Striped canvas. profile is (y, z) from the back to the front edge, drop the depth of the scalloped hem."""
    wide = 2 * half / count
    y1, z1 = profile[-1]
    for i in range(count // 2, count):  # the mirror makes the other half
        x = (i - count // 2) * wide
        pale = (i - count // 2 + (FORM == 1) * (count // 2)) % 2
        # Pale stripes lap over the red ones, so that no two sides share a plane.
        lap, up = (.012, .014) if pale else (0, 0)
        rings = []
        for s, hem in ((-1, .55), (0, 1), (1, .55)):
            line = [(y, z + up) for y, z in profile] + [(y1 - .045 - up, z1 - drop * hem)]
            under = [(y, z - thick) for y, z in profile[:-1]] + [(y1 + .035, z1 - thick), (y1 + .015, z1 - drop * hem)]
            rings.append([(x + s * (wide / 2 + lap), y, z) for y, z in line + under[::-1]])
        loft("Stripe", rings, PALE if pale else RED)


def fruit(x, y, z, r, color):
    turn = rng.uniform(0, 1)
    r *= rng.uniform(.94, 1.06)
    return uneven(spin("Fruit", x, y, [(z - r * .6, r * .72), (z + r * .1, r), (z + r * .72, r * .6)], 5 if FORM == 3 else 6, color, turn))


def team_rim(z):
    """The owner's band: a raised kerb on the foundation, wide enough to read from above."""
    eight(0, 0, [(z - .11, EDGE, EDGE, .14), (z - .02, EDGE, EDGE, .14), (z + .01, EDGE - .03, EDGE - .03, .13)], "Team kerb", "Team")


def stall():
    global home
    # Plank deck on sill beams.
    eight(0, 0, [(0, 1.94, 1.94, .12), (.20, 1.95, 1.95, .12), (.272, 1.85, 1.85, .10)], "Sill", DARK)
    team_rim(.25)
    for x in (0, .74, 1.46):
        block("Deck plank", x, rng.uniform(-.02, .02), .2, .30 + rng.uniform(-.008, .008), .70, 3.58, DARK, .025)
    home = "Upper"
    for y, top in ((-1.12, 2.10), (1.42, 2.62)):
        block("Post foot", 1.56, y, .28, .46, .34, .34, WOOD, .04)
        block("Post", 1.56, y, .28, top, .20, .20, DARK, 0)
        block("Post collar", 1.56, y, 1.02, 1.12, .26, .26, "Tier", .02)
        beam("Cross beam", (-1.70, y, top - .06), (1.70, y, top - .06), .14, .14, DARK)
        beam("Knee brace", (1.56, y, top - .55), (1.10, y, top - .08), .11, .10, WOOD)
    beam("Rafter", (1.56, -1.30, 2.02), (1.56, 1.55, 2.58), .10, .14, DARK, (1, 0, 0))
    awning(1.84, 9, [(1.62, 2.80), (.2, 2.45), (-1.36, 2.19)], .30)
    # Bolt of the owner's cloth along the high edge of the awning.
    loft("Cloth roll", [[(x, 1.60 + r * cos(a), 2.84 + r * sin(a)) for a in [(i + .5) * pi / 4 for i in range(8)]]
                        for x, r in ((-1.90, .10), (-1.86, .15), (1.86, .15), (1.90, .10))], "Team")
    for x in (1.0,):
        loft("Roll strap", [[(x + d, 1.60 + r * cos(a), 2.84 + r * sin(a)) for a in [(i + .5) * pi / 4 for i in range(8)]]
                            for d, r in ((-.05, .165), (-.03, .185), (.03, .185), (.05, .165))], "Tier")
    # Counter with planks, posts and a stepped top full of produce.
    block("Counter core", 0, -1.28, .28, 1.0, 2.86, .66, DARK, 0)
    for z in (.33, .66):
        block("Counter board", 0, -1.28, z, z + .30, 2.96, .75, WOOD, .03)
    for x in (.56, 1.44):
        block("Counter batten", x, -1.665, .29, 1.0, .15, .09, DARK, .02)
    block("Counter top", 0, -1.30, .98, 1.09, 3.12, .88, WOOD, .03)
    for y, h in ((-1.71, .10), (-.90, .10)):
        beam("Tray lip", (-1.50, y, 1.12), (1.50, y, 1.12), .09, h, DARK, (0, 0, 1))
    block("Tray end", 1.49, -1.30, 1.06, 1.18, .07, .80, DARK, .02)
    colors = [RED, PALE, "Team"]
    for i in range(9):
        fruit(-1.28 + i * .32, -1.53, 1.21, .165, colors[i % 3])
    for i in range(8):
        fruit(-1.12 + i * .32, -1.25, 1.27, .175, colors[(i + 2) % 3])
    # The owner's sign.
    block("Sign board", 0, -1.71, .36, .96, .74, .12, "Tier", .02)
    block("Sign", 0, -1.74, .42, .90, .60, .12, "Team", .02)
    loft("Sign coin", [[(r * cos(i * pi / 4), y, .66 + r * sin(i * pi / 4)) for i in range(8)] for y, r in ((-1.77, .15), (-1.82, .15), (-1.84, .11))], PALE)
    # Store crates and a barrel behind the counter.
    for x, y, w, h in ((0, 1.0, .78, .62), (1.02, .98, .70, .72)):
        block("Crate", x, y, .28, .28 + h, w, w, WOOD, .03)
        for z in (.34, .28 + h - .15):
            block("Crate band", x, y, z, z + .10, w + .06, w + .06, DARK, .015)
    uneven(spin("Barrel", -1.05, .2, [(.28, .23), (.55, .30), (.72, .30), (.98, .23)], 8, WOOD))
    uneven(spin("Barrel hoop", -1.05, .2, [(.57, .30), (.60, .325), (.68, .325), (.71, .30)], 8, "Tier"))
    for x, y, c in ((-.14, .92, RED), (.15, .96, RED), (0, 1.12, RED)):
        fruit(x, y, .97, .17, c)
    return [RED, PALE, WOOD, DARK], .28


def house(bazaar):
    global home
    eight(0, 0, [(0, 1.91, 1.91, .13), (.06, 1.96, 1.96, .13), (.30, 1.96, 1.96, .13)], "Foundation", STONE)
    team_rim(.39)
    eight(0, 0, [(.3, 1.84, 1.84, .12), (.42, 1.84, 1.84, .12), (.44, 1.81, 1.81, .11)], "Floor", STONE)

    home = "Upper"
    half = 1.18 if bazaar else 1.50  # counter
    # Walls with corner timbers around an open shop front.
    block("Back wall", 0, 1.38, .42, 2.12, 2.9, .44, PALE, 0)
    block("Side wall", 1.40, .63, .42, 2.10, .30, 1.36, PALE, 0)
    block("Front timber", 1.42, -.02, .42, 2.10, .38, .36, WOOD, 0)
    if not bazaar:  # the corner towers stand here
        block("Back timber", 1.42, 1.46, .42, 2.10, .38, .36, WOOD, 0)
    for x in (.42,) if bazaar else (0, .72):
        block("Back stud", x, 1.60, .42, 2.10, .16, .08, WOOD, 0)
    block("Sill", 1.46, .70, .46, .62, .34, 1.40, WOOD, 0 if bazaar else .02)
    for y in (.44, .92):
        block("Window frame", 1.555, y, .92, 1.62, .12, .36, WOOD, 0 if bazaar else .02)
        block("Window", 1.60, y, 1.02, 1.52, .06, .20, PALE, 0)
    block("Shop back", 0, 1.13, .44, 1.90, 2.5, .10, WOOD, 0)
    beam("Shelf", (-1.25, .98, 1.32), (1.25, .98, 1.32), .10, .30, WOOD)
    if not bazaar:
        for x, y, w, d in ((0, -.62, .9, .56), (.92, -.60, .8, .60), (1.62, -.62, .42, .7)):
            block("Paving", x, y, .42, .465 + rng.uniform(0, .015), w, d, STONE, .02)
        beam("Lintel", (-1.56, -.10, 1.99), (1.56, -.10, 1.99), .20, .30, WOOD)

    # Hipped roof in thick courses, each with a rolled lip.
    courses = [(2.03, 1.79, 1.13, 2.43, 1.16, .76), (2.37, 1.26, .84, 2.78, .68, .47), (2.72, .78, .54, 3.08, .27, .22)]
    for z, w, d, top, tw, td in courses[:2 if bazaar else 3]:
        w -= .13 * bazaar  # ends inside the corner towers
        eight(0, .55, [(z, w - .06, d - .04, .12), (z + .085, w, d, .10), (z + .14, w - .04, d - .04, .10), (top, tw, td, .07)], "Roof", RED)
        if bazaar or w < 1:
            continue
        # A few raised shingles, at (share along the edge, share up the slope).
        low, rise = Vector((w - .04, d - .04, z + .14)), Vector((tw, td, top))
        for side, along, up in ((-1, .22, .12), (-1, .62, .45), (0, -.45, .15), (0, .35, .5), (1, .30, .15), (1, .60, .5)):
            stops = []
            for t in (up, up + .34):
                p = low.lerp(rise, t)
                stops.append((p.x * along, .55 + side * p.y, p.z + .005) if side else (p.x, .55 + p.y * along, p.z + .005))
            stops[1] = (stops[0][0] if side else stops[1][0], stops[1][1] if side else stops[0][1], stops[1][2])
            beam("Shingle", *stops, .30 * (w + 1.2) / 3, .07, RED, (0, side, 1) if side else (1, 0, 1))
    for y in () if bazaar else (-.50, 1.60):
        beam("Eave cap", (1.62, y + (.13 if y < 0 else -.13), 2.20), (1.74, y, 2.08), .16, .16, "Tier")

    if bazaar:
        awning(1.24, 7, [(-.31, 2.19), (-1.24, 1.88)], .24)
        beam("Awning rail", (-1.24, -1.20, 1.79), (1.24, -1.20, 1.79), .08, .08, "Tier")
    else:
        eight(0, .55, [(3.02, .32, .25, .06), (3.09, .39, .31, .08), (3.18, .35, .27, .08), (3.24, .24, .18, .05)], "Roof cap", PALE)
        awning(1.72, 7, [(-.31, 2.19), (-1.33, 1.86)], .24)
        block("Post", 1.59, -1.26, .42, 1.80, .19, .19, WOOD, 0)
        block("Post foot", 1.59, -1.26, .42, .60, .26, .25, WOOD, .03)
        block("Post cap", 1.59, -1.26, 1.66, 1.78, .28, .26, "Tier", .02)

    # The counter stands beyond the awning, so the produce shows from above.
    block("Counter", 0, -1.35, .42, .88, 2 * half, .76, WOOD, 0)
    block("Counter top", 0, -1.35, .86, .98, 2 * half + .12, .86, WOOD, .03)
    for x in (half * .26, half * .76):
        block("Counter panel", x, -1.745, .50, .80, half * .44, .06, WOOD, 0 if bazaar else .02)
    for i, color in enumerate(("Team", RED, PALE)):
        x = (i - 1) * half * .65
        uneven(block("Tray", x, -1.46, .96, 1.04, half * .57, .54, WOOD, 0 if bazaar else .02))
        k = .62 if bazaar else 1
        for dx, dy, z, r in [(-.25, -.12, 1.12, .16), (0, -.13, 1.12, .17), (.25, -.11, 1.12, .16),
                             (-.13, .10, 1.14, .17), (.14, .10, 1.14, .16), (0, -.02, 1.29, .17)]:
            if bazaar and dx == 0 and dy < -.1:
                continue
            fruit(x + dx * k, -1.46 + dy, z, r * (.95 if bazaar else 1), color)
    if not bazaar:
        return [RED, PALE, WOOD, STONE], .44

    for y in (-1.47, 1.47):
        x, n = 1.47, 8
        spin("Tower", x, y, [(.42, .40), (.60, .34), (2.62, .30), (2.90, .38)], n, STONE)
        spin("Tower band", x, y, [(2.36, .345), (2.50, .345)], n, "Tier")
        spin("Tower roof", x, y, [(2.86, .42), (2.93, .49), (3.05, .40), (3.68, 0)], n, RED)
        spin("Tower ball", x, y, [(3.53, .07), (3.66, .135), (3.80, 0)], 6, PALE)
    # Dome on a drum, with ribs and the owner's gem.
    y = .55
    spin("Drum", 0, y, [(2.60, .80), (3.02, .80), (3.06, .90), (3.17, .90)], 10, PALE)
    spin("Drum band", 0, y, [(2.76, .85), (2.92, .85)], 10, "Team")
    dome = [(3.15, .78), (3.42, .82), (3.74, .68), (3.96, .42), (4.08, .15)]
    spin("Dome", 0, y, dome, 10, PALE)
    for i in (-3, 1, 5):  # on corners of the dome
        c, s = cos(i * pi / 10), sin(i * pi / 10)
        loft("Dome rib", [[(c * q - s * u, y + s * q + c * u, z + h) for q, u, h in
                           ((r - .05, -.05, 0), (r + .035, -.05, .03), (r + .035, .05, .03), (r - .05, .05, 0))] for z, r in dome], "Tier")
    spin("Gem seat", 0, y, [(4.00, .26), (4.08, .28), (4.17, .18)], 8, "Tier")
    loft("Gem", [[(0, y, 4.08)], [(.22 * cos(i * pi / 3), y + .22 * sin(i * pi / 3), 4.42) for i in range(6)], [(0, y, 4.95)]], "Team")
    return [RED, PALE, WOOD, STONE], .44


palette, foot = stall() if FORM == 1 else house(FORM == 3)
slug = f"market-{FORM}"
finish(slug, palette + [TEAL, TIER], max_triangles=20000, nodes={"Upper": (None, (0, 0, foot))})

meshes = [o for o in bpy.data.objects if o.type == "MESH"]
seen = sum(len(p.vertices) - 2 for o in meshes for p in o.data.polygons)
reach = max(abs(c) for o in meshes for v in o.data.vertices for c in v.co[:2])
print("ASSET visible", seen, "main", sum(len(p.vertices) - 2 for p in bpy.data.objects[slug].data.polygons), "reach", round(reach, 3))
assert reach <= EDGE + .001, "Sticks out of the footprint"
assert seen <= VISIBLE, "Too many triangles"

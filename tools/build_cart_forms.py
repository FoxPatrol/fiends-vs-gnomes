"""Build one level of the Cart: 1 plain wood, 2 iron side plates, 3 gold hoops with a teal canopy.

blender -b --factory-startup --disable-autoexec --python-exit-code 1 --python tools/build_cart_forms.py -- <form>
"""
import sys
sys.path.insert(0, "tools")
from math import cos, sin, pi, radians
import bpy
from asset_pipeline import start, paint, finish, bone

FORM = int(sys.argv[sys.argv.index("--") + 1])
assert FORM in (1, 2, 3), f"No cart form {FORM}"
OAK, IRON, GOLD, TEAL = "#cf834b", "#34435c", "#edb04c", "#116c67"
# Tier and Passenger share one brown to stay within 6 colors. The game recolors both.
SEAT = "#b48955"
SLOTS = {"Team": TEAL, "Tier": SEAT, "Passenger": SEAT}
ACCENT = {1: "#8c5238", 2: "#9fb0b8", 3: "#7d2c42"}[FORM]  # walnut, steel, wine
DARK = ACCENT if FORM == 1 else OAK
RADIUS = .21  # the game's Roll speed depends on it
WHEEL = 22 if FORM == 1 else 18  # sides: the richer bodies leave fewer triangles for them
FRONT, BACK, MIDDLE = -.445, .59, .0725  # posts

BONES = {
    "Root": (None, (0, 0, 0)),
    "Chassis": ("Root", (0, 0, .36)),
    **{f"Wheel{ax}.{side}": ("Root", (s * .446, y, RADIUS))
       for ax, y in (("F", -.30), ("B", .35)) for side, s in (("L", 1), ("R", -1))},
}
start()


def loft(name, rings, color, on="Chassis", closed=False):
    """Closed solid through rings of equal size. closed joins the last ring to the first, like a tire."""
    n = len(rings[0])
    faces = [(k * n + i, k * n + (i + 1) % n, (k + 1) % len(rings) * n + (i + 1) % n, (k + 1) % len(rings) * n + i)
             for k in range(len(rings) - (not closed)) for i in range(n)]
    if not closed:
        faces += [tuple(range(n))[::-1], tuple(range(n * (len(rings) - 1), n * len(rings)))]
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata([p for ring in rings for p in ring], [], faces)
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    return bone(paint(obj, SLOTS.get(color, color), color if color in SLOTS else None), on)


def box(name, center, size, color, on="Chassis"):
    (x, y, z), (a, b, c) = center, [v / 2 for v in size]
    return loft(name, [[(x + i * a, y + j * b, z + k * c) for i, j in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
                       for k in (-1, 1)], color, on)


def beam(name, center, size, color, axis, cut=.012, on="Chassis"):
    """A box with its four long edges cut."""
    u, v = [i for i in range(3) if i != axis]
    a, b = size[u] / 2, size[v] / 2
    shape = [(-a + cut, -b), (a - cut, -b), (a, -b + cut), (a, b - cut),
             (a - cut, b), (-a + cut, b), (-a, b - cut), (-a, -b + cut)]
    rings = []
    for end in (-1, 1):
        ring = []
        for p, q in shape:
            point = list(center)
            point[axis] += end * size[axis] / 2
            point[u] += p
            point[v] += q
            ring.append(point)
        rings.append(ring)
    return loft(name, rings, color, on)


def rivet(x, y, z, r=.02, color=GOLD, axis=0, on="Chassis"):
    """A round stud. It points along +X, or along Y toward the side it is on."""
    rings = []
    for out, size in ((-.012, 1.1), (.016, .6)):
        ring = [(size * r * cos(2 * pi * j / 5), size * r * sin(2 * pi * j / 5)) for j in range(5)]
        rings.append([(x + out, y + a, z + b) if axis == 0 else (x + a, y + out * (1 if y > 0 else -1), z + b)
                      for a, b in ring])
    loft("Rivet", rings, color, on)


def cap(x, y, z, size, color, tip=.03):
    """A post cap with a low roof."""
    shape = lambda h, s: [(x + i * s, y + j * s, z + h) for i, j in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
    loft("Cap", [shape(0, size), shape(.042, size), shape(.042 + tip, size * .45)], color)


def drum(name, x, y, profile, color, sides, on, closed=False):
    loft(name, [[(x + dx, y + r * sin(2 * pi * j / sides), RADIUS + r * cos(2 * pi * j / sides))
                 for j in range(sides)] for dx, r in profile], color, on, closed)


def wheel(on, x, y):
    # Only the outer edge is cut: the inner one is never in view.
    drum("Tire", x, y, [(-.04, RADIUS), (.028, RADIUS), (.044, .192), (0, .15)], IRON, WHEEL, on, True)
    drum("Rim", x, y, [(-.034, .134), (0, .19), (.034, .134)], DARK, WHEEL, on, True)
    for k in range(5):
        a = 2 * pi * k / 5
        shape = [(-.021, -.024), (.021, -.024), (.021, .024), (-.021, .024)]
        # Thick at the hub, slimmer at the rim. One gold spoke shows the turning.
        loft("Spoke", [[(x + dx, y + r * sin(a) + s * w * cos(a), RADIUS + r * cos(a) - s * w * sin(a))
                        for dx, s in shape] for r, w in ((.03, 1.15), (.15, .8))], GOLD if k == 0 else OAK, on)
    drum("Hub", x, y, [(-.036, .07), (.036, .07), (.046, .052)], GOLD, 8, on)
    drum("Pin", x, y, [(.03, .032), (.0535, .026)], IRON, 6, on)


def bed():
    beam("Underframe", (0, .075, .32), (.775, 1.10, .105), DARK, 1, .018)
    for i, (front, back) in enumerate(((-.505, .655), (-.49, .638), (-.512, .662))):
        for s in ((1, -1) if i else (1,)):
            x, w = s * i * .146, .0675
            loft("Plank", [[(x - w, y, .36), (x + w, y, .36), (x + w, y, .394), (x + w - .01, y, .406),
                            (x - w + .01, y, .406), (x - w, y, .394)] for y in (front, back)], OAK)
    for ax, y in (("F", -.30), ("B", .35)):
        box("Axle", (0, y, RADIUS), (.83, .066, .066), IRON, on="Root")
        wheel(f"Wheel{ax}.L", .446, y)
    # Drawbars, slimmer and lifted toward the tips.
    ring = lambda x, y, z, w: [(x + a * w, y, z + b * w) for a, b in
                               ((-.6, -1), (.6, -1), (1, -.6), (1, .6), (.6, 1), (-.6, 1), (-1, .6), (-1, -.6))]
    loft("Drawbar", [ring(.224, -.40, .302, .047), ring(.205, -.80, .325, .036)], OAK)
    loft("Drawbar tip", [ring(.206, -.765, .322, .049), ring(.203, -.841, .328, .045)], IRON)
    loft("Drawbar collar", [ring(.216, -.535, .305, .054), ring(.215, -.575, .306, .054)], IRON)


def boards():
    for z, y0, y1 in ((.455, -.474, .619), (.556, -.468, .613)):
        beam("Sideboard", (.358, (y0 + y1) / 2, z), (.066, y1 - y0, .102), OAK if z > .5 else DARK, 1)
    for y in (-.46, .61):
        s = 1 if y > 0 else -1
        for z in (.455, .555):
            beam("End board", (0, y, z), (.638, .06, .092), "Team", 0, .01)
        beam("End rail", (0, y, .612), (.64, .08, .038), OAK, 0, .01)
        for name, w, h, d0, d1, color in (("Seat frame", .14, .066, .02, .052, GOLD),
                                          ("Seat plate", .11, .043, .045, .066, "Passenger")):
            loft(name, [[(i * (w - c), y + s * d, .505 + j * (h - c)) for i, j in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
                        for d, c in ((d0, 0), (d1, .012))], color)
        rivet(.215, y + s * .032, .505, axis=1)


def straps(top):
    """Iron corners, or gold ones on the best cart."""
    metal = GOLD if FORM == 3 else IRON
    for y in (-.42, .545):
        beam("Corner strap", (.389, y, (.40 + top) / 2), (.024, .078, top - .40), metal, 2, .007)
        for z in (.45, .55):
            rivet(.402, y, z, color=IRON if FORM == 3 else GOLD)


def blanket():
    """The owner's cloth: over the back rail, down the boards and out on the floor."""
    lie = [(.665, .592), (.658, .634), (.562, .634), (.545, .47), (.50, .422), (.235, .422)]
    rings = []
    for k, x in enumerate((-.21, -.11, 0, .11, .21)):
        fold = .012 * (k % 2)
        hem = .03 * (k % 2)
        over = [(y, z + fold) for y, z in lie[:5]] + [(lie[5][0] + hem, lie[5][1] + fold)]
        under = [(.645, .592), (.645, .615), (.575, .615), (.565, .46), (.51, .40), (.235 + hem, .40)]
        rings.append([(x, y, z) for y, z in over + under[::-1]])
    loft("Blanket", rings, "Team")
    for x in (.055, .165):
        box("Blanket stripe", (x, .30, .428), (.115, .036, .028), GOLD)


def level1():
    for y in (FRONT, BACK):
        beam("Post", (.347, y, .53), (.078, .078, .24), OAK, 2)
        cap(.347, y, .632, .048, IRON, .022)
    beam("Tier band", (.387, .0625, .575), (.026, .88, .046), "Tier", 1, .006)
    straps(.61)
    blanket()


def panels(color, x, low, high):
    """Two plates a side, between three posts, each with cut top corners and a raised field."""
    for y0, y1 in ((FRONT + .02, MIDDLE - .02), (MIDDLE + .02, BACK - .02)):
        shape = [(y0, low), (y1, low), (y1, high), (y0, high)]
        loft("Plate", [[(x + s * .022, y, z) for y, z in shape] for s in (-1, 1)], color)
        for s in (-1, 1):
            fields = [(.01, .055), (.04, .072)]
            loft("Field", [[(x + s * out, y0 + (i if y == y0 else -i) + (y1 - y0) * (y == y1),
                             z + (i if z == low else -i)) for y, z in shape] for out, i in fields], color)


def level2():
    panels(ACCENT, .378, .575, .87)
    for y in (FRONT, MIDDLE, BACK):
        beam("Iron post", (.381, y, .665), (.084, .092, .51), IRON, 2, .014)
        cap(.376, y, .912, .057, IRON, .024)
        for z in (.64, .82):
            rivet(.421, y, z)
    beam("Tier band", (.378, MIDDLE, .872), (.066, 1.0, .036), "Tier", 1, .01)
    beam("Tier band", (.396, MIDDLE, .585), (.03, 1.0, .036), "Tier", 1, .007)
    for y in (FRONT, MIDDLE, BACK):
        rivet(.421, y, .47)
    blanket()


def level3():
    panels(ACCENT, .372, .575, .80)
    beam("Tier band", (.372, MIDDLE, .81), (.07, 1.0, .04), "Tier", 1, .01)
    for y in (FRONT, MIDDLE, BACK):
        beam("Gold post", (.38, y, .665), (.08, .09, .51), GOLD, 2, .014)
        box("Post collar", (.376, y, .885), (.112, .112, .04), GOLD)
        rivet(.418, y, .70, .022, IRON)
        rivet(.418, y, .47, .022, IRON)
        # A hoop from post to post, 8 steps.
        rings = []
        for k in range(9):
            a = pi * k / 8
            rings.append([(r * cos(a), y + d, .88 + (r + .012) * sin(a))
                          for r, d in ((.345, -.032), (.402, -.032), (.402, .032), (.345, .032))])
        loft("Hoop", rings, GOLD)
    canopy()
    # A gold spike on the front rail.
    y = -.488
    ring = lambda z, r, n=4: [(r * cos(2 * pi * j / n), y + r * sin(2 * pi * j / n), z) for j in range(n)]
    loft("Spike foot", [ring(.60, .068, 8), ring(.665, .05, 8)], IRON)
    loft("Spike", [ring(.65, .035), ring(.74, .125), ring(.99, .012)], GOLD)


def canopy():
    """Cloth over the hoops: it sags between them and its hem hangs in scallops."""
    rings = []
    stops = [(-.545, 0, .05), (FRONT, .008, 0), (-.186, -.012, .055), (MIDDLE, .008, 0),
             (.331, -.012, .055), (BACK, .008, 0), (.69, 0, .05)]
    for y, lift, drop in stops:
        ring = []
        for out in (.045, .004):
            half = radians(37) + drop
            arc = [half * (1 - k / 3) for k in range(7)]
            ring += [((.402 + out + lift) * sin(a), y, .892 + (.402 + out + lift) * cos(a))
                     for a in (arc if out == .045 else arc[::-1])]
        rings.append(ring)
    loft("Canopy", rings, "Team")


def roll(pose, t):
    pose("Chassis", move=(0, 0, .02 * sin(4 * pi * t) ** 2))
    for name in BONES:
        if name.startswith("Wheel"):
            pose(name, 360 * t)


# Frame: lift, pitch, chassis. The curve of the first Cart: crouch, leap nose up, land soft.
JUMP = [(0, 0, 0, 0), (2, 0, 0, -.035), (4, .08, -6, .012), (6, .23, -13, 0), (8, .24, 0, 0),
        (10, .14, 10, 0), (12, 0, 0, -.04), (14, 0, 0, .009), (16, 0, 0, 0)]


def jump(pose, t):
    _, lift, pitch, squash = JUMP[round(t * 8)]  # the pipeline keys every second frame
    pose("Root", pitch, move=(0, 0, lift))
    pose("Chassis", move=(0, 0, squash))


def even_wheels(*_):
    """Linear keys: eased ones would slow the wheels at the loop point."""
    for curve in bpy.data.actions["Roll"].fcurves:
        if "Wheel" in curve.data_path:
            for key in curve.keyframe_points:
                key.interpolation = "LINEAR"


# finish() keys the clips, saves, then exports, so this runs between the keys and the export.
bpy.app.handlers.save_pre.append(even_wheels)
bed()
boards()
[level1, level2, level3][FORM - 1]()
finish(f"cart-{FORM}", [OAK, IRON, GOLD, ACCENT, TEAL, SEAT], max_triangles=3500, bones=BONES,
       clips={"Idle": (24, lambda pose, t: None), "Roll": (24, roll), "Jump": (16, jump)})

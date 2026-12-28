"""Build mint-1, mint-2 or burrow: blender ... --python tools/build_mint_burrow.py -- <slug>"""
import sys
from math import cos, sin, pi, radians
sys.path.insert(0, "tools")
import bpy
from mathutils import Matrix, Vector
from asset_pipeline import start, paint, finish, node, uneven

TEAL, STONE = "#116c67", "#b8c5c6"  # the Team and Tier slots. Plain stone shares the Tier color
PLASTER, ORANGE, TIMBER, GOLD = "#e6cf9f", "#dc6a38", "#7d4530", "#f5bd4c"
RED, SLATE, DOOR = "#d2443f", "#5d6f78", "#84452f"
COBALT, WOOD, WALL, CRYSTAL, EARTH = "#4c88c8", "#b96d42", "#c4c5bb", "#86eeee", "#3b2822"
VISIBLE = 2500
TEAM, TIER = (TEAL, "Team"), (STONE, "Tier")

where = None  # the node that new parts go to


def solid(name, rings, color, bevel=0, whole=False, hollow=False):
    """Skin closed loops of points, all with the same length, and cap both ends. hollow joins the ends instead."""
    n = len(rings[0])
    faces = [] if hollow else [list(range(n)), [n * (len(rings) - 1) + i for i in range(n)]]
    if hollow:
        rings = [*rings, rings[0]]
    for r in range(len(rings) - 1):
        faces += [[r * n + i, r * n + (i + 1) % n, (r + 1) * n + (i + 1) % n, (r + 1) * n + i] for i in range(n)]
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata([p for ring in rings for p in ring], [], faces)
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    paint(obj, *((color,) if isinstance(color, str) else color))
    if bevel:
        m = obj.modifiers.new("Bevel", "BEVEL")
        m.width, m.segments = bevel, 1
    if where:
        node(obj, where)
    if whole:
        uneven(obj)
    return obj


def box(name, x, y, z, w, d, h, color, bevel=0, whole=False):
    """Centered on x and y, standing on z, with half width w, half depth d and height h."""
    return solid(name, [[(x - w, y - d, c), (x + w, y - d, c), (x + w, y + d, c), (x - w, y + d, c)] for c in (z, z + h)],
                 color, bevel, whole)


def loft(name, x, y, rings, color, whole=False):
    """Rings are (z, half width, half depth, corner cut)."""
    return solid(name, [[(x + a, y + b, z) for a, b in (
        (-w + c, -d), (w - c, -d), (w, -d + c), (w, d - c), (w - c, d), (-w + c, d), (-w, d - c), (-w, -d + c))]
        for z, w, d, c in rings], color, whole=whole)


def lathe(name, at, profile, sides, color, face=None, whole=False, turn=0.0, hollow=False, low=0.0):
    """Profile is (radius, height). face tilts the axis from the front (0) up to the sky (90). Nothing goes under low."""
    m = Matrix.Translation(at) @ Matrix.Rotation(radians(90 - (90 if face is None else face)), 4, "X")
    spot = lambda r, a, h: m @ Vector((r * sin(a), r * cos(a), h))
    rings = [[spot(r, turn + 2 * pi * i / sides, h) for i in range(sides)] for r, h in profile]
    return solid(name, [[(x, y, max(z, low)) for x, y, z in ring] for ring in rings], color, whole=whole, hollow=hollow)


def coin(name, at, r, t, face, gem, sides=14, back=True):
    """A standing coin with a raised rim and a cut gem on its face."""
    front = [(r, t - .045), (r * .95, t), (r * .78, t), (r * .74, t - .05)]
    lathe(name, at, ([(a, -h) for a, h in front[::-1]] if back else [(r, -t)]) + front, sides, GOLD, face)
    m = Matrix.Translation(at) @ Matrix.Rotation(radians(90 - face), 4, "X")
    for side in (1, -1) if back else (1,):
        loop = lambda k, h: [tuple(m @ Vector((a * r * k, b * r * k, h * side))) for a, b in ((0, .46), (.30, 0), (0, -.46), (-.30, 0))]
        solid(name + " gem", [loop(1.1, t - .07), loop(.2, t + .05)], gem)


def pile(x, y, z, r, coins, h, sides, rng_turn):
    """Stacked coins in one lathe: a groove between coins and a sunk face on the top one."""
    profile = []
    for i in range(coins):
        profile += [(r * (1 if i % 2 == 0 else .86), z + i * h), (r * (1 if i % 2 == 0 else .86), z + (i + 1) * h)]
    top = z + coins * h
    profile += [(profile[-1][0] * .74, top), (profile[-1][0] * .68, top - .03)]
    lathe("Coins", (x, y, 0), profile, sides, GOLD, whole=True, turn=rng_turn)


def roof(y, courses, colors, lips, runner):
    """Stepped hip roof. Each course is (bottom, half width, half depth, top, top half width, top half depth)."""
    for i, (b, w, d, t, tw, td) in enumerate(courses):
        loft("Eave", 0, y, [(b, w - .03, d - .03, .14), (b + .13, w, d, .14), (b + .17, w - .05, d - .05, .12)], lips[i])
        loft("Roof", 0, y, [(b + .14, w - .065, d - .065, .12), (t, tw, td, .07)], colors[i])
        # A cloth runner in the owner's color, laid over the course at the front and the back.
        for s in (-1, 1):
            hang = .10 if i == 0 else .06
            path = [(td - .02, t + .03), (d + .025, b + .175), (d + .025, b + .05 - hang)]
            solid("Runner", [[(k * runner, y + s * (a - q * .02), z - q * .05) for k, q in ((-1, 0), (1, 0), (1, 1), (-1, 1))]
                             for a, z in path], TEAM)


def window(x, y, z, w, h, frame, pane, side):
    """A framed window with a crossbar. side: it faces +X, or else the front or back (-1, 1 on Y)."""
    def put(name, off, out, dz, a, hh, color):
        if side == "x":
            box(name, x + out, y + off, z + dz, .03, a, hh, color)
        else:
            box(name, x + off, y + side * out, z + dz, a, .03, hh, color)
    put("Frame", 0, 0, 0, w, h, frame)
    put("Pane", 0, .022, .07, w - .065, h - .14, pane)
    put("Bar", 0, .04, h * .47, w - .05, .05, frame)


def slab(color, top=.26):
    """The mints' base: the footprint of the old model, with a terrace for the coins at the front."""
    loft("Slab", 0, -.085, [(0, 1.84, 1.82, .15), (.06, 1.90, 1.875, .13), (top - .05, 1.90, 1.875, .13), (top, 1.86, 1.835, .11)], color)


def mint_1():
    global where
    slab(STONE)
    box("Block", 1.30, -1.92, .06, .30, .04, .14, STONE)
    loft("Plinth", 0, .12, [(.24, 1.76, 1.60, .12), (.44, 1.76, 1.60, .12), (.48, 1.70, 1.54, .10)], STONE)
    loft("Owner sill", 0, .12, [(.33, 1.785, 1.625, .12), (.42, 1.785, 1.625, .12)], TEAM)
    box("Step", 0, -1.64, .20, .44, .27, .16, STONE)
    box("Step", 0, -1.54, .34, .40, .22, .13, STONE)

    where = "Upper"
    loft("House", 0, .17, [(.46, 1.50, 1.33, .07), (1.75, 1.50, 1.33, .07)], PLASTER)
    box("Bay", 1.03, -1.17, .46, .44, .15, 1.25, PLASTER)
    for y in (-1.22, 1.44):
        box("Post", 1.46, y, .60, .125, .125, 1.12, TIMBER)
        box("Post foot", 1.46, y, .46, .165, .165, .17, TIMBER)
    box("Side beam", 1.50, .11, .46, .06, 1.25, .15, TIMBER)
    box("Side beam", 1.50, .11, 1.46, .07, 1.25, .16, TIMBER)
    box("Back beam", 0, 1.50, .46, 1.36, .06, .15, TIMBER)
    box("Back beam", 0, 1.50, 1.46, 1.36, .07, .16, TIMBER)
    for y in (-.72, .11, .94):
        window(1.51, y, .80, .24, .58, TIMBER, GOLD, "x")
    window(1.02, -1.325, .84, .23, .52, ORANGE, GOLD, -1)
    window(.70, 1.51, .80, .26, .58, TIMBER, GOLD, 1)
    # Plank door between heavy jambs, with the coin emblem.
    box("Jamb", .57, -1.27, .46, .09, .15, 1.15, TIMBER)
    box("Door plank", 0, -1.19, .46, .155, .05, 1.05, TIMBER)
    box("Door plank", .335, -1.185, .46, .155, .05, 1.02, TIMBER)
    box("Lintel", 0, -1.30, 1.44, .70, .15, .15, GOLD, .025)
    coin("Door coin", (0, -1.27, .97), .31, .055, 0, ORANGE, 10, back=False)

    roof(.08, [(1.62, 1.91, 1.68, 2.14, 1.17, .98), (2.06, 1.33, 1.13, 2.54, .70, .56), (2.47, .86, .71, 2.90, .36, .30)],
         [ORANGE] * 3, [TIER] * 3, .30)
    loft("Pedestal", 0, .10, [(2.84, .36, .30, .08), (2.95, .48, .38, .09), (3.07, .44, .34, .09)], GOLD)
    coin("Roof coin", (0, .12, 3.82), .83, .13, 14, ORANGE)
    loft("Chimney", 1.12, .74, [(1.95, .25, .25, .05), (2.92, .25, .25, .05)], STONE, whole=True)
    loft("Chimney band", 1.12, .74, [(2.62, .29, .29, .06), (2.71, .29, .29, .06)], TIMBER, whole=True)
    loft("Chimney cap", 1.12, .74, [(2.88, .27, .27, .06), (2.95, .35, .35, .07), (3.08, .35, .35, .07), (3.08, .23, .23, .05), (2.98, .21, .21, .05)], STONE, whole=True)
    loft("Soot", 1.12, .74, [(2.94, .24, .24, .05), (3.02, .24, .24, .05)], TIMBER, whole=True)

    heights = (1, 2, 3, 1, 2, 3)
    spots = (-1.62, -1.16, -.70, .70, 1.16, 1.62)
    for rank in range(1, 7):
        where = f"Rank{rank}"
        for i in range(rank):
            pile(spots[i], -1.70 + .02 * (i % 2), .24, .225, heights[i], .125, 7, .3 * i)


def mint_2():
    global where
    slab(SLATE)
    loft("Plinth", 0, .16, [(.24, 1.80, 1.54, .12), (.40, 1.80, 1.54, .12), (.44, 1.75, 1.49, .10)], SLATE)
    loft("Owner sill", 0, .16, [(.31, 1.825, 1.565, .12), (.385, 1.825, 1.565, .12)], TEAM)
    box("Step", 0, -1.60, .20, .42, .29, .14, STONE)
    box("Step", 0, -1.45, .32, .38, .25, .13, STONE)

    where = "Upper"
    loft("Hall", 0, .26, [(.42, 1.50, 1.22, .06), (2.25, 1.50, 1.22, .06)], STONE)
    loft("Hall foot", 0, .26, [(.42, 1.58, 1.30, .07), (.63, 1.56, 1.28, .07)], SLATE)
    box("Corner post", 1.40, 1.38, .60, .17, .17, 1.60, SLATE)
    for y in (-.02, .78):
        window(1.51, y, .98, .24, .74, SLATE, GOLD, "x")
    window(.62, 1.49, .98, .26, .74, SLATE, GOLD, 1)
    # Two pillars that rise through the roof, with gold caps.
    at = (1.42, -1.00, 0)
    lathe("Pillar foot", at, [(.44, .42), (.41, .66)], 8, STONE, turn=pi / 8)
    lathe("Pillar", at, [(.35, .60), (.31, 3.40)], 8, SLATE, turn=pi / 8)
    lathe("Pillar ring", at, [(.37, 2.95), (.37, 3.07)], 8, TIER, turn=pi / 8)
    lathe("Pillar cap", at, [(.42, 3.30), (.52, 3.46), (.27, 3.78), (.03, 4.06)], 8, GOLD, turn=pi / 8)
    box("Jamb", .54, -1.02, .42, .09, .13, 1.40, GOLD)
    box("Lintel", 0, -1.04, 1.76, .72, .16, .17, GOLD, .025)
    box("Door leaf", .235, -1.00, .42, .215, .05, 1.36, DOOR)
    box("Door band", .25, -1.045, 1.40, .20, .02, .09, GOLD)
    coin("Door coin", (0, -1.09, 1.10), .27, .05, 0, RED, 10, back=False)

    roof(.10, [(2.15, 1.90, 1.67, 2.66, 1.38, 1.18), (2.58, 1.53, 1.33, 3.05, .98, .80), (2.97, 1.12, .94, 3.42, .50, .36)],
         [GOLD, RED, GOLD], [TIER] * 3, .32)
    loft("Pedestal", 0, .10, [(3.34, .52, .36, .09), (3.44, .64, .44, .10), (3.57, .59, .39, .10)], RED)
    coin("Roof coin", (0, .12, 4.45), 1.06, .15, 14, RED)

    for rank in range(1, 5):
        where = f"Rank{rank}"
        for i, x in enumerate((-1.44, -.78, .78, 1.44)):
            pile(x, -1.65, .24, .27, 5 if i < rank else 1, .155, 7, .25 * i)


def brace(p, q, out, color):
    """A plank from p to q, lying on a face that looks toward out."""
    p, q, out = Vector(p), Vector(q), Vector(out)
    side = out.cross(q - p).normalized() * .055
    solid("Brace", [[tuple(v + side * a + out * b) for a, b in ((-1, -.02), (1, -.02), (1, .025), (-1, .025))] for v in (p, q)], color)


def crystal(x, y, z, lean, height, width):
    ring = lambda k, r, s: [(x + r * cos(2 * pi * i / 5 + .3) + lean * s, y + r * .75 * sin(2 * pi * i / 5 + .3), z + height * k) for i in range(5)]
    solid("Crystal", [ring(0, width * .6, 0), ring(.32, width, .22), ring(.66, width * .66, .64), ring(1, .015, 1)], CRYSTAL, whole=True)


def burrow():
    global where
    loft("Slab", 0, 0, [(0, 1.92, 1.92, .15), (.07, 1.95, 1.95, .16), (.23, 1.95, 1.95, .16), (.29, 1.90, 1.90, .13)], WALL)
    for y in (-1.05, .05, 1.10):
        box("Block", 1.93, y, .06, .055, .33 if y < 1 else .24, .15, WALL)
    box("Block", 1.32, -1.93, .06, .28, .05, .15, WALL)
    loft("Floor", 0, 0, [(.27, 1.85, 1.86, .13), (.40, 1.85, 1.86, .13), (.44, 1.79, 1.80, .11)], WOOD)
    # Dug earth spills from the mouth down over the edge of the foundation.
    loft("Earth spill", 0, -1.56, [(.02, .84, .43, .20), (.30, .74, .42, .20), (.50, .60, .34, .18)], EARTH)
    for x, y, a in ((.60, -1.83, .15), (.34, -1.88, .10)):
        loft("Clod", x, y, [(.22, a, a * .8, a * .4), (.36 + a * .3, a * .9, a * .7, a * .4), (.38 + a, a * .4, a * .3, a * .15)], EARTH)

    where = "Upper"
    loft("House", 0, .24, [(.42, 1.54, 1.38, .06), (1.90, 1.54, 1.38, .06)], WALL)
    for y in (-1.10, 1.58):
        box("Post", 1.50, y, .56, .14, .14, 1.30, WOOD)
        box("Post foot", 1.50, y, .42, .18, .18, .17, WOOD)
    box("Side beam", 1.56, .24, .42, .05, 1.28, .15, WOOD)
    box("Side beam", 1.56, .24, 1.64, .06, 1.28, .16, WOOD)
    box("Back beam", 0, 1.62, .42, 1.40, .05, .15, WOOD)
    box("Back beam", 0, 1.62, 1.64, 1.40, .06, .16, WOOD)
    for y in (-.42, .30, 1.02):
        window(1.555, y, .86, .24, .62, WOOD, COBALT, "x")
    window(.70, 1.635, .86, .27, .62, WOOD, COBALT, 1)
    window(1.08, -1.155, 1.28, .24, .38, WOOD, COBALT, -1)
    # The tunnel mouth looks a little upward, so the game camera sees into it.
    lean = 16
    mouth = (0, -1.71, 1.07)
    lathe("Mound", mouth, [(.92, -.66), (.92, -.36), (.80, -.02), (.60, .02), (.50, -.66)], 12, EARTH, lean, hollow=True, low=.42)
    lathe("Mouth rim", mouth, [(.66, -.06), (.66, .06), (.61, .11), (.50, .11), (.47, .05), (.49, -.06)], 12, WOOD, lean, hollow=True, low=.42)
    lathe("Tunnel", mouth, [(.52, -.50), (.52, -.03), (.47, -.03), (.33, -.46)], 12, EARTH, lean)
    # Crates on both sides of the mouth.
    x, y = 1.27, -1.49
    loft("Crate", x, y, [(.42, .49, .41, .04), (1.10, .49, .41, .04)], WOOD)
    box("Crate lid", x, y, 1.08, .55, .47, .09, WOOD, .025)
    for a in (-.44, .44):
        box("Crate post", x + a, y - .44, .42, .07, .05, .68, WOOD)
        box("Strap", x + a * .7, y, 1.15, .045, .475, .035, EARTH)
        box("Strap end", x + a * .7, y - .45, .98, .045, .05, .20, EARTH)
    box("Crate post", x + .50, y + .38, .42, .04, .07, .68, WOOD)
    box("Crate rail", x, y - .43, .42, .40, .03, .11, WOOD)
    box("Crate rail", x + .50, y, .42, .03, .40, .11, WOOD)
    brace((x - .38, y - .42, .56), (x + .38, y - .42, 1.04), (0, -1, 0), WOOD)
    brace((x + .51, y - .36, .56), (x + .51, y + .34, 1.04), (1, 0, 0), WOOD)

    roof(.16, [(1.80, 1.94, 1.72, 2.26, 1.24, 1.04), (2.18, 1.40, 1.19, 2.60, .74, .60), (2.52, .88, .74, 2.84, .50, .36)],
         [COBALT] * 3, [COBALT] * 3, .30)
    loft("Crest", 0, .16, [(2.76, .56, .34, .07), (2.85, .66, .38, .08), (2.95, .66, .38, .08), (2.99, .60, .33, .07)], WOOD)
    crystal(-.40, .16, 2.92, -.22, .60, .23)
    crystal(0, .14, 2.92, .02, .84, .29)
    crystal(.40, .18, 2.92, .25, .54, .21)


slug = sys.argv[sys.argv.index("--") + 1]
make, palette, floor, ranks = {
    "mint-1": (mint_1, [TEAL, STONE, PLASTER, ORANGE, TIMBER, GOLD], .46, 6),
    "mint-2": (mint_2, [TEAL, STONE, GOLD, RED, SLATE, DOOR], .42, 4),
    "burrow": (burrow, [TEAL, COBALT, WOOD, WALL, CRYSTAL, EARTH], .42, 0),
}[slug]
start()
make()
nodes = {"Upper": (None, (0, 0, floor)), **{f"Rank{i}": (None, (0, 0, 0)) for i in range(1, ranks + 1)}}
finish(slug, palette, max_triangles=6000, nodes=nodes)  # all Ranks together, the game shows one

count = lambda name: sum(len(p.vertices) - 2 for p in bpy.data.objects[name].data.polygons)
visible = count(slug) + count("Upper") + (count(f"Rank{ranks}") if ranks else 0)
print("ASSET foundation", count(slug), "visible", visible)
assert visible <= VISIBLE, f"{visible} triangles visible at once"

"""Armour (3 forms), Heart shoulder armour (2 forms) and Cloak of Immunity for the Fiend, in his rest pose.

Run with the slug after `--`: fiend-armour, fiend-heart or fiend-cloak.
Fitted to the torso and upper arm in tools/build_nightstalker.py. TORSO is its rings with room for the chest and the back.
"""

import sys

sys.path.insert(0, "tools")
from math import cos, pi, radians, sin

import bpy
from mathutils import Matrix, Vector
from asset_pipeline import finish, node, start, uneven

TAN, BROWN, GOLD = "#e8ba6c", "#7d4632", "#eeb04a"
BLACK, VIOLET, FIRE = "#2b2836", "#a65cff", "#ff8426"
STEEL, IRON, LIGHT = "#94a6b2", "#4b5f74", "#cdd8d4"
PLUM, LINING = "#64203c", "#96365a"
DROP = .00849
SPINE, SHOULDER = (0, 0, 1.37), (.395, -.13, 1.925)

# height, half width, half depth, shift to the back
TORSO = [(1.29, .18, .16, 0), (1.43, .19, .19, -.015), (1.57, .28, .23, -.045),
         (1.72, .40, .26, -.09), (1.88, .48, .28, -.13), (2.01, .42, .20, -.13), (2.08, .20, .14, -.15)]


def solid(name, owner, rings, colors):
    """Closed solid from rings of points. A ring of one point is a tip. colors: one, or one for each section."""
    colors = [colors] * (len(rings) - 1) if isinstance(colors, str) else colors
    points, index, faces = [], [], []
    for ring in rings:
        index.append(range(len(points), len(points) + len(ring)))
        points += ring
    for a, b, c in zip(index, index[1:], colors):
        n = max(len(a), len(b))
        for j in range(n):
            i = (j + 1) % n
            faces.append((list(dict.fromkeys([a[j % len(a)], a[i % len(a)], b[i % len(b)], b[j % len(b)]])), c))
    faces += [(list(r), c) for r, c in ((index[0], colors[0]), (index[-1], colors[-1])) if len(r) > 2]
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(points, [], [f for f, _ in faces])
    used = list(dict.fromkeys(colors))
    for c in used:
        mesh.materials.append(bpy.data.materials.get(c) or bpy.data.materials.new(c))
    for polygon, (_, c) in zip(mesh.polygons, faces):
        polygon.material_index = used.index(c)
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    return node(obj, owner)


def shard(name, owner, color, at, to, w, t=None, n=4, belly=0):
    """Spike from at to to. belly: share of the length where it is widest, with a point at both ends."""
    at, to = Vector(at), Vector(to)
    along = (to - at).normalized()
    side = along.cross((0, 1, 0) if abs(along.y) < 0.9 else (0, 0, 1)).normalized()
    up = along.cross(side)
    ring = [at.lerp(to, belly) + side * cos(j / n * 2 * pi) * w + up * sin(j / n * 2 * pi) * (t or w) for j in range(n)]
    return solid(name, owner, [[at], ring, [to]] if belly else [ring, [to]], color)


def between(table, z):
    for a, b in zip(table, table[1:]):
        if z <= b[0]:
            return Vector(a[1:]).lerp(Vector(b[1:]), (z - a[0]) / (b[0] - a[0]))


# ---- Armour. Columns c lie every 30 degrees like the torso's: 0 is 15 degrees from the front, -0.5 the front middle, 5.5 the back middle.
ROWS = [1.33, 1.55, 1.76, 2.0, 2.2, 2.32]
LEVEL = [1.43, 1.57, 1.72, 1.88, 2.01, 2.08]  # where each row lies on the body
CHEST = {1.55: .12, 1.76: .22, 2.0: .26}  # room for the raised chest facets


def corner(c, z):
    level = LEVEL[ROWS.index(z)]
    w, t, back = between(TORSO, level)
    a = radians(15 + 30 * c)
    p = Vector((sin(a) * (w + .045), back - cos(a) * (t + .045), level))
    room = {0: (0, -0.1), 1: (0.15, -0.14), 10: (-0.15, -0.14), 11: (0, -0.1)}.get(c % 12, (0, 0))
    return p + Vector((*room, 0)) * CHEST.get(z, 0)


def skin(c, z, out=0):
    """Point on the armour's surface, pushed out."""
    low = max(r for r in ROWS if r <= z)
    high = min(r for r in ROWS if r >= z)
    k = int(c // 1)
    p = [corner(k, r).lerp(corner(k + 1, r), c - k) for r in (low, high)]
    p = p[0].lerp(p[1], (z - low) / (high - low) if high > low else 0)
    return p + Vector((p.x, p.y + 0.1, 0)).normalized() * out


def cover(name, owner, color, rows, out, sink=0.03):
    """Plate lying on the armour. rows: (height, columns), as many columns in each."""
    return solid(name, owner, [[skin(c, z, out) for c in cs] + [skin(c, z, -sink) for c in reversed(cs)] for z, cs in rows], color)


def shell(owner, profile, colors):
    return solid("Shell", owner, [[skin(c, z, out) for c in range(12)] for z, out in profile], colors)


def vest(owner):
    shell(owner, [(1.33, -0.1), (1.33, 0.035), (1.42, 0.035), (1.42, 0), (1.55, 0), (1.76, 0), (2.0, 0), (2.2, 0), (2.2, 0.03), (2.31, 0.035), (2.32, -0.1)],
          [GOLD] * 3 + [TAN] * 4 + [BROWN] * 3)
    cover("Placket", owner, BROWN, [(z, (-0.72, -0.28)) for z in (1.37, 1.55, 1.76, 2.0)], 0.04)
    for z in (1.475, 1.62, 1.77):
        cover("Toggle", owner, GOLD, [(z - 0.03, (-0.85, -0.15)), (z + 0.03, (-0.85, -0.15))], 0.075)
    # Braces from the hem over the shoulders, with a buckle in the back.
    cover("Brace", owner, BROWN, [(z, (0.3, 0.72)) for z in (1.4, 1.55, 1.76, 2.0, 2.22)], 0.035)
    cover("Brace", owner, BROWN, [(z, (4.28, 4.7)) for z in (1.4, 1.55, 1.76, 2.0, 2.22)], 0.035)
    cover("Buckle", owner, GOLD, [(z, (4.16, 4.82)) for z in (1.77, 1.9)], 0.06)
    cover("Back strap", owner, BROWN, [(z, (4.6, 5, 6, 6.4)) for z in (1.77, 1.88)], 0.03)


def plate(owner, trim, spike, embers=False):
    shell(owner, [(1.33, -0.1), (1.33, 0.035), (1.41, 0.035), (1.41, 0.0), (1.6, 0.0), (1.57, 0.035), (1.76, 0.02), (2.0, 0.01), (2.2, 0), (2.2, 0.035), (2.31, 0.045), (2.32, -0.1)],
          [trim] * 3 + [BLACK] * 5 + [trim] * 3)
    cover("Breastplate rim", owner, trim, [(2.0, (-1.85, -1, 0, 0.85)), (1.76, (-1.7, -1, 0, 0.7)), (1.55, (-1.35, -1, 0, 0.35)), (1.37, (-0.85, -0.8, -0.2, -0.15))], 0.055)
    cover("Breastplate", owner, BLACK, [(1.99, (-1.6, -1, 0, 0.6)), (1.76, (-1.42, -1, 0, 0.42)), (1.55, (-1.12, -1, 0, 0.12)), (1.41, (-0.74, -0.7, -0.3, -0.26))], 0.08)
    p = skin(-0.5, 1.56, 0.06)
    shard("Gem", owner, trim, p + Vector((0, 0.02, -0.14)), p + Vector((0, -0.03, 0.17)), 0.1, 0.09, 6, 0.5)
    # Back: a spine plate, and spikes on the collar, above the edge of the cloak.
    cover("Back plate", owner, trim, [(2.19, (4.75, 5, 6, 6.25)), (2.0, (4.75, 5, 6, 6.25)), (1.76, (5.1, 5.2, 5.8, 5.9)), (1.5, (5.42, 5.45, 5.55, 5.58))], 0.04)
    for c, size in ((5.5, 1.15), (4.35, 1)):
        a = skin(c, 2.27, -0.03)
        out = Vector((a.x * 0.35, 0.16, 0.36)) * size * spike * 0.8
        shard("Spike", owner, trim, a, a + out, 0.075, 0.07, 5)
    if embers:
        for z, c in ((1.72, 3.2), (1.86, 3.15)):
            cover("Ember", owner, trim, [(z, (c, c + 0.75)), (z + 0.045, (c + 0.12, c + 0.9))], 0.045)


# ---- Heart: rings of the plates, from the arm up. Centre x, height, half width, half depth, tilt outward.
# Modeled around (1.1, 0, 2.03), then FIT puts it on his shoulder.
FIT = Matrix.Translation((.52, -.115, 1.91)) @ Matrix.Diagonal((.46, .40, .50, 1)) @ Matrix.Translation((-1.1, 0, -2.03))


def shoulder(owner, metal, low, trim, spike):
    def ring(x, z, w, t, tilt):
        turn = Matrix.Rotation(radians(tilt), 3, "Y")
        ring = [turn @ Vector((sin(a) * w, -cos(a) * t, 0)) + Vector((x, 0, z)) for a in ((j + 0.5) * pi / 4 for j in range(8))]
        # Flat toward the neck, so that the head can turn.
        return [Vector((max(p.x, 0.74 if z > 1.9 else 0), p.y, p.z)) for p in ring]

    RIM, DOME = (1.1, 2.03, 0.47, 0.5, 9), [(1.105, 2.2, 0.435, 0.455, 9), (1.12, 2.39, 0.24, 0.25, 9)]
    solid("Plates", owner, [ring(*r) for r in [
        (1.08, 1.57, 0.3, 0.3, -6), (1.085, 1.53, 0.42, 0.43, -6), (1.08, 1.61, 0.43, 0.44, -6),
        (1.065, 1.61, 0.41, 0.42, -6), (1.035, 1.78, 0.445, 0.425, -3), (1.055, 1.75, 0.48, 0.465, -2), (1.03, 1.93, 0.485, 0.45, 5),
        (1.095, 1.93, 0.52, 0.55, 9), (1.1, 2.03, 0.51, 0.54, 9), RIM, *DOME]],
        [trim] * 3 + [low] * 1 + [metal] * 2 + [trim] * 3 + [metal] * 2)
    # The ridge lies on the flat front and back sides of the dome.
    turn = Matrix.Rotation(radians(9), 3, "Y")
    path = [(RIM, -1), (DOME[0], -1), (DOME[1], -1), (DOME[1], 1), (DOME[0], 1), (RIM, 1)]
    normal = [(-0.95, 0.3), (-0.75, 0.65), (-0.25, 1), (0.25, 1), (0.75, 0.65), (0.95, 0.3)]
    rows = []
    for ((x, z, w, t, _), s), (ny, nz) in zip(path, normal):
        at = Vector((x, s * t * cos(pi / 8), z + (0.045 if t < 0.3 else 0)))
        rows.append([at + turn @ Vector((dx, ny * o, nz * o)) for dx, o in ((-0.06, -0.04), (0.06, -0.04), (0.06, 0.04), (-0.06, 0.04))])
    solid("Ridge", owner, rows, trim)
    for s in (-1, 1):
        a = Vector((1.39, s * 0.31, 2.08))
        shard("Rivet", owner, trim, a, a + Vector((0.09, s * 0.1, 0.04)), 0.07, n=5)
    # Neck guard, behind the ear so that the head can turn.
    arc = [(0.0, 2.33, 0.83), (0.1, 2.52, 0.81), (0.28, 2.54, 0.8), (0.41, 2.29, 0.83)]
    solid("Neck guard", owner, [[Vector(p) for p in ((x, y, z), (x + 0.07, y, z), (0.98, y * 0.9, 2.12), (0.86, y * 0.9, 2.12))] for y, z, x in arc], metal)
    solid("Neck guard rim", owner, [[Vector((x + dx, y * k, z + dz)) for dx, k, dz in ((-0.03, 0.9, -0.05), (0.1, 0.9, -0.05), (0.1, 1.1, 0.03), (-0.03, 1.1, 0.03))] for y, z, x in arc], trim)
    for y, size in ((-0.17, 0.95), (0, 1.25), (0.17, 0.95)):
        a = Vector((1.44, y, 2.08))
        shard("Spike", owner, spike, a, a + Vector((0.32, y * 1.3, 0.24)) * size, 0.095, 0.085)


# ---- Cloak
def back(x, z):
    """Depth of the bare back at x."""
    w, t, shift = between(TORSO, z)
    points = [(sin(a) * w, shift + cos(a) * t) for a in (radians(15 + 30 * k) for k in range(-1, 3))]
    for (x0, y0), (x1, y1) in zip(points, points[1:]):
        if abs(x) <= x1:
            return y0 + (y1 - y0) * (abs(x) - x0) / (x1 - x0)
    return points[-1][1]


def cloak(owner):
    # height, half width, depth of the folds
    n = 12
    hem = [0.1, -0.06, 0.12, 0.0, 0.2, 0.02, -0.08, 0.13, 0.03, 0.26, 0.02, -0.05, 0.12]
    rows = [(2.01, .29, 0), (1.88, .38, .01), (1.72, .42, .025), (1.40, .48, .05), (.98, .55, .07), (.68, .59, .085), (.51, .62, .09)]
    deep = [1, 0.6, 1.3, 1, 0.5, 1.2, 1.4, 0.7, 1, 1.4, 0.6, 1.2, 1]
    hang = {1.72: .38, 1.40: .49, .98: .66, .68: .76, .51: .79}
    inner, outer = [], []
    for k, (z, wide, fold) in enumerate(rows):
        a, b = [], []
        for j in range(n + 1):
            u = j / n * 2 - 1
            x = u * wide
            y = back(x, z) if z not in hang else hang[z] - 0.2 * u * u * (z / 1.7)
            y += (0.1 if k == 1 else 0) + fold * deep[j] * (-1) ** j
            h = z + (hem[j] if k >= len(rows) - 2 else 0)
            a.append(Vector((x, y - (0.02 if k == 0 else 0), h)))
            b.append(Vector((x, y + (0.1 if k == 0 else 0.05), h)))
        inner.append(a)
        outer.append(b)
    grid = lambda side, k, j: k * 2 * (n + 1) + side * (n + 1) + j
    points = [p for a, b in zip(inner, outer) for p in a + b]
    faces, colors = [], []
    m = len(rows) - 1
    for k in range(m):
        for j in range(n):
            faces += [[grid(1, k, j), grid(1, k, j + 1), grid(1, k + 1, j + 1), grid(1, k + 1, j)],
                      [grid(0, k, j), grid(0, k + 1, j), grid(0, k + 1, j + 1), grid(0, k, j + 1)]]
            colors += [int(k == m - 1), 1]  # the last row is the border
        faces += [[grid(0, k, 0), grid(1, k, 0), grid(1, k + 1, 0), grid(0, k + 1, 0)], [grid(0, k, n), grid(0, k + 1, n), grid(1, k + 1, n), grid(1, k, n)]]
        colors += [1, 1]
    for j in range(n):
        faces += [[grid(0, 0, j), grid(0, 0, j + 1), grid(1, 0, j + 1), grid(1, 0, j)], [grid(0, m, j), grid(1, m, j), grid(1, m, j + 1), grid(0, m, j + 1)]]
        colors += [0, 1]
    mesh = bpy.data.meshes.new("Cloth")
    mesh.from_pydata(points, [], faces)
    for c in (PLUM, LINING):
        mesh.materials.append(bpy.data.materials.get(c) or bpy.data.materials.new(c))
    mesh.polygons.foreach_set("material_index", colors)
    cloth = bpy.data.objects.new("Cloth", mesh)
    bpy.context.collection.objects.link(cloth)
    uneven(node(cloth, owner))
    # Patch, across two folds.
    def on(j, s):
        a, b = (outer[k][int(j)].lerp(outer[k][min(int(j) + 1, n)], j % 1) for k in (3, 4))
        return a.lerp(b, s)

    lift = Vector((0, 0.02, 0))
    uneven(solid("Patch", owner, [[on(j, s) + lift for j in js] + [on(j, s) - lift for j in reversed(js)] for s, js in ((0.35, (2.5, 3, 4, 4.6)), (0.95, (2.6, 3, 4, 4.4)))], LINING))
    # Rolled collar from clasp to clasp.
    roll = []
    for x in (-.30, -.20, -.10, .10, .20, .30):
        at = Vector((x, back(x, 2.01) + .05, 2.01))
        out = Vector((x * 0.7, 0.5, 0)).normalized()
        roll.append([at + out * cos(a) * 0.085 + Vector((0, 0, sin(a) * 0.065)) for a in (j * pi / 3 for j in range(6))])
    solid("Collar", owner, roll, LINING)
    p = Vector((.30, back(.30, 2.01) + .03, 2.01))
    shard("Clasp", owner, GOLD, p - Vector((.04, .04, .02)), p + Vector((.07, .08, .08)), .09, n=6, belly=.55)


def export(slug, palette, limit, origins):
    drop = Matrix.Translation((0, 0, -DROP))
    for part in bpy.data.objects:
        part.data.transform(drop)
    finish(slug, palette, max_triangles=limit, ground=False,
           nodes={name: (None, drop @ Vector(at)) for name, at in origins.items()})


SLUG = sys.argv[sys.argv.index("--") + 1]
start()
if SLUG == "fiend-armour":
    vest("Armour1")
    plate("Armour2", VIOLET, 0.85)
    plate("Armour3", FIRE, 1.05, True)
    export(SLUG, [TAN, BROWN, GOLD, BLACK, VIOLET, FIRE], 2000, {f"Armour{i}": SPINE for i in (1, 2, 3)})
elif SLUG == "fiend-heart":
    shoulder("Heart1.L", STEEL, IRON, GOLD, LIGHT)
    shoulder("Heart2.L", BLACK, BLACK, VIOLET, VIOLET)
    for part in bpy.data.objects:
        part.data.transform(FIT)
    export(SLUG, [STEEL, IRON, GOLD, LIGHT, BLACK, VIOLET], 1300, {f"Heart{i}.L": SHOULDER for i in (1, 2)})
elif SLUG == "fiend-cloak":
    cloak("Cloak1")
    export(SLUG, [PLUM, LINING, GOLD], 600, {"Cloak1": SPINE})
else:
    raise SystemExit(f"Error: unknown slug {SLUG}")

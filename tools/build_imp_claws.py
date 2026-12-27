"""War Claws (3 forms) and Bracers (2 forms), worn by the Demon Imp.

Laid over the hand and forearm in tools/build_imp_demon.py, in his rest pose. Same axes as there:
x right, y up, z to the viewer. P() turns them into Blender's. Keep the points below equal to that file's.
"""

import sys

sys.path.insert(0, "tools")
from math import cos, pi, sin

import bpy
from mathutils import Vector
from asset_pipeline import finish, node, start

LIGHT, IRON, NIGHT = "#a9b8c0", "#66768a", "#3b3560"
VIOLET, BLACK, FIRE = "#a65cff", "#221d2c", "#ff7a26"


def P(x, y, z):
    return Vector((x, -z, y))


def skin(name, owner, rings, colors):
    """Closed solid from rings of points. A ring of one point is a tip. colors: one color, or a function of (section, side)."""
    pick = colors if callable(colors) else lambda k, j: colors
    points, index = [], []
    for ring in rings:
        index.append(range(len(points), len(points) + len(ring)))
        points += [P(*p) for p in ring]
    faces = []
    for k, (a, b) in enumerate(zip(index, index[1:])):
        n = max(len(a), len(b))
        for j in range(n):
            i = (j + 1) % n
            face = [a[j % len(a)], a[i % len(a)], b[i % len(b)], b[j % len(b)]]
            faces.append((list(dict.fromkeys(face)), pick(k, j)))
    for ring, k in ((index[0], 0), (index[-1], len(rings) - 2)):
        if len(ring) > 2:
            faces.append((list(ring), pick(k, 0)))
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(points, [], [f for f, _ in faces])
    used = list(dict.fromkeys(c for _, c in faces))
    for c in used:
        mesh.materials.append(bpy.data.materials.get(c) or bpy.data.materials.new(c))
    for polygon, (_, c) in zip(mesh.polygons, faces):
        polygon.material_index = used.index(c)
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    return node(obj, owner)


def frames(points):
    """(center, side, up) at each point, turned like tube() in the Demon's builder."""
    at = [Vector(p[:3]) for p in points]
    whole = at[-1] - at[0]
    side = (Vector((0, 0, 1)) if abs(whole.y) > abs(whole.z) else Vector((0, 1, 0))).cross(whole)
    out = []
    for k in range(len(at)):
        along = (at[min(k + 1, len(at) - 1)] - at[max(k - 1, 0)]).normalized()
        side = (side - along * side.dot(along)).normalized()
        out.append((at[k], side, along.cross(side)))
    return out


def over(points, n, spots):
    """Rings that lie `gap` outside one of the Demon's tubes. Spots: (place along his rings, gap)."""
    shape = [(c, [s * cos((j + 0.5) / n * 2 * pi) * p[3] + u * sin((j + 0.5) / n * 2 * pi) * p[3] for j in range(n)])
             for p, (c, s, u) in zip(points, frames(points))]
    rings = []
    for t, gap in spots:
        k = min(int(t), len(shape) - 2)
        (c0, a), (c1, b) = shape[k], shape[k + 1]
        center = c0.lerp(c1, t - k)
        spokes = [p.lerp(q, t - k) for p, q in zip(a, b)]
        rings.append([center + s + s.normalized() * gap for s in spokes])
    return rings


# ---- The Demon's hand: (ox, oz, lean, size, drop) for three fingers and the thumb.
HX, HY, HZ = 0.815, 0.69, 0.53
FINGERS = [(-0.18, 0.12, -0.16, 1, 0), (0, 0.15, 0.03, 1.05, 0), (0.18, 0.12, 0.22, 1, 0), (-0.2, -0.06, -0.3, 0.85, 0.05)]
CLAW = [(0.23, 0.01, 0.09), (0.33, -0.035, 0.112), (0.5, -0.115, 0.092), (0.62, -0.27, 0.058), (0.635, -0.47, 0)]

# Longer blades, as side profiles that hold his whole claw: (palm edge f, h), (back f, h), half width, height of the edge.
# The last point is the tip. It has to stay above the ground, so the hooks grow forward.
BLADE2 = [((0.22, -0.1), (0.24, 0.115), 0.112, 0.0), ((0.275, -0.165), (0.39, 0.09), 0.137, 0.04), ((0.44, -0.22), (0.59, -0.02), 0.112, 0.06),
          ((0.545, -0.305), (0.715, -0.24), 0.076, 0.06), ((0.6, -0.475), (0.745, -0.44), 0.046, 0.04), (0.79, -0.635)]
BLADE3 = [((0.22, -0.1), (0.24, 0.12), 0.115, 0.0), ((0.275, -0.17), (0.4, 0.105), 0.14, 0.06), ((0.445, -0.23), (0.65, 0.0), 0.122, 0.095),
          ((0.545, -0.315), (0.77, -0.215), 0.09, 0.075), ((0.6, -0.48), (0.775, -0.45), 0.056, 0.04), (0.9, -0.64)]


def claws(owner, plate, crest, blade=None, colors=None):
    for ox, oz, lean, size, drop in FINGERS:
        at = lambda f, h, *r: (HX + ox + lean * f, HY + h - drop, HZ + oz + f, *(q * size for q in r))
        # Plate: an arch over the knuckle, its feet sunk into the finger. crest lifts its ridge.
        rings = []
        for (c, s, u), r, lift in zip(frames([at(0.03, 0.03), at(0.15, 0.06), at(0.31, -0.03)]), (0.125, 0.165, 0.138), (crest * 0.4, crest, 0)):
            rings.append([c + (s * a * r + u * (b * r + (lift if a == 0 else 0))) * size
                          for a, b in ((0.87, -0.35), (0.87, 0.5), (0, 1), (-0.87, 0.5), (-0.87, -0.35))])
        skin("Knuckle plate", owner, rings, plate)
        if not blade:
            # Two lames: the upper one stands out over the lower one, which hugs his claw.
            rings = over([at(*p) for p in CLAW], 5, ((0.1, 0.018), (1, 0.022), (1.94, 0.036), (2, 0.017), (2.8, 0.014)))
            skin("Sheath", owner, rings, lambda k, j: IRON if k < 3 else LIGHT)
            continue
        rings, side = [], Vector((1, 0, -lean)).normalized() * size
        for inner, back, w, edge in blade[:-1]:
            a, b = Vector(at(*inner)), Vector(at(*back))
            ridge = b + (b - a).normalized() * edge
            rings.append([a.lerp(b, 0.48) + side * w, b + side * w * 0.52, ridge, b - side * w * 0.52, a.lerp(b, 0.48) - side * w, a - side * w * 0.5, a + side * w * 0.5])
        f, h = blade[-1]
        rings.append([at(f, h + 0.7 * drop)])
        skin("Blade", owner, rings, colors)


start()
claws("Claw1.L", IRON, 0)
claws("Claw2.L", NIGHT, 0.03, BLADE2, lambda k, j: VIOLET if k == 4 or j in (1, 2) else NIGHT)
claws("Claw3.L", BLACK, 0.085, BLADE3, lambda k, j: FIRE if k >= 3 or j in (1, 2) else BLACK)

FOREARM = [(0.89, 1.27, -0.06, 0.1), (0.895, 1.19, 0.0, 0.17), (0.885, 1.04, 0.12, 0.205), (0.855, 0.89, 0.27, 0.15), (0.827, 0.76, 0.43, 0.115)]


def bracer(owner, metal, trim, fins):
    rings = over(FOREARM, 8, ((1.72, 0.058), (1.92, 0.06), (1.96, 0.028), (3.03, 0.028), (3.08, 0.052), (3.32, 0.05)))
    skin("Cuff", owner, rings, lambda k, j: trim if k in (0, 1, 3, 4) else metal)
    for (x, y, z), size, out in fins:
        points = [(x, y, z), (x + 0.16 * size * out, y + 0.1 * size, z - 0.12 * size), (x + 0.26 * size * out, y + 0.34 * size, z - 0.42 * size)]
        rings = [[c + s * a + u * b for a, b in ((w, 0), (0, d), (-w, 0), (0, -d))] for (c, s, u), w, d in zip(frames(points), (0.07, 0.05), (0.11, 0.1))]
        skin("Fin", owner, [*rings, [points[-1]]], lambda k, j: trim if k else metal)


bracer("Bracer1.L", IRON, LIGHT, [((1.03, 1.0, 0.16), 0.8, 1)])
bracer("Bracer2.L", NIGHT, VIOLET, [((1.02, 1.05, 0.14), 1.3, 1), ((0.99, 0.88, 0.25), 0.95, 1.45)])

GRIP, ELBOW = P(0.825, 0.77, 0.42), P(0.89, 1.2, 0)
finish("imp-claws", [LIGHT, IRON, NIGHT, VIOLET, BLACK, FIRE], max_triangles=2600, ground=False,
       nodes={**{f"Claw{i}.L": (None, GRIP) for i in (1, 2, 3)}, **{f"Bracer{i}.L": (None, ELBOW) for i in (1, 2)}})

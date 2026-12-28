"""Crown Quills (3 forms) and Bracers (2 forms) for the front legs of a Hound, in its rest pose.

Run with the body after `--`: hellhound, mastiff or two-heads. It writes art/<body>-claws/.
Keep each body's points equal to those in tools/build_<body>.py.
Same axes as there: x right, y up, z to the nose. P() turns them into Blender's.
"""

import sys

sys.path.insert(0, "tools")
from math import cos, pi, sin
from types import SimpleNamespace as Body

import bpy
from mathutils import Vector
from asset_pipeline import finish, node, start

from quills import BONE, IRON, NIGHT, VIOLET, BLACK, FIRE, crown


# scale, back: the body's own P(). paw: x, z and scale.
# leg: the lower foreleg. cuff: where the bracer starts and ends along it. fin: size of the fins.
BODIES = {
    "hellhound": Body(
        scale=1, back=0, elbow=(0.57, 0.66, 0.26), wrist=(0.66, 0.27, 0.4),
        paw=(0.66, 0.45, 0.88),
        leg=[(0.57, 0.74, 0.23, 0.1), (0.575, 0.64, 0.25, 0.16), (0.62, 0.45, 0.33, 0.135), (0.66, 0.2, 0.42, 0.125)],
        cuff=(1.1, 2.4), fin=0.75),
    "mastiff": Body(
        scale=0.83, back=0.2, elbow=(0.8, 0.76, 0.42), wrist=(0.84, 0.26, 0.64),
        paw=(0.83, 0.7, 1.42),
        leg=[(0.8, 0.9, 0.41, 0.2), (0.81, 0.7, 0.44, 0.27), (0.84, 0.44, 0.56, 0.225), (0.84, 0.18, 0.64, 0.225)],
        cuff=(0.75, 1.68), fin=1.35),
    "two-heads": Body(
        scale=0.86, back=0.27, elbow=(0.76, 0.76, 0.32), wrist=(0.79, 0.27, 0.6),
        paw=(0.8, 0.68, 1.16),
        leg=[(0.755, 0.86, 0.29, 0.17), (0.76, 0.72, 0.34, 0.215), (0.785, 0.4, 0.53, 0.17), (0.79, 0.22, 0.61, 0.18)],
        cuff=(1.05, 1.98), fin=1.15),
}
NAME = sys.argv[sys.argv.index("--") + 1]
BODY = BODIES[NAME]


def P(x, y, z):
    return Vector((x, BODY.back - z, y)) * BODY.scale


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
    """(center, side, up) at each point, turned like tube() in the bodies' builders."""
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
    """Rings that lie `gap` outside one of the body's tubes. Spots: (place along its rings, gap)."""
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


X, Z, K = BODY.paw
def paw(x, y, t):
    # Across the front of the paw, above the toes. Keep the palm band clear of the sole.
    return (X+1.5*K*x, (.218+1.17*y-.055*t)*K, Z+(.182+t)*K)


def bracer(owner, metal, trim, fins):
    """Fins: (place along the leg, size, how far out)."""
    (a, b), k = BODY.cuff, BODY.fin
    rings = over(BODY.leg, 8, [(t, gap * k) for t, gap in ((a, 0.07), (a + 0.16, 0.072), (a + 0.2, 0.034), (b - 0.2, 0.028), (b - 0.16, 0.05), (b, 0.048))])
    skin("Cuff", owner, rings, lambda k, j: trim if k in (0, 1, 3, 4) else metal)
    for t, size, out in fins:
        i = int(a + t * (b - a))
        x, y, z, r = Vector(BODY.leg[i]).lerp(Vector(BODY.leg[i + 1]), a + t * (b - a) - i)
        x, z, size = x + r * 0.75, z - r * 0.15, size * k
        points = [(x, y, z), (x + 0.16 * size * out, y + 0.1 * size, z - 0.12 * size), (x + 0.26 * size * out, y + 0.34 * size, z - 0.42 * size)]
        rings = [[c + (s * p + u * q) * k for p, q in ((w, 0), (0, d), (-w, 0), (0, -d))] for (c, s, u), w, d in zip(frames(points), (0.07, 0.05), (0.1, 0.09))]
        skin("Fin", owner, [*rings, [points[-1]]], lambda k, j: trim if k else metal)


start()
for form in (1, 2, 3):
    crown(skin, paw, form, (.9,1.06,1.22)[form-1])
bracer("Bracer1.L", IRON, BONE, [(0.5, 0.8, 1)])
bracer("Bracer2.L", NIGHT, VIOLET, [(0.4, 1.2, 1), (0.7, 0.9, 1.45)])

finish(f"{NAME}-claws", [BONE, IRON, NIGHT, VIOLET, BLACK, FIRE], max_triangles=2600, ground=False,
       nodes={**{f"Claw{i}.L": (None, P(*BODY.wrist)) for i in (1, 2, 3)}, **{f"Bracer{i}.L": (None, P(*BODY.elbow)) for i in (1, 2)}})

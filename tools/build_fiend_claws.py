"""War Claws (3 forms) and Bracers (2 forms), fitted to Nightstalker's rest pose.

Coordinates follow the finger, claw and forearm paths in build_nightstalker.py.
"""

import sys

sys.path.insert(0, "tools")
from math import cos, pi, sin

import bpy
from mathutils import Vector
from asset_pipeline import finish, node, start

LIGHT, IRON, NIGHT = "#a9b8c0", "#66768a", "#3b3560"
VIOLET, BLACK, FIRE = "#a65cff", "#221d2c", "#ff7a26"
# The body pipeline puts the lowest toe vertex at ground level.
DROP = .00849


def skin(name, owner, rings, colors):
    """Closed solid from rings of points. A ring of one point is a tip."""
    pick = colors if callable(colors) else lambda k, j: colors
    points, index = [], []
    for ring in rings:
        index.append(range(len(points), len(points) + len(ring)))
        points += [Vector(p) - Vector((0, 0, DROP)) for p in ring]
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


def rings_along(points, n, gap=0):
    """Transport the same section axes as the Demon's tube() builder."""
    at = [Vector(p[:3]) for p in points]
    axis = Vector((1, 0, 0))
    if abs(axis.dot((at[1] - at[0]).normalized())) > .9:
        axis = Vector((0, 0, 1))
    rings = []
    for k, p in enumerate(points):
        along = (at[min(k + 1, len(at) - 1)] - at[max(0, k - 1)]).normalized()
        axis = (axis - along * axis.dot(along)).normalized()
        across = along.cross(axis)
        w, d = p[3], p[-1]
        rings.append([at[k] + axis * (w + gap) * cos(2 * pi * j / n) + across * (d + gap) * sin(2 * pi * j / n)
                      for j in range(n)] if w else [at[k]])
    return rings


def fingers():
    for x, y, scale, flare in ((.83, -.318, .94, -.20), (.954, -.335, 1.05, .06), (1.075, -.30, .92, .48)):
        z = .72
        yield ([(x, y, z, .065), (x + flare * .07, y - .045, z - .105, .075),
                (x + flare * .12, y - .08, z - .18, .062)],
               [(x + flare * .11, y - .07, z - .145, .063, .056),
                (x + flare * .17, y - .125, z - .215, .080, .057),
                (x + flare * .27, y - .168, z - .215 - .14 * scale, .064, .045),
                (x + flare * .34, y - .125, z - .215 - .28 * scale, .038, .027),
                (x + flare * .37, y + .02, z - .215 - .43 * scale, 0)])
    yield ([(.815, -.18, .81, .082), (.745, -.25, .72, .069), (.71, -.28, .65, .06)],
           [(.72, -.27, .675, .067), (.677, -.30, .60, .072), (.64, -.35, .50, .058),
            (.665, -.33, .38, .036), (.76, -.27, .30, 0)])


def claws(owner, metal, trim, form):
    for finger, claw in fingers():
        # Distinct, flared knuckle guard and a close metal sheath over each sickle.
        skin("Knuckle plate", owner, rings_along(finger, 6, .015 + .004 * form),
             lambda k, j: trim if k == 0 and j in (0, 1, 5) else metal)
        if form == 1:
            skin("Sheath", owner, rings_along(claw, 6, .012)[:4],
                 lambda k, j: LIGHT if k == 2 or j == 4 else IRON)
            continue
        # The top forms envelop the full natural claw. Continue the curved
        # hook toward the palm without extending it into the ground.
        x, y, z, _ = claw[-1]
        gap = .018 if form == 2 else .025
        extended = [(p[0], p[1], p[2], p[3] + gap, p[-1] + gap) for p in claw[:-1]]
        extended += [(x, y, z + .012, .023, .017),
                     (x, y + (.10 if form == 2 else .21), z + .035, 0)]
        skin("Blade", owner, rings_along(extended, 6),
             lambda k, j: trim if k >= 3 or j == 2 else metal)


FOREARM = [(.69, -.035, 1.47, .09), (.735, -.045, 1.38, .155, .12),
           (.77, -.07, 1.23, .135, .12), (.85, -.135, 1.06, .095), (.89, -.19, .88, .082, .075)]


def bracer(owner, metal, trim, fins):
    # A cuff around the upper-middle forearm, leaving wrist and elbow free.
    outer = rings_along(FOREARM, 8, .03)
    rim = rings_along(FOREARM, 8, .055)
    skin("Cuff", owner, [rim[1], outer[1], outer[2], outer[3], rim[3]],
         lambda k, j: trim if k in (0, 3) else metal)
    for (x, y, z), size in fins:
        points = [(x, y, z, .055, .075),
                  (x + .09 * size, y + .05 * size, z + .14 * size, .045, .07),
                  (x + .15 * size, y + .15 * size, z + .30 * size, 0)]
        skin("Fin", owner, rings_along(points, 4), lambda k, j: trim if k else metal)


start()
claws("Claw1.L", IRON, LIGHT, 1)
claws("Claw2.L", NIGHT, VIOLET, 2)
claws("Claw3.L", BLACK, FIRE, 3)
bracer("Bracer1.L", IRON, LIGHT, [((.9, -.06, 1.25), .75)])
bracer("Bracer2.L", NIGHT, VIOLET, [((.90, -.055, 1.27), 1.1), ((.94, -.10, 1.13), .72)])

GRIP, ELBOW = (.89, -.19, .875 - DROP), (.705, -.035, 1.435 - DROP)
finish("fiend-claws", [LIGHT, IRON, NIGHT, VIOLET, BLACK, FIRE], max_triangles=2600, ground=False,
       nodes={**{f"Claw{i}.L": (None, GRIP) for i in (1, 2, 3)}, **{f"Bracer{i}.L": (None, ELBOW) for i in (1, 2)}})

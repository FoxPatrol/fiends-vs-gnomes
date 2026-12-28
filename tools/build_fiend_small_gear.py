"""The Fiend's boots, salve helms Ring of Sight and Effigy, one asset for each run (art/refresh/items.png).

blender -b ... --python tools/build_fiend_small_gear.py -- fiend-boots | fiend-salve | fiend-ring | fiend-effigy

Fitted to the rest pose of tools/build_nightstalker.py. Axes: x right, d forward, z up.
"""

import sys

sys.path.insert(0, "tools")
from math import cos, pi, sin

import bpy
from mathutils import Matrix, Vector
from asset_pipeline import finish, node, start, uneven

BROWN, STEEL, IRON, BRASS = "#8a4f38", "#a3b5b2", "#4b5c72", "#efb24c"
COAL, VIOLET, ORANGE = "#26232e", "#a765dd", "#ff902b"
GREEN, GOLD, BONE = "#5cf288", "#ffd35c", "#fff3d2"


def solid(form, rings, colors, caps=True):
    """Closed solid from rings of (x, d, z). A ring of one point is a tip. colors: one, or one for each section."""
    if isinstance(colors, str):
        colors = [colors]
    points, index, faces = [], [], []
    for ring in rings:
        index.append(range(len(points), len(points) + len(ring)))
        points += [(x, -d, z) for x, d, z in ring]
    for k, (a, b) in enumerate(zip(index, index[1:])):
        for j in range(max(len(a), len(b))):
            i = j + 1
            corners = [a[j % len(a)], a[i % len(a)], b[i % len(b)], b[j % len(b)]]
            faces.append((list(dict.fromkeys(corners)), k))
    faces += [(list(r), k) for r, k in ((index[0], 0), (index[-1], len(rings) - 2)) if caps and len(r) > 2]
    mesh = bpy.data.meshes.new(form)
    mesh.from_pydata(points, [], [f for f, _ in faces])
    used = list(dict.fromkeys(colors))
    for c in used:
        mesh.materials.append(bpy.data.materials.get(c) or bpy.data.materials.new(c))
    for polygon, (_, k) in zip(mesh.polygons, faces):
        polygon.material_index = used.index(colors[min(k, len(colors) - 1)])
    obj = bpy.data.objects.new(form, mesh)
    bpy.context.collection.objects.link(obj)
    # The rings can run either way round, so let Blender turn the faces out.
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.mesh.normals_make_consistent(inside=False)
    bpy.ops.object.mode_set(mode="OBJECT")
    return node(obj, form)


def loft(form, colors, x, d, rings, n=10):
    """Upright mass. Rings: (z, half width, half depth, d shift). A little squarer than an oval."""

    def ring(z, w, t, dd=0):
        at = [(j + 0.5) * 2 * pi / n for j in range(n)]
        soft = lambda v: (abs(v) ** 0.85) * (1 if v > 0 else -1)
        return [(x + soft(sin(a)) * w, d + dd + soft(cos(a)) * t, z) for a in at]

    return solid(form, [ring(*r) for r in rings], colors)


def along(form, colors, points, n, up=(0, 0, 1), turn=0.5, side=None):
    """Mass along a path. Points: (x, d, z, half size across, half size along `up`). Size 0 is a tip.
    A path that turns past `up` needs a fixed `side`, or it twists."""
    at, rings = [Vector(p[:3]) for p in points], []
    for k, (*_, w, h) in enumerate(points):
        way = (at[min(k + 1, len(at) - 1)] - at[max(k - 1, 0)]).normalized()
        across = Vector(side) if side else way.cross(Vector(up)).normalized()
        top = across.cross(way)
        angles = [(j + turn) * 2 * pi / n for j in range(n)] if w else [0]
        rings.append([at[k] + across * cos(a) * w + top * sin(a) * h for a in angles])
    return solid(form, rings, colors)


def box(form, color, start, end, w, h, up=(0, 0, 1)):
    """Bar between two points, w wide and h thick."""
    s = 0.7071
    return along(form, color, [(*start, w * s, h * s), (*end, w * s, h * s)], 4, up)


def gem(form, color, x, d, z, w, t, h):
    return solid(form, [[(x, d, z - h)], [(x - w, d, z), (x, d - t, z), (x + w, d, z), (x, d + t, z)], [(x, d, z + h)]], color)


# ---- Boots. Cover the digitigrade feet with low cuffs around the hocks.
X = .40
DROP = .00849


def boots(form, skin, toe, trim, sole):
    out = .012 if sole == ORANGE else 0
    loft(form, sole, X, .10, [(.017, .17 + out, .295 + out), (.064, .18 + out, .305 + out)])
    loft(form, skin, X, 0, [
        (.048, .17, .30, .10), (.14, .17, .30, .065), (.23, .125, .17, -.085), (.35, .117, .132, -.155)])
    if toe == STEEL:  # a cap on the tip only, so the leather shows
        loft(form, toe, X, .265, [(.018, .176, .152), (.105, .179, .155), (.17, .150, .105), (.19, .092, .066, -.02)])
    else:
        loft(form, toe, X, .24, [(.018, .178, .18), (.11, .185, .19), (.18, .163, .145, -.01), (.215, .09, .08, -.03)])
    # The cuff is a bowl, so there is a dark opening around the leg.
    loft(form, [trim, trim, COAL], .37, -.155, [(.29, .13, .15), (.41, .15, .16), (.40, .112, .124), (.34, .104, .12)])


def wings(form, color):
    for y, z, length, lift in ((-.10, .15, .18, .16), (-.14, .22, .21, .22), (-.15, .29, .24, .26)):
        along(form, color, [
            (X + .10, y + .02, z, .025, .04), (X + .18, y - length * .3, z + lift * .35, .036, .07),
            (X + .30, y - length * .8, z + lift, 0, 0)], 4, turn=0)


def fiend_boots():
    boots("Boots1.L", BROWN, STEEL, BRASS, COAL)
    loft("Boots1.L", COAL, X, -.07, [(.19, .14, .19), (.235, .133, .18)])
    box("Boots1.L", BRASS, (X + .123, -.055, .185), (X + .123, -.055, .245), .095, .05, up=(1, 0, 0))
    boots("Boots2.L", COAL, COAL, VIOLET, COAL)
    wings("Boots2.L", VIOLET)
    along("Boots2.L", VIOLET, [(X, .12, .225, .04, .035), (X, .25, .21, .06, .04), (X, .39, .07, 0, 0)], 4, turn=0)
    boots("Boots3.L", COAL, COAL, ORANGE, ORANGE)
    wings("Boots3.L", ORANGE)
    for x in (-.10, 0, .10):
        y = .30 - .5 * abs(x)
        along("Boots3.L", ORANGE, [(X + x, y - .045, .215, .046, .035),
                                  (X + x, y + .095, .175, .037, .025),
                                  (X + x * 1.1, y + .24, .085, 0, 0)], 4, turn=0)
    at = (.37, .16, .315)
    return [BROWN, STEEL, BRASS, COAL, VIOLET, ORANGE], 2000, {f"Boots{n}.L": (None, at) for n in (1, 2, 3)}


HEAD = (0, -.27, 2.11)

# ---- Helms. The rim runs over the brows and below the horns, and the horns come out through the dome.
# Modeled at an older, wider head, then SKULL fits them to his.
SKULL = Matrix.Translation((0, -.35, 2.25)) @ Matrix.Diagonal((.46, .52, .47, 1)) @ Matrix.Translation((0, .44, -2.5))
HORN = Vector((.253, .40, 2.36)), Vector((.325, .31, 2.46))  # the first stretch of his horn
MID = 0.44
EDGE = [2.585, 2.655, 2.55, 2.49, 2.49, 2.49]  # lower edge of the rim, every 36 degrees from the front


def helm(form, shell, trim, crest):
    def ring(grow, lift, flat=None):
        out = []
        for j in range(10):
            a, low = j * pi / 5, EDGE[min(j, 10 - j)]
            z = low + lift if flat is None else low + (flat - low) * lift
            out.append((sin(a) * 0.755 * grow, MID + cos(a) * 0.61 * grow, z))
        return out

    solid(form, [ring(0.99, 0), ring(1.03, 0.02), ring(1.02, 0.115), ring(0.965, 0.13), ring(0.88, 0.6, 2.98),
                 ring(0.53, 0.95, 2.98), ring(0.15, 1, 3)], [trim, trim, trim, shell])
    # Crest over the middle, from the front of the rim to its back.
    along(form, trim, [(0, d, z, 0.075, h) for d, z, h in (
        (1.0, 2.68, 0.06), (0.93, 2.84, 0.075), (0.76, 2.97, 0.07 + crest), (0.44, 3.02, 0.08 + crest), (0.1, 2.95, 0.07 + crest),
        (-0.08, 2.78, 0.07), (-0.165, 2.6, 0.05))], 4, side=(1, 0, 0))
    # Band over the dome, from the crest to the horn.
    along(form, trim, [(x, d, z, 0.07, 0.05) for x, d, z in ((0.02, 0.42, 3), (0.41, 0.41, 2.965), (0.665, 0.39, 2.8), (0.71, 0.38, 2.66))], 4)


def fiend_salve():
    helm("Salve1", IRON, BRASS, 0.02)
    gem("Salve1", GREEN, 0, 1.06, 2.71, .18, .11, .19)
    helm("Salve2", COAL, VIOLET, 0)
    gem("Salve2", GREEN, 0, 1.06, 2.72, .22, .13, .25)
    for d, z, h in ((0.82, 2.96, 0.24), (0.6, 3.04, 0.3), (0.36, 3.05, 0.3), (0.12, 2.98, 0.24)):
        along("Salve2", GREEN, [(0, d, z - 0.03, 0.05, 0.06), (0, d - 0.02, z + h * 0.4, 0.075, 0.085), (0, d - 0.09, z + h, 0, 0)], 4, up=(0, 1, 0), turn=0)
    # Cheek guards: a dark plate on a violet one, narrow at the jaw.
    for color, out, slim, low in ((VIOLET, 0, 0, 0), (COAL, 0.022, 0.05, 0.06)):
        along("Salve2", color, [
            (.82 + out, .63, 2.6, .18 - slim, .045), (.83 + out, .58, 2.28, .15 - slim, .045),
            (.74 + out, .66, 2.04 + low, .10 - slim, .035)], 4, up=(1, .3, 0))
    for part in bpy.data.objects:
        part.data.transform(SKULL)
    # Collar where the horn comes out.
    for form, trim in (("Salve1", BRASS), ("Salve2", VIOLET)):
        ends = [HORN[0].lerp(HORN[1], k) for k in (0.55, 0.85)]
        along(form, trim, [(*ends[0], .17, .145), (*ends[1], .163, .135)], 8, up=(0, 1, 0))
    return [IRON, BRASS, GREEN, COAL, VIOLET], 1300, {f"Salve{n}": (None, HEAD) for n in (1, 2)}


# ---- Ring of Sight: around the upright part of his left horn, with the eye to the front
def fiend_ring():
    base, tip = Vector((.48, -.035, 2.65)), Vector((.535, -.265, 2.75))
    way = (tip - base).normalized()
    mid = base + (tip - base) * 0.6
    side = way.cross(Vector((0, 1, 0))).normalized()
    front = side.cross(way)
    front = front if front.y > 0 else -front
    n, rows = 10, []
    for r, h in ((.079, -.033), (.143, -.045), (.175, 0), (.143, .045), (.079, .033)):
        rows.append([mid + (side * cos(a) + front * sin(a)) * r + way * h for a in (j * 2 * pi / n for j in range(n))])
    # The last row lies on the first, and the pipeline merges them.
    solid("Ring1", rows + rows[:1], GOLD, caps=False)
    eye = mid + front * .18 + way * .02
    k = .135
    out = lambda r, f: [eye + (side * cos(a) + way * sin(a)) * r * k + front * f * k for a in ((j + 0.5) * 2 * pi / 8 for j in range(8))]
    solid("Ring1", [out(0.6, -0.8), out(1.12, -0.3), out(1.12, 0.02), out(0.93, 0.12), out(0.86, 0.5), out(0.5, 0.88)],
          [GOLD, GOLD, GOLD, BONE])
    iris = lambda w, h, f: [eye + side * x * k + way * z * k + front * f * k for x, z in ((-w, 0), (0, h), (w, 0), (0, -h))]
    solid("Ring1", [iris(0.6, 0.85, 0.5), iris(0.6, 0.85, 0.95), iris(0.2, 0.4, 1.12)], ORANGE)
    solid("Ring1", [iris(0.13, 0.42, 0.9), iris(0.13, 0.42, 1.2)], COAL)
    for part in bpy.data.objects:
        uneven(part)
    return [GOLD, BONE, ORANGE, COAL], 600, {"Ring1": (None, HEAD)}


def fiend_effigy():
    """Patchwork. Work upright around the doll's face, then undo the idle head tilt."""
    f = "Effigy1"
    straw, plum, ink, yellow, gold, cord = "#d9b25f", "#6b2f5c", "#221d2c", "#ffd84a", "#e0a030", "#7a5534"
    loft(f, straw, 0, 0, [(-.112,.065,.055),(-.068,.117,.091),(.015,.133,.107),
                          (.079,.108,.086),(.113,.058,.051)])
    # Crossed cloth panels, pointed skirt, and the head of the curse pin.
    loft(f, plum, 0, 0, [(-.242,.086,.055),(-.18,.065,.061),(-.106,.094,.056),(-.09,.054,.041)], 8)
    for s in (-1, 1):
        box(f, plum, (-s*.076,.04,-.11),(s*.058,.056,-.193),.038,.052,up=(0,1,0))
        along(f, plum, [(s*.041,.021,-.212,.049,.036),(s*.066,.04,-.274,0,0)], 4, up=(0,1,0))
        along(f, ink, [(s*.092,0,.056,.035,.035),(s*.131,0,.089,.024,.024),
                       (s*.133,.01,.139,0,0)], 6, up=(0,1,0))
        # A dark stitched rim around the slanted yellow eyes.
        for color, d, w, h in ((ink,.096,.049,.031),(yellow,.109,.036,.016)):
            gem(f,color,s*.057,d,-.018,w,.014,h)
            obj = bpy.context.view_layer.objects.active
            at = Matrix.Translation((s*.057,-d,-.018))
            obj.data.transform(at @ Matrix.Rotation(-s*.5,4,'Y') @ at.inverted())
        for x, z, dx, dz in ((.075,-.135,.091,.012),(.04,-.222,.017,-.103)):
            for j in (-1,0,1):
                along(f, straw, [(s*x,0,z,.021,.022),
                      (s*(x+dx*.94-j*dz*.32),0,z+dz*.94+j*dx*.32,.017,.021)], 4, up=(0,1,0))
            along(f,cord,[(s*(x+dx*k),0,z+dz*k,.04,.031) for k in (.35,.60)],6,up=(0,1,0))
    loft(f,gold,0,.081,[(-.19,.018,.018),(-.166,.037,.036),(-.14,.033,.031),(-.124,.016,.014)],8)
    # Diagonal patch seam with three short cross stitches.
    box(f,cord,(-.087,.078,.018),(.057,.079,.087),.019,.021)
    for x,d,z in ((-.057,.091,.033),(-.014,.09,.054),(.028,.081,.074)):
        box(f,ink,(x-.011,d+.004,z+.017),(x+.011,d+.006,z-.017),.021,.02)
    pose = Matrix.Translation((-.802,.23,2.53)) @ Matrix.Rotation(pi*25/180,4,'X')
    for part in bpy.data.objects:
        part.data.transform(pose)
    # A closed rope loop around the right horn, with a knot on its outer edge.
    mid = Vector((-.51,-.161,2.705))
    axis = Vector((-.055,-.23,.1)).normalized()
    side = axis.cross(Vector((0,0,1))).normalized()
    cross = axis.cross(side)
    rows = []
    for j in range(12):
        a = j*pi/6
        radial = side*cos(a)+cross*sin(a)
        rows.append([mid+radial*(.116+.022*cos(b))+axis*.022*sin(b) for b in (k*pi/3 for k in range(6))])
    solid(f,rows+rows[:1],cord,caps=False)
    along(f,cord,[(*(mid+side*.115),.022,.022),(-.77,-.17,2.69,.02,.02),
                  (-.802,-.181,2.62,.02,.02)],6,up=(0,1,0))
    for part in bpy.data.objects:
        uneven(part)
    return [straw,plum,ink,yellow,gold,cord],900,{f:(None,HEAD)}


slug = sys.argv[-1]
start()
palette, limit, nodes = {"fiend-boots": fiend_boots, "fiend-salve": fiend_salve, "fiend-effigy": fiend_effigy, "fiend-ring": fiend_ring}[slug]()
drop = Matrix.Translation((0, 0, -DROP))
for part in bpy.data.objects:
    part.data.transform(drop)
finish(slug, palette, max_triangles=limit, ground=False,
       nodes={name: (parent, drop @ Vector(at)) for name, (parent, at) in nodes.items()})

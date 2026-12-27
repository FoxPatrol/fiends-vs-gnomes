"""Two-headed Hound: art/two-heads/draft.png as a rigged asset.

Shapes use the draft's own axes and scale (tools/hound-drafts.mjs, twins()): x right, y up, z to the viewer.
P() turns them into Blender's tiles. Pairs, heads included, are modeled on +X only.
"""

import sys

sys.path.insert(0, "tools")
from math import acos, atan2, cos, degrees, hypot, pi, radians, sin

import bpy
from mathutils import Euler, Matrix, Vector
from asset_pipeline import bone, finish, start, uneven

HIDE, DEEP, IRON = "#8c4870", "#3c1d38", "#34466a"
STEEL, IVORY, EMBER = "#a9b8c0", "#f7e2b8", "#ff6a3a"
SCALE, MIDDLE = 0.86, 0.27  # MIDDLE: the draft z that lands on the origin
space = lambda p: p  # part() swaps this, to model a head around its own skull


def P(x, y, z):
    return Vector((x, MIDDLE - z, y)) * SCALE


def skin(name, owner, rings, colors, loop=False):
    """Closed solid from rings of points. A ring of one point is a tip. loop joins the last ring to the first."""
    if loop:
        rings = [*rings, rings[0]]  # the pipeline merges the doubled ring
    pick = lambda k: colors if isinstance(colors, str) else colors[min(k, len(colors) - 1)]
    points, index = [], []
    for ring in rings:
        index.append(range(len(points), len(points) + len(ring)))
        points += [P(*space(Vector(p))) for p in ring]
    faces = []
    for k, (a, b) in enumerate(zip(index, index[1:])):
        n = max(len(a), len(b))
        for j in range(n):
            i = (j + 1) % n
            face = [a[j % len(a)], a[i % len(a)], b[i % len(b)], b[j % len(b)]]
            faces.append((list(dict.fromkeys(face)), pick(k)))
    for ring, k in ((index[0], 0), (index[-1], len(rings) - 2)):
        if len(ring) > 2 and not loop:
            faces.append((list(ring), pick(k)))
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(points, [], [f for f, _ in faces])
    used = list(dict.fromkeys(c for _, c in faces))
    for c in used:
        mesh.materials.append(bpy.data.materials.get(c) or bpy.data.materials.new(c))
    for polygon, (_, c) in zip(mesh.polygons, faces):
        polygon.material_index = used.index(c)
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    return bone(obj, owner)


def turns(n):
    return [(j + 0.5) / n * 2 * pi for j in range(n)]


def mass(name, owner, rings, colors, n=8, x=0, z=0):
    """Upright mass. Rings: (y, half width, half depth, z shift, x shift)."""
    ring = lambda y, w, d, dz=0, dx=0: [(x + dx + sin(a) * w, y, z + dz + cos(a) * d) for a in turns(n)]
    return skin(name, owner, [ring(*r) for r in rings], colors)


def trunk(name, owner, rings, colors, n=8):
    """Mass lying along z. Rings: (z, half width, half height, y)."""
    return skin(name, owner, [[(sin(a) * w, y + cos(a) * h, z) for a in turns(n)] for z, w, h, y in rings], colors)


def tube(name, owner, points, colors, n=7):
    """Limb, claw, horn or tail. Points: (x, y, z, radius). Radius 0 is a tip."""
    at = [Vector(p[:3]) for p in points]
    whole = at[-1] - at[0]
    side = (Vector((0, 0, 1)) if abs(whole.y) > abs(whole.z) else Vector((0, 1, 0))).cross(whole)
    rings = []
    for k, p in enumerate(points):
        along = (at[min(k + 1, len(at) - 1)] - at[max(k - 1, 0)]).normalized()
        side = (side - along * side.dot(along)).normalized()
        up = along.cross(side)
        rings.append([at[k] + side * cos(a) * p[3] + up * sin(a) * p[3] for a in (turns(n) if p[3] else [0])])
    return skin(name, owner, rings, colors)


start()

# ---- Trunk: hips and chest are two hard pieces that slide into each other at the waist.
trunk("Hips", "Pelvis", [(-0.92, 0.2, 0.2, 1.14), (-0.68, 0.4, 0.35, 1.13), (-0.25, 0.37, 0.31, 1.16), (0.12, 0.33, 0.26, 1.17)], HIDE, 10)
trunk("Chest", "Spine", [(-0.28, 0.3, 0.24, 1.17), (-0.08, 0.42, 0.34, 1.18), (0.25, 0.64, 0.46, 1.2), (0.6, 0.74, 0.5, 1.24), (0.9, 0.5, 0.36, 1.26)], HIDE, 10)
for owner, z, y, tall in (("Spine", 0.3, 1.56, 0.36), ("Spine", 0.0, 1.43, 0.33), ("Pelvis", -0.34, 1.38, 0.3), ("Pelvis", -0.62, 1.38, 0.24)):
    tube("Back spike", owner, [(0.2, y - 0.02, z, 0.13), (0.27, y + tall * 0.5, z - 0.07, 0.085), (0.36, y + tall, z - 0.2, 0)], IVORY, 5)

TAIL = (0, 1.2, -0.84)
tube("Tail", "Tail", [(0, 1.2, -0.76, 0.15), (0, 1.24, -1.0, 0.13), (0, 1.42, -1.2, 0.1), (0, 1.66, -1.25, 0.08)], [HIDE, HIDE, DEEP], 6)
tube("Tail bone", "Tail", [(0, 1.6, -1.25, 0.06), (0, 1.68, -1.25, 0.14), (0, 2.02, -1.13, 0)], IVORY, 5)


# ---- Legs
def paw(owner, x, z, k, long):
    """Paw with three thick toes. Each claw hooks down to the ground."""
    mass("Paw", owner, [(0, 0.23 * k, 0.24 * k), (0.14 * k, 0.26 * k, 0.27 * k), (0.34 * k, 0.17 * k, 0.17 * k, -0.05 * k)], DEEP, 8, x, z)
    for i in (-1, 0, 1):
        at = lambda f, h, r: (x + (i * 0.18 + i * f * 0.24) * k, h * k, z + (0.12 + f - 0.05 * abs(i)) * k, r * k)
        tube("Toe", owner, [at(0, 0.14, 0.12), at(0.16, 0.18, 0.125), at(0.28, 0.13, 0.095)], DEEP, 5)
        tube("Claw", owner, [at(0.2, 0.15, 0.085), at(0.24 + 0.13 * long, 0.19, 0.08), at(0.24 + 0.3 * long, 0.12, 0.05), at(0.24 + 0.38 * long, 0.01, 0)], IVORY, 4 if long < 1 else 5)


SHOULDER, ELBOW, WRIST = (0.6, 1.2, 0.5), (0.76, 0.76, 0.32), (0.79, 0.27, 0.6)
mass("Shoulder", "Shoulder.L", [(0.92, 0.2, 0.26), (1.2, 0.31, 0.36), (1.46, 0.27, 0.32), (1.64, 0.13, 0.17)], HIDE, 8, 0.62, 0.48)
tube("Upper foreleg", "Shoulder.L", [(0.64, 1.1, 0.44, 0.27), (0.72, 0.9, 0.36, 0.25), (0.765, 0.7, 0.32, 0.2)], [HIDE, DEEP], 8)
tube("Lower foreleg", "Elbow.L", [(0.755, 0.86, 0.29, 0.17), (0.76, 0.72, 0.34, 0.215), (0.785, 0.4, 0.53, 0.17), (0.79, 0.22, 0.61, 0.18)], DEEP, 8)
paw("Grip.L", 0.8, 0.68, 1.16, 1.12)

HIP, KNEE, HOCK = (0.4, 1.08, -0.66), (0.47, 0.72, -0.44), (0.49, 0.42, -0.8)
mass("Haunch", "Hip.L", [(0.64, 0.15, 0.2, 0.16, 0.05), (0.84, 0.24, 0.32, 0.08), (1.12, 0.27, 0.35), (1.36, 0.17, 0.22, -0.02)], HIDE, 8, 0.4, -0.64)
tube("Shin", "Knee.L", [(0.46, 0.82, -0.4, 0.15), (0.47, 0.68, -0.46, 0.18), (0.49, 0.42, -0.8, 0.13), (0.49, 0.34, -0.87, 0.08)], DEEP, 8)
tube("Hind foot", "Foot.L", [(0.49, 0.5, -0.81, 0.09), (0.49, 0.38, -0.8, 0.14), (0.49, 0.12, -0.72, 0.16)], DEEP, 8)
paw("Foot.L", 0.49, -0.62, 0.98, 0.7)

# ---- Necks and collars
NECK, SKULL = (0.36, 1.36, 0.62), (0.63, 1.7, 1.1)
tube("Neck", "Neck.L", [(0.37, 1.3, 0.5, 0.33), (0.45, 1.5, 0.78, 0.31), (0.58, 1.68, 1.02, 0.25)], HIDE, 9)
AXIS = (Vector((0.58, 1.68, 1.02)) - Vector((0.37, 1.3, 0.5))).normalized()
RING = Vector((0.45, 1.5, 0.78))
on_neck = lambda f, r: (*(RING + AXIS * f), r)
tube("Collar", "Neck.L", [on_neck(-0.1, 0.33), on_neck(-0.07, 0.4), on_neck(0.07, 0.4), on_neck(0.1, 0.33)], IRON, 9)
OUT = Vector((1, 0, 0)) - AXIS * AXIS.x
OUT.normalize()



def under(x, y, z):
    """Where the collar's rim meets the direction (x, y, z), seen from the neck."""
    way = Vector((x, y, z))
    return RING + (way - AXIS * way.dot(AXIS)).normalized() * 0.4


TAG = under(-0.75, -1, 0)
skin("Tag", "Neck.L", [
    [(TAG.x + w, TAG.y + 0.05 + h, z) for w, h in ((-0.08, 0), (0.08, 0), (0.08, -0.15), (0, -0.23), (-0.08, -0.15))]
    for z in (TAG.z - 0.03, TAG.z + 0.06)
], STEEL)
for angle in (-78, -20, 38, 96):
    way = Matrix.Rotation(radians(angle), 3, AXIS) @ OUT
    tube("Stud", "Neck.L", [(*(RING + way * 0.36), 0.075), (*(RING + way * 0.42), 0.065), (*(RING + way * 0.49), 0)], STEEL, 5)


def link(name, x, y, z, turn, half=0.1, gap=None):
    """One chain link, standing up. turn is its angle around the vertical. gap leaves it broken open."""
    path = [(0.05, 0.6), (0, 1), (-0.05, 0.6), (-0.05, -0.6), (0, -1), (0.05, -0.6)]
    rings = []
    for w, h in path[gap or 0 :] if gap else path:
        w, h = w * 1.4, h * half
        away = Vector((w, h * 0.6)).normalized()
        ring = []
        for a in turns(4):
            r, side = 0.034 * cos(a), 0.034 * sin(a)
            p = (w + away.x * r, h + away.y * r)
            ring.append((x + p[0] * cos(turn) + side * sin(turn), y + p[1], z - p[0] * sin(turn) + side * cos(turn)))
        rings.append(ring)
    uneven(skin(name, "Neck.R", rings, STEEL, loop=not gap))


HOOK = under(0.45, -1, 0)
for i in range(4):
    link("Broken link" if i == 3 else "Chain link", -HOOK.x - i * 0.012, HOOK.y - 0.05 - i * 0.165, HOOK.z + i * 0.012, 0.3 + i * pi / 2, 0.12, gap=i // 3)

# ---- Head, modeled around the middle of the skull and looking along +z
LOOK = Matrix.Rotation(0.24, 3, "Y") @ Matrix.Rotation(0.1, 3, "X")
space = lambda p: Vector(SKULL) + LOOK @ p

trunk("Skull", "Head.L", [(-0.38, 0.22, 0.2, 0.02), (-0.14, 0.41, 0.33, 0.05), (0.14, 0.4, 0.31, 0.05), (0.38, 0.25, 0.19, -0.02)], HIDE)
trunk("Muzzle", "Head.L", [(0.2, 0.28, 0.19, -0.05), (0.66, 0.19, 0.14, -0.08), (0.78, 0.13, 0.09, -0.07)], HIDE)
trunk("Nose", "Head.L", [(0.7, 0.07, 0.05, 0.03), (0.76, 0.11, 0.075, 0.02), (0.84, 0.07, 0.05, 0.0)], DEEP, 6)
trunk("Mouth", "Head.L", [(0.05, 0.22, 0.12, -0.2), (0.64, 0.12, 0.07, -0.2)], DEEP, 6)
JAW = (0, -0.2, 0.0)
trunk("Jaw", "Jaw.L", [(-0.12, 0.2, 0.12, -0.18), (0.16, 0.26, 0.12, -0.33), (0.54, 0.18, 0.08, -0.5), (0.66, 0.11, 0.055, -0.52)], HIDE)
trunk("Tongue", "Jaw.L", [(0.05, 0.19, 0.08, -0.22), (0.55, 0.12, 0.05, -0.45)], DEEP, 6)
skin("Forehead plate", "Head.L", [
    [(-w, y - 0.12, z), (-w, y - 0.01, z), (0, y + 0.03, z), (w, y - 0.01, z), (w, y - 0.12, z)]
    for w, y, z in ((0.07, 0.27, 0.38), (0.12, 0.36, 0.24), (0.19, 0.425, -0.04), (0.11, 0.42, -0.22))
], IVORY)
for s in (1, -1):
    def slab(name, grow, front, color):
        """Slanted slit that leans back with the skull, so the game camera sees it. The inner end is low."""
        ends = []
        for x, y, h, z in ((0.12 - grow, 0.085, 0.03 + grow, 0.4), (0.25, 0.14, 0.062 + grow, 0.35), (0.38 + grow, 0.23, 0.02 + grow, 0.19)):
            z += front
            ends.append([(s * x * 0.8, y - h, z - 0.12), (s * x, y - h, z + h * 0.9), (s * x, y + h, z - h * 0.5), (s * x * 0.7, y + h, z - 0.18)])
        skin(name, "Head.L", ends, color)

    slab("Eye socket", 0.03, 0, DEEP)
    slab("Eye", 0, 0.05, EMBER)
    skin("Brow", "Head.L", [
        [(s * x * 0.6, y - 0.03, z - 0.22), (s * x, y, z), (s * x, y + 0.1, z - 0.07), (s * x * 0.6, y + 0.07, z - 0.24)]
        for x, y, z in ((0.0, 0.1, 0.47), (0.22, 0.185, 0.41), (0.4, 0.27, 0.16))
    ], DEEP)
    tube("Ear", "Head.L", [(s * 0.24, 0.22, -0.1, 0.17), (s * 0.32, 0.52, -0.16, 0.13), (s * 0.35, 0.83, -0.27, 0)], [HIDE, DEEP], 5)
    tube("Fang", "Head.L", [(s * 0.13, -0.1, 0.64, 0.06), (s * 0.135, -0.22, 0.67, 0.05), (s * 0.13, -0.4, 0.66, 0)], IVORY, 4)
    tube("Lower fang", "Jaw.L", [(s * 0.14, -0.42, 0.42, 0.065), (s * 0.18, -0.16, 0.45, 0)], IVORY, 4)

# ---- Skeleton
BONES = {
    "Pelvis": (None, P(0, 1.12, -0.6)),
    "Spine": ("Pelvis", P(0, 1.16, -0.12)),
    "Tail": ("Pelvis", P(*TAIL)),
}
for name, parent, at in (("Neck", "Spine", NECK), ("Head", "Neck", space(Vector((0, -0.05, -0.2)))), ("Jaw", "Head", space(Vector(JAW))),
                         ("Shoulder", "Spine", SHOULDER), ("Elbow", "Shoulder", ELBOW), ("Grip", "Elbow", WRIST),
                         ("Hip", "Pelvis", HIP), ("Knee", "Hip", KNEE), ("Foot", "Knee", HOCK)):
    for side, s in ((".L", 1), (".R", -1)):
        BONES[name + side] = (parent + side if parent + ".L" in BONES else parent, P(s * at[0], *at[1:]))

# ---- Motion, in Blender's axes and tiles
FRONT, HIND = ("Shoulder", "Elbow", "Grip"), ("Hip", "Knee", "Foot")
rest = lambda name: BONES[name][1]
spin = lambda angles: Euler([radians(a) for a in angles]).to_matrix()


def turn(pose, name, matrix):
    pose(name, *(degrees(a) for a in matrix.to_euler("XYZ")))


def stand(pose, move=(0, 0, 0), pelvis=(0, 0, 0), spine=(0, 0, 0), paws={}):
    """Set the body, then bend each leg so its paw is where it should be, whatever the body does.

    paws: {"Grip.R": (offset from rest, paw angles)}. A paw that is not listed stays planted.
    """
    pose("Pelvis", *pelvis, move=move)
    pose("Spine", *spine)
    hips = spin(pelvis)
    chest = hips @ spin(spine)
    waist = rest("Pelvis") + Vector(move) + hips @ (rest("Spine") - rest("Pelvis"))
    for side in (".L", ".R"):
        for names, body, base, at in ((FRONT, chest, rest("Spine"), waist), (HIND, hips, rest("Pelvis"), rest("Pelvis") + Vector(move))):
            top, mid, end = (n + side for n in names)
            offset, angles = paws.get(end, ((0, 0, 0), (0, 0, 0)))
            goal = body.transposed() @ (rest(end) + Vector(offset) - at) - (rest(top) - base)
            u, v = rest(mid) - rest(top), rest(end) - rest(mid)
            # Bend the middle joint around x until the leg is as long as the way to the goal.
            a, b = u.y * v.y + u.z * v.z, u.z * v.y - u.y * v.z
            want = ((goal.length_squared - u.length_squared - v.length_squared) / 2 - u.x * v.x) / hypot(a, b)
            assert abs(want) <= 1, f"{end} can't reach {tuple(offset)}: {want:.2f}"
            fold = min((atan2(b, a) + q * acos(want) for q in (1, -1)), key=lambda e: abs(atan2(sin(e), cos(e))))
            fold = Matrix.Rotation(fold, 3, "X")
            swing = (u + fold @ v).rotation_difference(goal).to_matrix()
            turn(pose, top, swing)
            turn(pose, mid, fold)
            turn(pose, end, (body @ swing @ fold).transposed() @ spin(angles))


def look(t, middle, width):
    """0 to 1 and back around `middle`, in a loop."""
    f = abs((t - middle + 0.5) % 1 - 0.5) / width
    return (1 + cos(pi * f)) / 2 if f < 1 else 0


def idle(pose, t):
    breath = sin(2 * pi * t)
    stand(pose, move=(0, 0, -0.02 - 0.014 * breath), spine=(1.6 * breath, 0, 0))
    # The left head looks out, then the right one. Between, each checks the other side.
    for side, s, out, back in ((".L", 1, 0.22, 0.72), (".R", -1, 0.6, 0.12)):
        far, near = look(t, out, 0.26), look(t, back, 0.2)
        pose("Neck" + side, -2 * breath - 5 * far + 4 * near, 0, s * 9 * far)
        pose("Head" + side, -5 * far + 9 * near, s * 8 * far, s * (20 * far - 12 * near))
        pose("Jaw" + side, -12 + 14 * near + 2 * breath)
    pose("Tail", 5 * breath, 0, 14 * sin(2 * pi * t + 0.8))


def walk(pose, t):
    # 0.64 tiles a loop, like the Demon Imp: a planted paw goes back in a straight, even line.
    u = 2 * pi * t
    paws = {}
    for name, start_at in (("Grip.L", 0), ("Foot.R", 0), ("Grip.R", 0.5), ("Foot.L", 0.5)):
        phase = (t + start_at) % 1
        f = 2 * phase - 1
        if phase <= 0.5:
            paws[name] = ((0, -0.16 + 0.64 * phase, 0.005), (0, 0, 0))
        else:
            up = sin(pi * f)
            paws[name] = ((0, 0.16 - 0.32 * f, (0.25 if name[0] == "G" else 0.15) * up), (12 * up * up, 0, 0))
    stand(pose, move=(0, 0, -0.055 + 0.022 * cos(2 * u)), pelvis=(0, 0, 4 * cos(u)), spine=(4 + 1.5 * cos(2 * u), 0, -7 * cos(u)), paws=paws)
    for side, s in ((".L", 1), (".R", -1)):
        pose("Neck" + side, 7 + 5 * sin(u + s * 0.9), 0, 3 * cos(u))
        pose("Head" + side, -8 - 5 * sin(u + s * 0.9 - 0.7), 0, s * 3)
        pose("Jaw" + side, -4 + 5 * sin(2 * u + s))
    pose("Tail", 8 * cos(2 * u), 0, -16 * cos(u))


HIT = {  # angles or tiles at rest, load, contact, follow through
    "move": ((0, 0, 0), (0, 0.1, -0.05), (0, -0.17, -0.05), (0, -0.2, -0.07)),
    "spine": ((0, 0, 0), (-9, 0, -13), (5, 0, 10), (8, 0, 15)),
    "paw": ((0, 0, 0), (-0.62, -0.1, 0.62), (-0.05, -0.8, 0.56), (0.55, -0.62, 0.34)),
    "paw turn": ((0, 0, 0), (-40, 20, -48), (10, 0, 0), (14, 0, 42)),
    "Neck.L": ((0, 0, 0), (-12, 0, 6), (4, 0, 2), (5, 0, 2)),
    "Neck.R": ((0, 0, 0), (-12, 0, 8), (4, 0, -6), (6, 0, -8)),
    "Head.L": ((0, 0, 0), (-10, 0, 20), (-8, 0, -12), (-6, 0, -14)),
    "Head.R": ((0, 0, 0), (-8, 0, 20), (-10, 0, 8), (-4, 0, -6)),
    "Jaw.L": ((0, 0, 0), (24, 0, 0), (-16, 0, 0), (-16, 0, 0)),
    "Jaw.R": ((0, 0, 0), (18, 0, 0), (-16, 0, 0), (-16, 0, 0)),
    "Tail": ((0, 0, 0), (-10, 0, 22), (14, 0, -24), (12, 0, -28)),
}
HIT_TIMES = (0, 4 / 16, 8 / 16, 10 / 16, 1)


def hit(pose, t):
    k = max(i for i in range(4) if t >= HIT_TIMES[i])
    f = (t - HIT_TIMES[k]) / (HIT_TIMES[k + 1] - HIT_TIMES[k])
    f = f * f * (3 - 2 * f)
    now = {name: (1 - f) * Vector(keys[k]) + f * Vector(keys[(k + 1) % 4]) for name, keys in HIT.items()}
    stand(pose, now.pop("move"), (0, 0, 0), now.pop("spine"), {"Grip.R": (now.pop("paw"), now.pop("paw turn"))})
    for name, angles in now.items():
        pose(name, *angles)


finish("two-heads", [HIDE, DEEP, IRON, STEEL, IVORY, EMBER], max_triangles=3500, bones=BONES,
       clips={"Idle": (48, idle), "Walk": (24, walk), "Hit": (16, hit)})

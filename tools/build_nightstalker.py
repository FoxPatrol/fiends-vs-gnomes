"""Nightstalker, the slender Fiend concept. Native Blender axes: front -Y, up Z."""

import sys
from math import acos, atan2, cos, degrees, hypot, pi, sin

import bpy
from mathutils import Vector

sys.path.insert(0, "tools")
from asset_pipeline import bone, finish, node, paint, start, uneven
from build_glow import emission

RED, WINE, COAL = "#C94354", "#792332", "#472C33"
GOLD, YELLOW, IVORY = "#F7A739", "#FFDC58", "#F6C779"


def solid(name, owner, rings, color):
    vertices, faces, indices = [], [], []
    for ring in rings:
        indices.append(list(range(len(vertices), len(vertices) + len(ring))))
        vertices.extend(ring)
    if len(indices[0]) > 1:
        faces.append(indices[0][::-1])
    for a, b in zip(indices, indices[1:]):
        count = max(len(a), len(b))
        for i in range(count):
            j = (i + 1) % count
            faces.append(list(dict.fromkeys((a[i % len(a)], a[j % len(a)], b[j % len(b)], b[i % len(b)]))))
    if len(indices[-1]) > 1:
        faces.append(indices[-1])
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(vertices, [], faces)
    mesh.update()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    paint(obj, color)
    return bone(obj, owner)


def mass(name, owner, rings, color, sides=8):
    """Horizontal shaped rings: z, x, y, half-width, half-depth."""
    return solid(name, owner, [
        [(x + rx * cos(2 * pi * j / sides), y + ry * sin(2 * pi * j / sides), z)
         for j in range(sides)] for z, x, y, rx, ry in rings], color)


def tube(name, owner, points, color, sides=8):
    """Loft sections normal to the bent centerline, transporting the side axis."""
    centers = [Vector(p[:3]) for p in points]
    tangent = (centers[1] - centers[0]).normalized()
    axis = Vector((1, 0, 0))
    if abs(tangent.dot(axis)) > 0.9:
        axis = Vector((0, 0, 1))
    rings = []
    for i, (center, point) in enumerate(zip(centers, points)):
        tangent = (centers[min(i + 1, len(points) - 1)] - centers[max(0, i - 1)]).normalized()
        axis = (axis - tangent * axis.dot(tangent)).normalized()
        across = tangent.cross(axis)
        rx, ry = point[3], point[-1]
        rings.append([center + rx * cos(2 * pi * j / sides) * axis + ry * sin(2 * pi * j / sides) * across
                      for j in range(sides)] if rx else [center])
    return solid(name, owner, rings, color)


def prism(name, owner, outline, depth, color):
    """A closed beveled-looking front relief, extruded back along Y."""
    return solid(name, owner, [outline, [(x, y + depth, z) for x, y, z in outline]], color)


start()

# The ring tables follow the draft's broad shoulders, thin waist, forward neck
# and high hocks. Centerlines are kept near joints so bent limbs stay closed.
CHEST = [
    (1.29, 0, 0.00, .18, .16),
    (1.43, 0, -.015, .19, .19),
    (1.57, 0, -.045, .28, .23),
    (1.72, 0, -.09, .40, .26),
    (1.88, 0, -.13, .48, .28),
    (2.01, 0, -.13, .42, .20),
    (2.08, 0, -.15, .20, .14),
]


def chest_ring(ring):
    z, x, y, rx, ry = ring
    points = []
    for j in range(12):
        ax, ay = cos(2 * pi * j / 12), sin(2 * pi * j / 12)
        # A small central notch and lifted chest planes give the forward ribs
        # a wedge silhouette without separate muscle objects.
        relief = .055 * (1 - 2.8 * abs(ax)) if z in (1.72, 1.88) and ay < -.5 else 0
        points.append((x + rx * ax, y + ry * ay + relief, z))
    return points


solid("Thorax", "Spine", [chest_ring(r) for r in CHEST], RED)
tube("Neck", "Spine", [
    (0, -.12, 1.94, .19), (0, -.19, 2.03, .18),
    (0, -.35, 2.13, .17), (0, -.41, 2.18, .16),
], RED)
mass("Pelvis", "Pelvis", [
    (1.08, 0, .015, .10, .12),
    (1.18, 0, .015, .27, .20),
    (1.34, 0, .00, .27, .19),
    (1.41, 0, .00, .17, .14),
], WINE, 10)
mass("Belt", "Pelvis", [
    (1.265, 0, .0, .29, .21), (1.29, 0, .0, .305, .225),
    (1.405, 0, .0, .26, .205), (1.425, 0, .0, .245, .19),
], COAL, 10)
prism("Diamond buckle", "Pelvis", [
    (0, -.26, 1.445), (.085, -.27, 1.345),
    (0, -.29, 1.245), (-.085, -.27, 1.345),
], .06, GOLD)
prism("Split sash", "Pelvis", [
    (-.015, -.215, 1.29), (.148, -.20, 1.29),
    (.12, -.26, 1.08), (.21, -.29, .75),
    (.075, -.29, .85), (-.025, -.27, 1.02),
], .065, WINE)

# Long narrow skull with a sharply slanted gold gaze. Black horn bases flow
# down into the brow, and the mouth is a single recessed slash with two fangs.
mass("Skull", "Head", [
    (1.94, 0, -.475, .10, .105),
    (2.015, 0, -.45, .205, .18),
    (2.12, 0, -.40, .305, .225),
    (2.25, 0, -.355, .325, .25),
    (2.37, 0, -.32, .27, .21),
    (2.435, 0, -.30, .14, .14),
], RED, 10)
prism("Mouth", "Head", [
    (-.01, -.651, 2.048), (.075, -.638, 2.055),
    (.19, -.598, 2.105), (.15, -.61, 2.066),
    (.07, -.645, 2.025), (-.01, -.655, 2.028),
], .06, COAL)
tube("Fang", "Head", [
    (.104, -.635, 2.065, .026),
    (.109, -.651, 2.035, .023),
    (.112, -.656, 2.005, 0),
], IVORY, 5)
prism("Eye shadow", "Head", [
    (.027, -.664, 2.12), (.10, -.663, 2.115),
    (.245, -.574, 2.18), (.288, -.526, 2.265),
    (.192, -.606, 2.244), (.058, -.665, 2.175),
], .15, COAL)
eye = prism("Eye", "Head", [
    (.048, -.682, 2.12), (.112, -.678, 2.123),
    (.233, -.607, 2.18), (.267, -.56, 2.245),
    (.180, -.628, 2.218), (.071, -.682, 2.175),
], .10, YELLOW)
paint(eye, YELLOW, slot="Glow")
emission(eye.data.materials[0], "ffd23f", 2)
prism("Horn brow", "Head", [
    (.008, -.67, 2.17), (.12, -.67, 2.245),
    (.285, -.53, 2.38), (.27, -.45, 2.435),
    (.11, -.57, 2.38), (.015, -.65, 2.29),
], .16, COAL)
tube("Swept horn", "Head", [
    (.20, -.43, 2.26, .155, .12),
    (.253, -.40, 2.36, .155, .12),
    (.325, -.31, 2.46, .150, .11),
    (.405, -.18, 2.54, .138, .095),
    (.48, .035, 2.65, .116, .077),
    (.535, .265, 2.75, .094, .061),
    (.555, .445, 2.87, .069, .046),
    (.553, .502, 2.945, .052, .034),
], COAL, 6)
tube("Horn tip", "Head", [
    (.554, .487, 2.93, .056, .038),
    (.549, .534, 2.985, .043, .03),
    (.547, .566, 3.03, .036, .025),
    (.515, .59, 3.12, 0),
], GOLD, 6)
tube("Ear", "Head", [
    (.235, -.34, 2.15, .11, .073),
    (.39, -.29, 2.20, .085, .047),
    (.56, -.20, 2.25, .048, .025),
    (.68, -.12, 2.31, 0),
], RED, 5)
prism("Inner ear", "Head", [
    (.30, -.407, 2.17), (.39, -.359, 2.185),
    (.615, -.17, 2.284), (.42, -.33, 2.22),
], .07, WINE)

# Tapered golden back spines separate from the body for worn armour.
for height, y, size in ((1.995, .035, .37), (1.815, .095, .35), (1.62, .13, .29)):
    node(tube("Back quill", "Spine", [
        (0, y, height, .09),
        (0, y + size * .42, height + .105, .070, .043),
        (0, y + size * .74, height + .145, .047, .022),
        (0, y + size, height + .105, 0),
    ], GOLD, 5), "Spikes")

# Broad angular deltoids over whip-like biceps, flared forearms and long claws.
SHOULDER = (.395, -.13, 1.925)
ELBOW = (.705, -.035, 1.435)
WRIST = (.89, -.19, .875)
tube("Upper arm", "Shoulder.L", [
    (.35, -.13, 1.96, .14),
    (.49, -.115, 1.91, .195, .16),
    (.56, -.085, 1.78, .177, .145),
    (.63, -.055, 1.65, .103, .12),
    (.69, -.025, 1.51, .105, .11),
    (.73, -.035, 1.40, .09),
], RED, 8)
tube("Forearm", "Elbow.L", [
    (.69, -.035, 1.47, .09),
    (.735, -.045, 1.38, .155, .12),
    (.77, -.07, 1.23, .135, .12),
    (.85, -.135, 1.06, .095),
    (.89, -.19, .88, .082, .075),
], COAL, 8)
tube("Palm", "Grip.L", [
    (.885, -.19, .968, .092, .081),
    (.91, -.21, .82, .125, .105),
    (.935, -.265, .73, .195, .11),
    (.945, -.30, .66, .18, .075),
], COAL, 8)


def finger(x, y, scale, flare):
    z = .72
    tube("Finger", "Grip.L", [
        (x, y, z, .065),
        (x + flare * .07, y - .045, z - .105, .075),
        (x + flare * .12, y - .08, z - .18, .062),
    ], COAL, 6)
    tube("Sickle claw", "Grip.L", [
        (x + flare * .11, y - .07, z - .145, .063, .056),
        (x + flare * .17, y - .125, z - .215, .080, .057),
        (x + flare * .27, y - .168, z - .215 - .14 * scale, .064, .045),
        (x + flare * .34, y - .125, z - .215 - .28 * scale, .038, .027),
        (x + flare * .37, y + .02, z - .215 - .43 * scale, 0),
    ], GOLD, 6)


finger(.83, -.318, .94, -.20)
finger(.954, -.335, 1.05, .06)
finger(1.075, -.30, .92, .48)
# The thumb flares inward and curves toward the palm.
tube("Thumb", "Grip.L", [
    (.815, -.18, .81, .082), (.745, -.25, .72, .069),
    (.71, -.28, .65, .06),
], COAL, 6)
tube("Thumb claw", "Grip.L", [
    (.72, -.27, .675, .067), (.677, -.30, .60, .072),
    (.64, -.35, .50, .058), (.665, -.33, .38, .036),
    (.76, -.27, .30, 0),
], GOLD, 6)

# Digitigrade legs have a forward knee, backward hock and angled metatarsal.
HIP = (.205, .015, 1.30)
KNEE = (.285, -.285, .80)
ANKLE = (.37, .16, .315)
tube("Thigh", "Thigh.L", [
    (.18, .01, 1.32, .125), (.23, -.05, 1.21, .205, .173),
    (.26, -.135, 1.055, .185, .145), (.28, -.24, .91, .14),
    (.285, -.285, .80, .115),
], RED, 8)
tube("Shin", "Shin.L", [
    (.285, -.29, .865, .10), (.29, -.28, .80, .125),
    (.31, -.15, .655, .131, .106), (.35, .02, .47, .083),
    (.37, .16, .315, .093),
], COAL, 8)
tube("Hock and foot", "Boot.L", [
    (.367, .14, .36, .083), (.37, .17, .28, .095),
    (.39, .03, .145, .107, .083), (.40, -.105, .085, .14, .075),
    (.40, -.214, .078, .143, .070),
], COAL, 8)
for i in (-1, 0, 1):
    x = .40 + .093 * i
    tube("Toe", "Boot.L", [
        (x, -.16, .08, .056), (x + i * .013, -.245, .075, .06),
    ], COAL, 6)
    tube("Toe claw", "Boot.L", [
        (x + i * .013, -.225, .075, .06), (x + i * .02, -.293, .066, .052),
        (x + i * .027, -.37, .014, 0),
    ], GOLD, 6)

# Single, gently swept tail, rigged in two overlapping sections.
for name, owner, points, color in (
    ("Tail root", "Tail1", [(0, .145, 1.30, .105), (.055, .28, 1.24, .09),
                              (.19, .46, 1.23, .073), (.37, .72, 1.29, .056)], COAL),
    ("Tail curve", "Tail2", [(.35, .69, 1.28, .061), (.51, .91, 1.40, .051),
                               (.55, 1.04, 1.48, .048), (.56, 1.15, 1.61, .042),
                               (.53, 1.24, 1.75, .037), (.49, 1.26, 1.86, .032),
                               (.45, 1.25, 1.93, .029)], COAL),
    ("Tail spear", "Tail2", [(.455, 1.25, 1.91, .036), (.412, 1.22, 2.00, .118, .057),
                               (.365, 1.12, 2.13, .08, .04), (.29, .98, 2.26, 0)], GOLD),
):
    node(uneven(tube(name, owner, points, color, 6 if color == COAL else 4)), "Tail")

BONES = {
    "Pelvis": (None, (0, 0, 1.30)),
    "Spine": ("Pelvis", (0, 0, 1.37)),
    "Head": ("Spine", (0, -.27, 2.11)),
    "Tail1": ("Pelvis", (0, .145, 1.30)),
    "Tail2": ("Tail1", (.37, .72, 1.29)),
}
for name, parent, joint in (
    ("Shoulder", "Spine", SHOULDER), ("Elbow", "Shoulder", ELBOW),
    ("Grip", "Elbow", WRIST), ("Thigh", "Pelvis", HIP),
    ("Shin", "Thigh", KNEE), ("Boot", "Shin", ANKLE),
):
    for side, sign in ((".L", 1), (".R", -1)):
        BONES[name + side] = (parent + side if parent + ".L" in BONES else parent,
                              (joint[0] * sign, joint[1], joint[2]))


def angle(a, b):
    return atan2(b[1] - a[1], a[2] - b[2])


THIGH = hypot(KNEE[1] - HIP[1], KNEE[2] - HIP[2])
SHIN = hypot(ANKLE[1] - KNEE[1], ANKLE[2] - KNEE[2])
THIGH0, SHIN0 = angle(HIP, KNEE), angle(KNEE, ANKLE)


def plant(pose, side, back=0, lift=0, sink=0, pitch=0):
    """Analytic two-link leg pose. The metatarsal pad stays level during stance."""
    y = ANKLE[1] - HIP[1] + back
    down = HIP[2] - ANKLE[2] - sink - lift
    reach = hypot(y, down)
    assert reach < THIGH + SHIN, f"Unreachable foot: {reach:.3f}"
    thigh = atan2(y, down) - acos(max(-1, min(1, (THIGH**2 + reach**2 - SHIN**2) / (2 * THIGH * reach))))
    shin = atan2(y - THIGH * sin(thigh), down - THIGH * cos(thigh))
    pose("Thigh" + side, degrees(thigh - THIGH0))
    pose("Shin" + side, degrees(shin - SHIN0 - thigh + THIGH0))
    pose("Boot" + side, pitch - degrees(shin - SHIN0))


def alert(pose, sink=.095, breath=0, sway=0):
    pose("Pelvis", move=(0, 0, -sink))
    pose("Spine", 12 + 3 * breath, 3 * sway, 7)
    pose("Head", -25 - 2 * breath, -2 * sway, -7)
    for side, sign in ((".L", 1), (".R", -1)):
        plant(pose, side, back=.34 * sign, sink=sink, lift=.006)
        pose("Shoulder" + side, -18 + 10 * sign + 3 * sway, -sign * 13)
        pose("Elbow" + side, -24 + 6 * sign + 2 * breath)
        pose("Grip" + side, -7, 0, 4 * sign + 3 * sway)
    pose("Tail1", -4, 0, 6 * sway)
    pose("Tail2", -3, 0, 13 * sway)


def idle(pose, t):
    wave = 2 * pi * t
    breath, sway = sin(wave), sin(wave - .7) + sin(.7)
    alert(pose, .095 + .023 * breath, breath, sway)


def walk(pose, t):
    # One full running stride in a second. Alternating 1.32-tile ground contacts.
    wave = 2 * pi * t
    sink = .15 + .035 * cos(2 * wave)
    pose("Pelvis", move=(0, 0, -sink))
    pose("Spine", 48 + 3 * cos(2 * wave), 3 * sin(wave), 8 * cos(wave))
    pose("Head", -51 - 2 * cos(2 * wave), 0, -6 * cos(wave))
    for side, sign, phase in ((".L", 1, t), (".R", -1, (t + .5) % 1)):
        if phase <= .50:
            back = -.57 + 1.32 * phase / .50
            plant(pose, side, back=back, lift=.022, sink=sink)
        else:
            swing = (phase - .50) / .50
            back = .75 - 1.32 * swing
            plant(pose, side, back=back, lift=.022 + .34 * sin(pi * swing), sink=sink,
                  pitch=17 * sin(2 * pi * swing) * sin(pi * swing))
        pose("Shoulder" + side, 22 + sign * 8 * cos(wave), sign * 4)
        pose("Elbow" + side, 2 + sign * 6 * sin(wave))
        pose("Grip" + side, -12, sign * 7, sign * 4)
    pose("Tail1", -22, 0, -12 * cos(wave))
    pose("Tail2", -31, 0, -17 * cos(wave - .7))


def ease(t):
    return t * t * (3 - 2 * t)


def attack(pose, t, sign):
    # Keep the planted lunge under a nine-pose claw slash.
    times = (0, .25, .50, .625, 1)
    k = max(i for i in range(4) if t >= times[i])
    f = ease((t - times[k]) / (times[k + 1] - times[k]))

    def blend(*values):
        return (1 - f) * values[k] + f * values[k + 1]

    def sweep(*values):
        i = min(7, int(t * 8))
        u = ease(t * 8 - i)
        return (1 - u) * values[i] + u * values[i + 1]

    sink = blend(.095, .14, .18, .20, .095)
    advance = blend(0, .06, -.17, -.13, 0)
    pose("Pelvis", move=(0, advance, -sink))
    # Frames 4–6 load the side of the body with the claw above shoulder height.
    # The torso opens through the target at 8, then leads the arm across at 10–12.
    pose("Spine", sweep(12, 4, -6, -10, 25, 34, 24, 17, 12), 0,
         sweep(7, sign * 18, sign * 36, sign * 44, -sign * 12, -sign * 38, -sign * 45, -sign * 16, 7))
    pose("Head", sweep(-25, -15, -8, -5, -31, -40, -34, -28, -25), 0,
         sweep(-7, -sign * 16, -sign * 30, -sign * 37, sign * 12, sign * 30, sign * 37, sign * 13, -7))
    for side, s in ((".L", 1), (".R", -1)):
        striking = s == sign
        if striking:
            step = blend(.34 * s, .34 * s, -.59, -.59, .34 * s)
            lift = .10 * sin(pi * f) if k == 1 else 0
            if t >= .50:
                # First withdraw the reaching foot, then close the rear stance.
                u = min(1, (t - .50) / .25)
                step = -.59 + (.34 * s + .59) * ease(u)
                lift = .10 * sin(pi * u)
        else:
            step = blend(.34 * s, .61, .61, .61, .34 * s)
            lift = .07 * sin(pi * f) if k == 0 else 0
            if t >= .625:
                u = max(0, (t - .75) / .25)
                step = .61 + (.34 * s - .61) * ease(u)
                lift = .08 * sin(pi * u)
        plant(pose, side, back=step - advance, lift=.012 + lift, sink=sink)
        base = -18 + 10 * s
        if striking:
            pose("Shoulder" + side, sweep(base, 12, 22, -7, -107, -96, -55, -32, base),
                 s * sweep(-13, -70, -90, -92, 6, 40, 45, 10, -13),
                 s * sweep(0, 10, -18, -24, -8, -21, -22, -10, 0))
            elbow = (sweep(-24 + 6 * s, -22, -15, -8, -5, -20, -40, -25, -24 + 6 * s),
                     s * sweep(0, -5, -10, -8, 0, 12, 10, 4, 0), 0)
            grip = (sweep(-7, -4, 2, 4, 12, 17, -4, -9, -7),
                    s * sweep(0, -5, -7, -6, 12, 10, 5, 0, 0),
                    s * sweep(4, 8, 8, 7, -25, -20, -10, 0, 4))
            roll = -s * sweep(0, 135, 165, 157, 86, 47, 18, 12, 0)
            slash_grip(pose, side, s, elbow, grip, roll)
        else:
            pose("Shoulder" + side, sweep(base, -22, -30, -32, 35, 38, 17, -4, base),
                 -s * sweep(13, 19, 28, 29, 22, 16, 18, 15, 13))
            pose("Elbow" + side, sweep(-24 + 6 * s, -27, -34, -35, 0, -8, -19, -24, -24 + 6 * s))
            pose("Grip" + side, sweep(-7, -12, -15, -15, -7, -5, -7, -7, -7), 0, 4 * s)
    pose("Tail1", sweep(-4, -3, 0, 3, -23, -20, -12, -8, -4), 0,
         sign * sweep(0, -8, -16, -22, 17, 29, 21, 10, 0))
    pose("Tail2", sweep(-3, 0, 6, 8, -28, -25, -16, -9, -3), 0,
         sign * sweep(0, -10, -19, -28, 23, 36, 27, 11, 0))


def slash_grip(pose, side, sign, elbow, grip, roll):
    """Twist along the arm and palm so the hooked tips lead the cut."""
    from math import radians
    from mathutils import Euler, Quaternion

    forearm = Vector((sign * (WRIST[0] - ELBOW[0]), WRIST[1] - ELBOW[1],
                      WRIST[2] - ELBOW[2])).normalized()
    palm = Vector((sign * .05, -.16, -1)).normalized()
    base_elbow = Euler(tuple(radians(a) for a in elbow), "XYZ")
    base_grip = Euler(tuple(radians(a) for a in grip), "XYZ")
    twist = Quaternion(forearm, radians(roll * .48))
    hand_roll = Quaternion(palm, radians(roll))
    upper = (base_elbow.to_quaternion() @ twist).to_euler("XYZ", base_elbow)
    lower = (twist.inverted() @ base_grip.to_quaternion() @ hand_roll).to_euler("XYZ", base_grip)
    pose("Elbow" + side, *(degrees(a) for a in upper))
    pose("Grip" + side, *(degrees(a) for a in lower))


def cast(pose, t):
    rise = ease(min(1, t * 3, (1 - t) * 3))
    sink = .095 + .11 * rise
    pose("Pelvis", move=(0, 0, -sink))
    pose("Spine", 12 - 26 * rise, 0, 7 * (1 - rise))
    pose("Head", -25 - 8 * rise, 0, -7 * (1 - rise))
    for side, sign in ((".L", 1), (".R", -1)):
        plant(pose, side, back=.34 * sign, sink=sink, lift=.006)
        pose("Shoulder" + side, (-18 + 10 * sign) * (1 - rise) - 35 * rise, -sign * (13 + 98 * rise))
        pose("Elbow" + side, (-24 + 6 * sign) * (1 - rise) - 24 * rise)
        pose("Grip" + side, -7 + 37 * rise, 0, 4 * sign)
    pose("Tail1", -4 - 9 * rise, 0, 8 * rise * sin(6 * pi * t))
    pose("Tail2", -3 + 15 * rise, 0, 12 * rise * sin(6 * pi * t))


def build(slug):
    finish(slug, [RED, WINE, COAL, GOLD, YELLOW, IVORY],
           max_triangles=3000, bones=BONES,
           clips={"Idle": (48, idle), "Walk": (24, walk),
                  "Hit": (16, lambda pose, t: attack(pose, t, 1)),
                  "HitRight": (16, lambda pose, t: attack(pose, t, -1)),
                  "Cast": (24, cast)},
           nodes={"Spikes": (None, (0, 0, 0)), "Tail": (None, (0, 0, 0))})


if __name__ == "__main__":
    build("nightstalker")

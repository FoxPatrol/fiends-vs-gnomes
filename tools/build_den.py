"""Build the four animated Pit props. Coordinates are right, forward, up in tiles."""

from math import cos, pi, sin, tau
from pathlib import Path

import bmesh
import bpy
from mathutils import Euler

ink, iron, plum, wine, red = "251a30", "434055", "59203a", "9c2145", "ed4051"
wood, oak, gold, amber, light = "66332b", "ae5733", "ffb324", "b45414", "ffdf69"
bone, mint, teal, white = "ffe4ad", "50ffbe", "148883", "c1ffea"
parts = {}
durations = {"imp-bazaar": 8, "heartwell": 4, "claw-rack": 4, "fang-vault": 6}
fps = 24


def part(name="Base", x=0, y=0, z=0):
    """Continue a rigid island. Each moving island pivots about its attachment."""
    global verts, faces, colors
    verts, faces, colors, _ = parts.setdefault(name, ([], [], [], (x, -y, z)))


def loft(rows, paint):
    """Join closed contours. Each band can carry a different paint."""
    start = len(verts)
    n = len(rows[0])
    faces.append(list(range(start, start + n)))
    colors.append(paint if isinstance(paint, str) else paint[0])
    for k, row in enumerate(rows):
        verts.extend((x, -y, z) for x, y, z in row)
        if k:
            for i in range(n):
                a, b = start + i, start + (i + 1) % n
                faces.append([a, b, b + n, a + n])
                colors.append(paint if isinstance(paint, str) else paint[k - 1])
            start += n
    faces.append(list(reversed(range(start, start + n))))
    colors.append(paint if isinstance(paint, str) else paint[-1])


def rings(profile, paint, n=8):
    angles = [(i + 0.5) * 2 * pi / n for i in range(n)]
    loft(
        [
            [(x + r * cos(a), y + (depth[0] if depth else r) * sin(a), z) for a in angles]
            for x, y, z, r, *depth in profile
        ],
        paint,
    )


def box(x, y, z, w, d, h, c):
    loft(
        [
            [(x + i * w / 2, y + j * d / 2, z + k * h / 2) for i, j in [(-1, -1), (1, -1), (1, 1), (-1, 1)]]
            for k in (-1, 1)
        ],
        c,
    )


def gem(x, y, z, r, h, c):
    rings([(x, y, z - h, 0.008), (x, y, z, r), (x, y, z + h, 0.008)], c, 5)


def shield(x, y, z, w, h, c, tilt=0.25):
    outline = [(-1, 0.55), (-0.6, 1), (0.6, 1), (1, 0.55), (0.78, -0.46), (0, -1), (-0.78, -0.46)]
    loft(
        [
            [(x + i * w * s, y + b - j * h * tilt, z + j * h * s) for i, j in outline]
            for s, b in [(0.85, -0.12), (1, 0), (0.72, 0.1)]
        ],
        c,
    )


def horns(x, y, z, scale):
    for side in (-1, 1):
        rings(
            [
                (side * (x + a * scale), y, z + h * scale, r * scale)
                for a, h, r in [
                    (0, 0, 0.2),
                    (0.08, 0.26, 0.23),
                    (0.1, 0.34, 0.23),
                    (0.18, 0.7, 0.18),
                    (0.11, 1.05, 0.13),
                    (-0.06, 1.3, 0.09),
                    (-0.34, 1.53, 0.007),
                ]
            ],
            [ink, gold, ink, "392234", "492536", gold],
            7,
        )


def heartwell():
    rings(
        [
            (0, 0, 0, 1.2),
            (0, 0, 0.12, 1.36),
            (0, 0, 0.25, 1.33),
            (0, 0, 0.32, 1.23),
            (0, 0, 0.55, 1.27),
            (0, 0, 0.58, 1.38),
            (0, 0, 0.74, 1.38),
            (0, 0, 0.78, 1.31),
            (0, 0, 0.78, 1.06),
            (0, 0, 0.55, 0.99),
        ],
        [iron, ink, plum, wine, ink, plum, wine, "b63a58", ink],
        12,
    )
    rings(
        [
            (0, 0, 0.57, 1),
            (0, 0, 0.68, 1.02),
            (0, 0, 0.69, 0.79),
            (0, 0, 0.71, 0.71),
            (0, 0, 0.72, 0.44),
            (0, 0, 0.76, 0.35),
            (0, 0, 0.85, 0.14),
            (0, 0, 1.13, 0.025),
        ],
        [teal, "26ba9c", mint, "35dca5", white, mint, white],
        16,
    )
    horns(1.08, -0.25, 0.7, 1.04)
    for i in range(6):
        a = i * pi / 3
        gem(1.31 * sin(a), 1.31 * cos(a), 0.48, 0.13, 0.21, gold)
    part("Heart", 0, 0, 2.14)
    # Incline the heart toward the overhead camera.
    outline = [
        (0, 0.29),
        (0.2, 0.48),
        (0.46, 0.45),
        (0.61, 0.24),
        (0.54, -0.02),
        (0, -0.61),
        (-0.54, -0.02),
        (-0.61, 0.24),
        (-0.46, 0.45),
        (-0.2, 0.48),
    ]
    loft(
        [
            [(x * s, -0.82 * z * s + b, 2.14 + 0.79 * z * s + b) for x, z in outline]
            for s, b in [(0.7, -0.18), (1, 0), (0.73, 0.14), (0.24, 0.23)]
        ],
        ["169476", "34ecc0", mint],
    )
    for i in (-1, 1):
        gem(i * 0.67, 0.15, 1.56, 0.08, 0.14, mint)

    # Float the bubbles off the surface. The steam curls are translucent.
    for i in range(6):
        part(f"Bubble{i}")
        rings(
            [(0, 0, -0.14, 0.04), (0, 0, -0.04, 0.15), (0, 0, 0.07, 0.14), (0, 0, 0.14, 0.065)],
            ["28cebb", "93ffed", "efffff"],
            7,
        )
        gem(-0.055, 0.07, 0.103, 0.05, 0.046, "ffffff")
    for i in range(4):
        part(f"Steam{i}")
        rings(
            [
                (0.1 * sin(k * 0.84), 0.065 * cos(k * 0.78), k * 0.14, 0.009 + 0.132 * sin(k * pi / 10))
                for k in range(11)
            ],
            "cefff4",
            6,
        )


def brow(x, z):
    """Surface point of the imp's octagonal head. Without x, the corner beside its front facet."""
    low, high = ((0.5, 1.34, 0.43), (0.46, 1.59, 0.48)) if z < 1.59 else ((0.46, 1.59, 0.48), (0.39, 1.82, 0.31))
    u = (z - low[1]) / (high[1] - low[1])
    y, r = (low[k] + u * (high[k] - low[k]) for k in (0, 2))
    corner, front = r * sin(pi / 8), r * cos(pi / 8)
    x = corner if x is None else x
    return x, y + front - max(0, x - corner)


def bazaar():
    for side in (-1, 1):
        x = side * 1.3
        box(x, 0, 1.22, 0.21, 0.23, 2.44, wood)
        box(x, 0, 0.17, 0.38, 0.43, 0.34, ink)
        box(x, 0, 2.18, 0.29, 0.29, 0.13, gold)
        rings(
            [
                (x, 0.4, 1.31, 0.04),
                (x, 0.4, 1.5, 0.19),
                (x, 0.4, 1.76, 0.14),
                (x, 0.4, 1.88, 0.055),
                (x, 0.4, 2.2, 0.025),
            ],
            [amber, "ffdb43", amber, ink],
            6,
        )
        box(x, 0.26, 2.18, 0.08, 0.36, 0.08, ink)
    horns(1.3, -0.46, 2.29, 0.79)
    # Draped striped awning and its scalloped valance.
    for i in range(-3, 4):
        rows = []
        for x in [(i - 0.5) * 0.4, i * 0.4, (i + 0.5) * 0.4]:
            z = 2.16 + 0.2 * x * x
            rows.append(
                [
                    (x, -0.96, z),
                    (x, -0.46, z + 0.21),
                    (x, 0.26, z),
                    (x, 0.29, z - (0.27 if x == i * 0.4 else 0.18)),
                    (x, 0.18, z - 0.13),
                    (x, -0.46, z + 0.08),
                ]
            )
        loft(rows, red if i % 2 else wine)
    box(0, 0.62, 0.44, 2.67, 0.67, 0.85, wood)
    for i in range(-3, 4):
        box(i * 0.37, 0.955, 0.49, 0.35, 0.06, 0.65, oak if i % 2 else "974329")
    box(0, 0.57, 0.89, 2.94, 1, 0.16, oak)
    box(0, 0.52, 0.11, 2.8, 1.04, 0.18, ink)
    shield(0, 1.04, 0.55, 0.38, 0.46, wine, 0)
    gem(0, 1.16, 0.55, 0.15, 0.22, gold)
    for x, y, count in [(-0.98, 0.63, 4), (-0.73, 0.85, 2)]:
        for i in range(count):
            z = 0.97 + i * 0.092
            rings([(x, y, z, 0.17), (x, y, z + 0.065, 0.17), (x, y, z + 0.09, 0.15)], [gold, light])
    rings(
        [
            (0.92, 0.72, 0.97, 0.15),
            (0.92, 0.72, 1.13, 0.22),
            (0.92, 0.72, 1.32, 0.09),
            (0.92, 0.72, 1.41, 0.09),
            (0.92, 0.72, 1.51, 0.1),
        ],
        [wine, red, bone, wood],
    )
    part("Imp", 0, 0.5, 1.04)
    # Merchant peeking over the counter.
    rings([(0, 0.22, -0.1, 0.35), (0, 0.22, 0.71, 0.35), (0, 0.22, 1.29, 0.28)], plum)
    rings(
        [
            (0, 0.58, 1.09, 0.16),
            (0, 0.5, 1.34, 0.43),
            (0, 0.46, 1.59, 0.48),
            (0, 0.39, 1.82, 0.31),
            (0, 0.4, 1.88, 0.09),
        ],
        [plum, wine, red, wine],
    )
    for i in (-1, 1):
        rings(
            [(i * 0.32, 0.49, 1.29, 0.09), (i * 0.45, 0.45, 1.47, 0.17), (i * 0.78, 0.35, 1.65, 0.008)],
            wine,
            5,
        )
        rings(
            [(i * 0.25, 0.44, 1.62, 0.17), (i * 0.4, 0.47, 1.83, 0.12), (i * 0.48, 0.6, 2.03, 0.005)], ink, 6
        )
        # Fold each eye around the corner between the front and side facets of the head.
        for grow, lift, c in [(0.035, 0.012, ink), (0, 0.03, light)]:
            rows = []
            for x, low, high in [(0.03 - grow / 2, 1.6, 1.63), (None, 1.6, 1.72), (0.3 + grow, 1.7, 1.76)]:
                edge = [(z, *brow(x, z)) for z in (low - grow, high + grow)]
                rows.append(
                    [(i * a, y + lift, z) for z, a, y in edge]
                    + [(i * a, y - 0.06, z) for z, a, y in reversed(edge)]
                )
            loft(rows, c)
        # Paws stay planted even when the merchant rises out of his collar.
        part()
        rings(
            [(i * 0.26, 0.27, 0.87, 0.115), (i * 0.36, 0.42, 1.08, 0.105), (i * 0.44, 0.65, 1.12, 0.075)],
            plum,
            6,
        )
        rings(
            [(i * 0.44, 0.65, 0.98, 0.14), (i * 0.44, 0.65, 1.11, 0.12), (i * 0.44, 0.65, 1.18, 0.04)], red, 6
        )
        for k in (-1, 0, 1):
            x = i * 0.44 + k * 0.079
            rings([(x, 0.89, 0.98, 0.006), (x, 0.76, 1.09, 0.047)], gold, 5)
        part("Imp")
        rings([(i * 0.115, 0.79, 1.1, 0.005), (i * 0.115, 0.855, 1.26, 0.045)], bone, 5)

    # The broad rounded tip rolls down over the lip of the stall.
    part("Tongue", 0, 0.83, 1.33)
    loft(
        [
            [(x + r * cos(a), y, z + h * sin(a)) for a in [k * tau / 10 for k in range(10)]]
            for x, y, z, r, h in [
                (0, 0.8, 1.32, 0.11, 0.05),
                (0, 1.08, 1.32, 0.18, 0.085),
                (0.045, 1.38, 1.29, 0.21, 0.08),
                (0.09, 1.64, 1.14, 0.225, 0.1),
                (0.105, 1.83, 0.94, 0.18, 0.09),
                (0.1, 1.91, 0.91, 0.08, 0.04),
            ]
        ],
        ["ac1647", "ff4475", "ff6092", "ff4075", "ff839d"],
    )


def rack():
    box(0, 0, 1.65, 2.7, 0.22, 0.23, oak)
    for i in (-1, 1):
        part()
        x = i * 1.3
        box(x, 0, 0.97, 0.23, 0.28, 1.94, wood)
        box(x, 0, 0.14, 0.49, 0.62, 0.28, iron)
        box(x, 0, 1.85, 0.33, 0.36, 0.25, ink)
        gem(x, 0, 2, 0.22, 0.22, gold)
        x = i * 0.82
        part("Left" if i < 0 else "Right", x, 0.15, 1.65)
        box(x, 0.15, 1.54, 0.12, 0.19, 0.52, gold)
        rings(
            [(x, 0.25, 0.83, 0.28), (x, 0.22, 1.19, 0.34), (x, 0.21, 1.4, 0.27), (x, 0.21, 1.48, 0.27)],
            [ink, iron, plum],
        )
        gem(x, 0.55, 1.2, 0.11, 0.14, gold)
        for k in (-1, 0, 1):
            a = x + k * 0.21
            rings(
                [
                    (a + k * 0.08, 0.61, 0.12 + abs(k) * 0.1, 0.006),
                    (a + k * 0.06, 0.73, 0.49, 0.08),
                    (a, 0.61, 0.85, 0.12),
                    (a, 0.43, 1.06, 0.105),
                ],
                [amber, gold, light],
                6,
            )
    part()
    box(0, 0.1, 1.59, 0.21, 0.21, 0.5, ink)
    shield(0, 0.18, 0.84, 0.36, 0.75, wine)
    for j in range(3):
        shield(0, 0.32 + j * 0.055, 0.72 + j * 0.29, 0.34 + j * 0.04, 0.39, [plum, wine, "bf3151"][j])
    gem(0, 0.56, 1.34, 0.16, 0.22, gold)


def vault():
    box(0, 0, 0.4, 1.94, 1.24, 0.76, plum)
    box(0, 0, 0.12, 2.04, 1.33, 0.24, ink)
    box(0, 0, 0.7, 2.08, 1.34, 0.18, wine)
    box(0, -0.56, 0.9, 1.75, 0.28, 0.44, ink)
    box(0, -0.02, 0.94, 1.84, 0.99, 0.59, ink)
    for i in (-1, 1):
        part()
        box(i * 0.8, 0.02, 0.4, 0.21, 1.34, 0.67, iron)
        for x in (0.47, 0.74):
            rings([(i * x, 0.52, 0.73, 0.115), (i * x, 0.55, 1.08, 0.007)], bone, 5)
        part("Lid", 0, -0.7, 0.89)
        rings([(i * 0.71, 0.9, 0.99, 0.008), (i * 0.67, 0.53, 1.66, 0.156)], bone, 6)
        rings([(i * 0.71, -0.19, 1.56, 0.16), (i * 0.79, -0.26, 2.04, 0.008)], bone, 6)
        rings(
            [(i * 0.35, 0.62, 1.21, 0.03), (i * 0.35, 0.59, 1.39, 0.17), (i * 0.35, 0.55, 1.54, 0.11)],
            gold,
            6,
        )
    box(0, 0.35, 1.43, 1.41, 0.4, 0.36, ink)
    for x, w, c, h in [(0, 2, wine, 0), (-0.8, 0.23, iron, 0.045), (0.8, 0.23, iron, 0.045)]:
        loft(
            [
                [
                    (a, y, z + h)
                    for y, z in [
                        (-0.7, 0.89),
                        (-0.74, 1.29),
                        (-0.49, 1.64),
                        (-0.1, 1.83),
                        (0.34, 2.01),
                        (0.52, 1.8),
                        (0.53, 1.61),
                    ]
                ]
                for a in (x - w / 2, x + w / 2)
            ],
            c,
        )
    gem(0, 0.54, 1.81, 0.21, 0.26, gold)
    part()
    box(-0.12, 0.73, 0.56, 0.4, 0.18, 0.43, gold)
    box(-0.12, 0.84, 0.56, 0.104, 0.05, 0.22, ink)
    part("Loll", 0.26, 0.45, 1.02)
    rings(
        [
            (0.3, 1.12, 0.27, 0.09),
            (0.32, 1, 0.41, 0.19),
            (0.31, 0.9, 0.8, 0.21),
            (0.26, 0.67, 0.98, 0.22, 0.31),
            (0.26, 0.45, 1.02, 0.16, 0.22),
        ],
        [wine, red, red, wine],
    )


def material(steam):
    mat = bpy.data.materials.new("Forge paint")
    mat.use_nodes = True
    attr = mat.node_tree.nodes.new("ShaderNodeVertexColor")
    attr.layer_name = "Paint"
    mat.node_tree.links.new(
        attr.outputs["Color"], mat.node_tree.nodes["Principled BSDF"].inputs["Base Color"]
    )
    if steam:
        mat.name = "Vapour"
        mat.node_tree.nodes["Principled BSDF"].inputs["Alpha"].default_value = 0.39
        mat.surface_render_method = "BLENDED"
    return mat


def make_part(name, data, mat):
    verts, faces, colors, pivot = data
    verts = [tuple(a - b for a, b in zip(v, pivot)) for v in verts]
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(verts, [], faces)
    paint = mesh.color_attributes.new(name="Paint", type="BYTE_COLOR", domain="CORNER")
    for poly, color in zip(mesh.polygons, colors, strict=True):
        for loop in poly.loop_indices:
            paint.data[loop].color_srgb = tuple(v / 255 for v in bytes.fromhex(color)) + (1,)
    bm = bmesh.new()
    bm.from_mesh(mesh)
    bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))
    bmesh.ops.triangulate(bm, faces=list(bm.faces))
    assert all(f.calc_area() > 1e-9 for f in bm.faces)
    bm.to_mesh(mesh)
    bm.free()
    mesh.materials.append(mat)
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    bpy.context.view_layer.objects.active = obj
    obj.select_set(True)
    obj.location = pivot
    return obj


def pulse(t, start, end, ease):
    x = max(0, min(1, (t - start) / ease, (end - t) / ease))
    return x * x * (3 - 2 * x)


def key(obj, frame, *channels):
    for channel in channels:
        obj.keyframe_insert(channel, frame=frame)


def animate(slug, nodes, frame):
    t = frame / fps
    if slug == "imp-bazaar":
        imp, tongue = nodes["Imp"], nodes["Tongue"]
        tease = pulse(t, 1.32, 2.92, 0.26)
        imp.location.z = 1.04 + 0.04 * sin(pi * t) + 0.125 * tease
        imp.rotation_euler.z = 0.18 * sin(t * tau / 4) * (1 - tease)
        imp.rotation_euler.y = 0.07 * sin(t * pi) + 0.13 * tease
        key(imp, frame, "location", "rotation_euler")
        reach = pulse(t, 1.53, 2.77, 0.19)
        tongue.scale = (0.04 + 0.96 * reach, 0.01 + 1.23 * reach, 0.05 + 0.95 * reach)
        tongue.rotation_euler.z = 0.23 * sin(t * tau * 2.5) * reach
        tongue.rotation_euler.x = 0.1 * cos(t * tau * 3) * reach
        key(tongue, frame, "scale", "rotation_euler")
    elif slug == "heartwell":
        heart = nodes["Heart"]
        heart.location.z = 2.14 + 0.15 * sin(t * pi)
        heart.rotation_euler.z = 0.18 * sin(t * tau / 4)
        key(heart, frame, "location", "rotation_euler")
        for i in range(6):
            bubble = nodes[f"Bubble{i}"]
            u = (t / (1 if i % 2 else 2) + i / 6) % 1
            a = i * tau / 6 + 0.22 * sin(t * pi)
            r = 0.56 + 0.12 * cos(i * pi)
            bubble.location = (r * cos(a), r * sin(a), 0.61 + 0.82 * u * u)
            scale = 0.001 + (0.78 + 0.27 * sin(i * 4)) * pulse(u, 0, 0.93, 0.14)
            bubble.scale = (scale, scale, scale)
            key(bubble, frame, "location", "scale")
        for i in range(4):
            steam = nodes[f"Steam{i}"]
            u = (t / 2 + i / 4) % 1
            side = 1 if i % 2 else -1
            steam.location = (side * (0.54 + 0.5 * u), -0.2 + 0.29 * sin(i * 2), 0.73 + u * 0.88)
            steam.rotation_euler.z = side * u * 3
            scale = 0.001 + sin(pi * u)
            steam.scale = (scale, scale, scale)
            key(steam, frame, "location", "rotation_euler", "scale")
    elif slug == "claw-rack":
        for i, name in enumerate(["Left", "Right"]):
            hook = nodes[name]
            wave = t * pi + i * 0.88
            hook.rotation_euler.x = 0.145 * sin(wave) + 0.04 * sin(wave * 2)
            hook.rotation_euler.y = 0.072 * sin(t * tau / 4 + i * 0.62)
            key(hook, frame, "rotation_euler")
    else:
        lid, tongue = nodes["Lid"], nodes["Loll"]
        yawn = pulse(t, 2.4, 4.2, 0.72)
        lid.rotation_euler.x = -0.048 * sin(t * pi) - 0.32 * yawn + 0.134 * pulse(t, 4.05, 4.51, 0.19)
        tongue.rotation_euler.x = 0.08 * sin(t * pi) - 0.26 * yawn
        tongue.rotation_euler.z = 0.12 * sin(t * pi * 2) * yawn
        key(lid, frame, "rotation_euler")
        key(tongue, frame, "rotation_euler")


def export(slug, build):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.name = "Idle"
    scene.render.fps = fps
    scene.frame_start = 0
    scene.frame_end = durations[slug] * fps
    parts.clear()
    part()
    build()
    paint = material(False)
    steam = material(True) if slug == "heartwell" else None
    nodes = {
        name: make_part(name, data, steam if name.startswith("Steam") else paint)
        for name, data in parts.items()
    }
    if slug == "imp-bazaar":
        imp, tongue = nodes["Imp"], nodes["Tongue"]
        tongue.location -= imp.location
        tongue.parent = imp
        imp.scale = (0.8, 0.8, 0.8)
    for frame in range(scene.frame_end + 1):
        animate(slug, nodes, frame)
    for obj in nodes.values():
        if obj.animation_data:
            obj.animation_data.action.name = f"Idle_{obj.name}"
    scene.frame_set(0)
    for area in bpy.context.screen.areas:
        if area.type == "VIEW_3D":
            view = area.spaces.active
            view.shading.color_type = "VERTEX"
            view.overlay.show_overlays = False
            view.region_3d.view_distance = 5
            view.region_3d.view_location = (0, 0, 1)
            view.region_3d.view_rotation = Euler((0.91, 0, 0.31)).to_quaternion()
    bpy.context.preferences.filepaths.save_version = 0
    folder = Path.cwd() / "art" / slug
    folder.mkdir(exist_ok=True)
    bpy.ops.wm.save_as_mainfile(filepath=str(folder / "source.blend"))
    bpy.ops.export_scene.gltf(
        filepath=str(Path.cwd() / "src/client/models" / f"{slug}.glb"),
        export_format="GLB",
        export_vertex_color="MATERIAL",
        export_animations=True,
        export_animation_mode="SCENE",
        export_anim_scene_split_object=False,
        export_frame_range=True,
        export_force_sampling=True,
    )


for name, builder in [
    ("heartwell", heartwell),
    ("imp-bazaar", bazaar),
    ("claw-rack", rack),
    ("fang-vault", vault),
]:
    export(name, builder)

"""Run in Blender 4.5 from the project root via blender_mcp.py."""

from math import sin, cos, pi, radians
from pathlib import Path
import bpy
from mathutils import Vector, Euler

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.fps = 24
root = Path.cwd()
verts, faces, colors, weights, joints = [], [], [], {}, {}
skin, dark, scarlet, nose = "ce4335", "812435", "ed6040", "a83232"
iron, edge, steel, shadow = "263149", "65758a", "9daeb5", "151422"
gold, amber, ivory, horn = "ffbd50", "b96b27", "ffebb0", "cb8945"
hide, wrap, cloth, red = "502330", "763539", "6c1933", "b12b36"


def joint(name, parent, x, d, z):
    joints[name] = (parent, (x, -d, z))
    weights[name] = []


def poly(ids, color):
    faces.append(ids)
    colors.append(color)


def loft(b, color, x, d, z, rings, n=8, rot=(0, 0, 0)):
    # Rings run from bottom to top. Positive depth faces the viewer.
    matrix = Euler(tuple(map(radians, rot))).to_matrix()
    start = len(verts)
    for k, ring in enumerate(rings):
        h, w, depth, dx, dd = (*ring, 0, 0)[:5]
        for j in range(n):
            angle = (j + 0.5) * 2 * pi / n
            point = Vector((dx + sin(angle) * w, -dd - cos(angle) * depth, h))
            weights[b].append(len(verts))
            verts.append(matrix @ point + Vector((x, -d, z)))
        a = start + k * n
        if not k:
            poly(
                list(reversed(range(a, a + n))),
                color if isinstance(color, str) else color[0],
            )
        else:
            for j in range(n):
                u, v = a + j, a + (j + 1) % n
                poly(
                    [u - n, v - n, v, u],
                    color if isinstance(color, str) else color[k - 1],
                )
    poly(list(range(a, a + n)), color if isinstance(color, str) else color[-1])


def oval(b, c, x, d, z, w, t, h, n=8, rot=(0, 0, 0)):
    loft(
        b,
        c,
        x,
        d,
        z,
        [
            (-h, 0.46 * w, 0.46 * t),
            (-0.34 * h, w, t),
            (0.4 * h, w, t),
            (h, 0.52 * w, 0.52 * t),
        ],
        n,
        rot,
    )


def band(b, c, x, d, z, w, t, h, n=8, rot=(0, 0, 0)):
    loft(b, c, x, d, z, [(-h / 2, w, t), (h / 2, w, t)], n, rot)


def block(b, c, x, d, z, w, t, h, rot=(0, 0, 0)):
    band(b, c, x, d, z, w * 0.7071, t * 0.7071, h, 4, rot)


def fang(b, c, x, d, z, r, h, lean=0, forward=0, n=6):
    loft(
        b,
        c,
        x,
        d,
        z,
        [
            (0, r, r),
            (0.46 * h, r * 0.72, r * 0.73, lean * 0.32, forward * 0.35),
            (h, 0.008, 0.008, lean, forward),
        ],
        n,
    )


P, T, H = "Pelvis", "Spine", "Head"
joint(P, None, 0, 0, 1.02)
joint(T, P, 0, 0, 1.16)
joint(H, T, 0, 0.24, 2.01)
loft(
    T,
    [dark, skin, skin, scarlet, skin],
    0,
    0,
    0,
    [
        (1, 0.55, 0.44),
        (1.36, 0.63, 0.49),
        (1.68, 0.87, 0.59),
        (2.01, 1, 0.62, 0, -0.08),
        (2.27, 0.72, 0.54, 0, -0.12),
        (2.44, 0.36, 0.33, 0, -0.1),
    ],
    12,
)
loft(P, cloth, 0, 0, 0, [(0.75, 0.79, 0.55), (0.97, 0.72, 0.54), (1.21, 0.6, 0.47)], 12)
band(P, iron, 0, 0, 1.17, 0.73, 0.56, 0.21, 12)
for z in [1.06, 1.28]:
    band(P, amber, 0, 0, z, 0.74, 0.57, 0.038, 12)
block(P, gold, 0, 0.57, 1.17, 0.36, 0.11, 0.26)
block(P, shadow, 0, 0.64, 1.17, 0.2, 0.04, 0.16)
block(P, gold, 0, 0.67, 1.17, 0.11, 0.035, 0.11, (0, 45, 0))
loft(P, red, 0, 0.54, 0, [(0.51, 0.05, 0.05), (0.68, 0.33, 0.06), (1.07, 0.3, 0.06)], 4)
block(P, amber, 0, 0.596, 0.83, 0.14, 0.04, 0.14, (0, 45, 0))
# Heavy brow and projecting muzzle.
loft(
    H,
    [dark, skin, skin, scarlet],
    0,
    0.44,
    0,
    [
        (1.89, 0.38, 0.32),
        (2.12, 0.62, 0.48),
        (2.43, 0.68, 0.53),
        (2.69, 0.55, 0.48),
        (2.83, 0.32, 0.32),
    ],
    10,
)
oval(H, dark, 0, 0.83, 2.04, 0.55, 0.39, 0.3, 10)
oval(H, nose, 0, 0.97, 2.05, 0.48, 0.29, 0.2)
block(H, shadow, 0, 1.217, 2.104, 0.62, 0.055, 0.067)
oval(H, skin, 0, 1.005, 2.285, 0.28, 0.234, 0.16)
for s in [-1, 1]:
    oval(T, skin, s * 0.4, 0.39, 1.88, 0.47, 0.23, 0.275, 8, (0, -s * 12, 0))
    block(T, hide, s * 0.63, 0.455, 1.91, 0.145, 0.12, 0.74, (0, s * 21, s * 22))
    block(T, gold, s * 0.62, 0.535, 1.85, 0.19, 0.09, 0.07, (0, s * 21, 0))
    block(P, gold, s * 0.44, 0.448, 1.17, 0.075, 0.07, 0.07, (0, 0, s * 30))
    oval(H, shadow, s * 0.274, 0.89, 2.41, 0.2, 0.092, 0.122, 6, (0, -15 * s, 0))
    block(
        H, "ffdb46", s * 0.266, 0.98, 2.409, 0.235, 0.062, 0.081, (0, -17 * s, s * 15)
    )
    block(H, scarlet, s * 0.283, 0.939, 2.515, 0.46, 0.188, 0.107, (0, -18 * s, s * 14))
    oval(H, dark, s * 0.12, 1.207, 2.262, 0.055, 0.034, 0.035, 5)
    fang(H, ivory, s * 0.336, 1.14, 1.994, 0.095, 0.35, s * 0.04, 0.07)
    fang(H, [horn, ivory], s * 0.477, 0.355, 2.519, 0.174, 0.655, s * 0.298, -0.19, 8)
    band(H, amber, s * 0.51, 0.321, 2.62, 0.178, 0.177, 0.083, 8, (17, 22 * s, 0))
    fang(H, skin, s * 0.534, 0.393, 2.245, 0.123, 0.22, s * 0.35, -0.18)
    # Segmented legs, greaves, boots and toe caps.
    L, K, F = [
        "%s.%s" % (name, "L" if s > 0 else "R") for name in ["Thigh", "Shin", "Boot"]
    ]
    x = s * 0.41
    joint(L, P, x, 0, 0.96)
    joint(K, L, x, 0.075, 0.56)
    joint(F, K, x, 0, 0.19)
    oval(L, hide, x, 0, 0.745, 0.326, 0.343, 0.332)
    loft(
        K,
        iron,
        x,
        0,
        0,
        [(0.165, 0.218, 0.204), (0.445, 0.286, 0.28), (0.623, 0.258, 0.28)],
    )
    band(K, amber, x, 0, 0.438, 0.294, 0.29, 0.077)
    oval(K, edge, x, 0.24, 0.542, 0.208, 0.113, 0.171, 6)
    loft(
        F,
        hide,
        x,
        0.075,
        0,
        [(0.005, 0.305, 0.436), (0.125, 0.31, 0.445), (0.28, 0.266, 0.32, 0, -0.057)],
    )
    band(F, shadow, x, 0.075, 0.055, 0.321, 0.457, 0.102)
    oval(F, iron, x, 0.343, 0.162, 0.29, 0.214, 0.119, 6)
    A, E, W = [
        "%s.%s" % (name, "L" if s > 0 else "R")
        for name in ["Shoulder", "Elbow", "Grip"]
    ]
    x = s * 1.14
    joint(A, T, s * 0.865, 0, 2.013)
    joint(E, A, x, 0.015, 1.46)
    joint(W, E, x, 0.192, 1.015)
    oval(A, skin, s * 1.024, 0, 1.706, 0.355, 0.37, 0.474, 8, (0, -s * 19, 0))
    oval(E, skin, x, 0.091, 1.303, 0.332, 0.337, 0.368, 8, (-17, 0, 0))
    band(E, iron, x, 0.142, 1.228, 0.339, 0.341, 0.219, 8, (-17, 0, 0))
    for z, d in [(1.117, 0.181), (1.34, 0.107)]:
        band(E, gold, x, d, z, 0.353, 0.35, 0.069, 8, (-17, 0, 0))
    oval(W, nose, x, 0.226, 0.946, 0.32, 0.309, 0.276)
    for i in [-1, 0, 1]:
        block(W, skin, x + i * 0.132, 0.489, 0.937, 0.115, 0.126, 0.188)
    oval(W, skin, x - s * 0.205, 0.414, 1.039, 0.111, 0.145, 0.13, 6)
    # Twin layers of blued steel, brass lip and three spikes.
    loft(
        T,
        [iron, amber, iron, edge],
        s * 1.01,
        0,
        0,
        [
            (1.895, 0.506, 0.46),
            (1.973, 0.564, 0.539),
            (2.033, 0.573, 0.547),
            (2.295, 0.419, 0.443),
            (2.383, 0.244, 0.261),
        ],
        8,
        (0, 0, 0),
    )
    for i in [-1, 0, 1]:
        fang(
            T,
            [edge, steel],
            s * (1.053 + 0.26 * i),
            0.065,
            2.31 - 0.042 * abs(i),
            0.103,
            0.368 - 0.12 * abs(i),
            s * (0.071 + 0.098 * i),
            -0.025,
        )
        block(
            T,
            gold,
            s * (1.015 + 0.238 * i),
            0.496 - 0.06 * abs(i),
            2.112,
            0.065,
            0.044,
            0.065,
            (0, 45, 0),
        )
# Forged hammer with a wrapped haft and beveled striking faces.
B = "Hammer"
joint(B, "Grip.L", 1.14, 0.36, 0.96)
x, d = 1.14, 0.36
band(B, wrap, x, d, 1.351, 0.084, 0.085, 1.95)
for z in [0.41, 0.54, 1.274, 1.77, 1.9, 2.391]:
    band(B, gold, x, d, z, 0.111, 0.111, 0.072)
oval(B, iron, x, d, 0.33, 0.14, 0.14, 0.13, 6)
loft(
    B,
    [edge, steel, iron, edge, iron, steel, edge],
    x,
    d,
    2.176,
    [
        (z, w, w)
        for z, w in [
            (-0.54, 0.285),
            (-0.47, 0.365),
            (-0.32, 0.365),
            (-0.25, 0.285),
            (0.25, 0.285),
            (0.32, 0.365),
            (0.47, 0.365),
            (0.54, 0.285),
        ]
    ],
    8,
    (0, 90, 0),
)
block(B, iron, x, d, 2.176, 0.352, 0.648, 0.638)
for i in [-1, 1]:
    block(B, amber, x, d + i * 0.337, 2.176, 0.221, 0.05, 0.221, (0, 45, 0))
    block(B, gold, x, d + i * 0.37, 2.176, 0.13, 0.04, 0.13, (0, 45, 0))

# Ridge of charcoal hair, gold ear cuffs and a pair of ivory cheek markings.
for i in range(5):
    oval(
        H,
        shadow,
        0,
        0.49 - i * 0.147,
        2.85 - 0.018 * i * i,
        0.139,
        0.175,
        0.203,
        6,
        (15 + i * 11, 0, 0),
    )
for s in [-1, 1]:
    band(H, gold, s * 0.723, 0.301, 2.301, 0.056, 0.073, 0.165, 6, (0, 0, 0))
    for j in range(2):
        block(
            H,
            "ffae70",
            s * (0.473 + 0.077 * j),
            0.807 - 0.053 * j,
            2.284 - 0.034 * j,
            0.032,
            0.039,
            0.127,
            (0, 24 * s, 31 * s),
        )
    side = "L" if s > 0 else "R"
    for i in [-1, 0, 1]:
        block(
            "Elbow." + side,
            edge,
            s * (1.14 + i * 0.154),
            0.46 - abs(i) * 0.041,
            1.215,
            0.107,
            0.041,
            0.134,
            (-17, 0, s * i * 25),
        )
        block(
            "Boot." + side,
            edge,
            s * (0.41 + i * 0.145),
            0.506 - 0.031 * abs(i),
            0.155,
            0.095,
            0.068,
            0.056,
            (0, 0, s * i * 17),
        )
    block("Shin." + side, gold, s * 0.41, 0.35, 0.557, 0.099, 0.042, 0.099, (0, 45, 0))
    for j in [-1, 1]:
        band(
            B,
            amber,
            x + s * 0.407,
            d + j * 0.34,
            2.176,
            0.047,
            0.047,
            0.033,
            6,
            (90, 0, 0),
        )
    band(B, iron, x + s * 0.542, d, 2.176, 0.187, 0.187, 0.022, 8, (0, 90, 0))
    band(B, amber, x + s * 0.56, d, 2.176, 0.109, 0.109, 0.023, 4, (0, 90, 0))
    # Layered plates over the hips.
    for i in range(2):
        loft(
            P,
            [iron, edge],
            s * (0.647 + 0.041 * i),
            0,
            0.973 - 0.155 * i,
            [(-0.112, 0.161, 0.343), (-0.057, 0.162, 0.378), (0.077, 0.127, 0.352)],
            8,
        )
    for i in range(3):
        block(
            T,
            amber,
            s * (0.209 + 0.175 * i),
            -0.612 + 0.076 * i,
            1.915 - 0.089 * i,
            0.135,
            0.091,
            0.115,
            (0, -s * 19, -s * 17),
        )
for j in range(6):
    band(B, hide, x, d, 1.341 + j * 0.074, 0.095, 0.095, 0.045, 8, (0, 9, 0))
mesh = bpy.data.meshes.new("Ravager")
mesh.from_pydata(verts, [], faces)
mesh.update()
obj = bpy.data.objects.new("Crimson Ravager", mesh)
scene.collection.objects.link(obj)
palette = mesh.color_attributes.new(name="Paint", type="BYTE_COLOR", domain="CORNER")
for face, c in zip(mesh.polygons, colors):
    rgba = tuple(int(c[j : j + 2], 16) / 255 for j in [0, 2, 4]) + (1,)
    for i in face.loop_indices:
        palette.data[i].color_srgb = rgba
mat = bpy.data.materials.new("Forge paint")
mat.use_nodes = True
nodes = mat.node_tree.nodes
paint = nodes.new("ShaderNodeVertexColor")
paint.layer_name = "Paint"
mat.node_tree.links.new(
    paint.outputs["Color"], nodes["Principled BSDF"].inputs["Base Color"]
)
obj.data.materials.append(mat)
data = bpy.data.armatures.new("Ravager bones")
rig = bpy.data.objects.new("Ravager rig", data)
scene.collection.objects.link(rig)
bpy.context.view_layer.objects.active = rig
rig.select_set(True)
data.display_type = "STICK"
bpy.ops.object.mode_set(mode="EDIT")
for name, (parent, pos) in joints.items():
    bone = data.edit_bones.new(name)
    bone.head = pos
    bone.tail = Vector(pos) + Vector((0, 0.17, 0))
    if parent:
        bone.parent = data.edit_bones[parent]
bpy.ops.object.mode_set(mode="OBJECT")
for name, ids in weights.items():
    obj.vertex_groups.new(name=name).add(ids, 1, "REPLACE")
obj.parent = rig
obj.modifiers.new("Skeleton", "ARMATURE").object = rig
rig.animation_data_create()
bones = rig.pose.bones
for b in bones:
    b.rotation_mode = "XYZ"


def pose(name, x=0, y=0, z=0):
    bones[name].rotation_euler = tuple(map(radians, (x, y, z)))


def key(frame):
    for b in bones:
        b.keyframe_insert("rotation_euler", frame=frame, group=b.name)
    bones[P].keyframe_insert("location", frame=frame, group=P)


for name, end in [("Idle", 48), ("Walk", 24), ("Hit", 16)]:
    action = bpy.data.actions.new(name)
    action.use_fake_user = True
    rig.animation_data.action = action
    for frame in range(0, end + 1, 2):
        u = 2 * pi * frame / end
        for b in bones:
            pose(b.name)
        bones[P].location = (0, 0, 0)
        pose(B, 21)
        pose("Elbow.L", -9)
        pose("Elbow.R", -12)
        if name == "Idle":
            pose(T, 2 + 2 * sin(u), 0, 2 * cos(u))
            pose(H, -2 + 2 * cos(u), 0, -3 * cos(u))
            pose("Shoulder.L", 3 * sin(u))
            pose("Shoulder.R", -4 * sin(u))
            bones[P].location.z = 0.021 * sin(u)
        elif name == "Walk":
            bones[P].location = (0.054 * sin(u), 0, -0.045 - 0.043 * cos(2 * u))
            pose(T, 8, 3 * sin(u), -8 * cos(u))
            pose(H, -5, 0, 5 * cos(u))
            for side, s in [("L", 1), ("R", -1)]:
                swing = s * cos(u)
                lift = max(0, s * sin(u))
                knee = 9 + 45 * lift
                pose("Thigh." + side, 29 * swing - knee * 0.5)
                pose("Shin." + side, knee)
                pose("Boot." + side, -29 * swing - knee * 0.5 + 14 * lift)
                pose("Shoulder." + side, -22 * swing - 6)
                if side == "L":
                    pose(B, 34 + 11 * swing)
                pose("Elbow." + side, -12 - 9 * lift)
        else:
            # Wind up, snap through contact, follow through, recover.
            lift, drive = [
                (0, 0),
                (0.5, 0),
                (1, 0),
                (1, 0),
                (0.18, 0.84),
                (0, 1),
                (0, 0.75),
                (0, 0.24),
                (0, 0),
            ][frame // 2]
            pose(
                T,
                2 - 16 * lift + 24 * drive,
                7 * lift - 8 * drive,
                2 + 23 * lift - 23 * drive,
            )
            pose(H, -2 + 10 * lift - 17 * drive, 0, -22 * lift + 20 * drive)
            pose("Shoulder.L", -116 * lift - 47 * drive, 18 * lift + 6 * drive)
            pose("Elbow.L", -9 - 33 * lift - 4 * drive)
            pose(B, 21 + 161 * lift + 129 * drive)
            pose("Shoulder.R", -29 * lift + 42 * drive)
            pose("Elbow.R", -12 - 29 * lift)
            bones[P].location = (0.06 * lift, -0.12 * drive, -0.07 * drive)
            for side in ["L", "R"]:
                pose("Thigh." + side, -14 * drive)
                pose("Shin." + side, 14 * drive)
        key(frame)

rig.animation_data.action = bpy.data.actions["Idle"]
scene.frame_start = 0
scene.frame_end = 48
scene.frame_set(0)
bpy.context.preferences.filepaths.save_version = 0
for area in bpy.context.screen.areas:
    if area.type == "VIEW_3D":
        space = area.spaces.active
        space.region_3d.view_distance = 6.4
        space.region_3d.view_location = (0, 0, 1.58)
        space.region_3d.view_rotation = Euler(
            (radians(78), 0, radians(20))
        ).to_quaternion()
        space.shading.color_type = "VERTEX"
        space.overlay.show_overlays = False
bpy.ops.wm.save_as_mainfile(filepath=str(root / "art/ravager/source.blend"))
bpy.ops.export_scene.gltf(
    filepath=str(root / "src/client/models/ravager.glb"),
    export_format="GLB",
    export_animation_mode="ACTIONS",
    export_frame_range=False,
    export_force_sampling=True,
    export_vertex_color="MATERIAL",
    export_anim_single_armature=True,
)
mesh.calc_loop_triangles()
print(
    len(mesh.polygons),
    "polygons",
    len(mesh.loop_triangles),
    "triangles",
    len(joints),
    "bones",
)

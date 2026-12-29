"""Build the four Moonlit Keep columns, each a closed static mesh."""

from math import cos, sin, tau, radians
from pathlib import Path
import bpy
import bmesh
from mathutils import Euler

root = Path.cwd()
vertices, faces, colors = [], [], []


def facet(indices, color):
    faces.append(tuple(indices))
    colors.append(color)


def column(x, y, radius, height, turn, moss=False, broken=False):
    # The long sides alternate with narrow split edges. The buried skirt
    # reaches through the diagonal terrain triangles at the plateau lip.
    corners = []
    for i, size in enumerate([1, .97, 1.04, .98, 1, .96]):
        angle = turn + tau * i / 6
        corners.append((size * cos(angle), size * sin(angle)))
    start = len(vertices)
    for z, scale, bevel in [(-.9, 1.09, .04), (.18, 1.05, .045),
                            (.93, .97, .065), (1, .85, .055)]:
        for i, (u, v) in enumerate(corners):
            for neighbor in (i - 1, (i + 1) % 6):
                a, b = corners[neighbor]
                dx = (u + (a - u) * bevel) * radius * scale
                dy = (v + (b - v) * bevel) * radius * scale
                level = z if z < 0 else z * height + (.52 if broken else .21) * dx - .13 * dy
                vertices.append((x + dx, y + dy, level))
    facet(reversed(range(start, start + 12)), "1a1f38")
    for row in range(3):
        for i in range(12):
            a = start + row * 12 + i
            b = start + row * 12 + (i + 1) % 12
            nx, ny, _ = vertices[a]
            moon = ny - y - (nx - x) > radius * .55
            paint = ["1a1f38", "4a5270", "c4d2ec" if moon else "7c859f"][row]
            if i % 2 == 0 and row == 1:
                paint = "697593" if moon else "363f5c"
            if moss and row == 2 and 5 <= i <= 7:
                paint = "5f957c"
            facet((a, b, b + 12, a + 12), paint)

    # A narrow fissure runs from a beveled corner to the middle of the stump.
    top = start + 36
    center = len(vertices)
    vertices.append((x + radius * .08, y, height + radius * (.0416 if broken else .0168)))
    for i in range(12):
        paint = "a3aabd"
        if moss and 3 <= i <= 8:
            paint = "5f957c"
        if broken and i in (0, 8):
            paint = "1a1f38"
        facet((top + i, top + (i + 1) % 12, center), paint)


def build(slug):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    vertices.clear()
    faces.clear()
    colors.clear()
    folder = root / "art" / slug
    folder.mkdir(exist_ok=True)
    if slug == "basalt-big":
        column(.12, .09, 1.07, 2.11, -.23)
        column(-.67, -.56, .48, 1.32, .33)
        column(.29, -.79, .37, .82, -.26)
    elif slug == "basalt-low":
        column(0, 0, .63, .73, -.31, broken=True)
        column(-.42, .39, .25, .31, .12)
    else:
        column(0, 0, .63, 1.62, .2, moss=slug == "basalt-moss")
        column(-.44, -.41, .244, .54, -.1)

    mesh = bpy.data.meshes.new("Basalt columns")
    mesh.from_pydata(vertices, [], faces)
    mesh.update()
    assert not mesh.validate(), "Invalid mesh"
    bm = bmesh.new()
    bm.from_mesh(mesh)
    assert all(e.is_manifold for e in bm.edges), "Open edge"
    assert bm.calc_volume(signed=True) > 0, "Inward winding"
    assert all(f.calc_area() > 0.00001 for f in bm.faces), "Degenerate face"
    bm.free()

    obj = bpy.data.objects.new("Basalt", mesh)
    scene.collection.objects.link(obj)
    paint = mesh.color_attributes.new(name="Paint", type="BYTE_COLOR", domain="CORNER")
    for face, color in zip(mesh.polygons, colors):
        rgba = tuple(int(color[j:j+2],16)/255 for j in (0,2,4)) + (1,)
        for loop in face.loop_indices:
            paint.data[loop].color_srgb = rgba

    material = bpy.data.materials.new("Basalt paint")
    material.use_nodes = True
    nodes = material.node_tree.nodes
    vertex_color = nodes.new("ShaderNodeVertexColor")
    vertex_color.layer_name = "Paint"
    shader = nodes["Principled BSDF"]
    shader.inputs["Roughness"].default_value = 0.92
    material.node_tree.links.new(vertex_color.outputs["Color"], shader.inputs["Base Color"])
    mesh.materials.append(material)

    bpy.context.view_layer.objects.active = obj
    obj.select_set(True)
    bpy.context.preferences.filepaths.save_version = 0
    for area in bpy.context.screen.areas:
        if area.type == "VIEW_3D":
            space = area.spaces.active
            space.region_3d.view_distance = 3.65
            space.region_3d.view_location = (0, 0, 0.76)
            space.region_3d.view_rotation = Euler((radians(59),0,radians(28))).to_quaternion()
            space.shading.color_type = "VERTEX"
            space.overlay.show_overlays = False

    bpy.ops.wm.save_as_mainfile(filepath=str(folder / "source.blend"))
    bpy.ops.export_scene.gltf(
        filepath=str(root / f"src/client/models/{slug}.glb"),
        export_format="GLB",
        export_vertex_color="MATERIAL",
        export_animations=False,
    )
    mesh.calc_loop_triangles()
    print("Basalt", len(mesh.polygons), "polygons,", len(mesh.loop_triangles), "triangles",
          list(obj.dimensions), "dimensions")



for name in ("basalt", "basalt-moss", "basalt-big", "basalt-low"):
    build(name)

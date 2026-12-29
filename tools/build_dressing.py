"""Small asymmetric details scattered on walkable Moonlit Keep tiles."""

import sys
from math import cos, sin, tau
from pathlib import Path
from shutil import copyfile

import bpy

sys.path.insert(0, "tools")
from asset_pipeline import finish, paint, start, uneven


def part(name, vertices, faces, color):
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(vertices, [], faces)
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    uneven(paint(obj, color))


def export(slug, palette, limit):
    finish(slug, palette, max_triangles=limit)
    copyfile(Path("art") / slug / "model.glb", f"src/client/models/{slug}.glb")


def spindle(name, ring, bottom, top, color):
    n = len(ring)
    faces = [(i, (i + 1) % n, pole) for i in range(n) for pole in (n, n + 1)]
    part(name, ring + [bottom, top], faces, color)


start()
grass = ["#4a7756", "#5c8a5c", "#719c62", "#a9cf8a"]
for i, height in enumerate([.21, .26, .34, .18, .30, .24]):
    a = i * tau / 6
    def point(r, w, z):
        return (r*cos(a) - w*sin(a), r*sin(a) + w*cos(a), z)

    # A folded ridge gives each blade a lit and a shaded face.
    part("Blade", [point(.04, -.034, 0), point(.04, .034, 0),
                   point(.085, 0, height*.66), point(.19, 0, height),
                   point(.012, 0, 0)],
         [(0, 1, 2), (0, 2, 3), (2, 1, 3), (0, 1, 4), (0, 4, 3), (4, 1, 3)],
         grass[[1, 0, 2, 3, 1, 2][i]])
export("grass-tuft", grass, 40)

start()
for x, y, h in [(-.115, .01, .115), (.02, .07, .165), (.086, -.07, .10)]:
    part("Stem", [(x-.016, y-.01, 0), (x+.016, y-.01, 0),
                  (x, y+.018, 0), (x, y, h)],
         [(0, 1, 2), (0, 1, 3), (1, 2, 3), (2, 0, 3)], grass[1])
    petals = []
    for i in range(8):
        r = .034 if i % 2 else .081
        a = i*tau/8 + x*6
        petals.append((x+r*cos(a), y+r*sin(a), h+r*.32))
    spindle("Bloom", petals, (x, y, h-.026), (x, y, h+.009), "#cfe6ff")
export("moon-flowers", [grass[1], "#cfe6ff"], 60)

start()
rock = ["#4a5270", "#78839e", "#a3aabd"]
for i, (x, y, radius) in enumerate([(-.11, .04, .13), (.11, -.05, .095), (.11, .09, .055)]):
    ring = [(x+radius*cos(j*tau/6+i), y+radius*.67*sin(j*tau/6+i),
             radius*(.21+.045*(j%3))) for j in range(6)]
    spindle("Chip", ring, (x, y, 0), (x-radius*.2, y, radius*.54), rock[i])
export("pebbles", rock, 60)

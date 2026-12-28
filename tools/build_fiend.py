"""Fiend: the Demon of tools/build_imp_demon.py (art/imp-demon/draft.png), with a strike for each hand and a cast.

His shapes, joints and base clips live in that file. Worn items are fitted to them, so moving one means refitting the items.
"""

import sys

sys.path.insert(0, "tools")
from math import pi, sin

import bpy
from asset_pipeline import finish, node
import build_imp_demon as demon

# Nodes of their own, because an armour covers the spikes and a cloak covers the tail too.
for part in bpy.data.objects:
    if part.name.startswith("Back spike"):
        node(part, "Spikes")
    elif part.name.startswith("Tail"):
        node(part, "Tail")


def mirrored(clip):
    other = {".L": ".R", ".R": ".L"}

    def at(pose, t):
        def flip(name, x=0, y=0, z=0, move=(0, 0, 0)):
            pose(name[:-2] + other[name[-2:]] if name[-2:] in other else name, x, -y, -z, move=(-move[0], *move[1:]))

        clip(flip, t)

    return at


def cast(pose, t):
    # Up in the first third, hold the roar with a tremble, then drop.
    up = min(1, t * 3, (1 - t) * 3.5)
    up = up * up * (3 - 2 * up)
    shake = up * sin(10 * pi * t)
    sink = 0.08 * up
    pose("Pelvis", move=(0, 0, -sink))
    pose("Spine", -12 * up + 1.5 * shake)
    pose("Head", -16 * up + 3 * shake)
    for side, s in ((".L", 1), (".R", -1)):
        pose("Shoulder" + side, 0, -s * (112 * up + 4 * shake))
        pose("Elbow" + side, 4 * up, -s * 26 * up)
        pose("Grip" + side, 28 * up)
        demon.plant(pose, side, sink=sink)
    pose("Tail1", 0, 0, 10 * shake)
    pose("Tail2", 0, 0, 14 * shake)


finish("fiend", [demon.RED, demon.LIGHT, demon.DEEP, demon.COAL, demon.EMBER, demon.PALE], max_triangles=3000, bones=demon.BONES,
       clips={"Idle": (48, demon.idle), "Walk": (24, demon.walk), "Hit": (16, mirrored(demon.hit)),
              "HitRight": (16, demon.hit), "Cast": (24, cast)},
       nodes={"Spikes": (None, (0, 0, 0)), "Tail": (None, (0, 0, 0))})

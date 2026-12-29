"""Shared emission setup for the Moonlit Keep builders."""

from mathutils import Color


def emission(material, hex_color, strength):
    material.use_nodes = True
    shader = material.node_tree.nodes["Principled BSDF"]
    linear = Color([c / 255 for c in bytes.fromhex(hex_color)]).from_srgb_to_scene_linear()
    shader.inputs["Emission Color"].default_value = (*linear, 1)
    shader.inputs["Emission Strength"].default_value = strength


def glow(mesh, indices, hex_color, strength):
    # Copy the vertex paint connection so the crystal tips keep their highlights.
    material = mesh.materials[0].copy()
    material.name = "Glow"
    emission(material, hex_color, strength)
    mesh.materials.append(material)
    for index in indices:
        mesh.polygons[index].material_index = 1

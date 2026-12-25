"""Height maps to struck gold: the mesh, the metal and enamel, and the studio light around it."""
import bpy
import numpy as np

from common import add_area_light, hex_rgb, math_node, mix_color, new_material


def image(name, data, non_color=True):
    """A float array as a Blender image (row 0 of the array is the top)."""
    h, w = data.shape[:2]
    img = bpy.data.images.new(name, width=w, height=h, alpha=False, float_buffer=True)
    if non_color:
        img.colorspace_settings.name = "Non-Color"
    rgba = np.ones((h, w, 4), np.float32)
    rgba[:, :, :3] = data[:, :, None] if data.ndim == 2 else data
    img.pixels.foreach_set(rgba[::-1].ravel())
    img.pack()
    return img


def height_mesh(scene, name, h, span, floor=-0.3):
    """A surface with one vertex per element of h, looking up +Z. Quads wholly below `floor` are left out."""
    n = h.shape[0]
    c = (np.arange(n) + 0.5) / n * span - span / 2
    x, y = np.meshgrid(c, -c)
    co = np.stack([x, y, h], -1).reshape(-1, 3).astype(np.float32)
    i = np.arange(n * n).reshape(n, n)
    quads = np.stack([i[1:, :-1], i[1:, 1:], i[:-1, 1:], i[:-1, :-1]], -1).reshape(-1, 4)
    keep = (h.reshape(-1)[quads] > floor).any(1)
    quads = quads[keep].astype(np.int32)
    mesh = bpy.data.meshes.new(name)
    mesh.vertices.add(n * n)
    mesh.vertices.foreach_set("co", co.ravel())
    mesh.loops.add(quads.size)
    mesh.loops.foreach_set("vertex_index", quads.ravel())
    mesh.polygons.add(len(quads))
    mesh.polygons.foreach_set("loop_start", np.arange(0, quads.size, 4, dtype=np.int32))
    mesh.polygons.foreach_set("loop_total", np.full(len(quads), 4, np.int32))
    mesh.polygons.foreach_set("use_smooth", np.ones(len(quads), bool))
    uv = mesh.uv_layers.new(name="UVMap")
    flat = co[quads.ravel()]
    uv.data.foreach_set("uv", np.stack([flat[:, 0] / span + 0.5, flat[:, 1] / span + 0.5], -1).ravel())
    mesh.update()
    obj = bpy.data.objects.new(name, mesh)
    scene.collection.objects.link(obj)
    return obj


def gold_and_enamel(gold_mask, pattern, colour, bump_distance=0.05, coat=1.0):
    """Polished gold where the mask is on, clear enamel over engine-turned metal elsewhere. `colour` is linear RGB."""
    mat, nt, out = new_material("GoldAndEnamel")

    def tex(name, data):
        node = nt.nodes.new("ShaderNodeTexImage")
        node.image = image(name, data)
        node.interpolation = "Cubic"
        return node.outputs["Color"]

    gold = nt.nodes.new("ShaderNodeBsdfPrincipled")
    gold.inputs["Base Color"].default_value = (*hex_rgb("#ffd584"), 1)
    gold.inputs["Metallic"].default_value = 1.0
    gold.inputs["Roughness"].default_value = 0.17

    glass = nt.nodes.new("ShaderNodeBsdfPrincipled")
    nt.links.new(tex("enamel", colour), glass.inputs["Base Color"])
    glass.inputs["Metallic"].default_value = 0.95
    glass.inputs["Roughness"].default_value = 0.34
    glass.inputs["Coat Weight"].default_value = coat
    glass.inputs["Coat Roughness"].default_value = 0.04
    bump = nt.nodes.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value = 0.75
    bump.inputs["Distance"].default_value = bump_distance
    nt.links.new(tex("pattern", pattern), bump.inputs["Height"])
    nt.links.new(bump.outputs["Normal"], glass.inputs["Normal"])

    mix = nt.nodes.new("ShaderNodeMixShader")
    nt.links.new(tex("gold", gold_mask), mix.inputs[0])
    nt.links.new(glass.outputs[0], mix.inputs[1])
    nt.links.new(gold.outputs[0], mix.inputs[2])
    nt.links.new(mix.outputs[0], out.inputs["Surface"])
    return mat


def studio(scene, scale=1.0, lamp_glare=True):
    """What the gold reflects: a warm glow from the top left, cool light from the right, amber from below.

    `scale` moves the lamps out for a larger object, and strengthens them to match. Without `lamp_glare` the lamps
    light the piece but do not show as white patches in the enamel, for views from the side.
    """
    world = bpy.data.worlds.new("Studio")
    scene.world = world
    nt = world.node_tree
    for node in list(nt.nodes):
        nt.nodes.remove(node)
    out = nt.nodes.new("ShaderNodeOutputWorld")
    bg = nt.nodes.new("ShaderNodeBackground")
    direction = nt.nodes.new("ShaderNodeTexCoord").outputs["Generated"]

    def lobe(x, y, z, power, colour, strength):
        n = (x * x + y * y + z * z) ** 0.5
        dot = nt.nodes.new("ShaderNodeVectorMath")
        dot.operation = "DOT_PRODUCT"
        dot.inputs[1].default_value = (x / n, y / n, z / n)
        nt.links.new(direction, dot.inputs[0])
        f = math_node(nt, "POWER", math_node(nt, "MAXIMUM", dot.outputs["Value"], 0.0), power)
        return mix_color(nt, math_node(nt, "MULTIPLY", f, strength, clamp=True), (0, 0, 0), colour)

    total = lobe(-0.62, 0.66, 0.42, 3.0, (3.1, 2.75, 2.15), 1.0)
    for args_ in ((0.95, 0.10, 0.20, 5.0, (0.55, 0.72, 1.10), 1.0), (0.15, -0.95, 0.10, 3.0, (0.80, 0.50, 0.22), 1.0),
                  (0.0, 0.0, 1.0, 5.0, (0.52, 0.46, 0.36), 1.0), (0.0, 0.0, -1.0, 1.0, (0.42, 0.27, 0.11), 1.0)):
        total = mix_color(nt, 1.0, total, lobe(*args_), blend="ADD")
    total = mix_color(nt, 1.0, total, (0.055, 0.045, 0.040), blend="ADD")
    nt.links.new(total, bg.inputs[0])
    nt.links.new(bg.outputs[0], out.inputs[0])
    key = add_area_light(scene, (-7.0 * scale, 7.5 * scale, 6.5 * scale), (0, 0, 0), energy=620 * scale ** 2, size=4.0 * scale, color=(1.0, 0.93, 0.82))
    key.visible_glossy = lamp_glare
    top = add_area_light(scene, (0.0, 0.5 * scale, 12.0 * scale), (0, 0, 0), energy=360 * scale ** 2, size=6.0 * scale, color=(1.0, 0.97, 0.92))
    top.visible_glossy = False  # it would show as a square in the flat enamel


def gem(scene, x, y, z, r, mat):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=24, ring_count=12, radius=r, location=(x, y, z))
    obj = bpy.context.active_object
    bpy.ops.object.shade_smooth()
    obj.data.materials.append(mat)
    return obj


def star_material():
    mat, nt, out = new_material("Star")
    b = nt.nodes.new("ShaderNodeBsdfPrincipled")
    b.inputs["Base Color"].default_value = (0.95, 0.97, 1.0, 1)
    b.inputs["Roughness"].default_value = 0.08
    b.inputs["Emission Color"].default_value = (0.93, 0.96, 1.0, 1)
    b.inputs["Emission Strength"].default_value = 1.3
    nt.links.new(b.outputs[0], out.inputs["Surface"])
    return mat

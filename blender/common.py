"""Shared data and helpers for the scripts that ray trace with Blender (5.x), installed as a Python module: pip install bpy."""
import math
import os
import sys

import bpy

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.environ.get("ART_OUT") or os.path.join(ROOT, "assets", "3d")

from vedic_data import GRAHAS, NAKSHATRAS, RASHIS  # noqa: E402,F401



def slug(name):
    return name.lower().replace(" ", "-")


def args():
    """Arguments after the `--` separator (inside Blender itself), or all of them when run as plain Python."""
    return sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else sys.argv[1:]


def ensure_dir(*parts):
    path = os.path.join(OUT, *parts)
    os.makedirs(path, exist_ok=True)
    return path


def reset_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    return bpy.context.scene


def setup_cycles(scene, res_x, res_y, samples=128, transparent=True):
    scene.render.engine = "CYCLES"
    prefs = bpy.context.preferences.addons["cycles"].preferences
    gpu = False
    try:
        prefs.compute_device_type = "OPTIX"
        prefs.get_devices()
        for device in prefs.devices:
            device.use = device.type == "OPTIX"
            gpu = gpu or device.use
    except TypeError:  # built without OptiX
        prefs.compute_device_type = "NONE"
    scene.cycles.device = "GPU" if gpu else "CPU"
    scene.cycles.samples = samples
    scene.cycles.use_denoising = True
    scene.cycles.denoiser = "OPTIX" if gpu else "OPENIMAGEDENOISE"
    scene.render.resolution_x = res_x
    scene.render.resolution_y = res_y
    scene.render.resolution_percentage = 100
    scene.render.film_transparent = transparent
    scene.view_settings.view_transform = "AgX"
    scene.view_settings.look = "AgX - Medium High Contrast"


def set_output(scene, path, fmt="WEBP", quality=90, alpha=True):
    settings = scene.render.image_settings
    settings.file_format = fmt
    settings.color_mode = "RGBA" if alpha else "RGB"
    if fmt in ("WEBP", "JPEG"):
        settings.quality = quality
    scene.render.filepath = path


def render_webp(scene, path, quality=86, alpha=True, contrast=1.0, saturation=1.0, size=None):
    """Render, grade a little, and save as WebP, scaled down to `size` pixels wide if given.

    Set ART_MASTERS to a folder to keep a full-size PNG of each picture as well.
    """
    import tempfile

    import numpy as np
    from PIL import Image

    raw = os.path.join(tempfile.mkdtemp(prefix="vedic_"), "raw.png")
    set_output(scene, raw, fmt="PNG", alpha=alpha)
    bpy.ops.render.render(write_still=True)
    a = np.asarray(Image.open(raw).convert("RGBA" if alpha else "RGB"), dtype=np.float32) / 255
    rgb = a[:, :, :3]
    grey = rgb @ np.array([0.30, 0.59, 0.11], np.float32)
    rgb = grey[:, :, None] + (rgb - grey[:, :, None]) * saturation
    # a gentle S-curve around middle grey
    rgb = np.clip(rgb, 0, 1)
    rgb = rgb + (contrast - 1) * (rgb - 0.42) * 4 * rgb * (1 - rgb)
    a = np.concatenate([np.clip(rgb, 0, 1), a[:, :, 3:]], 2) if alpha else np.clip(rgb, 0, 1)
    done = Image.fromarray((a * 255 + 0.5).astype(np.uint8))
    masters = os.environ.get("ART_MASTERS")
    if masters:
        os.makedirs(masters, exist_ok=True)
        done.save(os.path.join(masters, os.path.splitext(os.path.basename(path))[0] + ".png"))
    if size and size < done.width:
        done = done.resize((size, round(done.height * size / done.width)), Image.LANCZOS)
    done.save(path, quality=quality, method=6, alpha_quality=90)
    os.remove(raw)
    print("RENDERED", path, os.path.getsize(path), flush=True)


def add_camera(scene, location, target=(0, 0, 0), lens=85.0, ortho_scale=None):
    data = bpy.data.cameras.new("Camera")
    if ortho_scale is not None:
        data.type = "ORTHO"
        data.ortho_scale = ortho_scale
    else:
        data.lens = lens
    data.clip_end = 2000
    cam = bpy.data.objects.new("Camera", data)
    scene.collection.objects.link(cam)
    cam.location = location
    aim(cam, target)
    scene.camera = cam
    return cam


def aim(obj, target):
    from mathutils import Vector

    direction = Vector(target) - obj.location
    obj.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()


def add_area_light(scene, location, target, energy, size, color=(1, 1, 1)):
    data = bpy.data.lights.new("Area", "AREA")
    data.energy = energy
    data.size = size
    data.color = color
    obj = bpy.data.objects.new("Area", data)
    scene.collection.objects.link(obj)
    obj.location = location
    aim(obj, target)
    return obj


def new_material(name):
    mat = bpy.data.materials.new(name)
    nt = mat.node_tree
    for node in list(nt.nodes):
        nt.nodes.remove(node)
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    return mat, nt, out


def hex_rgb(value):
    """Convert #rrggbb to a linear RGB tuple."""
    value = value.lstrip("#")
    srgb = [int(value[i : i + 2], 16) / 255 for i in (0, 2, 4)]
    return tuple(c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4 for c in srgb)


def noise(nt, vector, scale=4.0, detail=8.0, roughness=0.55, distortion=0.0, lacunarity=2.0):
    node = nt.nodes.new("ShaderNodeTexNoise")
    node.noise_dimensions = "3D"
    node.inputs["Scale"].default_value = scale
    node.inputs["Detail"].default_value = detail
    node.inputs["Roughness"].default_value = roughness
    node.inputs["Lacunarity"].default_value = lacunarity
    node.inputs["Distortion"].default_value = distortion
    if vector is not None:
        nt.links.new(vector, node.inputs["Vector"])
    return node.outputs["Fac"]


def math_node(nt, op, a, b=None, clamp=False):
    node = nt.nodes.new("ShaderNodeMath")
    node.operation = op
    node.use_clamp = clamp
    for i, value in enumerate((a, b)):
        if value is None:
            continue
        if isinstance(value, (int, float)):
            node.inputs[i].default_value = value
        else:
            nt.links.new(value, node.inputs[i])
    return node.outputs[0]


def mix_color(nt, fac, a, b, blend="MIX"):
    node = nt.nodes.new("ShaderNodeMix")
    node.data_type = "RGBA"
    node.blend_type = blend
    node.clamp_factor = True
    for key, value in (("A", a), ("B", b)):
        socket = node.inputs[key]
        if isinstance(value, tuple):
            socket.default_value = (*value, 1)
        else:
            nt.links.new(value, socket)
    if isinstance(fac, (int, float)):
        node.inputs["Factor"].default_value = fac
    else:
        nt.links.new(fac, node.inputs["Factor"])
    return node.outputs["Result"]

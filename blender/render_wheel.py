"""Render the zodiac wheel in struck gold and enamel: an exact top-down plate and a 3/4 hero shot.

    python render_wheel.py 2048 48            # size, samples
    python render_wheel.py 2048 48 top        # only the plate (or: hero)

The geometry (rings, divisions, which way longitude runs) lives in paint/wheel_map.py and is documented in
assets/3d/manifest.json. The app and the reports place planets on the plate by those numbers.
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "paint"))

import numpy as np  # noqa: E402

import wheel_map  # noqa: E402
from common import RASHIS, add_camera, args, ensure_dir, render_webp, reset_scene, setup_cycles  # noqa: E402
from gold import gold_and_enamel, height_mesh, studio  # noqa: E402


def main():
    argv = args()
    size = int(argv[0]) if argv else 2048
    samples = int(argv[1]) if len(argv) > 1 else 48
    which = argv[2] if len(argv) > 2 else "top,hero"
    out = ensure_dir("wheel")
    grid = min(2300, max(900, int(size * 1.12)))

    h, gold, colour, pattern, _rr = wheel_map.build(grid, [r[1] for r in RASHIS])

    def stage(glare, coat):
        scene = reset_scene()
        setup_cycles(scene, size, size, samples=samples, transparent=True)
        scene.view_settings.view_transform = "Standard"
        scene.view_settings.look = "None"
        scene.cycles.max_bounces = 5
        studio(scene, 2.9, glare)
        obj = height_mesh(scene, "wheel", h, wheel_map.SPAN, floor=-0.55)
        obj.data.materials.append(gold_and_enamel(gold, pattern, colour.astype(np.float32), 0.05, coat))
        return scene

    if "top" in which:
        scene = stage(True, 0.7)
        add_camera(scene, (0, 0, 40), (0, 0, 0), ortho_scale=wheel_map.SPAN)
        # +Y stays up in the frame, so 0 deg Aries lands exactly at 3 o'clock
        scene.camera.rotation_euler = (0, 0, 0)
        render_webp(scene, os.path.join(out, "wheel-top.webp"), quality=84, contrast=1.24, saturation=1.10)
        # the same plate at the size the screen shows it, and a small one for the top of every page
        from PIL import Image
        top = Image.open(os.path.join(out, "wheel-top.webp"))
        top.resize((1100, 1100), Image.LANCZOS).save(os.path.join(out, "wheel-disc.webp"), quality=82, method=6)
        mark = Image.new("RGBA", (144, 144), (10, 8, 32, 255))
        mark.alpha_composite(top.resize((144, 144), Image.LANCZOS))
        mark.convert("RGB").save(os.path.join(os.path.dirname(out), "..", "..", "apps", "web", "src", "brand.webp"), quality=82, method=6)
    if "hero" in which:
        scene = stage(False, 0.25)
        scene.render.resolution_x = int(size * 1.25)
        scene.render.resolution_y = int(size * 0.75)
        add_camera(scene, (5, -25, 15), (0.1, -1.15, -0.4), lens=44)
        scene.camera.data.dof.use_dof = True
        scene.camera.data.dof.focus_distance = 27.0
        scene.camera.data.dof.aperture_fstop = 4.0
        render_webp(scene, os.path.join(out, "wheel-hero.webp"), quality=82, contrast=1.24, saturation=1.10)


main()

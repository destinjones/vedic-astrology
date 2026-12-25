"""Write assets/3d/manifest.json describing every asset and the shared conventions. Plain Python 3."""
import json
import os

from vedic_data import GRAHAS, NAKSHATRAS, RASHIS

ROOT = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "assets", "3d")

GRAHA_META = {
    "surya": ("Surya", "Sun", "#ff8a1e"),
    "chandra": ("Chandra", "Moon", "#c7d4ff"),
    "mangala": ("Mangala", "Mars", "#ff6a3a"),
    "budha": ("Budha", "Mercury", "#58e0a2"),
    "guru": ("Guru", "Jupiter", "#ffd68a"),
    "shukra": ("Shukra", "Venus", "#fff0d0"),
    "shani": ("Shani", "Saturn", "#7c9bff"),
    "rahu": ("Rahu", "North lunar node", "#b795ff"),
    "ketu": ("Ketu", "South lunar node", "#6fc7c7"),
}


# The painted pictures (paint/scenes.py): one for each chapter of the app and the reports.
SCENES = ["dawn", "parade", "houses", "yoga", "varga", "dasha", "moons", "atlas", "rings", "lotus", "wheel", "moonrise", "trails"]


def size_of(rel):
    path = os.path.join(ROOT, rel)
    return os.path.getsize(path) if os.path.exists(path) else None


def entry(rel):
    return {"path": rel, "bytes": size_of(rel)}


def main():
    span = 360 / 27
    manifest = {
        "version": 1,
        "conventions": {
            "wheelPlate": "wheel/wheel-top.webp (and wheel-disc.webp, the same at screen size) is an orthographic plate: the wheel's rim "
                          "(radius 10 units) fills 20/20.4 of the image width. 0 deg sidereal Aries is at 3 o'clock and longitude increases counterclockwise.",
            "pointOnWheelPlate": "x = 0.5 + r/20.4 * cos(lon), y = 0.5 - r/20.4 * sin(lon) in image fractions (y down); r in wheel units.",
            "rotatingThePlate": "Rotating the image clockwise by a degrees moves longitude lon to screen angle lon - a "
                                "(counterclockwise from 3 o'clock). To put the ascendant at 9 o'clock, use a = ascendant - 180.",
            "wheelRadii": {"grahaTrackInner": 3.19, "grahaTrackOuter": 4.15, "rashiInner": 4.25, "rashiOuter": 6.75,
                           "nakshatraInner": 6.95, "nakshatraOuter": 9.35, "padaOuter": 9.75, "rim": 10.0},
            "threejs": "In the 3D sky the wheel lies in the XZ plane with Y up. Longitude lon on the wheel maps to position "
                       "(r*cos(lon), h, -r*sin(lon)), in the same units as the plate.",
            "textures": "textures/<graha>.webp are colour maps for a sphere (longitude across, north at the top); -relief are its normal maps. "
                        "textures/wheel* share the plate's layout; wheel-metal packs openness, roughness and metal in red, green and blue. "
                        "textures/shani-rings.webp runs from 1.13 to 2.30 planet radii, left to right.",
            "orbs": "orbs/*.webp are round pictures of the grahas on night, with a clear background outside the circle: the circle touches all four sides.",
            "medallions": "The gold rim of a rashi or nakshatra medallion reaches 98.6% of the image's half width. small/ holds the same at 160 px, for lists and charts, and the scenes at 800 px, for cards and phones.",
            "sky": "textures/sky.webp (equirectangular) is decorative procedural art, not a real star catalogue. Do not present it as actual star positions.",
        },
        "grahas": [
            {
                "id": g, "name": GRAHA_META[g][0], "english": GRAHA_META[g][1], "glow": GRAHA_META[g][2],
                "image": entry(f"grahas/{g}.webp"), "orb": entry(f"orbs/{g}.webp"), "banner": {**entry(f"scenes/graha-{g}.webp"), "small": entry(f"scenes/small/graha-{g}.webp")},
                "skin": entry(f"textures/{g}.webp"), **({"relief": entry(f"textures/{g}-relief.webp")} if size_of(f"textures/{g}-relief.webp") else {}),
            }
            for g in GRAHAS
        ],
        "rashis": [
            {"id": key, "name": name, "english": western, "startLongitude": i * 30, "endLongitude": (i + 1) * 30,
             "image": entry(f"rashis/{key}.webp"), "small": entry(f"rashis/small/{key}.webp")}
            for i, (key, name, western, _glyph) in enumerate(RASHIS)
        ],
        "nakshatras": [
            {"id": name.lower().replace(" ", "-"), "number": i + 1, "name": name,
             "startLongitude": round(i * span, 6), "endLongitude": round((i + 1) * span, 6),
             "image": entry(f"nakshatras/{name.lower().replace(' ', '-')}.webp"), "small": entry(f"nakshatras/small/{name.lower().replace(' ', '-')}.webp")}
            for i, name in enumerate(NAKSHATRAS)
        ],
        "scenes": {name: {**entry(f"scenes/{name}.webp"), "small": entry(f"scenes/small/{name}.webp")} for name in SCENES},
        "pages": {"cover": entry("scenes/cover.webp"), "paper": entry("scenes/paper.webp"), "plate": entry("scenes/plate.webp"), "birth": entry("scenes/birth.webp"), "birthTall": entry("scenes/birth-tall.webp")},
        "wheel": {"top": entry("wheel/wheel-top.webp"), "disc": entry("wheel/wheel-disc.webp"), "hero": entry("wheel/wheel-hero.webp")},
        "sky3d": {"sky": entry("textures/sky.webp"), "wheel": entry("textures/wheel.webp"), "wheelRelief": entry("textures/wheel-relief.webp"),
                  "wheelMetal": entry("textures/wheel-metal.webp"), "rings": entry("textures/shani-rings.webp")},
        "backgrounds": {
            "cosmosDesktop": entry("backgrounds/cosmos-desktop.webp"),
            "cosmosMobile": entry("backgrounds/cosmos-mobile.webp"),
            "heroDesktop": entry("backgrounds/navagraha-hero.webp"),
            "heroMobile": entry("backgrounds/navagraha-hero-mobile.webp"),
        },
    }
    out = os.path.join(ROOT, "manifest.json")
    with open(out, "w", encoding="utf-8") as fh:
        json.dump(manifest, fh, indent=2)
    total = 0
    for folder, _dirs, files in os.walk(ROOT):
        total += sum(os.path.getsize(os.path.join(folder, f)) for f in files)
    print(f"wrote {out}; assets total {total / 1e6:.1f} MB")


main()

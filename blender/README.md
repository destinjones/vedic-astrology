# The artwork

Every picture in `assets/3d/` is made by the scripts here, from nothing but code: no photos, no stock, no downloads.
Change a colour or a crater and paint it again.

Two kinds of script:

- `paint/` paints by hand-written noise and light: planets, night skies, chapter pictures, the 3D sky's textures.
  Plain Python with numpy and numba. A planet takes a second or two on four cores.
- `render_wheel.py` and `render_medallions.py` strike the zodiac wheel and the 39 medallions in gold and enamel,
  ray traced with Blender's Cycles through its Python module. No Blender install or graphics card needed; the wheel takes a few minutes.

## Painting it again

```sh
python3 -m venv .venv && source .venv/bin/activate
pip install -r blender/requirements.txt
cd blender
python paint/planets.py portraits 1024     # assets/3d/grahas: the nine portraits
python paint/scenes.py                     # assets/3d/scenes, orbs, backgrounds: every wide picture
python paint/textures.py                   # assets/3d/textures: what the 3D sky wears
python render_wheel.py 2048 48             # assets/3d/wheel, and the small mark in the header
python render_medallions.py 640 64         # assets/3d/rashis and nakshatras
python small.py                            # their 160 px copies
python build_manifest.py                   # assets/3d/manifest.json: run this last, always
python icons.py                            # the favicon and the app icons, from the finished wheel
```

Most scripts take names, to redo one thing: `python paint/planets.py portraits 512 guru,ketu`,
`python paint/scenes.py dawn,yoga 0.5`, `python render_medallions.py 640 64 simha`.
Set `ART_OUT` to a folder to try something without touching the real files.
`sheet.py` lays a folder of pictures out on one page to compare them.

## Conventions

`assets/3d/manifest.json` lists every asset, plus how to map a sidereal longitude onto the wheel's picture and into the
3D sky. In short: 0° sidereal Aries is at 3 o'clock, longitude runs counterclockwise, and in three.js a longitude maps to
`(r*cos(lon), h, -r*sin(lon))`.

The wheel's divisions are computed from longitude (rashi 30°, nakshatra 13°20′, pada 3°20′), so planets placed from
engine output line up with the art. The stars and gas in the painted skies are decoration, not a star catalogue. The
stars drawn over the signs' medallions are the real ones, from `packages/sky`.

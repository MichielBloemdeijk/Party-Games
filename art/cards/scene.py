"""Small painted-looking pictures for cards and windows: a toy scene of ../models/kit.py, with real light, in front of a sky.

A picture is a function that fills a `Card`. `shoot` renders it with Cycles, puts the sky behind it, and lets bright
things glow. See README.md in this folder.
"""
import math
import os
import random
import sys

import bmesh
import bpy
import numpy as np
from mathutils import Matrix, Vector

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "models"))
from kit import PI, Model, paint  # noqa: E402

# Kit has y up and looks along -z. Blender has z up.
UP = Matrix(((1, 0, 0, 0), (0, 0, -1, 0), (0, 1, 0, 0), (0, 0, 0, 1)))
# The skies: the colour below, in the middle and above, and the colour of the light from behind.
SKIES = {
    "fight": ("#ff7a3c", "#8a1f3f", "#1d0b2b", "#ffb06a"),
    "make": ("#36d6c4", "#14606f", "#0a1a35", "#7ff5e4"),
    "folk": ("#c58bff", "#5a2f9a", "#170d38", "#e0b4ff"),
    "gold": ("#ffd676", "#a8612a", "#2a1230", "#ffe2a0"),
    "night": ("#4d7dff", "#23358f", "#0a0d2c", "#9dc0ff"),
    "green": ("#8ff08a", "#1f7a5c", "#081f2e", "#c4ffb8"),
    "pink": ("#ff9ec8", "#a03a86", "#250c3c", "#ffc9e2"),
}


class Card(Model):
    """A model with a camera and a sky. `glow` of a part can also be "metal", "glass", or how bright it is."""
    def __init__(self, name, sky="night", look=(0, 0.9, 0), eye=(0, 1.5, 6.2), lens=50, size=(512, 384), ground=None, blur=None, seed=None):
        super().__init__(name)
        self.sky, self.look, self.eye, self.lens, self.size, self.blur = sky, look, eye, lens, size, blur
        self.seed = seed if seed is not None else sum(map(ord, name))
        self.lamps = []
        if ground: self.hill(ground)

    def hill(self, col, r=14, top=0):
        """The planet that everything stands on."""
        self.ball((0, top - r, 0), r, col, n=96, m=64)
        rnd = random.Random(self.seed)
        for _ in range(16):
            x, z, s = rnd.uniform(-5, 5), rnd.uniform(-5, 1.5), rnd.uniform(0.08, 0.34)
            y = math.sqrt(max(0, r * r - x * x - z * z)) - r + top
            if abs(x) < 1.2 and abs(z) < 1.2: continue
            if rnd.random() < 0.45: self.rock((x, y, z), s, tint(col, rnd.uniform(0.75, 1.25)), seed=rnd.random() * 9)
            else: self.ring((x, y + 0.01, z), s * 1.5, s * 0.3, tint(col, 0.86), n=24, m=6, tall=0.35, turn=(-x / r if False else 0, 0, -x / r))

    def lamp(self, at, col, power=60, size=0.3):
        self.lamps.append((at, col, power, size))


def tint(c, k):
    r, g, b, n = paint(c)
    return (min(1, r * k), min(1, g * k), min(1, b * k), n)


# ---------------------------------------------------------------- things that more pictures use

def stalk(m, at, h, col, tip, r=0.03):
    m.pipe([at, (at[0], at[1] + h, at[2])], r, col, 8); m.ball((at[0], at[1] + h, at[2]), r * 2.6, tip, glow=4)


def eyes(m, at, gap=0.2, r=0.13, look=(0, 0), lid=None, tired=0.35, white="#ffffff", iris="#1b1430"):
    """Two big eyes that look at you. `lid` is the colour of half closed ones."""
    x, y, z = at
    for s in (-1, 1):
        m.ball((x + s * gap, y, z), r, white, n=28, glow="shine")
        m.ball((x + s * gap + look[0] * r * 0.5, y + look[1] * r * 0.5, z + r * 0.62), r * 0.52, iris, n=20, glow="shine")
        m.ball((x + s * gap + look[0] * r * 0.5 + r * 0.17, y + look[1] * r * 0.5 + r * 0.2, z + r * 1.08), r * 0.13, "#ffffff", n=10, glow=3)
        if lid: m.dome((x + s * gap, y + r * (0.95 - tired * 2) * 0.55, z), (r * 1.09, r * 1.02, r * 1.09), lid, n=28, turn=(0.35, 0, 0))


def ship(m, at=(0, 0, 0), turn=(0, 0, 0), size=1, body="#e9eef8", trim="#ff5a5a", fire="#ffb04a", face=False):
    """A fat little rocket that flies towards +y."""
    with m.at(at, turn, size):
        m.lathe((0, 0, 0), [(0, -0.75), (0.34, -0.72), (0.5, -0.3), (0.52, 0.15), (0.4, 0.62), (0.2, 0.95), (0, 1.08)], body, 32)
        m.lathe((0, 0, 0), [(0.415, 0.6), (0.215, 0.95), (0, 1.1)], trim, 32)
        m.ring((0, -0.42, 0), 0.5, 0.05, trim, 32)
        for i in range(3):
            with m.at(turn=(0, i * 2 * PI / 3 + (PI if face else 0), 0)): m.slab((0, -0.5, 0.62), [(-0.05, -0.42), (0.05, -0.42), (0.05, 0.36), (-0.05, 0.36)], 0.42, trim, 0.03, turn=(0.35, 0, 0))
        m.cyl((0, -0.8, 0), 0.24, 0.32, 0.18, "#3a3f57", 24, glow="metal")
        m.ball((0, 0.22, 0.44), 0.2, "#25304f", 24, glow="shine"); m.ring((0, 0.22, 0.46), 0.21, 0.045, "#ffd267", 24, turn=(PI / 2, 0, 0))
        if fire:
            m.lathe((0, -1.35, 0), [(0, -0.75), (0.14, -0.25), (0.24, 0.2), (0.16, 0.5), (0, 0.55)], fire, 20, glow=7)
            m.lathe((0, -1.2, 0), [(0, -0.4), (0.09, -0.1), (0.14, 0.2), (0, 0.4)], "#fff3c8", 16, glow=14)


def planet(m, at, r, col, spots=None, ring=None, seed=1, water=None):
    with m.at(at):
        m.ball((0, 0, 0), r, water or col, 48)
        rnd = random.Random(seed)
        for _ in range(9):
            a, b, s = rnd.uniform(0, 2 * PI), math.asin(rnd.uniform(-0.8, 0.8)), rnd.uniform(0.14, 0.42) * r
            d = Vector((math.cos(b) * math.cos(a), math.sin(b), math.cos(b) * math.sin(a))) * (r - s * 0.72)
            m.ball(tuple(d), s, spots or tint(col, 0.8), 24)
        if ring: m.ring((0, 0, 0), r * 1.6, r * 0.16, ring, 64, 10, turn=(0.35, 0, 0.3), tall=0.12)


def gear(m, at, r, col, n=9, thick=0.22, turn=(0, 0, 0), **k):
    pts = []
    for i in range(n):
        a = i / n * 2 * PI
        for d, q in ((-0.26, 0.8), (-0.16, 1), (0.16, 1), (0.26, 0.8)): pts.append((math.cos(a + d * 2 * PI / n * 1.35) * r * q, math.sin(a + d * 2 * PI / n * 1.35) * r * q))
    with m.at(at, turn):
        m.slab((0, 0, 0), pts, thick, col, 0.03, **k)
        m.cyl((0, 0, 0), r * 0.5, r * 0.5, thick * 1.25, tint(col, 0.75), 28, turn=(PI / 2, 0, 0), **k)
        m.cyl((0, 0, 0), r * 0.2, r * 0.2, thick * 1.5, "#2b2440", 20, turn=(PI / 2, 0, 0))


def stars_of(m, at, r, col="#ffd84d", n=5, turn=(0, 0, 0), thick=0.16, glow=1.6):
    m.slab(at, [(math.cos(PI / 2 + i * PI / n) * (r * 0.48 if i % 2 else r), math.sin(PI / 2 + i * PI / n) * (r * 0.48 if i % 2 else r)) for i in range(n * 2)], thick, col, 0.05, turn, glow=glow)


def note(m, at, size, col, turn=(0, 0, 0)):
    with m.at(at, turn, size):
        m.ball((0, 0, 0), (0.2, 0.15, 0.12), col, 20, turn=(0, 0, 0.4), glow=1.2); m.pipe([(0.17, 0.05, 0), (0.17, 0.85, 0)], 0.035, col, 8, glow=1.2)
        m.pipe([(0.17, 0.85, 0), (0.32, 0.68, 0), (0.42, 0.5, 0), (0.36, 0.34, 0)], [0.06, 0.055, 0.04, 0.02], col, 8, glow=1.2)


def duck(m, col="#ffd23c", beak="#ff7a2a", glow=False):
    m.melt([(0, 0.02, 0, 0.36, 0.28, 0.42), (0, 0.4, 0.2, 0.25, 0.25, 0.25), (0, 0.18, -0.4, 0.12, 0.12, 0.16)], col, 0.03, 3200, glow=glow)
    m.ball((0, 0.36, 0.46), (0.14, 0.055, 0.13), beak, 20, glow=glow)
    for s in (-1, 1): m.ball((s * 0.12, 0.47, 0.385), 0.05, "#241631", 14, glow="shine"); m.ball((s * 0.34, 0.08, -0.04), (0.08, 0.16, 0.25), tint(col, 0.92), 18, glow=glow)


def robot(m, at=(0, 0, 0), turn=(0, 0, 0), size=1, col="#ffb52e", eye="#7ff5ff", arms=(0.4, -0.4)):
    with m.at(at, turn, size):
        m.box((0, 0.62, 0), (0.62, 0.62, 0.5), col, 0.1); m.box((0, 1.26, 0), (0.78, 0.56, 0.6), tint(col, 1.1), 0.14)
        m.box((0, 1.27, 0.28), (0.6, 0.34, 0.1), "#1d2340", 0.08, glow="shine")
        for s in (-1, 1):
            m.ball((s * 0.14, 1.28, 0.32), 0.07, eye, 16, glow=6)
            m.cyl((s * 0.17, 0.2, 0), 0.1, 0.12, 0.3, "#59617f", 16, glow="metal"); m.box((s * 0.18, 0.05, 0.05), (0.26, 0.12, 0.36), "#3d4463", 0.05)
            m.cyl((s * 0.43, 1.26, 0), 0.1, 0.1, 0.1, "#59617f", 16, turn=(0, 0, PI / 2), glow="metal")
            a = arms[0] if s < 0 else arms[1]
            x, y = s * (0.38 + math.cos(a) * 0.4), 0.78 + math.sin(a) * 0.4
            m.pipe([(s * 0.34, 0.78, 0), (x, y, 0.08)], 0.07, "#59617f", 12, glow="metal"); m.ball((x, y, 0.08), 0.12, col, 16)
        m.pipe([(0, 1.5, 0), (0, 1.74, 0)], 0.025, "#59617f", 8); m.ball((0, 1.78, 0), 0.07, "#ff5a5a", 14, glow=5)


# ---------------------------------------------------------------- light and paint

def toy(name, rough=0.42, metal=0.0, coat=0.25, glass=0.0):
    mt = bpy.data.materials.new(name); mt.use_nodes = True
    n, l = mt.node_tree.nodes, mt.node_tree.links
    p, c = n["Principled BSDF"], n.new("ShaderNodeVertexColor"); c.layer_name = "Col"
    l.new(c.outputs["Color"], p.inputs["Base Color"])
    p.inputs["Roughness"].default_value = rough; p.inputs["Metallic"].default_value = metal
    p.inputs["Coat Weight"].default_value = coat; p.inputs["Coat Roughness"].default_value = 0.2
    p.inputs["Subsurface Weight"].default_value = 0.0 if metal or glass else 0.06; p.inputs["Subsurface Radius"].default_value = (0.3, 0.15, 0.1)
    if glass: p.inputs["Transmission Weight"].default_value = glass; p.inputs["IOR"].default_value = 1.2
    return mt


def bright(name, k):
    mt = bpy.data.materials.new(name); mt.use_nodes = True
    n, l = mt.node_tree.nodes, mt.node_tree.links
    p, c = n["Principled BSDF"], n.new("ShaderNodeVertexColor"); c.layer_name = "Col"
    l.new(c.outputs["Color"], p.inputs["Base Color"]); l.new(c.outputs["Color"], p.inputs["Emission Color"]); p.inputs["Emission Strength"].default_value = k
    return mt


def material(glow, cache):
    if glow not in cache:
        cache[glow] = toy("toy") if glow is False else toy("metal", 0.28, 1.0, 0) if glow == "metal" else toy("shine", 0.08, 0, 1) if glow == "shine" else toy("glass", 0.05, 0, 0.6, 0.92) if glow == "glass" else bright(f"glow{glow}", 3.0 if glow is True else float(glow))
    return cache[glow]


def build(card, cache):
    groups = {}
    for p in card.parts: groups.setdefault((p["glow"], p["flat"]), []).append(p)
    for (glow, flat), parts in groups.items():
        verts, faces, cols = [], [], []
        for p in parts:
            base = len(verts); verts += [UP @ v for v in p["v"]]
            for f, c in zip(p["f"], p["c"]): faces.append([base + i for i in f]); cols.append(c)
        me = bpy.data.meshes.new("part"); me.from_pydata(verts, [], faces); me.validate(clean_customdata=False)
        a = me.color_attributes.new("Col", "FLOAT_COLOR", "CORNER")
        for f, c in zip(me.polygons, cols):
            f.use_smooth = not flat
            for l in f.loop_indices: a.data[l].color = (min(c[0], 1), min(c[1], 1), min(c[2], 1), 1)
        if not flat: me.set_sharp_from_angle(angle=math.radians(48))
        o = bpy.data.objects.new("part", me); me.materials.append(material(glow, cache)); bpy.context.scene.collection.objects.link(o)


def lamp(kind, at, to, col, power, size):
    d = bpy.data.lights.new("lamp", kind); d.energy = power; d.color = [max(0.02, x) for x in paint(col)[:3]]
    if kind == "AREA": d.size = size
    else: d.shadow_soft_size = size
    o = bpy.data.objects.new("lamp", d); o.location = UP @ Vector(at)
    if to is not None: o.rotation_euler = (UP @ Vector(to) - o.location).to_track_quat("-Z", "Y").to_euler()
    bpy.context.scene.collection.objects.link(o)


def smooth_noise(w, h, rnd, cells):
    g = rnd.random((cells + 2, cells + 2)); y, x = np.mgrid[0:h, 0:w]; fx, fy = x / max(w, h) * cells, y / max(w, h) * cells
    ix, iy = fx.astype(int), np.minimum(fy.astype(int), cells); tx, ty = fx - ix, fy - iy; tx, ty = tx * tx * (3 - 2 * tx), ty * ty * (3 - 2 * ty)
    return (g[iy, ix] * (1 - tx) + g[iy, ix + 1] * tx) * (1 - ty) + (g[iy + 1, ix] * (1 - tx) + g[iy + 1, ix + 1] * tx) * ty


def soften(a, r):
    """A soft blur, for light that spills over: three times the average of what is near."""
    n = max(1, int(r))
    for _ in range(3):
        for axis in (0, 1):
            c = np.cumsum(np.pad(a, [(n + 1, n) if i == axis else (0, 0) for i in range(3)], "edge"), axis=axis); size = a.shape[axis]
            a = (np.take(c, range(2 * n + 1, 2 * n + 1 + size), axis) - np.take(c, range(size), axis)) / (2 * n + 1)
    return a


def sky_of(card, w, h):
    low, mid, high, back = [np.array(paint(c)[:3]) for c in SKIES[card.sky]]
    rnd = np.random.default_rng(card.seed); y, x = np.mgrid[0:h, 0:w]; t = (y / h)[..., None]; u = x / w - 0.5
    img = np.where(t < 0.5, low + (mid - low) * (t * 2) ** 0.8, mid + (high - mid) * (t * 2 - 1) ** 0.9)
    cloud = sum(smooth_noise(w, h, rnd, c) / 2 ** i for i, c in enumerate((3, 6, 12, 24))) / 1.9
    band = np.exp(-((y / h - 0.62 - u * 0.35) / 0.26) ** 2) * np.clip(cloud * 2.4 - 0.85, 0, 1)
    img = img + band[..., None] * back * 0.55
    glow = np.exp(-((u / 0.5) ** 2 + ((y / h - 0.42) / 0.46) ** 2) * 1.6)[..., None]
    img = img * (0.62 + 0.5 * glow) + back * 0.16 * glow
    for _ in range(int(w * h / 1500)):
        px, py, b = rnd.integers(2, w - 2), rnd.integers(int(h * 0.3), h - 2), rnd.random() ** 3
        img[py, px] += b * 1.6
        if b > 0.45: img[py - 1:py + 2, px] += b * 0.3; img[py, px - 1:px + 2] += b * 0.3
        if b > 0.8: img[py - 3:py + 4, px] += b * 0.16; img[py, px - 3:px + 4] += b * 0.16
    return img


def shoot(card, folder, samples=72):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    s = bpy.context.scene; s.render.engine = "CYCLES"
    prefs = bpy.context.preferences.addons["cycles"].preferences
    try:
        prefs.compute_device_type = "METAL"; prefs.get_devices()
        for d in prefs.devices: d.use = True
        s.cycles.device = "GPU"
    except Exception: pass
    s.cycles.samples = samples; s.cycles.use_denoising = True; s.cycles.max_bounces = 6
    scale = 1.5
    w, h = int(card.size[0] * scale), int(card.size[1] * scale)
    s.render.resolution_x, s.render.resolution_y, s.render.film_transparent = w, h, True
    s.view_settings.view_transform = "Raw"
    build(card, {})
    low, mid, high, back = SKIES[card.sky]
    world = bpy.data.worlds.new("w"); s.world = world; world.use_nodes = True
    bg = world.node_tree.nodes["Background"]; bg.inputs[0].default_value = (*[0.35 * a + 0.13 for a in paint(mid)[:3]], 1); bg.inputs[1].default_value = 0.75
    L = card.look
    lamp("AREA", (L[0] - 4, L[1] + 5, L[2] + 5), L, "#fff1dd", 520, 3)
    lamp("AREA", (L[0] + 5, L[1] + 1.5, L[2] + 3), L, mid, 160, 4)
    lamp("AREA", (L[0] + 3.2, L[1] + 3.2, L[2] - 4.5), L, back, 520, 2.4)
    lamp("AREA", (L[0] - 4.2, L[1] + 1.2, L[2] - 3.5), L, low, 230, 2.4)
    for at, col, power, size in card.lamps: lamp("POINT", at, None, col, power, size)
    c = bpy.data.cameras.new("c"); c.lens = card.lens; o = bpy.data.objects.new("c", c); s.collection.objects.link(o); s.camera = o
    o.location = UP @ Vector(card.eye); o.rotation_euler = (UP @ Vector(L) - o.location).to_track_quat("-Z", "Y").to_euler()
    c.sensor_width = 36
    c.dof.use_dof = True; c.dof.focus_distance = (Vector(card.eye) - Vector(L)).length - 0.35; c.dof.aperture_fstop = card.blur or 0.9
    raw = os.path.join(folder, card.name + ".exr"); s.render.image_settings.file_format = "OPEN_EXR"; s.render.image_settings.color_mode = "RGBA"; s.render.filepath = raw
    bpy.ops.render.render(write_still=True)
    im = bpy.data.images.load(raw); im.colorspace_settings.name = "Non-Color"; a = np.array(im.pixels[:], dtype=np.float64).reshape(h, w, 4); os.remove(raw)
    # The file is linear light, with colours already multiplied by how much is there.
    img = a[..., :3] + sky_of(card, w, h) * (1 - a[..., 3:4])
    spill = np.clip(img - 0.95, 0, 5)
    img = img + soften(spill, w * 0.007) * 0.45 + soften(spill, w * 0.04) * 0.5
    y, x = np.mgrid[0:h, 0:w]; edge = ((x / w - 0.5) ** 2 + (y / h - 0.5) ** 2) * 2
    img *= (1.06 - 0.5 * edge ** 1.3)[..., None]
    # Bright things go to white slowly, and colours stay strong.
    img = np.clip(img * 1.06, 0, None); img = img * (1 + img / 7) / (1 + img * 0.42) * 1.18
    grey = img.mean(axis=2, keepdims=True); img = np.clip(grey + (img - grey) * 1.12, 0, 1)
    img = np.where(img <= 0.0031308, img * 12.92, 1.055 * np.clip(img, 1e-9, None) ** (1 / 2.4) - 0.055)
    out = bpy.data.images.new("out", w, h); out.colorspace_settings.name = "Non-Color"; px = np.ones((h, w, 4)); px[..., :3] = img; out.pixels = px.astype(np.float32).ravel()
    out.filepath_raw = os.path.join(folder, card.name + ".png"); out.file_format = "PNG"; out.save()
    print(f"card {card.name}")


def smile(m, at, w=0.2, deep=0.08, col="#241631", r=0.025):
    """A mouth. Less than zero for `deep` is a sad one."""
    x, y, z = at; m.pipe([(x + (i / 8 - 0.5) * 2 * w, y - deep * (1 - (i / 4 - 1) ** 2), z - abs(i / 4 - 1) ** 2 * 0.05) for i in range(9)], r, col, 10)


def main(cards):
    """`-- folder name name` makes only those."""
    args = sys.argv[sys.argv.index("--") + 1:]; os.makedirs(args[0], exist_ok=True)
    for make in cards:
        name = make.__name__.strip("_")
        if args[1:] and name not in args[1:]: continue
        shoot(make(), args[0])

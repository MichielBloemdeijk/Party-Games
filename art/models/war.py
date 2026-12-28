"""Everything on the map of the war. A planet has a radius of 1.35 there, and the buildings stand on its top."""
import os
import sys
sys.dont_write_bytecode = True
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import *

R = 1.35
WHITE, STONE, DARK, GOLD, STEEL = "#f4f1ea", "#a9b1c4", "#3a4058", "#ffc93c", "#d5dce8"


def spots(n, seed=1, low=-0.75, high=0.95, ok=None):
    """Places on the side of a planet that people see. The top stays free for buildings."""
    out, k = [], seed * 17
    while len(out) < n and k < 4000 + seed * 17:
        k += 1
        lat = low + (high - low) * ((k * 0.7548776662) % 1); lon = ((k * 0.5698402909) % 1 - 0.5) * 3.7; d = sphere_spot(lat, lon)
        if all(d.angle(o) > 1.35 / math.sqrt(n) for o in out) and (not ok or ok(d) > 0.05): out.append(d)
    return out


def standing(m, d, r=R, size=1, turn=0):
    return m.at(matrix=facing(d) @ Matrix.Translation((0, r, 0)) @ turned(0, turn, 0) @ Matrix.Diagonal((size, size, size, 1)))


def planet(name): return Model(name, ground=False, dark=0.4, reach=0.1, fade=0.0, angle=17)


# ---------------------------------------------------------------- planets by what they give

def energy():
    """Hot and dry, with volcanoes that glow."""
    m, high = planet("energy"), hills(3, 1.5, 0.05)
    cones = [(0.32, 0.55, 0.3), (0.05, -0.75, 0.26), (0.62, -0.5, 0.2), (-0.42, 0.15, 0.22), (0.1, 1.5, 0.22)]
    away = craters([(a, b, r + 0.1) for a, b, r in cones])
    world(m, R, "#f0b433", [(lambda d: min(high(d), -away(d)), 0.045, "#ffd25c", "#d08a26"), (lambda d: min(high(d) - 0.3, -away(d)), 0.045, "#ffdf7d", "#d9942a")])
    for a, b, r in cones:
        with standing(m, sphere_spot(a, b), R * 0.985):
            m.lathe((0, 0, 0), [(r * 1.75, -0.05), (r * 1.2, 0.07), (r * 0.72, 0.27), (r * 0.62, 0.3), (r * 0.5, 0.27), (r * 0.42, 0.2), (0, 0.2)], None, 11, bands=["#d9922e", "#c2712c", "#a4532b", "#a4532b", "#7a3a26", "#7a3a26"])
            m.cyl((0, 0.215, 0), r * 0.44, r * 0.44, 0.03, "#ffa42e", 11, 0, glow=True)
            for i in range(3):
                q = i * 2.1 + a * 5
                m.pipe([(math.sin(q) * k * r, y, math.cos(q) * k * r) for k, y in ((0.5, 0.27), (0.68, 0.3), (0.85, 0.215), (1.25, 0.075), (1.6, 0.03))], [0.02, 0.035, 0.04, 0.05, 0.03], "#ffb03a", 4, glow=True)
    return m


def minerals():
    """Purple rock with big crystals."""
    m, high = planet("minerals"), hills(8, 1.7, 0.0)
    pits = [(0.5, 0.7, 0.24), (0.0, 0.1, 0.27), (-0.3, -0.8, 0.22), (-0.55, 0.6, 0.2), (0.55, -0.75, 0.15)]
    hole = craters([(a, b, r + 0.1) for a, b, r in pits])
    world(m, R, "#7a63dc", [(lambda d: min(high(d), -hole(d)), 0.05, "#9d8bfa", "#5d47b8"), (craters(pits), -0.07, "#4a3798", "#5d47b8")], bumpy=0.05)
    colors = ["#c9b8ff", "#ff9fe5", "#9fe8ff", "#e0d2ff"]
    for i, (a, b, r) in enumerate(pits):
        with standing(m, sphere_spot(a, b), R * 0.9):
            for k in range(5 if i < 4 else 3):
                q, s = k * 1.256 + i, (1.15 if k == 0 else 0.62 + 0.1 * (k % 3)) * r * 1.9
                x, z = (0, 0) if k == 0 else (math.sin(q) * r * 0.62, math.cos(q) * r * 0.62)
                m.lathe((x, 0, z), [(0.13 * s, 0), (0.3 * s, s * 0.35), (0.28 * s, s * 1.05), (0, s * 1.5)], colors[(i + (k > 2)) % 4], 6, (0, 0, 0) if k == 0 else (math.cos(q) * 0.5, 0, -math.sin(q) * 0.5), flat=True)
    return m


def science():
    """Green islands with glass domes and a big dish."""
    m, high = planet("science"), hills(21, 1.35, -0.02)
    world(m, R, "#2f9f8e", [(high, 0.05, "#7fdca4", "#c8e8b0"), (lambda d: high(d) - 0.27, 0.045, "#58c088", "#3d9a6c")])
    domes = [(0.42, 0.65, 0.27), (0.12, -0.1, 0.33), (0.5, -0.75, 0.24), (-0.4, 0.62, 0.22), (-0.3, -0.85, 0.24)]
    for i, (a, b, r) in enumerate(domes):
        with standing(m, sphere_spot(a, b), R * 1.03):
            m.cyl((0, 0, 0), r * 1.12, r * 1.2, 0.12, WHITE, 14, 0.03, seg=1)
            if i == 1:
                m.cyl((0, 0.1, 0), 0.05, 0.09, 0.2, STEEL, 8, 0.01)
                m.lathe((0, 0.2, 0.02), [(0, 0), (0.17, 0.05), (0.3, 0.17), (0.32, 0.2), (0.28, 0.17), (0.15, 0.08), (0, 0.05)], WHITE, 16, (0.55, 0, 0))
                m.cyl((0, 0.36, 0.11), 0.012, 0.012, 0.3, STEEL, 5, 0, (0.55, 0, 0)); m.ball((0, 0.5, 0.19), 0.045, "#ff6b6b", 8)
            else:
                m.dome((0, 0.05, 0), r * 0.95, "#8fe0f2", 12, m=4, glow=True)
                for k in range(3): m.pipe([(math.cos(k * PI / 3) * math.cos(t) * r * 0.97, 0.05 + math.sin(t) * r * 0.97, math.sin(k * PI / 3) * math.cos(t) * r * 0.97) for t in (j / 6 * PI for j in range(7))], 0.022, WHITE, 3, ends=False)
    return m


# ---------------------------------------------------------------- planets when they give nothing

def desert():
    m, high = planet("desert"), hills(5, 1.8, 0.12)
    world(m, R, "#e88f5a", [(high, 0.07, "#f7b27c", "#c4663a"), (lambda d: high(d) - 0.2, 0.08, "#ffcf9a", "#d67c4a")])
    for i, d in enumerate(spots(7, 2, ok=lambda d: -high(d))):
        with standing(m, d, R * 0.99, 0.75 + (i % 3) * 0.15, i):
            g = "#4e9f68"
            m.lathe((0, 0, 0), [(0.075, -0.02), (0.075, 0.33), (0.05, 0.4), (0, 0.42)], g, 7)
            for s in (-1, 1): m.pipe([(0, 0.13 + s * 0.03, 0), (s * 0.13, 0.13 + s * 0.03, 0), (s * 0.15, 0.17 + s * 0.03, 0), (s * 0.15, 0.27 + s * 0.03, 0)], [0.045, 0.045, 0.045, 0.03], g, 5)
    return m


def forest():
    m, high = planet("forest"), hills(12, 1.4, -0.15)
    world(m, R, "#4fa6d8", [(high, 0.05, "#86d06f", "#e8d79a"), (lambda d: high(d) - 0.36, 0.05, "#64b557", "#4d9447")])
    for i, d in enumerate(spots(14, 3, ok=high)):
        with standing(m, d, R * 1.03, 0.8 + (i % 4) * 0.14):
            m.pipe([(0, -0.02, 0), (0, 0.1, 0)], 0.035, "#7b5138", 5, ends=False)
            m.lathe((0, 0.08, 0), [(0, 0), (0.14, 0.02), (0.08, 0.17), (0.115, 0.16), (0, 0.36)], ["#2f8f57", "#3fa562", "#287f4e"][i % 3], 7)
    return m


def ocean():
    m, high = planet("ocean"), hills(9, 2.0, 0.3)
    world(m, R, "#4a9fdc", [(high, 0.035, "#f5e0a0", "#8fd6f5"), (lambda d: high(d) - 0.12, 0.04, "#7cc96a", "#5aa552")])
    for i, d in enumerate(spots(6, 6, ok=lambda d: high(d) - 0.04)):
        with standing(m, d, R * 1.06, 0.9, i * 2):
            m.pipe([(0, 0, 0), (0.02, 0.13, 0), (0.07, 0.25, 0)], [0.03, 0.022, 0.018], "#a8764a", 5)
            for k in range(5): q = k * 1.256; m.box((0.07 + math.sin(q) * 0.09, 0.245, math.cos(q) * 0.09), (0.07, 0.025, 0.2), "#3fa65c", 0, (0.4 * math.cos(q), q, 0))
    for i, d in enumerate(spots(5, 9, -0.6, 0.85)):
        with standing(m, d, R * 1.2, 1, i):
            for x, y, z, s in ((-0.13, 0, 0, 0.09), (0, 0.03, 0.02, 0.13), (0.14, 0, -0.01, 0.1)): m.ball((x, y, z), (s * 1.2, s * 0.7, s), "#ffffff", 7, m=5)
    return m


def shrooms():
    m, high = planet("shrooms"), hills(14, 1.5, 0.05)
    world(m, R, "#b277cf", [(high, 0.045, "#d7a2ea", "#9058b0")])
    caps = ["#ff6f91", "#ffd166", "#62d2e8"]
    for i, d in enumerate(spots(10, 5)):
        with standing(m, d, R, 0.75 + (i * 7 % 5) * 0.16):
            m.pipe([(0, -0.03, 0), (0, 0.22, 0)], [0.08, 0.055], "#fff2e2", 7, ends=False)
            m.lathe((0, 0.2, 0), [(0, 0.02), (0.2, 0.02), (0.185, 0.09), (0.11, 0.17), (0, 0.2)], caps[i % 3], 10)
            for k in range(3): q = k * 2.1; m.ball((math.sin(q) * 0.12, 0.345, math.cos(q) * 0.12), (0.04, 0.02, 0.04), "#ffffff", 6, m=4)
    return m


def cheese():
    """Everybody knows what moons are made of."""
    m = planet("cheese")
    holes = [(0.35, 0.35, 0.27), (0.0, -0.35, 0.33), (0.52, -0.7, 0.2), (-0.3, 0.55, 0.23), (0.08, 1.12, 0.26), (-0.62, -0.1, 0.22), (-0.2, -1.2, 0.25), (0.75, 0.75, 0.13), (0.3, -1.45, 0.17), (0.02, 0.18, 0.1), (-0.32, 0.12, 0.09)]
    world(m, R, "#f7cd52", [(craters(holes), -0.13, "#c98f24", "#dda634")])
    with standing(m, sphere_spot(0.47, 0.02), R * 0.99, 1.0, 0.5):
        g = "#b9bfd0"
        m.ball((0, 0.09, 0), (0.1, 0.09, 0.15), g, 10); m.ball((0, 0.12, 0.13), 0.075, g, 10); m.ball((0, 0.12, 0.205), 0.02, "#ff8fa8", 6)
        for s in (-1, 1): m.ball((s * 0.065, 0.19, 0.11), (0.05, 0.05, 0.02), "#f4a9b8", 8); m.ball((s * 0.035, 0.15, 0.19), 0.013, "#20202c", 5)
        m.pipe([(0, 0.06, -0.13), (0.03, 0.04, -0.24), (-0.03, 0.05, -0.33)], [0.018, 0.013, 0.008], "#f4a9b8", 5)
    return m


def candy():
    """A cake with icing and sprinkles."""
    m = planet("candy")
    drip = lambda d: math.asin(max(-1, min(1, d.y))) - 0.02 - 0.2 * math.sin(math.atan2(d.x, d.z) * 7) - 0.1 * math.sin(math.atan2(d.x, d.z) * 4 + 1)
    world(m, R, "#e2688a", [(drip, 0.06, "#fff0e6", "#f0cdbf"), (lambda d: min(-0.62 - math.asin(max(-1, min(1, d.y))) + 0.12 * math.sin(math.atan2(d.x, d.z) * 9), 1), 0.04, "#a4553f", "#8a4533")])
    colors = ["#ff6b9a", "#5fc9f0", "#ffd166", "#8fdc7a", "#b78cf0"]
    for i, d in enumerate(spots(24, 4, 0.2, 1.1)):
        with standing(m, d, R * 1.065, 1, i * 1.9): m.pipe([(-0.06, 0.015, 0), (0.06, 0.015, 0)], 0.028, colors[i % 5], 6)
    for i, d in enumerate(spots(7, 11, -0.4, -0.12)):
        with standing(m, d, R * 0.99): m.ball((0, 0, 0), (0.12, 0.05, 0.12), colors[(i + 1) % 5], 10)
    return m


def ice():
    m, high = planet("ice"), hills(17, 1.6, 0.0)
    world(m, R, "#48b5b0", [(high, 0.05, "#e6fbff", "#9fdfe8"), (lambda d: high(d) - 0.28, 0.05, "#ffffff", "#bfeaf2")])
    for i, d in enumerate(spots(8, 8, ok=high)):
        with standing(m, d, R * 1.02, 0.8 + (i % 3) * 0.2, i):
            for x, s, t in ((0, 1, 0), (0.09, 0.62, -0.35), (-0.08, 0.7, 0.3)): m.lathe((x, 0, 0), [(0.075 * s, 0), (0.06 * s, 0.17 * s), (0, 0.42 * s)], "#a5ecf7", 5, (0, 0, t), flat=True)
    return m


def rocks():
    m, high = planet("rocks"), hills(30, 1.9, 0.08)
    pits = [(0.3, 0.6, 0.25), (-0.1, -0.2, 0.3), (0.5, -0.8, 0.18), (-0.45, 0.6, 0.2), (0.0, -1.3, 0.22)]
    world(m, R, "#93a25a", [(craters([(a, b, r + 0.09) for a, b, r in pits]), 0.045, "#b9c77c", "#7b8947"), (craters(pits), -0.12, "#6d7a40", "#82904d")], bumpy=0.06)
    for i, d in enumerate(spots(8, 7)): m.rock(tuple(d * R), 0.1 + (i % 3) * 0.035, ["#c4cc9a", "#8a8f76"][i % 2], 1, 0.3, i)
    return m


# ---------------------------------------------------------------- what people build. Every level adds something.

def fort(level):
    def make():
        m, w = Model(f"fort{level}", dark=0.4), 0.12
        m.cyl((0, -0.16, 0), 0.78, 0.92, 0.44, "#8d95a9", 8, 0.03, (0, PI / 8, 0))
        for i in range(4):
            a = i * PI / 2
            with m.at(turn=(0, a, 0)):
                m.box((0, 0.24, 0.5), (0.86, 0.4, w), STONE, 0.02, seg=1)
                for k in range(4): m.box((-0.3 + k * 0.2, 0.48, 0.5), (0.11, 0.12, w), "#bcc3d4", 0.015, seg=1)
                m.cyl((0.5, 0.3, 0.5), 0.17, 0.19, 0.62, "#bcc3d4", 10, 0.02)
                m.cyl((0.5, 0.64, 0.5), 0.205, 0.19, 0.12, STONE, 10, 0.02)
                m.lathe((0.5, 0.7, 0.5), [(0, 0), (0.23, 0), (0.2, 0.05), (0, 0.34)], A, 10)
        m.box((0, 0.2, 0.57), (0.26, 0.34, 0.05), "#6b4630", 0.02, seg=1); m.slab((0, 0.36, 0.57), disc(10, 0.13), 0.05, "#6b4630", 0.01)
        if level > 1:
            m.box((0, 0.5, 0), (0.46, 0.95, 0.46), "#c8cedc", 0.03); m.box((0, 1.0, 0), (0.56, 0.12, 0.56), STONE, 0.03)
            for x in (-1, 0, 1):
                for z in (-1, 0, 1):
                    if x or z: m.box((x * 0.22, 1.1, z * 0.22), (0.11, 0.12, 0.11), "#c8cedc", 0.015, seg=1)
            for x in (-0.1, 0.1): m.box((x, 0.75, 0.235), (0.07, 0.17, 0.02), "#ffd98a", 0.01, seg=1, glow=True)
        if level > 2:
            for s in (-1, 1): m.cyl((s * 0.34, 0.62, 0.62), 0.05, 0.07, 0.42, DARK, 10, 0.015, (PI / 2 - 0.25, s * 0.3, 0)); m.ring((s * 0.4, 0.67, 0.81), 0.05, 0.02, GOLD, 10, 5, (PI / 2 - 0.25, s * 0.3, 0))
            m.lathe((0, 1.06, 0), [(0, 0), (0.24, 0), (0.2, 0.06), (0, 0.5)], A, 4, (0, PI / 4, 0), flat=True); m.ball((0, 1.58, 0), 0.05, GOLD, 8)
        return m
    return make


def mine(level):
    def make():
        m = Model(f"mine{level}", dark=0.4)
        m.cyl((0, -0.17, 0), 0.68, 0.88, 0.44, "#8a7058", 9, 0.04)
        # The tower with its wheel
        for x in (-1, 1):
            for z in (-1, 1): m.pipe([(x * 0.3, 0, z * 0.26 - 0.1), (x * 0.09, 0.86, z * 0.08 - 0.1)], 0.04, "#c08a4e", 6)
        for y, s in ((0.3, 0.52), (0.58, 0.36)):
            for z in (-1, 1): m.box((0, y, z * (0.26 - y * 0.2) - 0.1), (s, 0.05, 0.05), "#a87440", 0.01, seg=1)
            for x in (-1, 1): m.box((x * (0.3 - y * 0.24), y, -0.1), (0.05, 0.05, s * 0.85), "#a87440", 0.01, seg=1)
        m.box((0, 0.9, -0.1), (0.34, 0.09, 0.3), "#c08a4e", 0.02)
        m.ring((0, 1.02, -0.1), 0.17, 0.035, DARK, 14, 6, (0, 0, PI / 2)); m.cyl((0, 1.02, -0.1), 0.05, 0.05, 0.12, GOLD, 8, 0.01, (0, 0, PI / 2))
        for i in range(3): m.box((0, 1.02, -0.1), (0.03, 0.32, 0.03), DARK, 0, (i * PI / 3, 0, 0))
        # A cart full of gold
        with m.at((-0.4, 0.05, 0.3), (0, 0.5, 0)):
            m.box((0, 0.17, 0), (0.3, 0.2, 0.22), "#6d7a96", 0.03, (PI, 0, 0), top=(0.8, 0.8))
            for x in (-0.09, 0.09): m.cyl((x, 0.06, 0), 0.06, 0.06, 0.26, DARK, 10, 0.01, (PI / 2, 0, 0))
            for x, z, s in ((-0.06, 0.03, 0.08), (0.07, -0.02, 0.09), (0.01, 0.0, 0.11)): m.rock((x, 0.29, z), s, GOLD, 1, 0.2, x * 50)
        if level > 1:
            with m.at((0.42, 0, 0.14), (0, -0.35, 0)):
                m.box((0, 0.21, 0), (0.42, 0.34, 0.36), "#e8574a", 0.02)
                for s in (-1, 1): m.box((0, 0.44, s * 0.1), (0.5, 0.05, 0.3), "#fbe7d0", 0.015, (s * 0.62, 0, 0), 1)
                m.box((-0.05, 0.16, 0.185), (0.13, 0.22, 0.02), "#6b4630", 0.01, seg=1); m.box((0.11, 0.25, 0.185), (0.1, 0.1, 0.02), "#ffd98a", 0.005, seg=1, glow=True)
        if level > 2:
            for x, z, s in ((0.02, 0.5, 0.17), (0.2, 0.58, 0.12), (-0.1, 0.62, 0.11), (0.08, 0.6, 0.13)): m.rock((x, 0.06 + s * 0.4, z), s, GOLD, 1, 0.25, x * 40)
            m.cyl((0.52, 0.5, -0.2), 0.07, 0.09, 0.8, "#8d95a9", 10, 0.02); m.ring((0.52, 0.88, -0.2), 0.075, 0.025, "#e8574a", 10, 5)
        return m
    return make


def yard(level):
    def make():
        m = Model(f"yard{level}", dark=0.4)
        m.cyl((0, -0.17, 0), 0.74, 0.88, 0.44, "#5d6884", 8, 0.03, (0, PI / 8, 0)); m.cyl((0, 0.06, 0), 0.4, 0.42, 0.05, GOLD, 20, 0.015); m.cyl((0, 0.075, 0), 0.33, 0.34, 0.05, DARK, 20, 0.015)
        # The crane
        for s in (-1, 1):
            m.box((s * 0.52, 0.48, -0.12), (0.1, 1.0, 0.12), "#ffb03a", 0.02); m.box((s * 0.52, 0.07, -0.12), (0.18, 0.1, 0.34), DARK, 0.02)
        m.box((0, 1.0, -0.12), (1.3, 0.13, 0.15), "#ffb03a", 0.03)
        for x in (-0.36, 0, 0.36): m.box((x, 1.0, -0.04), (0.1, 0.14, 0.02), DARK, 0, (0, 0, 0.6))
        m.box((0.2, 1.1, -0.12), (0.2, 0.12, 0.2), "#e8574a", 0.03); m.pipe([(0.2, 0.95, -0.02), (0.2, 0.8, 0.0)], 0.014, DARK, 5)
        # The ship that is being built gets further with every level.
        with m.at((0, 0.1, 0.05)):
            m.lathe((0, 0.07, 0), [(0.1, -0.06), (0.17, 0), (0.2, 0.17), (0.19, 0.3)], WHITE, 14)
            for i in range(3): m.slab((0, 0.05, 0), [(0.15, 0), (0.33, -0.08), (0.33, 0.06), (0.17, 0.25)], 0.05, A, 0.012, (0, i * 2.094 + PI / 6, 0), 1)
            if level == 1:
                m.ring((0, 0.37, 0), 0.19, 0.025, A, 14, 5)
                for i in range(4): m.box((math.sin(i * 1.57) * 0.18, 0.44, math.cos(i * 1.57) * 0.18), (0.03, 0.16, 0.03), STEEL, 0)
            else:
                m.lathe((0, 0.37, 0), [(0.19, 0), (0.17, 0.12), (0.1, 0.27), (0, 0.38)], A, 14); m.ball((0, 0.3, 0.17), (0.075, 0.075, 0.05), "#8fe3ff", 10, glow=True)
        if level > 2:
            for s in (-1, 1):
                with m.at((s * 0.5, 0.05, 0.42), (0, 0, 0), 0.5):
                    m.lathe((0, 0.07, 0), [(0.1, -0.06), (0.17, 0), (0.2, 0.17), (0.16, 0.42), (0, 0.7)], WHITE, 10, bands=[DARK, WHITE, WHITE, A])
                    for i in range(3): m.slab((0, 0.05, 0), [(0.15, 0), (0.33, -0.08), (0.33, 0.06), (0.17, 0.25)], 0.06, A, 0, (0, i * 2.094, 0))
        return m
    return make


def monument(level):
    def make():
        m = Model(f"monument{level}", dark=0.4); m.box((0, -0.2, 0), (1.3, 0.34, 1.3), "#8d95a9", 0.04, top=(0.94, 0.94))
        for i, (s, h) in enumerate(((1.15, 0.14), (0.88, 0.12), (0.62, 0.12))[:1 + level]): m.box((0, [0.0, 0.12, 0.23][i], 0), (s, h, s), ["#b3bacb", "#ccd2df", "#e4e8f0"][i], 0.025)
        y = [0.17, 0.27, 0.27][level - 1]
        m.box((0, y + 0.13, 0), (0.36, 0.24, 0.36), "#8d95a9", 0.03); m.box((0, y + 0.13, 0.18), (0.22, 0.12, 0.03), GOLD, 0.012, seg=1)
        m.box((0, y + 0.58, 0), (0.27, 0.7, 0.27), WHITE, 0.025, top=(0.62, 0.62))
        with m.at((0, y + 1.16, 0), (0.12, 0, 0)):
            m.slab((0, 0, 0), star(5, 0.28, 0.13), 0.13, "#ffd23e", 0.03, glow=True); m.ball((0, -0.24, 0), 0.07, GOLD, 8)
        if level > 1:
            for x in (-1, 1):
                for z in (-1, 1): m.cyl((x * 0.36, 0.33, z * 0.36), 0.05, 0.06, 0.3, WHITE, 8, 0.01); m.ball((x * 0.36, 0.53, z * 0.36), 0.075, "#ffb03a", 8, glow=True)
        if level > 2:
            for s in (-1, 1): m.pipe([(s * 0.16, y + 0.35, 0.17), (s * 0.27, y + 0.5, 0.16), (s * 0.31, y + 0.72, 0.14), (s * 0.24, y + 0.93, 0.12)], [0.03, 0.05, 0.05, 0.02], GOLD, 6)
            for s in (-1, 1): m.slab((s * 0.45, 0.2, 0.46), [(-0.09, -0.12), (0.09, -0.12), (0.09, 0.14), (0, 0.2), (-0.09, 0.14)], 0.05, A, 0.015)
        return m
    return make


def wonder():
    """One of the five parts of a ring around the planet. All of them together close it."""
    m, r, a = Model("wonder", ground=False, dark=0.45), R * 1.68, 2 * PI / 5
    pts = [(math.sin(t) * r, 0, math.cos(t) * r) for t in ((i / 10 - 0.5) * a * 0.97 for i in range(11))]
    m.pipe(pts, 0.1, "#ffcf4a", 8, tall=1.5); m.pipe([(p[0] * 1.045, 0, p[2] * 1.045) for p in pts], 0.055, "#fff3c9", 6)
    with m.at((0, 0, r)):
        m.cyl((0, 0, 0), 0.24, 0.26, 0.34, "#ffb92e", 10, 0.04); m.cyl((0, 0.2, 0), 0.2, 0.22, 0.08, "#fff3c9", 10, 0.02)
        m.lathe((0, 0.22, 0), [(0.17, 0), (0.15, 0.34), (0.19, 0.38), (0.19, 0.44), (0, 0.8)], None, 10, bands=["#fff3c9", "#ffcf4a", "#ffcf4a", "#ff9f3a"])
        m.ball((0, 1.05, 0), 0.075, "#fff0a8", 8, glow=True); m.lathe((0, -0.16, 0), [(0, -0.3), (0.13, -0.1), (0.2, 0)], "#ff9f3a", 10)
        for i in range(5): m.box((math.sin(i * 1.256) * 0.165, 0.4, math.cos(i * 1.256) * 0.165), (0.06, 0.14, 0.02), "#ffe08a", 0, (0, i * 1.256, 0), glow=True)
    return m


def hoop():
    m = Model("hoop", ground=False, fade=0); m.ring((0, 0, 0), R * 1.38, R * 0.062, A, 56, 6, glow=True)
    return m


def flag():
    m = Model("flag", ground=False, dark=0.55); m.cyl((0, 0.65, 0), 0.04, 0.055, 1.4, "#eef1f8", 8, 0.01); m.ball((0, 1.38, 0), 0.085, GOLD, 10)
    n, bm = 8, bmesh.new()
    rows = [[[bm.verts.new((0.03 + i / n * 0.95, y, math.sin(i / n * 6) * 0.09 * (0.3 + i / n) + s * 0.03)) for s in (-1, 1)] for y in (0.72, 1.3)] for i in range(n + 1)]
    for i in range(n):
        (a, b), (c, d) = rows[i], rows[i + 1]
        bm.faces.new([a[1], c[1], d[1], b[1]]); bm.faces.new([a[0], b[0], d[0], c[0]]); bm.faces.new([b[1], d[1], d[0], b[0]]); bm.faces.new([a[0], c[0], c[1], a[1]])
    bm.faces.new([rows[-1][0][0], rows[-1][1][0], rows[-1][1][1], rows[-1][0][1]])
    m.add(bm, A, keep=True)
    return m


def law():
    """A board with a rule on it."""
    m = Model("law", ground=False, dark=0.5)
    m.cyl((0, 0, 0), 0.045, 0.06, 1.1, "#a87440", 8, 0.01)
    with m.at((0, 0.62, 0), (0, 0, 0.05)):
        m.box((0, 0, 0), (0.86, 0.62, 0.1), "#ff4d5e", 0.05); m.box((0, 0, 0.045), (0.68, 0.45, 0.03), "#fff4d6", 0.012, seg=1)
        for i, (w, x) in enumerate(((0.5, 0), (0.42, -0.04), (0.28, -0.11))): m.box((x, 0.12 - i * 0.12, 0.065), (w, 0.055, 0.02), "#2a2f45", 0, glow=True)
    return m


# ---------------------------------------------------------------- homes and fleets

def home():
    """The ship of a side. A is its paint, B its colour, C its legs. People stand in the middle, a little above zero."""
    m = Model("home", ground=False, dark=0.42, reach=0.2)
    m.lathe((0, 0, 0), [(0, -0.62), (0.3, -0.6), (0.52, -0.5), (0.98, -0.3), (1.0, -0.22), (1.34, -0.13), (1.47, 0.0), (1.45, 0.1), (1.34, 0.16), (1.22, 0.16), (1.17, 0.13), (0, 0.13)], None, 32,
            bands=["#2b3145", "#2b3145", B, B, "#2b3145", A, B, B, B, shade("#2b3145", 1), A])
    m.ring((0, 0.135, 0), 0.8, 0.02, shade("#8fa0c0", 1), 28, 4); m.cyl((0, 0.13, 0), 0.5, 0.5, 0.02, B, 24, 0)
    m.cyl((0, 0.137, 0), 0.42, 0.42, 0.02, A, 24, 0)
    m.dome((0, -0.58, 0), (0.3, 0.2, 0.3), "#8fe3ff", 14, (PI, 0, 0), 4, glow=True)
    for i in range(12):
        a = (i + 0.5) / 12 * 2 * PI
        m.ball((math.sin(a) * 1.41, 0.08, math.cos(a) * 1.41), (0.07, 0.055, 0.07), "#ffe9b0", 7, glow=True)
    # Engines at the back, and a cabin with a dish
    for s in (-1, 1):
        with m.at((s * 0.95, 0.08, -0.98), (0, s * 0.35, 0)):
            m.lathe((0, 0, 0), [(0.14, -0.42), (0.2, -0.36), (0.23, 0), (0.2, 0.26), (0.1, 0.42), (0, 0.46)], None, 12, (PI / 2, 0, 0), bands=[C, C, B, A, A]); m.cyl((0, 0, -0.4), 0.13, 0.13, 0.05, "#7fd8ff", 10, 0, (PI / 2, 0, 0), glow=True)
            m.box((0, 0.22, -0.1), (0.05, 0.24, 0.36), B, 0.02, (-0.2, 0, 0), 1)
    with m.at((0, 0.12, -1.02)):
        m.box((0, 0.13, 0), (0.62, 0.3, 0.36), A, 0.08); m.box((0, 0.17, 0.17), (0.46, 0.13, 0.05), "#8fe3ff", 0.02, seg=1, glow=True)
        m.cyl((0.18, 0.4, -0.05), 0.018, 0.025, 0.3, C, 6, 0); m.ball((0.18, 0.57, -0.05), 0.05, "#ff5d5d", 8, glow=True)
        m.lathe((-0.14, 0.33, -0.04), [(0, 0), (0.1, 0.03), (0.17, 0.1), (0.1, 0.06), (0, 0.04)], B, 12, (0.7, 0.3, 0))
    return m


def dart():
    """Small and fast: a narrow arrow."""
    m = Model("dart", ground=False, dark=0.5)
    m.lathe((0, 0, 0.02), [(0.05, -0.27), (0.085, -0.2), (0.095, 0), (0.065, 0.2), (0, 0.42)], None, 10, (PI / 2, 0, 0), bands=["#3a4058", A, A, WHITE])
    m.slab((0, -0.01, -0.02), [(-0.36, -0.26), (-0.27, -0.27), (0, -0.16), (0.27, -0.27), (0.36, -0.26), (0.33, -0.12), (0.06, 0.2), (-0.06, 0.2), (-0.33, -0.12)], 0.05, A, 0.012, (PI / 2, 0, 0), 1)
    for s in (-1, 1): m.box((s * 0.34, 0.02, -0.14), (0.045, 0.07, 0.3), WHITE, 0.012, seg=1)
    m.slab((0, 0.12, -0.17), [(-0.12, -0.06), (0.1, -0.06), (-0.04, 0.12), (-0.12, 0.12)], 0.035, WHITE, 0, (0, PI / 2 + PI, 0))
    m.ball((0, 0.065, 0.1), (0.05, 0.05, 0.11), "#233049", 8)
    m.cyl((0, 0, -0.26), 0.055, 0.04, 0.03, "#ffb347", 8, 0, (PI / 2, 0, 0), glow=True)
    return m


def tank():
    """Slow and strong: a square with a barrel."""
    m = Model("tank", ground=False, dark=0.45)
    for s in (-1, 1):
        m.slab((s * 0.2, -0.05, 0), [(math.cos(t) * 0.09 + (0.2 if math.cos(t) > 0 else -0.2), math.sin(t) * 0.09) for t in ((i + 0.5) / 10 * 2 * PI for i in range(10))], 0.13, "#3a4058", 0.015, (0, PI / 2, 0), 1)
        for z in (-0.18, 0, 0.18): m.cyl((s * 0.27, -0.05, z), 0.045, 0.045, 0.02, "#aab4c8", 8, 0, (0, 0, PI / 2))
    m.box((0, 0.05, 0), (0.36, 0.14, 0.5), A, 0.04, top=(0.9, 0.86)); m.cyl((0, 0.17, -0.04), 0.13, 0.16, 0.13, A, 12, 0.03); m.cyl((0, 0.24, -0.06), 0.06, 0.07, 0.04, WHITE, 8, 0.01)
    m.cyl((0, 0.17, 0.24), 0.042, 0.05, 0.38, WHITE, 8, 0, (PI / 2, 0, 0)); m.cyl((0, 0.17, 0.43), 0.062, 0.062, 0.09, "#3a4058", 8, 0.01, (PI / 2, 0, 0))
    return m


def bomber():
    """Wide and round, with something nasty below it."""
    m = Model("bomber", ground=False, dark=0.45)
    m.ball((0, 0.03, 0), (0.17, 0.14, 0.29), A, 12); m.ball((0, 0.1, 0.13), (0.09, 0.08, 0.1), "#233049", 8)
    m.slab((0, 0.03, 0.02), [(-0.47, -0.12), (0.47, -0.12), (0.5, 0), (0.44, 0.07), (0, 0.15), (-0.44, 0.07), (-0.5, 0)], 0.065, A, 0.02, (PI / 2, 0, 0), 1)
    for s in (-1, 1):
        m.ball((s * 0.3, 0.03, 0.07), (0.085, 0.085, 0.13), WHITE, 8); m.cyl((s * 0.3, 0.03, 0.2), 0.11, 0.11, 0.012, "#3a4058", 10, 0, (PI / 2, 0, 0)); m.box((s * 0.44, 0.03, -0.02), (0.05, 0.075, 0.18), WHITE, 0.012, seg=1)
    m.box((0, 0.06, -0.3), (0.34, 0.035, 0.11), WHITE, 0.01, seg=1); m.slab((0, 0.15, -0.29), [(-0.08, -0.08), (0.07, -0.08), (-0.03, 0.1), (-0.08, 0.1)], 0.04, A, 0, (0, PI * 1.5, 0))
    m.ball((0, -0.12, 0.02), (0.075, 0.075, 0.12), "#3a4058", 8)
    return m


main([energy, minerals, science, desert, forest, ocean, shrooms, cheese, candy, ice, rocks, *[f(i) for f in (fort, mine, yard, monument) for i in (1, 2, 3)], wonder, hoop, flag, law, home, dart, tank, bomber])

"""Where a planet window looks at: what a planet makes, one that nobody knows, and somebody's home."""
import math
import os
import random
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from scene import PI, Card, eyes, main, note, planet, robot, ship, smile, stalk, stars_of  # noqa: E402
from events import one  # noqa: E402

WIDE = (640, 320)


def energy():
    m = Card("energy", "gold", look=(0, 0.95, 0), eye=(0.2, 1.05, 6.0), size=WIDE, ground="#c8763a")
    for i, (x, z, s) in enumerate(((-1.7, -0.3, 1.15), (0.1, -0.6, 1.35), (1.75, -0.2, 1.05))):
        with m.at((x, 0, z), (0, 0.2 * x, 0), s):
            m.lathe((0, 0, 0), [(0.13, 0), (0.09, 0.9), (0.06, 1.6)], "#fff0d6", 20, keep=True); m.ball((0, 1.62, 0.05), 0.12, "#ff5a4a", 20)
            for k in range(3): a = k * 2 * PI / 3 + i * 0.7; m.slab((math.sin(a) * 0.42, 1.62 + math.cos(a) * 0.42, 0.12), [(-0.07, -0.36), (0.07, -0.36), (0.03, 0.4), (-0.02, 0.4)], 0.03, "#ffffff", 0.01, turn=(0, 0, -a))
    for x, z in ((-0.85, 0.8), (0.95, 0.75)):
        m.cyl((x, 0.12, z), 0.36, 0.42, 0.24, "#59617f", 30, glow="metal"); m.ball((x, 0.52, z), 0.27, "#fff3b8", 28, glow=2.2); m.ball((x, 0.52, z), 0.36, "#ffe27a", 30, glow="glass"); m.lamp((x, 0.7, z + 0.5), "#ffd34d", 14)
    m.slab((0.05, 0.62, 1.1), [(0.05, 0.42), (-0.24, -0.06), (-0.03, -0.06), (-0.1, -0.45), (0.24, 0.1), (0.03, 0.1), (0.16, 0.42)], 0.08, "#ffd92a", 0.02, glow=1.6)
    return m


def minerals():
    m = Card("minerals", "folk", look=(0, 0.85, 0), eye=(-0.2, 1.05, 5.8), size=WIDE, ground="#6a4ab0")
    rnd = random.Random(12)
    for i in range(26):
        x = (rnd.random() - 0.5) * 5.4; z = rnd.uniform(-1.4, 0.7); h = rnd.uniform(0.35, 1.5) * (1 - z * 0.25); r = h * 0.2
        if abs(x) < 0.7 and z > -0.3: continue
        c = rnd.choice(["#b79bff", "#8f6bff", "#ff8af0", "#7ad8ff", "#d8c8ff"])
        m.lathe((x, h * 0.32, z), [(0, -h * 0.45), (r * 0.9, -h * 0.3), (r, h * 0.35), (0, h * 0.8)], c, 6, turn=(rnd.uniform(-0.3, 0.3), rnd.random() * 3, rnd.uniform(-0.4, 0.4)), flat=True, glow=rnd.choice([0.35, "shine", 0.8]))
    one(m, (0.0, 0, 0.6), "#ffb03a", 0.82, 0.3, (0.3, 0)); m.dome((0, 1.02, 0.6), (0.38, 0.27, 0.36), "#ffd23c", 26); m.cyl((0.1, 1.15, 0.93), 0.08, 0.08, 0.07, "#fff6c8", 14, turn=(PI / 2, 0, 0), glow=5)
    m.pipe([(0.55, 0.05, 0.85), (0.75, 0.95, 0.75)], 0.035, "#8a4a24", 8); m.pipe([(0.45, 1.0, 0.75), (0.75, 1.02, 0.75), (1.05, 0.85, 0.75)], [0.015, 0.055, 0.015], "#cfd8ea", 8, glow="metal")
    m.lamp((-1.4, 0.8, 0.8), "#c79bff", 22); m.lamp((1.6, 0.9, 0.7), "#7ad8ff", 18)
    return m


def science():
    m = Card("science", "make", look=(0, 0.9, 0), eye=(0.2, 1.05, 5.9), size=WIDE, ground="#2f8a7a")
    for x, z, r in ((-1.5, -0.4, 0.95), (1.6, -0.5, 0.8)):
        m.cyl((x, 0.08, z), r * 1.05, r * 1.1, 0.16, "#ffffff", 44); m.dome((x, 0.14, z), (r, r * 0.95, r), "#c8fff0", 44, glow="glass"); m.pipe([(x, 0.15, z), (x + 0.04, 0.55, z)], 0.07, "#8a4a24", 10)
        for k in range(6): a = k; m.ball((x + math.sin(a) * 0.2, 0.62 + (k % 3) * 0.09, z + math.cos(a) * 0.2), 0.17, ["#5fe07a", "#3fb85a"][k % 2], 16)
        for k in range(3): m.ball((x + math.sin(k * 2.1) * 0.3, 0.62, z + math.cos(k * 2.1) * 0.3), 0.06, "#ff5a8a", 12)
    m.lathe((0.05, 0, 0.35), [(0, 0.02), (0.44, 0.02), (0.48, 0.1), (0.17, 0.72), (0.15, 1.15), (0.2, 1.2), (0.13, 1.2), (0.11, 0.72)], "#d8fff4", 40, glow="glass"); m.lathe((0.05, 0, 0.35), [(0, 0.06), (0.41, 0.06), (0.42, 0.13), (0.26, 0.48), (0, 0.48)], "#5fffc0", 36, glow=1.4)
    for i, (x, y, r) in enumerate(((0.0, 0.75, 0.06), (0.12, 1.35, 0.08), (-0.06, 1.62, 0.11), (0.16, 1.95, 0.08))): m.ball((x + 0.03, y, 0.35), r, "#9fffe0", 16, glow=1.4)
    m.lamp((0.05, 0.5, 1.1), "#5fffc0", 16); note(m, (2.2, 1.8, 0), (0, 0, 0.2), 0.0001) if False else None
    for k, (x, y) in enumerate(((-0.95, 1.9), (-0.55, 2.1), (1.0, 2.0))): m.ball((x, y, -0.8), 0.06, "#ffffff", 10, glow=5)
    return m


def unknown():
    m = Card("unknown", "night", look=(0, 1.0, 0), eye=(0, 1.0, 6.0), size=WIDE)
    m.ball((0, 0.95, -1.2), 1.75, "#141c46", 72); [m.ball((math.sin(a) * 1.72, 0.95 + b, -1.2 + math.cos(a) * 1.55), 0.24, "#0f1638", 20) for a, b in ((-0.6, 0.4), (0.7, -0.5), (0.2, 0.9))]
    pts = [(math.cos(a) * 0.36, 1.4 + math.sin(a) * 0.36, 0.7) for a in [PI * (1.0 - k / 12 * 1.45) for k in range(13)]] + [(0.03, 0.88, 0.7), (0.0, 0.68, 0.7)]
    m.pipe(pts, 0.105, "#ffd84d", 18, glow=1.1); m.ball((0, 0.34, 0.7), 0.14, "#ffd84d", 24, glow=1.1); m.lamp((0, 1.0, 1.4), "#ffd84d", 12)
    for i in range(16): a = i / 16 * 2 * PI; m.ball((math.cos(a) * 2.35, 0.95 + math.sin(a) * 0.55, -1.2 + math.sin(a) * 0.9), 0.05 + (i % 3) * 0.02, "#7f9bff", 10, glow=2)
    # Something looks back.
    for x, y in ((-0.98, 1.55), (1.1, 0.5)): [m.ball((x + s * 0.09, y, 0.35), (0.045, 0.06, 0.03), "#ffffff", 12, glow=6) for s in (-1, 1)]
    return m


def base():
    m = Card("base", "night", look=(0, 0.95, 0), eye=(0.1, 1.15, 6.0), size=WIDE, ground="#5a78c8")
    m.cyl((0, 0.12, -0.2), 1.35, 1.5, 0.26, "#eef2ff", 54, r=0.05); m.ring((0, 0.24, -0.2), 1.3, 0.04, "#5af5ff", 54, glow=3); m.dome((0, 0.22, -0.2), (0.95, 0.9, 0.95), "#a8e8ff", 50, glow="glass"); one(m, (0, 0.22, 0.05), "#7af0b0", 0.62, 0.1, (0.2, 0.1))
    m.box((0.45, 0.35, -0.1), (0.35, 0.25, 0.3), "#ff8a5a", 0.05)
    for s in (-1, 1): m.cyl((s * 1.75, 0.55, -0.4), 0.3, 0.36, 1.1, "#ffffff", 30, r=0.05); m.lathe((s * 1.75, 1.1, -0.4), [(0.33, 0), (0, 0.45)], "#ff4757", 30, keep=True); m.box((s * 1.75, 0.65, -0.08), (0.16, 0.22, 0.08), "#ffe08a", 0.03, glow=2.5)
    ship(m, (2.35, 1.65, -0.9), (0.2, 0.3, -0.9), 0.42); m.pipe([(-1.1, 0.2, 0.55), (-1.1, 1.6, 0.55)], 0.03, "#ffd84d", 8, glow="metal"); m.slab((-0.8, 1.4, 0.55), [(-0.28, -0.18), (0.32, -0.1), (0.2, 0.02), (0.32, 0.14), (-0.28, 0.18)], 0.03, "#5ad16a", 0.01)
    planet(m, (-2.35, 2.05, -2), 0.4, "#ff9d5a", ring="#ffe0a0")
    return m


CARDS = [energy, minerals, science, unknown, base]
if __name__ == "__main__": main(CARDS)

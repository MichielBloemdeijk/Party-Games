"""The rare parts of a ship, and the largest things on the places where something is going on. Sizes are the ones of the simple shapes in
games/ship/client/toys.ts and outings.ts, because doors, hands and signs still come from there. A is the colour of the owner."""
import os
import sys
sys.dont_write_bytecode = True
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import *

WHITE, DARK, BLACK, STEEL, GOLD, RED = "#f7f8ff", "#2b3145", "#1b1b26", "#c3ccda", "#ffc93c", "#ff5f5f"
WALNUT, OAK, BARK = "#8a5a33", "#c98f55", "#6b4527"
FRONT = (PI / 2, 0, 0)


def around(n, r=0, turn=0):
    return [((i + turn) / n * 2 * PI, math.cos((i + turn) / n * 2 * PI) * r, math.sin((i + turn) / n * 2 * PI) * r) for i in range(n)]


def castle():
    """A tower full of air."""
    m = Model("castle", dark=0.5)
    for i in range(5):
        m.lathe((0, i * 0.27, 0), [(0, 0), (0.29, 0.005), (0.36, 0.05), (0.395, 0.135), (0.36, 0.22), (0.29, 0.265), (0, 0.27)], [A, "#ffd166", RED, "#ffd166", A][i], 20)
    m.lathe((0, 1.35, 0), [(0, 0), (0.31, 0), (0.375, 0.05), (0.39, 0.11), (0.35, 0.18), (0, 0.2)], RED, 20)
    for a, x, z in around(7, 0.32, 0.5): m.box((x, 1.6, z), (0.2, 0.22, 0.15), "#ffd166", 0.06, (0, PI / 2 - a, 0))
    m.lathe((0, 1.58, 0), [(0, 0), (0.29, 0), (0.29, 0.12), (0, 0.12)], WHITE, 18)
    m.lathe((0, 1.68, 0), [(0, -0.03), (0.3, -0.03), (0.4, 0.0), (0.41, 0.05), (0.3, 0.2), (0.16, 0.42), (0.05, 0.56), (0, 0.58)], A, 20)
    for a, x, z in around(6): m.pipe([(math.cos(a) * r, 1.68 + y, math.sin(a) * r) for r, y in ((0.405, 0.055), (0.3, 0.2), (0.16, 0.42), (0.05, 0.56))], 0.018, WHITE, 5)
    m.ball((0, 2.28, 0), 0.075, GOLD, 12)
    # A small door and a window, that go nowhere
    m.box((0, 0.27, 0.385), (0.24, 0.4, 0.05), WHITE, 0.024, (-0.02, 0, 0)); m.ball((0, 0.47, 0.375), (0.12, 0.1, 0.035), WHITE, 12)
    m.box((0, 0.25, 0.405), (0.15, 0.36, 0.04), DARK, 0.018); m.ball((0, 0.44, 0.4), (0.075, 0.07, 0.025), DARK, 10)
    m.cyl((0, 1.08, 0.36), 0.1, 0.1, 0.09, WHITE, 14, 0.03, FRONT); m.cyl((0, 1.08, 0.385), 0.065, 0.065, 0.06, DARK, 12, 0.015, FRONT)
    return m


def fridge():
    """Without the upper door, because that one opens."""
    m = Model("fridge", dark=0.5)
    m.box((0, 0.98, -0.01), (0.88, 1.8, 0.7), WHITE, 0.09, seg=3)
    m.box((0, 0.375, 0.345), (0.8, 0.52, 0.07), "#ffffff", 0.03); m.box((0, 0.375, 0.383), (0.66, 0.38, 0.03), "#e6ebf7", 0.01, seg=1)
    m.pipe([(-0.2, 0.52, 0.37), (-0.2, 0.52, 0.43), (0.2, 0.52, 0.43), (0.2, 0.52, 0.37)], 0.022, STEEL, 7)
    m.box((0, 0.09, 0.3), (0.74, 0.07, 0.05), DARK, 0.01, seg=1)
    for s in (-1, 1):
        for z in (-0.25, 0.25): m.cyl((s * 0.32, 0.04, z), 0.05, 0.06, 0.08, DARK, 10, 0.012, seg=1)
        for i in range(4): m.box((s * 0.442, 1.5 + i * 0.055, -0.14), (0.012, 0.022, 0.26), "#c6cddd", 0, seg=1)
    # Magnets on the drawer
    m.slab((-0.22, 0.34, 0.4), star(5, 0.065, 0.03), 0.02, GOLD, 0.006, seg=1); m.ball((0.02, 0.29, 0.4), (0.045, 0.045, 0.018), "#ff6b6b", 9); m.box((0.2, 0.36, 0.4), (0.08, 0.08, 0.02), "#80ed99", 0.008, (0, 0, 0.3), 1)
    # What everybody has on top of it
    m.box((0, 1.9, -0.01), (0.8, 0.06, 0.62), A, 0.025)
    m.box((-0.16, 2.03, -0.06), (0.4, 0.22, 0.3), A(0.9), 0.09, seg=3); m.box((-0.16, 2.0, 0.095), (0.34, 0.03, 0.03), A(0.65), 0.01, seg=1); m.ball((-0.16, 2.04, 0.1), 0.022, GOLD, 7)
    m.box((0.23, 2.09, -0.04), (0.19, 0.34, 0.09), "#ffb03a", 0.012, (0, -0.25, 0), 1); m.ball((0.24, 2.08, 0.008), (0.06, 0.06, 0.012), "#fff6dc", 10, (0, -0.25, 0)); m.box((0.24, 2.2, 0.006), (0.14, 0.05, 0.012), "#c5303b", 0.004, (0, -0.25, 0), 1)
    return m


def cuckoo():
    """A clock as large as you. The hands, the pendulum, the doors and the bird come from the game."""
    m = Model("cuckoo", dark=0.5)
    m.box((0, 0.05, 0), (0.74, 0.1, 0.5), WALNUT, 0.03); m.box((0, 0.13, 0), (0.56, 0.08, 0.4), OAK, 0.025)
    m.box((0, 0.5, -0.05), (0.3, 0.86, 0.26), WALNUT, 0.03)
    for s in (-1, 1): m.box((s * 0.15, 0.5, 0.0), (0.05, 0.8, 0.3), OAK, 0.018, seg=1)
    m.box((0, 1.42, -0.01), (0.88, 1.1, 0.4), WALNUT, 0.03); m.slab((0, 1.96, -0.2), [(-0.42, 0), (0.42, 0), (0, 0.37)], 0.38, WALNUT, 0.01, seg=1)
    for i in range(5): m.box((-0.34 + i * 0.17, 1.42, 0.188), (0.158, 1.04, 0.03), OAK if i % 2 else "#b97c48", 0.01, seg=1)
    # The roof has shingles
    for s in (-1, 1):
        for i in range(4):
            t = (i + 0.4) / 4; m.box((s * (0.02 + t * 0.6), 2.44 - t * 0.52, 0.02), (0.2, 0.055, 0.66), A if i % 2 == 0 else A(0.84), 0.02, (0, 0, -s * 0.7), 1)
    m.box((0, 2.45, 0.02), (0.13, 0.08, 0.7), A(0.75), 0.03)
    # The face of the clock
    m.cyl((0, 1.32, 0.21), 0.3, 0.3, 0.06, "#fff4d6", 28, 0.01, FRONT, 1); m.cyl((0, 1.32, 0.238), 0.262, 0.262, 0.02, "#fff4d6", 28, 0, FRONT, 1); m.ring((0, 1.32, 0.235), 0.305, 0.04, A, 28, 8, FRONT)
    for i in range(12):
        a = i * PI / 6; m.box((math.sin(a) * 0.225, 1.32 + math.cos(a) * 0.225, 0.25), (0.024, 0.035 if i % 3 else 0.07, 0.014), DARK, 0, (0, 0, -a), 1)
    # A frame around the doors, and leaves all around
    for s in (-1, 1): m.box((s * 0.175, 1.85, 0.215), (0.04, 0.34, 0.05), "#fff0d6", 0.012, seg=1)
    m.box((0, 2.02, 0.215), (0.39, 0.04, 0.05), "#fff0d6", 0.012, seg=1); m.box((0, 1.685, 0.23), (0.42, 0.035, 0.09), "#fff0d6", 0.012, seg=1); m.box((0, 1.85, 0.202), (0.31, 0.3, 0.012), BLACK, 0, seg=1)
    for s in (-1, 1):
        for x, y, t, k in ((0.4, 0.9, -0.5, 1), (0.28, 0.86, -0.1, 0.9), (0.44, 1.04, -1.2, 0.9), (0.42, 1.78, 1.0, 0.8)): m.ball((s * x, y, 0.225), (0.1 * k, 0.045 * k, 0.028), "#4fbf6a" if k == 1 else "#3a9d55", 9, (0, 0, s * t))
        m.ball((s * 0.36, 0.97, 0.245), 0.036, "#ff5f5f", 8); m.ball((s * 0.42, 0.97, 0.245), 0.03, "#ff5f5f", 8)
    # Two weights on chains
    for s, y in ((-1, 0.48), (1, 0.62)): m.pipe([(s * 0.27, 0.9, 0.12), (s * 0.27, y, 0.12)], 0.01, GOLD, 5); m.lathe((s * 0.27, y - 0.2, 0.12), [(0, 0), (0.03, 0.01), (0.05, 0.07), (0.045, 0.15), (0.015, 0.2), (0, 0.2)], GOLD, 10)
    return m


def croc():
    """It is always green. Only the ring is yours."""
    m = Model("croc", dark=0.4)
    skin = lambda p, n: mix("#62cc72", "#d9f2a0", max(0, min(1, (0.12 - p.y) * 14)) if n.y < 0.3 else 0)
    m.melt([(0, 0.2, 0.05, 0.42, 0.2, 0.5), (0, 0.2, -0.35, 0.35, 0.18, 0.4), (0, 0.2, 0.42, 0.33, 0.18, 0.32), (0, 0.23, 0.72, 0.28, 0.17, 0.26), (0, 0.17, 0.98, 0.2, 0.11, 0.26), (0, 0.16, 1.16, 0.17, 0.1, 0.17),
            (0, 0.19, -0.72, 0.23, 0.14, 0.28), (0, 0.18, -0.97, 0.15, 0.11, 0.24), (0, 0.2, -1.18, 0.09, 0.08, 0.17), (0.14, 0.36, 0.68, 0.1), (-0.14, 0.36, 0.68, 0.1), (0.07, 0.24, 1.24, 0.065), (-0.07, 0.24, 1.24, 0.065)], None, 0.034, 1100, 3, skin)
    for s in (-1, 1):
        m.ball((s * 0.145, 0.395, 0.735), 0.075, "#ffffff", 11); m.ball((s * 0.15, 0.4, 0.785), (0.034, 0.04, 0.026), BLACK, 8); m.ball((s * 0.07, 0.275, 1.285), 0.02, "#2f7d3f", 6)
        for z, t in ((-0.45, 0.7), (0.4, -0.5)):
            m.ball((s * 0.43, 0.1, z), (0.17, 0.085, 0.12), "#52b964", 10, (0, s * t, 0))
            for i in range(3): m.ball((s * (0.55 + (i == 1) * 0.03), 0.07, z + (i - 1) * 0.07 + t * -0.07), 0.028, "#fff4d6", 6)
        # Teeth, and a mouth that smiles
        m.pipe([(s * 0.02, 0.13, 1.335), (s * 0.13, 0.135, 1.27), (s * 0.19, 0.15, 1.08), (s * 0.24, 0.2, 0.86), (s * 0.265, 0.25, 0.76)], 0.013, "#2f7d3f", 5)
        for i, (x, y, z) in enumerate(((0.07, 0.115, 1.32), (0.145, 0.115, 1.24), (0.175, 0.12, 1.14), (0.195, 0.13, 1.04), (0.215, 0.145, 0.94))): m.cyl((s * x, y, z), 0.026, 0.004, 0.06, "#ffffff", 6, 0, seg=1)
        m.ball((s * 0.24, 0.27, 0.74), (0.035, 0.03, 0.04), "#ff9fb0", 7)
    for i in range(7): z = 0.42 - i * 0.22; m.cyl((0, 0.41 - max(0, i - 3) * 0.032 - (0.02 if i == 0 else 0), z), 0.008, 0.065 - max(0, i - 3) * 0.008, 0.12, GOLD, 7, 0.006, seg=1)
    with m.at((0, 0.2, 0.06), size=(1.04, 0.54, 1)): m.ring((0, 0, 0), 0.41, 0.055, A, 26, 8, FRONT)
    # Where the air goes in, and out
    m.cyl((0.12, 0.3, -0.72), 0.03, 0.035, 0.07, WHITE, 9, 0.01, seg=1); m.cyl((0.12, 0.345, -0.72), 0.036, 0.036, 0.03, RED, 9, 0.008, seg=1)
    return m


# ---------------------------------------------------------------- the places

def cab():
    """The front of the moving van."""
    m = Model("cab", dark=0.5)
    c = "#ff7a45"
    m.box((0, 0.86, 0.0), (2, 0.95, 1.5), c, 0.17, seg=3); m.box((0, 1.5, -0.1), (1.9, 0.75, 1.25), c, 0.2, seg=3, top=(0.92, 0.86))
    m.box((0, 1.47, 0.5), (1.6, 0.5, 0.08), "#26345c", 0.035, (-0.13, 0, 0)); m.box((-0.45, 1.5, 0.545), (0.18, 0.4, 0.012), "#6f8fd0", 0, (-0.13, 0, 0.35), 1); m.box((-0.2, 1.5, 0.545), (0.07, 0.4, 0.012), "#6f8fd0", 0, (-0.13, 0, 0.35), 1)
    for s in (-1, 1):
        m.box((s * 0.93, 1.48, -0.1), (0.06, 0.42, 0.75), "#26345c", 0.025); m.box((s * 1.0, 0.95, -0.02), (0.03, 0.05, 0.22), STEEL, 0.012, seg=1)
        m.pipe([(s * 0.92, 1.3, 0.42), (s * 1.14, 1.34, 0.5)], 0.025, DARK, 6); m.box((s * 1.16, 1.43, 0.5), (0.12, 0.28, 0.07), DARK, 0.03); m.box((s * 1.16, 1.43, 0.462), (0.08, 0.22, 0.01), "#a9c4ee", 0, seg=1)
        m.cyl((s * 0.7, 0.78, 0.745), 0.19, 0.19, 0.08, STEEL, 16, 0.02, FRONT); m.ball((s * 0.7, 0.78, 0.785), (0.145, 0.145, 0.06), "#fff3b0", 14, glow=True); m.box((s * 0.94, 0.78, 0.74), (0.1, 0.13, 0.05), "#ffb52e", 0.02, seg=1)
        m.box((s * 0.55, 1.885, 0.1), (0.12, 0.08, 0.1), "#ffb52e", 0.02, seg=1)
    for i in range(4): m.box((0, 0.65 + i * 0.09, 0.755), (0.8, 0.045, 0.05), "#fff4e0", 0.015, seg=1)
    m.box((0, 0.42, 0.72), (2.14, 0.26, 0.3), "#dfe5ee", 0.07); m.box((0, 0.42, 0.875), (0.5, 0.15, 0.02), "#ffd166", 0.008, seg=1)
    for s in (-1, 1): m.pipe([(s * 0.15 - 0.3, 1.24, 0.6), (s * 0.15 + 0.1, 1.42, 0.575)], 0.014, BLACK, 5)
    m.box((0, 1.98, -0.1), (0.7, 0.14, 0.4), "#ffffff", 0.05)
    return m


def tollbooth():
    m = Model("tollbooth", dark=0.5)
    m.box((0, 0.06, 0), (1.66, 0.12, 1.66), "#8f9bb3", 0.03); m.box((0, 0.5, 0), (1.5, 0.84, 1.5), "#e2433f", 0.05)
    for s in (-1, 1):
        for y in (0.3, 0.68):
            m.box((s * 0.755, y, 0), (0.03, 0.12, 1.4), WHITE, 0.01, seg=1); m.box((0, y, s * 0.755), (1.4, 0.12, 0.03), WHITE, 0.01, seg=1)
        for z in (-1, 1): m.box((s * 0.69, 1.44, z * 0.69), (0.12, 1.08, 0.12), WHITE, 0.03)
        m.box((s * 0.68, 1.45, 0), (0.03, 0.94, 1.3), "#bfe8f5", 0, seg=1)
    m.box((0, 1.45, -0.68), (1.3, 0.94, 0.03), "#bfe8f5", 0, seg=1); m.box((0, 1.45, 0.66), (1.3, 0.94, 0.03), "#5a7fa8", 0, seg=1)
    # The window where you pay is open a little
    m.box((0, 0.97, 0.78), (1.3, 0.07, 0.42), OAK, 0.025); m.box((-0.33, 1.45, 0.69), (0.6, 0.9, 0.03), "#d6f2fb", 0, seg=1); m.box((-0.02, 1.45, 0.7), (0.05, 0.94, 0.05), WHITE, 0.015, seg=1)
    m.cyl((0.42, 1.03, 0.82), 0.12, 0.09, 0.06, STEEL, 14, 0.015); m.cyl((0.4, 1.06, 0.82), 0.05, 0.05, 0.025, GOLD, 10, 0.008, seg=1); m.cyl((0.46, 1.07, 0.84), 0.05, 0.05, 0.025, GOLD, 10, 0.008, (0.3, 0, 0.2), 1)
    m.box((0, 2.02, 0), (1.9, 0.16, 1.9), WHITE, 0.06); m.box((0, 2.13, 0), (1.5, 0.12, 1.5), "#e2433f", 0.05)
    m.ball((0.62, 2.24, -0.5), (0.12, 0.13, 0.12), "#ffb52e", 12, glow=True); m.cyl((0.62, 2.18, -0.5), 0.13, 0.14, 0.06, DARK, 12, 0.015, seg=1)
    return m


def hoover():
    """It is always hungry."""
    m = Model("hoover", dark=0.45)
    m.lathe((0, 0.02, 0), [(0, 0), (0.44, 0), (0.48, 0.05), (0.46, 0.15), (0.42, 0.18)], DARK, 24)
    m.lathe((0, 0.16, 0), [(0.38, 0), (0.43, 0.05), (0.445, 0.22), (0.41, 0.42), (0.3, 0.6), (0.14, 0.69), (0, 0.71)], "#e2433f", 24)
    m.ring((0, 0.36, 0), 0.44, 0.022, WHITE, 26, 6); m.cyl((0, 0.88, -0.03), 0.09, 0.12, 0.05, DARK, 14, 0.015)
    m.pipe([(-0.16, 0.8, -0.06), (-0.14, 0.97, -0.06), (0.14, 0.97, -0.06), (0.16, 0.8, -0.06)], 0.03, DARK, 7)
    for s in (-1, 1):
        m.ball((s * 0.14, 0.66, 0.31), 0.1, "#ffffff", 13); m.ball((s * 0.135, 0.665, 0.39), (0.045, 0.05, 0.03), BLACK, 8); m.box((s * 0.15, 0.785, 0.32), (0.15, 0.03, 0.03), DARK, 0.012, (0.2, 0, s * -0.3), 1)
        m.cyl((s * 0.4, 0.09, -0.12), 0.11, 0.11, 0.07, BLACK, 14, 0.02, (0, 0, PI / 2)); m.cyl((s * 0.44, 0.09, -0.12), 0.05, 0.05, 0.02, STEEL, 10, 0.006, (0, 0, PI / 2), 1)
    # The hose is its mouth
    hose = [(0.0, 0.42, 0.38), (0.02, 0.4, 0.58), (0.14, 0.3, 0.76), (0.3, 0.16, 0.8), (0.42, 0.09, 0.72)]
    m.pipe(hose, 0.055, "#4a5270", 9)
    for i in range(1, 9):
        k = i / 9 * 4; j = min(3, int(k)); t = k - j; p = [hose[j][n] * (1 - t) + hose[j + 1][n] * t for n in range(3)]; d = [hose[j + 1][n] - hose[j][n] for n in range(3)]
        m.pipe([[p[n] - d[n] * 0.06 for n in range(3)], [p[n] + d[n] * 0.06 for n in range(3)]], 0.07, DARK, 9)
    m.cyl((0, 0.42, 0.39), 0.09, 0.1, 0.07, STEEL, 14, 0.02, FRONT); m.box((0.47, 0.06, 0.68), (0.36, 0.09, 0.16), DARK, 0.03, (0, 0.6, 0))
    return m


def tree():
    m = Model("tree", dark=0.5)
    m.cyl((0, 0.33, 0), 0.09, 0.14, 0.7, BARK, 8, 0.015, seg=1)
    for j, (r, y, h, c) in enumerate(((0.74, 0.5, 0.8, "#2f6b45"), (0.58, 0.98, 0.72, "#3a8055"), (0.4, 1.45, 0.66, "#4a9565"))):
        m.lathe((0, y, 0), [(0, 0.06), (r * 0.6, 0.03), (r * 0.94, -0.03), (r, 0.02), (r * 0.93, 0.09), (r * 0.5, h * 0.55), (r * 0.12, h * 0.95), (0, h)], c, 11, (0, j * 0.3, 0))
    return m


def tent():
    """The opening is at the front."""
    m = Model("tent", dark=0.5)
    # Four sheets of cloth, that hang a little
    n = 6; bm = bmesh.new(); top = Vector((0, 1.85, 0)); feet = [Vector((s * 1.06, 0, t * 1.06)) for s, t in ((1, 1), (1, -1), (-1, -1), (-1, 1))]
    for f in range(4):
        a, b = feet[f], feet[(f + 1) % 4]; grid = []
        for i in range(n + 1):
            row = []
            for j in range(n + 1):
                u, t = j / n, i / n
                p = a.lerp(b, u).lerp(top, t); sag = 0.13 * math.sin(PI * u) * (1 - t) * (0.4 + t); q = Vector((p.x, 0, p.z)); mid = (a + b) / 2
                row.append(bm.verts.new(p - mid.normalized() * sag))
            grid.append(row)
        for i in range(n):
            for j in range(n):
                q = [grid[i][j], grid[i][j + 1], grid[i + 1][j + 1], grid[i + 1][j]]
                bm.faces.new(q if i < n - 1 else q[:3])
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=0.001); bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    m.add(bm, "#ff9f43")
    for p in feet: m.pipe([p, top + (p - top) * -0.02], 0.04, "#fff0d6", 6); m.pipe([p, p * 1.22], 0.012, "#fff0d6", 4); m.cyl((p.x * 1.22, 0.05, p.z * 1.22), 0.03, 0.02, 0.14, BARK, 6, 0.005, seg=1)
    # A dark opening, with the cloth rolled to the sides
    m.slab((0, 0.02, 1.05), [(-0.52, 0), (0.52, 0), (0.02, 1.1), (-0.02, 1.1)], 0.03, "#3a2b1c", 0.005, (-0.51, 0, 0), 1)
    for s in (-1, 1): m.pipe([(s * 0.55, 0.03, 1.06), (s * 0.3, 0.52, 0.8), (s * 0.03, 1.1, 0.48)], [0.075, 0.06, 0.035], "#ffb866", 8)
    m.pipe([(0, 1.8, 0), (0, 2.2, 0)], 0.02, BARK, 5); m.slab((0.17, 2.1, 0), [(-0.16, 0.1), (-0.16, -0.1), (0.17, 0)], 0.02, RED, 0.004, seg=1)
    return m


main([castle, fridge, cuckoo, croc, cab, tollbooth, hoover, tree, tent])

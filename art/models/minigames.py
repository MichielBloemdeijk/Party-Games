"""What stands in the middle of the minigames. Sizes and places are the ones of the simple shapes in games/minigames/client/stages,
so a sheep looks towards +x there and stands on zero. Things that move on their own, such as a leg or a flag, are models of their own."""
import os
import sys
sys.dont_write_bytecode = True
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import *

WHITE, CREAM, DARK, BLACK, STEEL, GOLD, RED = "#f4f1ea", "#fff0d6", "#2f3444", "#1b1b26", "#b9c3d6", "#f2c230", "#e8413c"
WOOD, OAK, BROWN = "#a8683c", "#c98f5a", "#6b4329"
UP, SIDE, FRONT = (0, 0, 0), (0, 0, PI / 2), (PI / 2, 0, 0)


def around(n, r=0, turn=0):
    """n places in a circle: the angle, x and z."""
    return [((i + turn) / n * 2 * PI, math.cos((i + turn) / n * 2 * PI) * r, math.sin((i + turn) / n * 2 * PI) * r) for i in range(n)]


# ---------------------------------------------------------------- the last bitterbal

def plate():
    """Radius 1. A is its paint, B the line around it."""
    m = Model("plate", dark=0.5)
    m.lathe(UP, [(0, 0), (0.6, 0), (0.66, 0.05), (0.98, 0.2), (1.0, 0.245), (0.97, 0.265), (0.86, 0.235), (0.8, 0.215), (0.66, 0.17), (0, 0.165)], None, 36, bands=[A, A, A, A, A, B, A, A, A])
    m.lathe((0.42, 0.165, 0.38), [(0, 0), (0.2, 0), (0.21, 0.03), (0.13, 0.07), (0.05, 0.085), (0.02, 0.13), (0, 0.135)], "#e3ad24", 12)
    # A bit of parsley
    for i, (a, x, z) in enumerate(around(5, 0.09)): m.ball((-0.5 + x, 0.2 + i % 2 * 0.03, 0.42 + z), (0.085, 0.05, 0.085), "#57a14b" if i % 2 else "#6fbd58", 6)
    return m


def bitterbal():
    """The ball itself: radius 1 around zero. A is the crust."""
    m = Model("bitterbal", ground=False, dark=0.5, reach=0.12, angle=60)
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=4, radius=1)
    for v in bm.verts:
        d = v.co.copy(); v.co *= 1 + 0.055 * noise.noise(d * 6) + 0.05 * abs(noise.noise(d * 13)) + 0.03 * noise.noise(d * 2)
    bm.faces.ensure_lookup_table()
    m.add(bm, None, colors=[A(0.88 if noise.noise(f.calc_center_median() * 4) < 0.08 else 1.08) for f in bm.faces], keep=True)
    rnd = random.Random(3)
    for i in range(26):
        d = Vector((rnd.uniform(-1, 1), rnd.uniform(-0.7, 1), rnd.uniform(-1, 1))).normalized()
        m.rock(d * 0.99, rnd.uniform(0.06, 0.12), A(1.25 if i % 3 else 0.7), 1, 0.3, i)
    return m


def pick():
    """The stick with a flag that is in the ball."""
    m = Model("pick", ground=False)
    m.cyl((0, 1.15, 0), 0.045, 0.045, 2.1, "#e9d3a4", 7, 0.02, seg=1); m.ball((0, 2.24, 0), 0.085, "#e9d3a4", 8)
    bm, col = bmesh.new(), []
    rows = [[bm.verts.new((0.03 + i * 0.13, 2.08 - j * 0.17 - i * 0.012, math.sin(i * 1.2) * 0.05 + s * 0.018)) for i in range(7)] for s in (1, -1) for j in range(4)]
    for s in (0, 4):
        for j in range(3):
            for i in range(6): f = [rows[s + j][i], rows[s + j + 1][i], rows[s + j + 1][i + 1], rows[s + j][i + 1]]; bm.faces.new(f[::-1] if s else f); col.append((RED, WHITE, "#3f6fd0")[j])
    return m.add(bm, None, colors=col, keep=True)


def fryer():
    """Stands on a stool next to the table. About 2.2 wide."""
    m = Model("fryer")
    m.box((0, 0.85, 0), (2.3, 1.5, 1.7), STEEL, 0.16, top=(1.04, 1.04)); m.box((0, 0.14, 0), (2.1, 0.24, 1.5), DARK, 0.06)
    m.box((0, 1.62, 0), (2.5, 0.16, 1.9), "#dfe5ef", 0.07); m.box((0, 1.69, 0.08), (2.0, 0.06, 1.3), "#6f4a1c", 0.02, seg=1)
    m.box((0, 1.71, 0.08), (1.9, 0.05, 1.2), "#e8a02c", 0.02, seg=1)
    # The basket with what is ready
    m.box((0, 1.98, -0.05), (1.6, 0.1, 0.95), STEEL, 0.03, seg=1)
    for s in (-1, 1): m.box((s * 0.78, 2.06, -0.05), (0.06, 0.34, 0.98), STEEL, 0.02, seg=1); m.box((0, 2.06, -0.05 + s * 0.46), (1.6, 0.34, 0.06), STEEL, 0.02, seg=1)
    m.pipe([(0.78, 2.18, -0.05), (1.25, 2.3, -0.05), (1.7, 2.5, -0.05)], 0.055, STEEL, 6); m.pipe([(1.5, 2.4, -0.05), (2.05, 2.62, -0.05)], 0.1, BLACK, 7)
    for i, (x, z) in enumerate([(-0.5, -0.25), (0, -0.28), (0.5, -0.2), (-0.45, 0.2), (0.05, 0.2), (0.5, 0.18), (-0.2, 0), (0.25, 0.02)]): m.rock((x, 2.2 + (i > 5) * 0.26, z), 0.24, ["#a8622a", "#b8702f", "#9a5524"][i % 3], 2, 0.09, i, flat=False)
    m.cyl((-0.6, 0.95, 0.88), 0.22, 0.22, 0.12, BLACK, 14, 0.03, FRONT); m.box((-0.6, 1.05, 0.95), (0.05, 0.16, 0.05), WHITE, 0.01, seg=1)
    m.ball((0.1, 0.95, 0.87), 0.09, "#ff5a3c", 10, glow=True); m.ball((0.45, 0.95, 0.87), 0.09, "#7dff9a", 10, glow=True)
    return m


def stool():
    """A bar stool. Its seat is 1 above zero and it has a radius of 1, on legs of 1.9."""
    m = Model("stool", dark=0.5)
    m.lathe((0, 0.62, 0), [(0, 0), (0.98, 0), (1.03, 0.05), (1.03, 0.14), (0.96, 0.18), (0.98, 0.27), (0.86, 0.37), (0.5, 0.4), (0, 0.41)], None, 24, bands=[WOOD, WOOD, WOOD, WOOD, A(0.75), A, A, A])
    for i, (a, x, z) in enumerate(around(10, 0.97, 0.5)): m.ball((x, 0.83, z), 0.035, GOLD, 6)
    for a, x, z in around(4, 0.62, 0.5): m.pipe([(x, 0.66, z), (x * 1.32, -0.86, z * 1.32)], [0.1, 0.075], BROWN, 8)
    m.ring((0, -0.3, 0), 0.74, 0.05, GOLD, 20, 6)
    return m


# ---------------------------------------------------------------- cheers

# A mug on somebody's head is stretched to almost twice its height, so everything here is made for that.
TALL = 1.86


def mug():
    """Everything of a glass that you can't look through. The beer goes from 0.06 to 1.06, with a radius of 0.33."""
    m = Model("mug", ground=False, dark=0.55)
    with m.at(size=(1, 1 / TALL, 1)):
        m.cyl((0, 0.05, 0), 0.4, 0.42, 0.14, "#dbe9f4", 20, 0.05)
        m.ring((0, 1.1 * TALL, 0), 0.375, 0.035, "#eef6fb", 24, 6)
        m.pipe([(0, 1.62, 0.36), (0, 1.66, 0.58), (0, 1.5, 0.76), (0, 1.1, 0.8), (0, 0.72, 0.74), (0, 0.5, 0.56), (0, 0.5, 0.36)], [0.085, 0.085, 0.09, 0.09, 0.09, 0.085, 0.085], "#dbe9f4", 8)
    return m


def glass():
    """The part that you do look through."""
    m = Model("glass", ground=False, dark=1, fade=0)
    return m.lathe(UP, [(0.36, 0.05), (0.375, 0.5), (0.37, 1.1)], "#ffffff", 20)


def beer():
    """One high, with bubbles. It gets as high as the glass is full."""
    m = Model("beer", ground=False)
    m.lathe(UP, [(0, 0), (0.32, 0), (0.33, 0.25), (0.335, 0.5), (0.335, 0.75), (0.335, 1), (0, 1)], None, 18, bands=["#c9780c", "#d98a10", "#e39613", "#eda31a", "#f3ad24", "#f7b62e"], glow=True)
    rnd = random.Random(2)
    for i in range(16): a = rnd.uniform(0, 7); m.ball((math.cos(a) * 0.33, rnd.uniform(0.08, 0.9), math.sin(a) * 0.33), (0.022, 0.012, 0.022), "#ffdf90", 5, glow=True)
    return m


def foam():
    m = Model("foam", ground=False, dark=0.62)
    with m.at(size=(1, 1 / TALL, 1)):
        m.cyl((0, 0, 0), 0.345, 0.345, 0.2, "#fff6df", 16, 0.05)
        for i, (a, x, z) in enumerate(around(7, 0.22)): m.ball((x, 0.08, z), (0.125, 0.08 + i % 3 * 0.02, 0.125), "#fff6df", 8)
        m.ball((0.03, 0.1, 0.02), (0.19, 0.12, 0.19), "#fffaf0", 9); m.ball((0.32, 0.02, -0.18), (0.08, 0.14, 0.08), "#fff6df", 7); m.ball((0.2, -0.1, 0.31), (0.06, 0.13, 0.05), "#fff6df", 7)
    return m


def table():
    """A round table in the pub, 1.16 high and 0.84 wide to one side."""
    m = Model("table")
    m.lathe(UP, [(0, 0), (0.5, 0), (0.52, 0.05), (0.42, 0.11), (0.17, 0.16), (0.12, 0.3), (0.17, 0.55), (0.11, 0.85), (0.2, 1.03), (0, 1.04)], BROWN, 18)
    m.cyl((0, 1.1, 0), 0.84, 0.84, 0.14, "#9a5f38", 30, 0.05); m.cyl((0, 1.172, 0), 0.76, 0.76, 0.012, "#b8784a", 30, 0)
    m.cyl((0.25, 1.19, 0.16), 0.2, 0.2, 0.03, "#e8dcc0", 14, 0.01, seg=1)
    # Somebody forgot half a glass and the nuts
    m.cyl((-0.3, 1.33, -0.2), 0.14, 0.12, 0.3, "#f0a928", 12, 0.02, seg=1); m.cyl((-0.3, 1.49, -0.2), 0.145, 0.145, 0.06, CREAM, 12, 0.02, seg=1)
    m.lathe((0.02, 1.17, -0.46), [(0, 0), (0.1, 0), (0.17, 0.09), (0.14, 0.09), (0.08, 0.05), (0, 0.05)], RED, 12)
    for i, (a, x, z) in enumerate(around(6, 0.07)): m.ball((0.02 + x, 1.25, -0.46 + z), 0.04, "#d9a860", 5)
    return m


def barrel():
    """A barrel on its side with a tap in front."""
    m = Model("barrel")
    shape = [(0, -0.66), (0.44, -0.66), (0.46, -0.7), (0.53, -0.7), (0.57, -0.52), (0.62, -0.36), (0.655, -0.12), (0.655, 0.12), (0.62, 0.36), (0.57, 0.52), (0.53, 0.7), (0.46, 0.7), (0.44, 0.66), (0, 0.66)]
    m.lathe((0, 0.74, 0), shape, None, 24, SIDE, bands=["#b8784a", BROWN, "#8a5230", "#8a5230", "#9a5f38", "#a4673e", "#a8683c", "#a4673e", "#9a5f38", "#8a5230", "#8a5230", BROWN, "#b8784a"])
    for x, r in ((-0.55, 0.575), (-0.3, 0.645), (0.3, 0.645), (0.55, 0.575)): m.cyl((x, 0.74, 0), r, r, 0.085, "#5b6479", 24, 0.012, SIDE, seg=1)
    for s in (-1, 1):
        m.box((s * 0.42, 0.13, 0), (0.18, 0.26, 1.15), BROWN, 0.05); m.box((s * 0.42, 0.3, 0.45), (0.18, 0.2, 0.22), BROWN, 0.04, (0.6, 0, 0), 1); m.box((s * 0.42, 0.3, -0.45), (0.18, 0.2, 0.22), BROWN, 0.04, (-0.6, 0, 0), 1)
    m.cyl((0, 1.4, 0), 0.09, 0.1, 0.08, CREAM, 10, 0.02)
    m.cyl((0, 0.8, 0.66), 0.13, 0.13, 0.08, GOLD, 14, 0.02, FRONT); m.pipe([(0, 0.8, 0.64), (0, 0.8, 0.86), (0, 0.74, 0.94), (0, 0.6, 0.95)], [0.065, 0.07, 0.07, 0.055], GOLD, 9)
    m.cyl((0, 0.93, 0.84), 0.04, 0.05, 0.16, GOLD, 8, 0.01, seg=1); m.lathe((0, 1.0, 0.84), [(0, 0), (0.05, 0), (0.085, 0.12), (0.075, 0.22), (0, 0.27)], RED, 10)
    return m


def lantern():
    """A light on a string, in one of the colours."""
    m = Model("lantern", ground=False)
    m.ball(UP, 0.12, A, 9, glow=True); m.cyl((0, 0.12, 0), 0.05, 0.06, 0.08, DARK, 7, 0)
    return m


# ---------------------------------------------------------------- sheep

def fluff(seed, k=9):
    """A field for curls of wool."""
    o = Vector((seed, seed * 2.1, 0))
    return lambda p: abs(noise.noise(p * k + o))


def sheep():
    m = Model("sheep", dark=0.4)
    body = [(-0.05, 0.64, 0, 0.5, 0.36, 0.38), (-0.42, 0.68, 0.12, 0.26), (-0.4, 0.62, -0.18, 0.25), (0.24, 0.74, 0.2, 0.26), (0.24, 0.74, -0.2, 0.26), (-0.08, 0.92, 0.13, 0.26), (-0.12, 0.9, -0.14, 0.26), (0, 0.56, 0.32, 0.25), (0, 0.56, -0.32, 0.25),
            (-0.28, 0.5, 0.28, 0.2), (-0.28, 0.5, -0.28, 0.2), (0.28, 0.5, 0.24, 0.2), (0.28, 0.5, -0.24, 0.2), (0.36, 0.86, 0, 0.22), (-0.34, 0.86, 0, 0.22), (-0.64, 0.7, 0, 0.13)]
    m.melt(body, None, 0.035, 1150, 1, lambda p, n: mix("#fffaf0", "#cfc6bd", 0.65 if p.y < 0.4 else 0.25 if p.y < 0.58 else 0))
    for x, z in ((-0.3, 0.2), (-0.3, -0.2), (0.25, 0.2), (0.25, -0.2)): m.pipe([(x, 0.42, z), (x, 0.08, z)], [0.085, 0.07], "#3b3440", 7); m.cyl((x + 0.02, 0.05, z), 0.075, 0.09, 0.1, BLACK, 7, 0.02, seg=1)
    return m


def sheephead():
    """Turns around the neck."""
    m = Model("sheephead", ground=False, dark=0.45)
    m.melt([(0.02, 0.02, 0, 0.2, 0.19, 0.19), (0.17, -0.03, 0, 0.17, 0.14, 0.14), (0.27, -0.05, 0, 0.1, 0.1, 0.11)], "#3b3440", 0.032, 360, 4)
    m.melt([(-0.04, 0.2, 0, 0.15), (0.06, 0.2, 0.09, 0.1), (0.06, 0.2, -0.09, 0.1), (0.1, 0.18, 0, 0.1), (-0.12, 0.12, 0.09, 0.12), (-0.12, 0.12, -0.09, 0.12)], "#fffaf0", 0.03, 260, 1)
    for s in (-1, 1):
        m.ball((-0.03, 0.02, s * 0.27), (0.075, 0.05, 0.15), "#4b4250", 8, (s * 0.35, 0, 0)); m.ball((0.0, 0.03, s * 0.28), (0.05, 0.02, 0.1), "#d99aa8", 6, (s * 0.35, 0, 0))
        m.ball((0.22, 0.09, s * 0.105), 0.085, "#ffffff", 10); m.ball((0.29, 0.09, s * 0.115), (0.03, 0.045, 0.04), BLACK, 7)
        m.ball((0.355, -0.03, s * 0.045), 0.018, BLACK, 5)
    return m


def shotgun():
    """Lies on the back of a sheep."""
    m = Model("shotgun", ground=False)
    for s in (-1, 1): m.pipe([(-0.06, 0, s * 0.055), (0.84, 0, s * 0.055)], 0.055, "#59606f", 9); m.ring((0.84, 0, s * 0.055), 0.042, 0.02, "#7b8496", 9, 5, SIDE); m.cyl((0.842, 0, s * 0.055), 0.036, 0.036, 0.02, BLACK, 8, 0, SIDE)
    m.box((0.4, 0.045, 0), (0.86, 0.03, 0.05), "#7b8496", 0.01, seg=1); m.ball((0.8, 0.08, 0), 0.025, GOLD, 6)
    m.box((0.28, -0.05, 0), (0.42, 0.09, 0.15), WOOD, 0.035); m.box((-0.1, -0.015, 0), (0.24, 0.15, 0.13), "#464d5c", 0.03)
    m.slab(UP, [(-0.2, -0.09), (-0.2, 0.05), (-0.36, 0.02), (-0.54, 0.05), (-0.56, -0.12), (-0.5, -0.14), (-0.34, -0.1)], 0.1, WOOD, 0.03); m.box((-0.56, -0.035, 0), (0.04, 0.19, 0.11), BLACK, 0.015, (0, 0, -0.1), 1)
    m.ring((-0.12, -0.12, 0), 0.055, 0.014, "#464d5c", 10, 4, FRONT)
    # A belt, so that it stays there
    m.box((0.0, -0.14, 0), (0.1, 0.05, 0.42), "#8f3f3a", 0.02, seg=1)
    return m


def bale():
    m = Model("bale", dark=0.5)
    pts, col = [(0, -0.64)], []
    for i in range(5): r = 0.14 + i * 0.13; pts += [(r - 0.02, -0.64 - 0.015 * (i % 2)), (r, -0.625)]; col += ["#d9ad4c" if i % 2 else "#c4923a", "#a97a2c"]
    m.lathe((0, 0.72, 0), [*pts, (0.72, -0.6), (0.735, 0), (0.72, 0.6), *[(r, -y) for r, y in pts[:0:-1]], (0, 0.64)], None, 22, FRONT, bands=[*col, "#dcb14e", "#e6bf5d", "#e6bf5d", "#dcb14e", *col[::-1]])
    for z in (-0.3, 0.3): m.ring((0, 0.72, z), 0.735, 0.022, RED, 22, 4, FRONT)
    rnd = random.Random(4)
    for i in range(26):
        a = rnd.uniform(0, 2 * PI); m.box((math.cos(a) * 0.74, 0.72 + math.sin(a) * 0.72, rnd.uniform(-0.55, 0.55)), (0.03, 0.03, 0.26), "#f3d98c", 0, (0, rnd.uniform(-0.5, 0.5), a), 1)
    for i in range(9): a = rnd.uniform(0, 2 * PI); m.box((math.cos(a) * 0.8, 0.02, math.sin(a) * 0.75), (0.28, 0.03, 0.03), "#e6c468", 0, (0, a * 3, 0.05), 1)
    return m


def post():
    """Of the fence around the meadow."""
    m = Model("post", dark=0.5)
    return m.box((0, 0.36, 0), (0.17, 0.96, 0.17), "#f7f1e4", 0.035).box((0, 0.88, 0), (0.17, 0.12, 0.17), "#f7f1e4", 0.03, top=(0.35, 0.35), seg=1)


def rail():
    """One long, along z."""
    m = Model("rail", ground=False, dark=0.55)
    for y in (0.3, 0.6): m.box((0, y, 0), (0.07, 0.13, 1.02), "#ece4d2", 0.025, seg=1)
    return m


def tree():
    """2.6 high, with its feet on zero."""
    m = Model("tree", dark=0.4)
    m.pipe([(0, 0, 0), (0.02, 0.5, 0), (-0.03, 1.2, 0)], [0.24, 0.16, 0.13], "#8a5f3e", 7)
    for x, y, z, r, c in ((0, 1.75, 0, 0.8, "#57a356"), (0.42, 1.45, 0.25, 0.5, "#4c944e"), (-0.45, 1.5, 0.12, 0.52, "#4c944e"), (0.05, 1.4, -0.45, 0.5, "#4c944e"), (0.12, 2.25, 0.08, 0.5, "#6ab862")): m.rock((x, y, z), (r, r * 0.92, r), c, 2, 0.12, x * 9 + y, flat=False)
    return m


# ---------------------------------------------------------------- walkies

DOGS = {"pug": (0.42, 0.27), "hound": (0.54, 0.25), "sausagedog": (0.7, 0.2)}


def dog(kind):
    """Looks at +x. A is its fur, B the darker parts, C the collar. Legs and tail are models of their own."""
    def make():
        long, fat = DOGS[kind]; m = Model(kind, dark=0.45); y = 0.44 if kind != "sausagedog" else 0.38; hx = long * 0.95 + (0.06 if kind == "hound" else 0); hy = y + 0.27
        body = [(long * 0.5, y + 0.02, 0, fat * 1.08), (0, y, 0, long * 0.75, fat * 0.92, fat * 0.9), (-long * 0.6, y + 0.01, 0, fat), (hx - 0.12, hy - 0.12, 0, fat * 0.8)]
        head = [(hx, hy, 0, 0.25, 0.23, 0.235)]
        spot = noise.noise if kind == "hound" else lambda p: 0
        m.melt(body + head, None, 0.034, 700, 5, lambda p, n: B(1) if spot(p * 3.1 + Vector((2, 0, 1))) > 0.17 and p.x < hx - 0.05 else mix(A, A(1.35), 0.6) if n.y < -0.35 or (p.y < y - 0.05 and p.x > long * 0.4 and p.x < hx) else A(1))
        if kind == "pug":
            m.ball((hx + 0.2, hy - 0.07, 0), (0.11, 0.115, 0.15), B(1), 10); m.ball((hx + 0.29, hy - 0.01, 0), (0.05, 0.04, 0.06), BLACK, 8)
            for s in (-1, 1): m.ball((hx - 0.02, hy + 0.2, s * 0.17), (0.09, 0.05, 0.085), B(0.8), 8, (s * 0.5, 0, 0.4)); m.pipe([(hx + 0.19, hy + 0.13, s * 0.06), (hx + 0.2, hy + 0.15, s * 0.13)], 0.016, B(0.7), 5)
        else:
            snout = 0.27 if kind == "sausagedog" else 0.22
            m.pipe([(hx + 0.08, hy - 0.05, 0), (hx + 0.1 + snout * 0.6, hy - 0.085, 0), (hx + 0.1 + snout, hy - 0.09, 0)], [0.15, 0.115, 0.085], mix(A, A(1.35), 0.5) if kind == "hound" else B(1.2), 10); m.ball((hx + 0.12 + snout, hy - 0.045, 0), (0.05, 0.045, 0.06), BLACK, 8)
            for s in (-1, 1): m.melt([(hx - 0.02, hy + 0.1, s * 0.21, 0.09, 0.07, 0.05), (hx - 0.04, hy - 0.04, s * 0.25, 0.1, 0.14, 0.045), (hx - 0.03, hy - 0.15, s * 0.255, 0.075, 0.07, 0.04)], B(0.85), 0.03, 110, 3)
        for s in (-1, 1): m.ball((hx + 0.185, hy + 0.075, s * 0.105), (0.035, 0.05, 0.045), BLACK, 8); m.ball((hx + 0.212, hy + 0.095, s * 0.1), 0.014, "#ffffff", 5)
        # A tongue on the left, because dogs are happy
        m.ball((hx + 0.24, hy - 0.2, 0.03), (0.05, 0.075, 0.035), "#f2788c", 7, (0, 0, 0.4))
        # The collar goes around the neck, halfway between the chest and the head.
        ax, ay = long * 0.5, y + 0.02; k = 0.52; cx, cy, lean = ax + (hx - ax) * k, ay + (hy - ay) * k, math.atan2(hy - ay, hx - ax) - PI / 2; R = fat * {"pug": 1.02, "hound": 1.0, "sausagedog": 1.08}[kind]
        m.ring((cx, cy, 0), R, 0.05, C, 20, 6, (0, 0, lean), tall=1.3); m.ball((cx - math.sin(lean) * 0.02 + math.cos(lean) * (R + 0.04), cy + math.sin(lean) * (R + 0.04), 0), 0.055, GOLD, 8)
        return m
    return make


def dogleg():
    """Hangs down from zero, 0.34 long, with the paw forward."""
    m = Model("dogleg", ground=False)
    m.pipe([(0, 0.06, 0), (0, -0.12, 0), (0.0, -0.24, 0)], [0.1, 0.075, 0.065], A(1), 7); return m.ball((0.035, -0.27, 0), (0.105, 0.065, 0.08), B(1.1), 8)


def dogtail():
    m = Model("dogtail", ground=False)
    return m.pipe([(0.06, -0.02, 0), (-0.05, 0.05, 0), (-0.13, 0.17, 0), (-0.14, 0.31, 0), (-0.09, 0.4, 0)], [0.07, 0.065, 0.055, 0.05, 0.02], A(1), 7)


def curl():
    """The tail of a pug."""
    m = Model("curl", ground=False)
    return m.pipe([(0.06, 0, 0), (-0.03, 0.06, 0), (-0.09, 0.15, 0.03), (-0.05, 0.23, 0.05), (0.03, 0.22, 0.06), (0.05, 0.14, 0.07), (-0.01, 0.11, 0.08)], [0.06, 0.06, 0.055, 0.05, 0.05, 0.045, 0.03], A(1), 7)


def sausage():
    """Lies along x."""
    m = Model("sausage", ground=False, dark=0.5)
    line = [(-0.42, 0.05), (-0.36, 0.035), (-0.18, -0.02), (0, -0.04), (0.18, -0.02), (0.36, 0.035), (0.42, 0.05)]
    m.pipe([(x, y, 0) for x, y in line], [0.09, 0.15, 0.175, 0.18, 0.175, 0.15, 0.09], "#c9573a", 12)
    for s in (-1, 1): m.pipe([(s * 0.4, 0.045, 0), (s * 0.47, 0.065, 0), (s * 0.52, 0.09, 0)], [0.05, 0.03, 0.055], "#a8432c", 7)
    for x in (-0.2, -0.05, 0.1, 0.25): m.pipe([(x - 0.05, 0.1, 0.12), (x, 0.145, 0.02), (x + 0.03, 0.13, -0.08)], 0.026, "#7c2f1e", 5)
    return m


def hole():
    """Radius 1. Looks deep because it gets darker on the way down, but it is only as deep as a plate."""
    m = Model("hole", dark=0.8, ground=False)
    m.lathe(UP, [(1.16, 0.0), (1.1, 0.09), (1.0, 0.1), (0.94, 0.05), (0.88, 0.035), (0.72, 0.03), (0.5, 0.028), (0, 0.027)], None, 30, bands=["#8a6040", "#94694a", "#6e4a30", "#472e1e", "#2c1c13", "#170f0b", "#0c0807"])
    rnd = random.Random(8)
    for i in range(24): a = i / 24 * 2 * PI + rnd.uniform(-0.1, 0.1); d = rnd.uniform(1.04, 1.18); m.rock((math.cos(a) * d, 0.05, math.sin(a) * d), rnd.uniform(0.06, 0.14), ["#8a6040", "#7a5233", "#9c7350"][i % 3], 1, 0.25, i)
    for i in range(12): a = i / 12 * 2 * PI + 0.2; m.lathe((math.cos(a) * 1.17, 0.02, math.sin(a) * 1.17), [(0.045, 0), (0.0, 0.2)], "#6fbf5b", 4, (math.sin(a) * 0.5, 0, -math.cos(a) * 0.5))
    return m


# ---------------------------------------------------------------- office chairs

def chair():
    """A has the colour of whoever sits on it, looking at +x."""
    m = Model("chair")
    for a, x, z in around(5, 0.4):
        m.pipe([(0, 0.17, 0), (x * 0.5, 0.15, z * 0.5), (x, 0.12, z)], [0.055, 0.045, 0.035], STEEL, 6); m.cyl((x, 0.065, z), 0.065, 0.065, 0.055, BLACK, 10, 0.015, (PI / 2, 0, a + 0.8), seg=1); m.cyl((x, 0.125, z), 0.04, 0.04, 0.05, DARK, 6, 0)
    m.cyl((0, 0.3, 0), 0.045, 0.06, 0.3, STEEL, 9, 0); m.cyl((0, 0.22, 0), 0.075, 0.08, 0.14, DARK, 9, 0.01, seg=1); m.box((0, 0.42, 0), (0.34, 0.06, 0.3), DARK, 0.02, seg=1)
    m.box((0.02, 0.5, 0), (0.74, 0.15, 0.72), A, 0.07, seg=3); m.box((0.02, 0.43, 0), (0.66, 0.05, 0.64), A(0.55), 0.02, seg=1)
    m.pipe([(-0.24, 0.43, 0), (-0.44, 0.46, 0), (-0.45, 0.7, 0)], 0.045, DARK, 6)
    m.box((-0.38, 0.95, 0), (0.12, 0.7, 0.62), A, 0.06, (0, 0, 0.09), 3, top=(1, 0.86)); m.box((-0.44, 0.93, 0), (0.05, 0.56, 0.5), A(0.55), 0.02, (0, 0, 0.09), 1)
    for y in (0.8, 1.06): m.box((-0.315 - (y - 0.95) * 0.09, y, 0), (0.02, 0.025, 0.5), A(0.7), 0.008, (0, 0, 0.09), 1)
    for s in (-1, 1): m.pipe([(0.02, 0.44, s * 0.32), (0.02, 0.48, s * 0.42), (0.02, 0.68, s * 0.42)], 0.03, DARK, 6); m.box((0.03, 0.71, s * 0.42), (0.36, 0.055, 0.09), DARK, 0.025)
    return m


def extinguisher():
    """Stands around zero, with its nozzle at +x."""
    m = Model("extinguisher", ground=False, dark=0.5)
    m.lathe(UP, [(0, -0.3), (0.14, -0.3), (0.165, -0.27), (0.17, 0.16), (0.155, 0.25), (0.1, 0.32), (0.055, 0.35), (0.05, 0.42), (0, 0.42)], None, 18, bands=[BLACK, BLACK, RED, RED, RED, RED, STEEL, STEEL])
    m.cyl((0, 0.0, 0), 0.174, 0.174, 0.2, WHITE, 18, 0.01, seg=1); m.box((0.168, 0.0, 0), (0.02, 0.11, 0.09), "#ff8a3c", 0.005, seg=1)
    m.box((0.06, 0.45, 0), (0.24, 0.05, 0.07), BLACK, 0.02, (0, 0, -0.05), 1); m.box((0.07, 0.53, 0), (0.28, 0.045, 0.07), RED, 0.018, (0, 0, 0.2), 1)
    m.cyl((0, 0.4, 0.07), 0.05, 0.05, 0.04, "#ffffff", 10, 0.01, FRONT, seg=1); m.ring((-0.06, 0.5, 0.05), 0.035, 0.01, GOLD, 8, 4, FRONT)
    m.pipe([(-0.04, 0.42, 0), (-0.17, 0.4, 0.03), (-0.24, 0.24, 0.05), (-0.22, 0.02, 0.06), (-0.2, -0.1, 0.06)], 0.03, BLACK, 6); m.lathe((-0.2, -0.24, 0.06), [(0, 0), (0.065, 0), (0.03, 0.16), (0, 0.16)], BLACK, 8)
    return m


def plant():
    m = Model("plant", dark=0.38)
    m.lathe(UP, [(0, 0), (0.29, 0), (0.33, 0.04), (0.4, 0.44), (0.45, 0.45), (0.46, 0.57), (0.41, 0.58), (0.38, 0.5), (0, 0.5)], None, 20, bands=["#c96f4a"] * 7 + ["#5a3c2a"])
    for i in range(9):
        a, far, high = i * 2.4, 0.34 + (i % 3) * 0.1, 1.55 - (i % 3) * 0.28
        pts = [(math.cos(a) * far * t ** 1.6 * 1.25, 0.48 + (high - 0.48) * math.sin(t * 1.9) / math.sin(1.9) * (1 if t < 0.9 else 0.97), math.sin(a) * far * t ** 1.6 * 1.25) for t in (0, 0.25, 0.5, 0.75, 1)]
        m.pipe(pts, [0.035, 0.12, 0.16, 0.12, 0.015], "#4f9e55" if i % 2 else "#66b968", 6, tall=1)
    return m


def desk():
    """An office desk with a computer. A is what is on the screen."""
    m = Model("desk")
    m.box((0, 0.95, 0), (2.6, 0.12, 1.3), "#dfc096", 0.045); m.box((0, 0.55, -0.55), (2.3, 0.6, 0.06), "#c9ced9", 0.02, seg=1)
    for x in (-1.18, 1.18): m.box((x, 0.46, 0), (0.09, 0.9, 1.05), "#aeb6c4", 0.03, seg=1)
    m.box((0.8, 0.62, 0.05), (0.6, 0.56, 1.0), "#e9edf4", 0.03, seg=1)
    for y in (0.74, 0.5): m.box((0.8, y, 0.56), (0.52, 0.2, 0.04), "#d3d9e4", 0.015, seg=1); m.box((0.8, y + 0.02, 0.6), (0.2, 0.03, 0.04), DARK, 0.01, seg=1)
    m.box((0, 1.52, -0.25), (1.1, 0.68, 0.09), DARK, 0.035); m.box((0, 1.53, -0.2), (0.98, 0.55, 0.02), A, 0.005, seg=1, glow=True); m.box((0, 1.15, -0.3), (0.12, 0.3, 0.06), DARK, 0.01, seg=1); m.box((0, 1.03, -0.28), (0.44, 0.04, 0.26), DARK, 0.015, seg=1)
    m.box((-0.05, 1.035, 0.25), (0.8, 0.05, 0.28), "#eef1f6", 0.02, seg=1)
    for r in range(3): m.box((-0.05, 1.065, 0.17 + r * 0.08), (0.72, 0.02, 0.055), "#b9c1d0", 0.005, seg=1)
    m.ball((0.52, 1.03, 0.27), (0.06, 0.035, 0.09), "#eef1f6", 8); m.cyl((0.95, 1.12, 0.2), 0.1, 0.09, 0.22, RED, 12, 0.02); m.cyl((0.95, 1.225, 0.2), 0.08, 0.08, 0.02, "#4a2c1c", 10, 0); m.ring((1.06, 1.12, 0.2), 0.055, 0.02, RED, 10, 5, FRONT)
    for i in range(4): m.box((-0.9, 1.03 + i * 0.035, 0.12), (0.42, 0.028, 0.52), ["#ffffff", "#ffe9a8", "#ffffff", "#f4f7ff"][i], 0.004, (0, (i * 7 % 5 - 2) * 0.07, 0), 1)
    return m


def cooler():
    """Where people talk instead of work."""
    m = Model("cooler", dark=0.5)
    m.box((0, 0.5, 0), (0.7, 1.0, 0.7), "#eef1f6", 0.09, top=(0.92, 0.92)); m.box((0, 0.72, 0.34), (0.42, 0.26, 0.06), "#c3cbd9", 0.02, seg=1)
    for s in (-1, 1): m.cyl((s * 0.11, 0.74, 0.4), 0.035, 0.035, 0.1, "#3f8cff" if s < 0 else RED, 8, 0.01, FRONT, seg=1)
    m.lathe((0, 1.0, 0), [(0, 0), (0.13, 0), (0.14, 0.12), (0.31, 0.25), (0.33, 0.3), (0.33, 0.48), (0.31, 0.5), (0.33, 0.52), (0.33, 0.78), (0.29, 0.86), (0, 0.88)], None, 18, bands=["#bfe6ff", "#bfe6ff", "#7fc8ff", "#7fc8ff", "#7fc8ff", "#a8dcff", "#a8dcff", "#7fc8ff", "#9ad5ff", "#c9ebff"])
    return m


# ---------------------------------------------------------------- rockets

def taped():
    """The rocket on somebody's back, pointing up. The middle of its tube is zero."""
    m = Model("taped", ground=False)
    m.lathe(UP, [(0, -0.5), (0.13, -0.5), (0.15, -0.46), (0.2, -0.46), (0.215, -0.42), (0.215, -0.26), (0.215, -0.1), (0.215, 0.06), (0.215, 0.22), (0.215, 0.44), (0.2, 0.47), (0, 0.47)], None, 18, bands=[BLACK, BLACK, RED, RED, RED, CREAM, RED, CREAM, RED, RED, RED])
    m.lathe((0, 0.45, 0), [(0, 0), (0.27, 0), (0.285, 0.03), (0.2, 0.2), (0.07, 0.42), (0, 0.46)], None, 18, bands=[GOLD, GOLD, "#ffd84a", "#ffd84a", "#ffd84a"])
    for i, (a, x, z) in enumerate(around(5, 0.222, 0.3)): m.slab((x, 0.14, z), star(5, 0.055, 0.024), 0.02, GOLD, 0, (0, PI / 2 - a, 0), 1)
    m.pipe([(0.05, 0.25, 0.23), (0.05, -1.22, 0.23)], 0.034, "#d9ac6e", 6); m.ring((0, 0.3, 0.03), 0.23, 0.022, "#8f6a40", 16, 5); m.ring((0, -0.3, 0.03), 0.23, 0.022, "#8f6a40", 16, 5)
    m.pipe([(0, -0.48, 0), (-0.03, -0.6, -0.02), (-0.09, -0.68, 0), (-0.1, -0.78, 0.04)], 0.02, "#7d8596", 5); m.ball((-0.1, -0.8, 0.04), 0.045, "#ffd23e", 7, glow=True)
    return m


def tape():
    """Around the middle of whoever has the rocket."""
    m = Model("tape", ground=False, dark=0.6)
    for y, r, t in ((0.0, 0, 0.09), (0.07, 0, -0.12)): m.lathe((0, y, 0), [(0.385, -0.055), (0.4, -0.05), (0.4, 0.05), (0.385, 0.055)], "#dfe4ec" if y else "#c4ccd9", 22, (t, 0, t), size=(1, 1, 0.92))
    return m.box((0.4, 0.03, 0.08), (0.02, 0.11, 0.16), "#eef1f6", 0, (0.3, 0, 0.2), 1)


def chimney(pots):
    def make():
        m = Model(f"chimney{pots}", dark=0.5)
        m.box((0, 0.7, 0), (1.2, 1.4, 1.2), "#a4513f", 0.03, seg=1)
        # Bricks that stick out a little, in a few colours
        rnd = random.Random(pots)
        for row in range(6):
            for s in range(4):
                for k in range(3):
                    x = (k - 1) * 0.42 + (0.1 if row % 2 else -0.1)
                    if rnd.random() < 0.18: continue
                    with m.at(turn=(0, s * PI / 2, 0)): m.box((max(-0.43, min(0.43, x)), 0.12 + row * 0.225, 0.6), (0.38 if abs(x) < 0.43 else 0.3, 0.18, 0.07), ["#c0654f", "#b8604d", "#cc7760", "#ad5745"][rnd.randrange(4)], 0)
        m.box((0, 1.43, 0), (1.42, 0.16, 1.42), "#efe3cf", 0.045); m.box((0, 1.53, 0), (1.1, 0.08, 1.1), "#d8cbb4", 0.03, seg=1)
        for x in ((-0.28, 0.28) if pots == 2 else (0,)):
            m.lathe((x, 1.55, 0), [(0, 0), (0.24, 0), (0.24, 0.06), (0.18, 0.1), (0.19, 0.36), (0.25, 0.4), (0.25, 0.48), (0.16, 0.48), (0.15, 0.3), (0, 0.3)], None, 14, bands=["#9a4f3e"] * 7 + [BLACK, BLACK])
        return m
    return make


# ---------------------------------------------------------------- parachutes

def canopy():
    """A dome with eight pieces, in A and white. Its middle is at 2.6 and the lines come together at 1."""
    m = Model("canopy", ground=False, dark=0.62, fade=0.2)
    N, rows, bm = 32, 7, bmesh.new()
    def at(i, j, inside=0):
        a, t = i / N * 2 * PI, j / rows * 1.32
        puff = abs(math.sin(a * 4)) ** 0.6; r = math.sin(t) * (1.62 + 0.1 * puff * math.sin(t)) - inside * 0.05
        return (math.cos(a) * r, 2.6 + math.cos(t) * 1.2 + 0.04 * puff - inside * 0.05 - (0.12 * (1 - puff) if j == rows else 0), math.sin(a) * r)
    g = [[[bm.verts.new(at(i, j, k)) for i in range(N)] for j in range(1, rows + 1)] for k in (0, 1)]; top = [bm.verts.new((0, 3.84 - k * 0.05, 0)) for k in (0, 1)]; col = []
    for i in range(N):
        n, c = (i + 1) % N, A if (i * 8 // N) % 2 else "#ffffff"
        for j in range(rows - 1): bm.faces.new([g[0][j][i], g[0][j][n], g[0][j + 1][n], g[0][j + 1][i]][::-1]); col.append(c); bm.faces.new([g[1][j][i], g[1][j][n], g[1][j + 1][n], g[1][j + 1][i]]); col.append(shade(c, 0.8) if c != A else A(0.75))
        bm.faces.new([top[0], g[0][0][n], g[0][0][i]]); col.append(c); bm.faces.new([top[1], g[1][0][i], g[1][0][n]]); col.append(c)
        bm.faces.new([g[0][-1][i], g[0][-1][n], g[1][-1][n], g[1][-1][i]][::-1]); col.append(c)
    m.add(bm, None, colors=col, keep=True)
    m.cyl((0, 3.84, 0), 0.12, 0.14, 0.08, A, 10, 0.02, seg=1)
    for i in range(8): a = i / 8 * 2 * PI; x, y, z = at(i * N / 8, rows); s = 1 if math.cos(a + 0.2) > 0 else -1; m.pipe([(x, y, z), (0.05, 1.0, s * 0.3)], 0.016, "#f4f7ff", 4)
    return m


def pack():
    """The bag with a parachute in it, on somebody's back."""
    m = Model("pack", ground=False, dark=0.5)
    m.box(UP, (0.26, 0.52, 0.44), A, 0.09, seg=3); m.box((-0.11, 0.02, 0), (0.12, 0.3, 0.32), A(0.8), 0.05); m.box((-0.17, 0.02, 0), (0.02, 0.05, 0.24), WHITE, 0.008, seg=1)
    for s in (-1, 1): m.pipe([(0.1, 0.24, s * 0.15), (0.3, 0.27, s * 0.17), (0.42, 0.12, s * 0.17), (0.4, -0.12, s * 0.16), (0.1, -0.22, s * 0.15)], 0.035, DARK, 5)
    m.pipe([(0.1, 0.14, 0.2), (0.12, 0.05, 0.27), (0.1, -0.04, 0.24)], 0.016, WHITE, 5); m.ring((0.1, -0.09, 0.24), 0.05, 0.018, RED, 10, 5, FRONT)
    return m


def aeroplane():
    """Half as long as 1 to each side, to be stretched. People jump off the floor in front of it, at zero."""
    m = Model("aeroplane", ground=False, dark=0.6)
    m.lathe((0, 1.6, -3.6), [(0, -1.22), (0.35, -1.17), (0.8, -1.02), (1.35, -0.8), (1.68, -0.55), (1.74, 0.5), (1.66, 0.8), (1.3, 1.04), (0.7, 1.17), (0, 1.2)], None, 22, (0, 0, -PI / 2), bands=[WHITE, WHITE, WHITE, WHITE, "#eef3fb", WHITE, WHITE, WHITE, RED], size=(1, 1, 1.1))
    m.box((0, 1.42, -1.7), (1.62, 0.26, 0.12), RED, 0.02, seg=1)
    for i in range(9): x = (i - 4) * 0.19; m.cyl((x, 2.15, -1.82), 0.3, 0.3, 0.12, "#c9d3e4", 14, 0.03, FRONT, seg=1, size=(0.085, 1, 1)); m.cyl((x, 2.15, -1.79), 0.22, 0.22, 0.14, "#6fc0f7", 12, 0.03, FRONT, seg=1, size=(0.085, 1, 1))
    m.box((0, -0.12, 0), (2.0, 0.24, 1.8), "#aeb9cc", 0.06, seg=1); m.box((0, 0.01, 0.82), (2.0, 0.05, 0.14), GOLD, 0.01, seg=1); m.box((0, 0.5, -1.5), (1.5, 1.0, 0.5), "#8792a8", 0.02, seg=1)
    m.box((-1.02, 3.7, -3.6), (0.2, 2.6, 0.3), RED, 0.05, (0, 0, 0.05), top=(0.7, 0.8)); m.box((-1.04, 2.0, -3.6), (0.16, 0.18, 4.4), WHITE, 0.05)
    return m


def cottage():
    """A house on the land below. A is the colour of its walls."""
    m = Model("cottage")
    m.box((0, 1.25, 0), (3.2, 2.5, 2.7), A, 0.08)
    for s in (-1, 1): m.box((s * 0.98, 3.1, 0), (2.5, 0.22, 3.2), "#c0503f", 0.06, (0, 0, -s * 0.72)); 
    for z in (-1.3, 1.3): m.slab((0, 2.45, z), [(-1.55, 0), (1.55, 0), (0, 1.36)], 0.12, A, 0)
    m.box((0.95, 3.7, -0.6), (0.45, 1.1, 0.45), "#9c4a3c", 0.05, seg=1); m.box((0, 0.75, 1.36), (0.75, 1.5, 0.1), BROWN, 0.03, seg=1)
    for x in (-1.0, 1.0): m.box((x, 1.45, 1.36), (0.75, 0.75, 0.1), WHITE, 0.03, seg=1); m.box((x, 1.45, 1.4), (0.55, 0.55, 0.08), "#7fb8d9", 0.01, seg=1)
    return m


# ---------------------------------------------------------------- one blanket

def pillow():
    m = Model("pillow", dark=0.6)
    bm = bmesh.new(); bmesh.ops.create_grid(bm, x_segments=9, y_segments=7, size=1)
    top = {}
    for v in bm.verts:
        x, z = v.co.x, v.co.y; k = (1 - x ** 4) * (1 - z ** 4); pinch = 1 - 0.12 * (1 - abs(x)) * abs(z) ** 3 - 0.0; v.co = Vector((x * 0.62 * (1 - 0.1 * (1 - z * z) * abs(x) ** 3), 0.17 * k ** 0.5 + 0.02 * math.sin(x * 7) * k, -z * 0.42 * pinch))
    m.add(bm, "#ffffff", keep=True)
    m.pipe([(-0.6, 0.0, -0.4), (0, 0.0, -0.37), (0.6, 0.0, -0.4), (0.56, 0, 0), (0.6, 0.0, 0.4), (0, 0.0, 0.37), (-0.6, 0.0, 0.4), (-0.56, 0, 0)], 0.022, "#b9cdf0", 5, loop=True)
    return m


def bedpost(name, up):
    """1.1 high and `up` more, with a ball on top."""
    m = Model(name)
    return m.lathe(UP, [(0, 0), (0.17, 0), (0.17, 0.3), (0.12, 0.36), (0.18, 0.44), (0.18, 0.86 + up), (0.12, 0.92 + up), (0.18, 1.0 + up), (0.12, 1.07 + up), (0.2, 1.16 + up), (0.25, 1.28 + up), (0.22, 1.42 + up), (0.12, 1.51 + up), (0, 1.53 + up)], None, 14, bands=["#6b4027"] * 8 + ["#c98f5a"] * 5)


def nightstand():
    """With a lamp that is off, a glass of water and a clock."""
    m = Model("nightstand")
    m.box((0, 0.5, 0), (1.24, 0.92, 1.04), "#a86f45", 0.05); m.box((0, 0.98, 0), (1.36, 0.1, 1.16), "#8a5636", 0.04)
    for y in (0.68, 0.32): m.box((0, y, 0.52), (1.02, 0.3, 0.06), "#b97e50", 0.025, seg=1); m.ball((0, y, 0.58), 0.06, GOLD, 8)
    m.lathe((0, 1.03, -0.05), [(0, 0), (0.2, 0), (0.21, 0.04), (0.08, 0.09), (0.13, 0.22), (0.06, 0.36), (0.04, 0.5), (0, 0.5)], "#5f9ea0", 12); m.lathe((0, 1.42, -0.05), [(0.46, 0), (0.48, 0.03), (0.28, 0.55), (0.24, 0.55), (0.42, 0.02)], "#f6e2b5", 18, keep=True)
    m.cyl((0.45, 1.13, 0.22), 0.09, 0.07, 0.2, "#bfe2f5", 10, 0.01, seg=1); m.box((-0.42, 1.14, 0.25), (0.3, 0.2, 0.14), RED, 0.05, (0, 0.3, 0)); m.box((-0.4, 1.14, 0.32), (0.2, 0.1, 0.02), "#9dffb0", 0, (0, 0.3, 0), 1, glow=True)
    return m


def slippers():
    """One pair. A is their colour."""
    m = Model("slippers", dark=0.5)
    for s in (-1, 1): m.box((s * 0.16, 0.035, 0), (0.22, 0.05, 0.54), CREAM, 0.022, (0, s * -0.06, 0)); m.dome((s * 0.165, 0.05, -0.08), (0.125, 0.13, 0.2), A, 10, m=4); m.ball((s * 0.165, 0.17, -0.12), 0.055, WHITE, 7)
    return m


def guest():
    """Somebody's grandmother, who heard something. Looks at +z."""
    m = Model("guest", dark=0.5); robe, skin, hair = "#b98ad0", "#f3c9a5", "#e6e9ee"
    m.lathe(UP, [(0, 0.02), (0.6, 0.02), (0.66, 0.1), (0.56, 0.6), (0.44, 1.1), (0.4, 1.45), (0.2, 1.64), (0, 1.66)], robe, 18, size=(1, 1, 0.85)); m.ring((0, 0.12, 0), 0.62, 0.06, "#f0dcf7", 20, 6, size=(1, 1, 0.85))
    m.box((0, 0.85, 0.42), (0.05, 1.3, 0.05), "#f0dcf7", 0.01, (-0.17, 0, 0), 1); m.ring((0, 1.02, 0), 0.47, 0.05, "#8f62a8", 18, 6, size=(1, 1, 0.86))
    m.ball((0, 1.98, 0), (0.4, 0.38, 0.38), skin, 16); m.ball((0, 1.92, 0.38), (0.07, 0.06, 0.07), "#eab38c", 8)
    m.melt([(0, 2.12, -0.1, 0.44, 0.36, 0.42), (0.32, 2.05, -0.02, 0.14), (-0.32, 2.05, -0.02, 0.14), (0.18, 2.34, 0.12, 0.17), (-0.18, 2.34, 0.12, 0.17), (0, 2.62, -0.12, 0.2)], hair, 0.05, 380, 3)
    for i, (x, y) in enumerate(((-0.3, 2.28), (0, 2.42), (0.3, 2.28))): m.cyl((x, y, 0.16), 0.08, 0.08, 0.26, "#ff9fc4", 8, 0.02, SIDE, seg=1)
    for s in (-1, 1):
        m.ring((s * 0.155, 2.0, 0.37), 0.12, 0.022, DARK, 14, 5, FRONT); m.ball((s * 0.155, 2.0, 0.34), (0.05, 0.06, 0.04), BLACK, 8); m.pipe([(s * 0.08, 2.17, 0.36), (s * 0.24, 2.21, 0.33)], 0.022, hair, 5)
        m.pipe([(s * 0.36, 1.42, 0), (s * 0.62, 1.14, 0.1), (s * 0.42, 0.98, 0.42)], [0.15, 0.13, 0.12], robe, 8); m.ball((s * 0.36, 0.97, 0.5), 0.11, skin, 9)
    m.pipe([(-0.09, 1.78, 0.36), (0, 1.8, 0.385), (0.09, 1.78, 0.36)], 0.018, "#a8524a", 5)
    # A rolling pin, just in case
    m.pipe([(0.36, 0.98, 0.58), (0.36, 1.75, 0.66)], 0.075, OAK, 8); m.pipe([(0.36, 0.75, 0.555), (0.36, 1.92, 0.68)], 0.035, WOOD, 6)
    return m


def door():
    """Of a bedroom. It turns around zero and goes to x = 2.2."""
    m = Model("door", dark=0.55)
    m.box((1.1, 2, 0), (2.18, 4, 0.14), "#e2d7c4", 0.03, seg=1)
    for x in (0.6, 1.6):
        for y, h in ((2.95, 1.35), (1.1, 1.5)): m.box((x, y, 0.06), (0.8, h, 0.06), "#c5b79e", 0.02, seg=1); m.box((x, y, 0.09), (0.6, h - 0.22, 0.05), "#dccfb8", 0.025, seg=1)
    m.cyl((2.0, 1.95, 0.09), 0.13, 0.13, 0.04, GOLD, 12, 0.01, FRONT, seg=1); m.ball((2.0, 1.95, 0.19), 0.1, GOLD, 10)
    for y in (0.5, 2, 3.5): m.cyl((0.02, y, 0.08), 0.045, 0.045, 0.26, GOLD, 8, 0.01, seg=1)
    return m


# ---------------------------------------------------------------- magnets

def core():
    """The big magnet in the middle, with a radius of 1. Its coat changes colour, so that is a model of its own."""
    m = Model("core", dark=0.45)
    m.lathe(UP, [(0, 0), (1.1, 0), (1.13, 0.05), (1.13, 0.2), (1.02, 0.29), (0, 0.29)], DARK, 28)
    for a, x, z in around(8, 1.02): m.cyl((x, 0.27, z), 0.075, 0.085, 0.08, STEEL, 6, 0.01, seg=1)
    for y in (0.43, 0.53, 0.63, 0.87, 0.97, 1.07): m.ring((0, y, 0), 0.95, 0.055, "#d08040" if y not in (0.53, 0.97) else "#e39a55", 24, 5)
    m.lathe((0, 1.2, 0), [(0, 0), (0.98, 0), (1.0, 0.03), (1.0, 0.2), (0.93, 0.28), (0.6, 0.3), (0.56, 0.25), (0, 0.25)], None, 28, bands=[STEEL, STEEL, "#eef1f6", "#eef1f6", "#dfe5ef", STEEL, "#9aa5ba"])
    for a, x, z in around(6, 0.8, 0.5): m.cyl((x, 1.5, z), 0.06, 0.065, 0.05, "#8792a8", 6, 0.01, seg=1)
    m.box((1.06, 0.6, 0), (0.16, 0.66, 0.34), "#4a5268", 0.04)
    return m


def coat():
    """White, because the game gives it a colour that blinks."""
    m = Model("coat", dark=0.6)
    m.cyl((0, 0.75, 0), 0.92, 0.92, 0.94, "#ffffff", 28, 0.02, seg=1); m.ring((0, 0.75, 0), 0.95, 0.075, "#ffffff", 28, 6)
    return m.cyl((0, 1.46, 0), 0.54, 0.54, 0.1, "#ffffff", 22, 0.04)


def horseshoe():
    """The magnet on somebody's head, opening upwards. A says which side it is."""
    m = Model("horseshoe", ground=False, dark=0.55)
    m.pipe([(math.cos(a) * 0.24, -math.sin(a) * 0.24 + 0.02, 0) for a in (i / 12 * PI for i in range(13))], 0.1, A, 10, tall=1); 
    for s in (-1, 1): m.cyl((s * 0.24, 0.05, 0), 0.102, 0.102, 0.1, A, 10, 0.01, seg=1); m.cyl((s * 0.24, 0.18, 0), 0.104, 0.104, 0.17, "#eef1f6", 10, 0.03)
    return m


def roller():
    """A piece of the shredder: 8 long along y, with teeth. Eight of them make one roller."""
    m = Model("roller", ground=False, dark=0.4, reach=0.12)
    for i in range(4):
        y = -3 + i * 2
        m.lathe((0, y, 0), [(1.42, -1), (1.66, -0.7), (1.66, 0.7), (1.42, 1)], None, 12, bands=["#3b4256", "#565f77", "#3b4256"], keep=True)
        for k in range(4):
            a = (k + i * 0.37) / 4 * 2 * PI; c, s = math.cos(a), math.sin(a)
            with m.at(turn=(0, -a, 0)): m.slab((0, y, 0), [(1.6, -0.5), (1.9, -0.5), (2.55, 0.28), (1.6, 0.42)], 0.5, "#8f98ae", 0, (PI / 2, 0, 0), 1)
    return m


# ---------------------------------------------------------------- airlock

def pole():
    m = Model("pole", dark=0.5)
    m.lathe(UP, [(0, 0), (0.42, 0), (0.44, 0.04), (0.4, 0.1), (0.2, 0.15), (0.16, 0.2), (0, 0.2)], "#5a6579", 18)
    for a, x, z in around(6, 0.33): m.cyl((x, 0.1, z), 0.04, 0.045, 0.05, STEEL, 6, 0)
    for i in range(5): m.cyl((0, 0.27 + i * 0.26, 0), 0.125, 0.125, 0.26, GOLD if i % 2 == 0 else BLACK, 14, 0.008, seg=1)
    m.ball((0, 1.5, 0), 0.19, GOLD, 14); m.ring((0, 1.4, 0), 0.135, 0.035, STEEL, 14, 6)
    # Something to hold on to
    m.ring((0, 0.95, 0), 0.24, 0.045, "#ff8a3c", 18, 7)
    for a, x, z in around(3, 0.18): m.pipe([(x * 0.6, 0.95, z * 0.6), (x * 1.3, 0.95, z * 1.3)], 0.03, "#ff8a3c", 5)
    return m


def airdoor():
    """Half of the big door: one wide, from zero to the right. The game stretches it."""
    m = Model("airdoor", dark=0.5)
    m.box((0.5, 0.7, 0), (1.0, 1.7, 0.36), "#aab4c6", 0.03, seg=1); m.box((0.5, -0.05, 0.03), (1.0, 0.2, 0.4), "#79859b", 0.03, seg=1)
    for k in range(2):
        x = 0.27 + k * 0.46
        m.box((x, 0.68, 0.17), (0.4, 0.92, 0.08), "#8b97ad", 0.02, seg=1); m.box((x, 0.68, 0.2), (0.34, 0.76, 0.06), "#b9c3d6", 0.02, seg=1)
        m.cyl((x, 0.78, 0.22), 0.2, 0.2, 0.06, DARK, 14, 0.02, FRONT, seg=1, size=(0.35, 1, 1)); m.cyl((x, 0.78, 0.235), 0.15, 0.15, 0.06, "#7fd4ff", 14, 0, FRONT, seg=1, size=(0.35, 1, 1), glow=True)
    for i in range(6): m.box(((i + 0.5) / 6, 1.5, 0), (1 / 6 + 0.001, 0.2, 0.42), BLACK if i % 2 else GOLD, 0, seg=1)
    m.box((0.02, 0.7, 0.02), (0.035, 1.6, 0.44), DARK, 0.01, seg=1)
    return m


def beacon():
    """What stands on both sides of the door. The lamp on top is made by the game, because it blinks."""
    m = Model("beacon", dark=0.5)
    m.box((0, 1.1, 0), (1.0, 2.5, 1.0), "#7d879c", 0.1); m.box((0, 1.1, 0), (1.06, 0.5, 1.06), "#5a6579", 0.05, seg=1); m.cyl((0, 2.36, 0), 0.46, 0.5, 0.12, DARK, 16, 0.03)
    for i in range(3): m.box((0, 0.98 + i * 0.12, 0.53), (0.6, 0.05, 0.04), GOLD if i == 1 else DARK, 0.01, seg=1)
    return m


def engine():
    """Along z, with the fire at the end."""
    m = Model("engine", ground=False, dark=0.5)
    m.lathe(UP, [(0, -1.5), (1.0, -1.5), (1.12, -1.35), (1.12, -0.6), (1.04, -0.55), (1.04, -0.35), (1.12, -0.3), (1.12, 0.6), (0.92, 0.85), (1.0, 1.05), (1.2, 1.55), (1.1, 1.58), (0.8, 1.0), (0, 1.0)], None, 22, FRONT, bands=["#7d879c", "#7d879c", "#7d879c", DARK, "#ff8a3c", DARK, "#7d879c", "#7d879c", "#5a6579", "#5a6579", "#8f9bb2", DARK, DARK])
    m.cyl((0, 0, 1.15), 0.88, 0.8, 0.2, "#7fd4ff", 20, 0, FRONT, glow=True)
    return m


def parcel():
    m = Model("parcel", ground=False, dark=0.55)
    m.box(UP, (0.46, 0.4, 0.46), "#cfa06a", 0.02, seg=1); m.box(UP, (0.47, 0.41, 0.1), "#e8cf9d", 0.02, seg=1); return m.box((0.1, 0.06, 0.232), (0.14, 0.12, 0.01), "#ffffff", 0, seg=1)


def can():
    m = Model("can", ground=False, dark=0.55)
    return m.lathe(UP, [(0, -0.19), (0.12, -0.19), (0.16, -0.15), (0.16, -0.06), (0.16, 0.08), (0.16, 0.14), (0.12, 0.19), (0.1, 0.17), (0, 0.17)], None, 14, bands=[STEEL, STEEL, WHITE, "#5fb8ff", WHITE, STEEL, STEEL, STEEL])


def duck():
    """Every spaceship has one."""
    m = Model("duck", ground=False, dark=0.55)
    m.melt([(0, 0, 0, 0.24, 0.17, 0.18), (-0.2, 0.08, 0, 0.09, 0.09, 0.07), (0.14, 0.24, 0, 0.14)], "#ffd23e", 0.026, 420, 4); m.box((0.3, 0.22, 0), (0.12, 0.045, 0.13), "#ff8a3c", 0.02)
    for s in (-1, 1): m.ball((0.23, 0.3, s * 0.08), 0.026, BLACK, 6); m.ball((-0.03, 0.03, s * 0.17), (0.13, 0.08, 0.04), "#f2b92c", 8, (0, 0, 0.3))
    return m


# ---------------------------------------------------------------- shade

def parasol():
    """The cloth with a radius of 1.15, around zero. A is one of its two colours."""
    m = Model("parasol", ground=False, dark=0.62, fade=0.2)
    N, bm, col = 32, bmesh.new(), []
    def at(i, j, k=0): a, t = i / N * 2 * PI, j / 4; w = abs(math.sin(a * 4)) ** 0.7; r = 1.15 * t * (1 - 0.035 * w * t); return (math.sin(a) * r, 0.29 - 0.5 * t ** 1.25 + 0.05 * w * t * (1 - t * 0.6) - k * 0.03, math.cos(a) * r)
    g = [[[bm.verts.new(at(i, j, k)) for i in range(N)] for j in range(1, 5)] for k in (0, 1)]; top = [bm.verts.new((0, 0.3 - k * 0.03, 0)) for k in (0, 1)]
    flap = [[bm.verts.new((x * 1.0, y - 0.13 + 0.05 * abs(math.sin(i / N * 2 * PI * 8)), z * 1.0)) for i in range(N) for x, y, z in [at(i, 4)]]]
    for i in range(N):
        n, c = (i + 1) % N, A if (i * 8 // N) % 2 else "#fff6e6"; d = A(0.7) if c == A else shade(c, 0.75)
        for j in range(3): bm.faces.new([g[0][j][i], g[0][j + 1][i], g[0][j + 1][n], g[0][j][n]]); col.append(c); bm.faces.new([g[1][j][n], g[1][j + 1][n], g[1][j + 1][i], g[1][j][i]]); col.append(d)
        bm.faces.new([top[0], g[0][0][i], g[0][0][n]]); col.append(c); bm.faces.new([top[1], g[1][0][n], g[1][0][i]]); col.append(d)
        bm.faces.new([g[0][3][i], flap[0][i], flap[0][n], g[0][3][n]]); col.append(d); bm.faces.new([g[1][3][n], flap[0][n], flap[0][i], g[1][3][i]]); col.append(d)
    m.add(bm, None, colors=col, keep=True)
    m.lathe((0, 0.27, 0), [(0.09, 0), (0.05, 0.06), (0.09, 0.13), (0.05, 0.2), (0, 0.21)], A, 10, keep=True)
    for i in range(8): x, y, z = at(i * 4, 3.9, 1); m.pipe([(0, 0.2, 0), (x * 0.5, 0.115, z * 0.5), (x, y - 0.01, z)], 0.014, "#d9b98a", 4)
    return m


def parasolfoot():
    m = Model("parasolfoot", dark=0.5)
    m.lathe(UP, [(0, 0), (0.42, 0), (0.44, 0.05), (0.42, 0.12), (0.3, 0.17), (0.12, 0.2), (0.1, 0.32), (0, 0.32)], "#9a7a5e", 18); m.pipe([(0, 0.2, 0), (0, 2.66, 0)], 0.055, "#fff0dc", 9); return m.cyl((0, 1.5, 0), 0.085, 0.085, 0.14, "#d9a860", 10, 0.02, seg=1)


def cactus():
    """2.2 high."""
    m = Model("cactus"); g, d = "#56a565", "#468f56"
    def arm(pts, r): 
        m.pipe(pts, r, g, 10); m.ball(pts[-1], r[-1], g, 10)
        for k in range(5): a = k / 5 * 2 * PI; m.pipe([(p[0] + math.cos(a) * q * 0.94, p[1], p[2] + math.sin(a) * q * 0.94) for p, q in zip(pts, r)], [q * 0.17 for q in r], d, 4) if len(pts) == 3 else None
    arm([(0, 0, 0), (0, 1, 0), (0, 1.95, 0)], [0.3, 0.34, 0.27])
    arm([(-0.2, 0.75, 0), (-0.62, 0.8, 0), (-0.78, 0.98, 0), (-0.8, 1.4, 0)], [0.15, 0.17, 0.17, 0.15]); arm([(0.2, 1.05, 0), (0.62, 1.1, 0), (0.78, 1.28, 0), (0.8, 1.75, 0)], [0.15, 0.17, 0.17, 0.15])
    for a, x, z in around(5, 0.1): m.ball((x, 2.24, z), (0.09, 0.05, 0.09), "#ff8fb3", 6)
    m.ball((0, 2.27, 0), 0.055, GOLD, 6)
    return m


# ---------------------------------------------------------------- midnight

def firework():
    """Lies along x with its point forward. A is the colour of its owner."""
    m = Model("firework", ground=False)
    m.lathe(UP, [(0, -0.46), (0.12, -0.46), (0.15, -0.43), (0.2, -0.42), (0.21, -0.38), (0.21, -0.28), (0.21, -0.16), (0.21, 0.12), (0.21, 0.24), (0.21, 0.42), (0.19, 0.44), (0, 0.44)], None, 18, (0, 0, -PI / 2), bands=[BLACK, BLACK, A, A, A, WHITE, A, WHITE, A, A, A])
    m.lathe((0.4, 0, 0), [(0, 0), (0.27, 0), (0.285, 0.03), (0.2, 0.24), (0.07, 0.46), (0, 0.5)], RED, 18, (0, 0, -PI / 2))
    for i in range(3): m.slab(UP, [(-0.5, 0.16), (-0.18, 0.18), (-0.34, 0.4), (-0.58, 0.42)], 0.05, RED, 0.015, (i / 3 * 2 * PI, 0, 0), 1)
    for i in range(4): a = i / 4 * 2 * PI + 0.4; m.slab((-0.02, math.sin(a) * 0.212, math.cos(a) * 0.212), star(5, 0.075, 0.034), 0.02, GOLD, 0, (-a, 0, 0), 1)
    m.pipe([(-0.45, 0, 0), (-0.56, 0.02, 0.02), (-0.64, -0.03, 0)], 0.022, "#7d8596", 5); m.ball((-0.65, -0.035, 0), 0.04, "#ffd23e", 7, glow=True)
    return m


def stand():
    """What it lies on, in the snow."""
    m = Model("stand", dark=0.5)
    m.lathe(UP, [(0, 0), (0.5, 0), (0.46, 0.05), (0.3, 0.09), (0, 0.1)], "#eef4fb", 16)
    for x in (-0.22, 0.22):
        for s in (-1, 1): m.pipe([(x, 0.02, s * 0.3), (x, 0.66, s * 0.06), (x, 0.82, s * -0.02)], 0.04, BROWN, 6)
        m.box((x, 0.3, 0), (0.05, 0.06, 0.4), WOOD, 0.015, seg=1)
    return m


def snowpost():
    """Of the rope around the square. 1.2 high."""
    m = Model("snowpost", dark=0.5)
    m.cyl((0, 0.55, 0), 0.11, 0.13, 1.1, "#8a5638", 9, 0.02, seg=1); m.ring((0, 0.8, 0), 0.125, 0.04, "#d9483f", 10, 5); m.ring((0, 0.4, 0), 0.13, 0.04, "#d9483f", 10, 5)
    m.dome((0, 1.08, 0), (0.17, 0.15, 0.17), "#ffffff", 9, m=4); return m.lathe(UP, [(0, 0), (0.3, 0), (0.24, 0.06), (0, 0.12)], "#eef4fb", 9)


def snowhouse():
    """A house in the old town, 4 high without its roof. A is its colour, B its windows."""
    m = Model("snowhouse")
    m.box((0, 1.6, 0), (3.7, 4.8, 2.9), A, 0.08, seg=1); m.box((0, 0.9, 1.46), (3.7, 0.16, 0.1), A(0.7), 0.02, seg=1)
    for s in (-1, 1): m.box((s * 1.0, 4.75, 0), (2.7, 0.3, 3.4), "#eef4fb", 0.12, (0, 0, -s * 0.72)); m.slab((0, 3.95, s * 1.42), [(-1.8, 0), (1.8, 0), (0, 1.6)], 0.1, A, 0)
    m.box((1.0, 5.4, -0.5), (0.55, 1.5, 0.55), "#8a5a4c", 0.05, seg=1); m.box((1.0, 6.18, -0.5), (0.7, 0.2, 0.7), "#ffffff", 0.08)
    for x in (-1.1, 0, 1.1):
        for y in (1.9, 3.1): m.box((x, y, 1.45), (0.74, 0.9, 0.1), WHITE, 0.03, seg=1); m.box((x, y, 1.5), (0.54, 0.7, 0.06), B, 0, seg=1, glow=True); m.box((x, y, 1.53), (0.05, 0.7, 0.05), WHITE, 0, seg=1); m.box((x, y - 0.48, 1.52), (0.84, 0.09, 0.18), "#ffffff", 0.03, seg=1)
    m.box((0, 0.35, 1.47), (0.8, 1.3, 0.1), BROWN, 0.03, seg=1); m.ring((0, 0.65, 1.55), 0.17, 0.055, "#4f9e55", 12, 6, FRONT)
    return m


main([plate, bitterbal, pick, fryer, stool, mug, glass, beer, foam, table, barrel, lantern, sheep, sheephead, shotgun, bale, post, rail, tree, *[dog(k) for k in DOGS], dogleg, dogtail, curl, sausage, hole, chair, extinguisher, plant, desk, cooler,
      taped, tape, chimney(1), chimney(2), canopy, pack, aeroplane, cottage, pillow, lambda: bedpost("bedpost", 0), lambda: bedpost("headpost", 1), nightstand, slippers, guest, door, core, coat, horseshoe, roller, pole, airdoor, beacon, engine, parcel, can, duck, parasol, parasolfoot, cactus, firework, stand, snowpost, snowhouse])

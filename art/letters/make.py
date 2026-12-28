"""
The letters of the menus and the logo. Every letter is a few corners with a radius, so it stays one heavy, friendly family
and looks the same on every device. This makes two files out of them:

  public/fonts/party.woff2    the font for titles and big buttons (capitals, digits and some signs)
  core/client/letters.ts      the outlines of the letters in the logo, which are solid shapes in the title scene

  python3 art/letters/make.py      needs `pip install fonttools brotli`, only on the computer of whoever changes a letter
"""
import json, os
from fontTools.fontBuilder import FontBuilder
from fontTools.pens.ttGlyphPen import TTGlyphPen

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..")
R, C = 34, 20   # how round a corner is when it says nothing: outside, and in the holes
UP = 700        # height of a capital

def box(x0, y0, x1, y1, r=None): return [(x0, y0, r), (x0, y1, r), (x1, y1, r), (x1, y0, r)]
def turned(shape, w): return [(w - p[0], UP - p[1], *p[2:]) for p in shape]
SIX = [(0, 0, 230), (0, 700, 230), (530, 700, 190), (530, 505), (345, 505), (345, 553, 36), (188, 553, 70), (188, 442, 24), (550, 442, 180), (550, 0, 200)]
SIXHOLE = box(188, 148, 366, 300, 52)
O = lambda w: ([(0, 0, 255), (0, 700, 255), (w, 700, 255), (w, 0, 255)], box(192, 158, w - 192, 542, 105))

# width, outlines, holes. Clockwise from the left bottom, (x, y, radius).
L = {
  "A": (640, [[(0, 0), (195, 700, 60), (445, 700, 60), (640, 0), (438, 0), (405, 122), (235, 122), (202, 0)]], [[(272, 262), (320, 478, 14), (368, 262)]]),
  "B": (575, [[(0, 0), (0, 700), (540, 700, 170), (540, 395, 100), (482, 362, 14), (572, 326, 100), (572, 0, 180)]], [box(186, 437, 348, 556, 46), box(186, 144, 378, 294, 58)]),
  "C": (555, [[(0, 0, 240), (0, 700, 240), (550, 700, 210), (550, 452), (366, 452), (366, 545, 66), (190, 545, 86), (190, 155, 86), (366, 155, 66), (366, 248), (550, 248), (550, 0, 210)]], []),
  "D": (600, [[(0, 0), (0, 700), (600, 700, 290), (600, 0, 290)]], [[(188, 156), (188, 544), (408, 544, 140), (408, 156, 140)]]),
  "E": (490, [[(0, 0), (0, 700), (482, 700), (482, 544), (188, 544), (188, 430), (440, 430), (440, 278), (188, 278), (188, 156), (490, 156), (490, 0)]], []),
  "F": (478, [[(0, 0), (0, 700), (478, 700), (478, 544), (188, 544), (188, 412), (434, 412), (434, 258), (188, 258), (188, 0)]], []),
  "G": (590, [[(0, 0, 240), (0, 700, 240), (566, 700, 210), (566, 484), (380, 484), (380, 545, 50), (190, 545, 86), (190, 155, 86), (402, 155, 50), (402, 240, 10), (306, 240), (306, 386), (584, 386), (584, 0, 210)]], []),
  "H": (586, [[(0, 0), (0, 700), (188, 700), (188, 432), (398, 432), (398, 700), (586, 700), (586, 0), (398, 0), (398, 274), (188, 274), (188, 0)]], []),
  "I": (190, [box(0, 0, 190, 700)], []),
  "J": (480, [[(0, 0, 190), (0, 262), (182, 262), (182, 155, 52), (290, 155, 62), (290, 700), (480, 700), (480, 0, 215)]], []),
  "K": (610, [[(0, 0), (0, 700), (188, 700), (188, 458, 14), (368, 700), (598, 700), (372, 378, 30), (610, 0), (384, 0), (238, 246, 26), (188, 186, 14), (188, 0)]], []),
  "L": (462, [[(0, 0), (0, 700), (188, 700), (188, 160), (462, 160), (462, 0)]], []),
  "M": (770, [[(0, 0), (0, 700), (214, 700), (385, 402, 26), (556, 700), (770, 700), (770, 0), (586, 0), (586, 372, 12), (448, 128, 44), (322, 128, 44), (184, 372, 12), (184, 0)]], []),
  "N": (624, [[(0, 0), (0, 700), (196, 700), (438, 326, 12), (438, 700), (624, 700), (624, 0), (428, 0), (186, 374, 12), (186, 0)]], []),
  "O": (636, [O(636)[0]], [O(636)[1]]),
  "P": (566, [[(0, 0), (0, 700), (566, 700, 230), (566, 214, 230), (188, 214, 14), (188, 0)]], [box(188, 366, 376, 548, 84)]),
  "Q": (636, [O(636)[0], [(330, 172), (486, 262), (690, -28), (508, -84)]], [O(636)[1]]),
  "R": (598, [[(0, 0), (0, 700), (570, 700, 230), (570, 262, 190), (462, 226, 16), (598, 0), (382, 0), (264, 208, 16), (188, 208, 14), (188, 0)]], [box(188, 360, 380, 548, 84)]),
  "S": (545, [[(0, 0, 190), (0, 226), (184, 226), (184, 146, 46), (356, 146, 60), (356, 276, 58), (2, 288, 180), (2, 700, 205), (532, 700, 190), (532, 482), (350, 482), (350, 554, 46), (188, 554, 60), (188, 430, 58), (545, 418, 180), (545, 0, 205)]], []),
  "T": (560, [[(0, 540), (0, 700), (560, 700), (560, 540), (375, 540, 14), (375, 0), (185, 0), (185, 540, 14)]], []),
  "U": (596, [[(0, 0, 255), (0, 700), (188, 700), (188, 156, 96), (408, 156, 96), (408, 700), (596, 700), (596, 0, 255)]], []),
  "V": (626, [[(202, 0, 56), (0, 700), (208, 700), (313, 262, 12), (418, 700), (626, 700), (424, 0, 56)]], []),
  "W": (880, [[(146, 0, 46), (0, 700), (196, 700), (264, 286, 10), (346, 606, 40), (534, 606, 40), (616, 286, 10), (684, 700), (880, 700), (734, 0, 46), (524, 0, 46), (440, 322, 10), (356, 0, 46)]], []),
  "X": (630, [[(0, 0), (198, 350, 20), (0, 700), (222, 700), (315, 504, 14), (408, 700), (630, 700), (432, 350, 20), (630, 0), (408, 0), (315, 196, 14), (222, 0)]], []),
  "Y": (620, [[(215, 0), (215, 252, 20), (0, 700), (212, 700), (310, 452, 12), (408, 700), (620, 700), (405, 252, 20), (405, 0)]], []),
  "Z": (540, [[(0, 0), (0, 146, 26), (288, 542, 12), (0, 542), (0, 700), (536, 700), (536, 554, 26), (248, 158, 12), (540, 158), (540, 0)]], []),
  "0": (580, [O(580)[0]], [O(580)[1]]),
  "1": (320, [[(128, 0), (128, 498, 12), (0, 446), (0, 606), (164, 700, 40), (316, 700), (316, 0)]], []),
  "2": (534, [[(0, 0), (0, 150, 30), (346, 440, 46), (346, 554, 50), (184, 554, 50), (184, 462), (0, 462), (0, 700, 195), (532, 700, 195), (532, 390, 120), (258, 158, 12), (534, 158), (534, 0)]], []),
  "3": (545, [[(0, 0, 195), (0, 228), (184, 228), (184, 146, 46), (356, 146, 58), (356, 288, 46), (158, 288), (158, 424), (344, 424, 46), (344, 554, 46), (184, 554, 46), (184, 476), (4, 476), (4, 700, 195), (528, 700, 195), (528, 396, 90), (474, 360, 14), (545, 324, 90), (545, 0, 195)]], []),
  "4": (600, [[(334, 0), (334, 128), (0, 128), (0, 288, 30), (262, 700), (518, 700), (518, 282, 12), (600, 282), (600, 128), (518, 128, 12), (518, 0)]], [[(182, 282, 12), (334, 520, 10), (334, 282)]]),
  "5": (540, [[(0, 0, 195), (0, 220), (184, 220), (184, 146, 46), (352, 146, 60), (352, 310, 60), (0, 310), (0, 700), (512, 700), (512, 546), (184, 546), (184, 462, 12), (540, 462, 190), (540, 0, 205)]], []),
  "6": (550, [SIX], [SIXHOLE]),
  "7": (520, [[(98, 0), (308, 542, 12), (0, 542), (0, 700), (520, 700), (520, 556, 30), (306, 0)]], []),
  "8": (560, [[(0, 0, 200), (0, 324, 90), (62, 362, 14), (16, 400, 90), (16, 700, 195), (544, 700, 195), (544, 400, 90), (498, 362, 14), (560, 324, 90), (560, 0, 200)]], [box(196, 434, 364, 560, 48), box(186, 142, 374, 296, 56)]),
  "9": (550, [turned(SIX, 550)], [turned(SIXHOLE, 550)]),
  ".": (190, [box(0, 0, 190, 180, 60)], []),
  ",": (200, [[(20, -130), (30, 180, 50), (200, 180, 50), (200, 40, 60), (130, -130)]], []),
  "!": (200, [box(5, 0, 195, 180, 60), [(30, 240), (0, 700), (200, 700), (170, 240)]], []),
  "?": (520, [box(170, 0, 360, 180, 60), [(174, 236), (174, 380, 60), (338, 430, 40), (338, 554, 46), (184, 554, 46), (184, 470), (0, 470), (0, 700, 195), (520, 700, 195), (520, 340, 130), (356, 300, 30), (356, 236)]], []),
  "'": (170, [[(30, 440), (0, 700), (170, 700), (140, 440)]], []),
  "-": (320, [box(0, 270, 320, 426)], []),
  ":": (190, [box(0, 60, 190, 240, 60), box(0, 380, 190, 560, 60)], []),
  "+": (440, [[(140, 130), (140, 270, 10), (0, 270), (0, 426), (140, 426, 10), (140, 566), (300, 566), (300, 426, 10), (440, 426), (440, 270), (300, 270, 10), (300, 130)]], []),
  "/": (430, [[(0, -40), (240, 740), (430, 740), (190, -40)]], []),
  "&": (650, [[(0, 0, 200), (0, 330, 90), (70, 380, 30), (40, 420, 60), (40, 700, 170), (470, 700, 170), (470, 540, 40), (300, 540, 30), (300, 556, 10), (214, 556, 30), (214, 440, 40), (420, 220, 20), (440, 330), (610, 330), (560, 110, 30), (650, 0), (430, 0), (400, 36, 20), (330, 0, 60)]], [[(180, 146, 40), (180, 300, 50), (230, 300, 20), (330, 170, 30), (300, 146, 20)]]),
}
NAMES = {"0": "zero", "1": "one", "2": "two", "3": "three", "4": "four", "5": "five", "6": "six", "7": "seven", "8": "eight", "9": "nine", ".": "period", ",": "comma", "!": "exclam", "?": "question", "'": "quotesingle", "-": "hyphen", ":": "colon", "+": "plus", "/": "slash", "&": "ampersand"}
KERN = {"AT": -60, "AY": -60, "AV": -50, "TA": -60, "YA": -60, "VA": -50, "PA": -50, "LT": -60, "LY": -60, "FA": -40, "RT": -14, "RY": -20, "TO": -14, "AW": -36, "WA": -36, "TE": 0, "KO": -20, "RO": -6}
SIDE = 30

def rounded(shape, hole):
    """Corners become curves: a list of (start, corner, end), each a pair of numbers."""
    area = sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(shape, shape[1:] + shape[:1]))
    pts = list(shape) if (area < 0) != hole else list(reversed(shape))
    out, n = [], len(pts)
    for i in range(n):
        p, a, b = pts[i], pts[i - 1], pts[(i + 1) % n]
        r = p[2] if len(p) > 2 and p[2] is not None else (C if hole else R)
        # A corner cannot eat more of a side than is left of it by the other one.
        def room(q):
            l = ((q[0] - p[0]) ** 2 + (q[1] - p[1]) ** 2) ** 0.5; o = q[2] if len(q) > 2 and q[2] is not None else (C if hole else R)
            return min(r, l * r / (r + o)), l
        (ra, la), (rb, lb) = room(a), room(b); t = min(ra, rb)
        out.append(((p[0] + (a[0] - p[0]) * t / la, p[1] + (a[1] - p[1]) * t / la), (p[0], p[1]), (p[0] + (b[0] - p[0]) * t / lb, p[1] + (b[1] - p[1]) * t / lb)))
    return out
def arcs(corner):
    """One corner as two curves, which is much closer to a circle than one."""
    s, c, e = corner; k = 0.586
    a = (s[0] + (c[0] - s[0]) * k, s[1] + (c[1] - s[1]) * k); b = (e[0] + (c[0] - e[0]) * k, e[1] + (c[1] - e[1]) * k); m = ((a[0] + b[0]) / 2, (a[1] + b[1]) / 2)
    return s, [(a, m), (b, e)]

glyphs, widths, chars = {}, {}, {}
empty = TTGlyphPen(None); glyphs[".notdef"] = empty.glyph(); widths[".notdef"] = (400, 0); glyphs["space"] = TTGlyphPen(None).glyph(); widths["space"] = (210, 0); chars[32] = "space"
for ch, (w, outs, holes) in L.items():
    pen = TTGlyphPen(None)
    for hole, shapes in ((False, outs), (True, holes)):
        for shape in shapes:
            q = lambda p: (round(p[0] + SIDE), round(p[1]))
            for i, corner in enumerate(rounded(shape, hole)):
                s, curves = arcs(corner)
                if i == 0: pen.moveTo(q(s))
                else: pen.lineTo(q(s))
                for c, e in curves: pen.qCurveTo(q(c), q(e))
            pen.closePath()
    name = NAMES.get(ch, ch); glyphs[name] = pen.glyph(); widths[name] = (w + SIDE * 2, SIDE); chars[ord(ch)] = name
    if ch.isalpha(): chars[ord(ch.lower())] = name
chars[0x2019] = chars[0x2018] = "quotesingle"; chars[0x2013] = "hyphen"

fb = FontBuilder(1000, isTTF=True)
fb.setupGlyphOrder(list(glyphs)); fb.setupCharacterMap(chars); fb.setupGlyf(glyphs)
fb.setupHorizontalMetrics({n: (w, fb.font["glyf"][n].xMin if fb.font["glyf"][n].numberOfContours else 0) for n, (w, _) in widths.items()})
fb.setupHorizontalHeader(ascent=820, descent=-180)
fb.setupNameTable({"familyName": "Party", "styleName": "Regular"})
fb.setupOS2(sTypoAscender=820, sTypoDescender=-180, usWinAscent=820, usWinDescent=180, sCapHeight=UP, sxHeight=UP)
fb.setupPost()
g = lambda c: NAMES.get(c, c)
fb.addOpenTypeFeatures("feature kern {\n" + "\n".join(f"pos {g(k[0])} {g(k[1])} {v};" for k, v in KERN.items() if v) + "\n} kern;")
fb.font.flavor = "woff2"
os.makedirs(os.path.join(ROOT, "public/fonts"), exist_ok=True)
fb.font.save(os.path.join(ROOT, "public/fonts/party.woff2"))

# The logo needs its letters as shapes. [width, outlines, holes], where every outline is a flat list of x, y, with curves as straight pieces.
def flat(shape, hole):
    out = []
    for corner in rounded(shape, hole):
        s, curves = arcs(corner); at = s; out += [s]; big = abs(s[0] - corner[2][0]) + abs(s[1] - corner[2][1]) > 90
        for c, e in curves:
            n = 5 if big else 2
            for k in range(1, n + 1):
                t = k / n; out.append(((1 - t) ** 2 * at[0] + 2 * t * (1 - t) * c[0] + t * t * e[0], (1 - t) ** 2 * at[1] + 2 * t * (1 - t) * c[1] + t * t * e[1]))
            at = e
    return [round(v) for p in out for v in p]
logo = {c: [L[c][0], [flat(s, False) for s in L[c][1]], [flat(s, True) for s in L[c][2]]] for c in sorted(set("SWARMCONVERGENCE"))}
with open(os.path.join(ROOT, "core/client/letters.ts"), "w") as f:
    f.write("// Made by art/letters/make.py. The outlines of the letters in the logo: how wide, the outsides and the holes, as x, y, x, y and so on. A letter is 700 high.\n")
    f.write("export const LETTERS: Record<string, [wide: number, outsides: number[][], holes: number[][]]> = " + json.dumps(logo, separators=(",", ":")) + ";\n")
print("ok", os.path.getsize(os.path.join(ROOT, "public/fonts/party.woff2")), "bytes")

"""Writes public/fonts/crumble-pixel.ttf, a 5x7 pixel font. Run: python scripts/pixel-font.py"""
import struct
# Five columns per character from space to ~, lowest bit at the top.
F = """0000000000 00005F0000 0007000700 147F147F14 242A7F2A12 2313086462 3649562050 0008070300 001C224100 0041221C00 2A1C7F1C2A 08083E0808 0080703000 0808080808 0000606000 2010080402
3E5149453E 00427F4000 7249494946 2141494D33 1814127F10 2745454539 3C4A494931 4121110907 3649494936 464949291E 0000140000 0040340000 0008142241 1414141414 0041221408 0201590906
3E415D594E 7C1211127C 7F49494936 3E41414122 7F4141413E 7F49494941 7F09090901 3E41415173 7F0808087F 00417F4100 2040413F01 7F08142241 7F40404040 7F021C027F 7F0408107F 3E4141413E
7F09090906 3E4151215E 7F09192946 2649494932 03017F0103 3F4040403F 1F2040201F 3F4038403F 6314081463 0304780403 6159494D43 007F414141 0204081020 004141417F 0402010204 4040404040
0003070800 2054547840 7F28444438 3844444428 384444287F 3854545418 00087E0902 18A4A49C78 7F08040478 00447D4000 2040403D00 7F10284400 00417F4000 7C04780478 7C08040478 3844444438
FC18242418 18242418FC 7C08040408 4854545424 04043F4424 3C4040207C 1C2040201C 3C4030403C 4428102844 4C9090907C 4464544C44 0008364100 0000770000 0041360800 0201020402""".split()
G = {32 + i: bytes.fromhex(h) for i, h in enumerate(F)}
assert len(G) == 95
G[0xB7] = bytes.fromhex("0000080000"); G[0x2212] = G[45]; G[0x2026] = bytes.fromhex("4000400040"); G[0xD7] = bytes.fromhex("4428102844"); G[0x2019] = G[39]
def trim(b):
    """Thin letters take less room."""
    while len(b) > 1 and b[0] == 0: b = b[1:]
    while len(b) > 1 and b[-1] == 0: b = b[:-1]
    return b
G = {c: trim(b) for c, b in G.items()}
U = 128  # font units per pixel
def glyph(cols):
    """One rectangle per vertical run of pixels."""
    cont = []
    for x, c in enumerate(cols):
        y = 0
        while y < 8:
            if c >> y & 1:
                e = y
                while e < 8 and c >> e & 1: e += 1
                t, b = (7 - y) * U, (7 - e) * U
                cont.append([(x * U, b), (x * U, t), ((x + 1) * U, t), ((x + 1) * U, b)])
                y = e
            else: y += 1
    if not cont: return b"", 0, 0
    P = [p for c in cont for p in c]; xs = [p[0] for p in P]; ys = [p[1] for p in P]
    d = struct.pack(">hhhhh", len(cont), min(xs), min(ys), max(xs), max(ys)) + b"".join(struct.pack(">H", i * 4 + 3) for i in range(len(cont))) + struct.pack(">H", 0) + b"\x01" * len(P)
    for k in (0, 1):
        q = 0
        for p in P: d += struct.pack(">h", p[k] - q); q = p[k]
    return d + b"\0" * (-len(d) % 4), len(P), len(cont)
codes = sorted(G); shapes = [glyph(bytes([127, 65, 65, 65, 127]))] + [glyph(G[c]) for c in codes]
adv = [6 * U] + [(len(G[c]) + 1) * U for c in codes]
adv[1 + codes.index(32)] = 4 * U
loca, glyf = [0], b""
for d, _, _ in shapes: glyf += d; loca.append(len(glyf))
n = len(shapes); EM, ASC, DESC = 8 * U, 8 * U, U
seg = [(c, c, (i + 1 - c) & 0xFFFF) for i, c in enumerate(codes)] + [(0xFFFF, 0xFFFF, 1)]
sc = len(seg); p2 = 1
while p2 * 2 <= sc: p2 *= 2
sub = struct.pack(">HHHH", sc * 2, p2 * 2, p2.bit_length() - 1, sc * 2 - p2 * 2) + b"".join(struct.pack(">H", s[1]) for s in seg) + b"\0\0" + b"".join(struct.pack(">H", s[0]) for s in seg) + b"".join(struct.pack(">H", s[2]) for s in seg) + b"\0\0" * sc
cmap = struct.pack(">HHHHI", 0, 1, 3, 1, 12) + struct.pack(">HHH", 4, len(sub) + 6, 0) + sub
names = {1: "Crumble Pixel", 2: "Regular", 3: "Crumble Pixel 1", 4: "Crumble Pixel", 5: "Version 1.0", 6: "CrumblePixel"}
recs = strs = b""
for k, v in names.items():
    e = v.encode("utf-16-be"); recs += struct.pack(">HHHHHH", 3, 1, 0x409, k, len(e), len(strs)); strs += e
T = {
 b"head": struct.pack(">IIIIHHQQhhhhHHhhh", 0x10000, 0x10000, 0, 0x5F0F3CF5, 3, EM, 0, 0, 0, -U, 5 * U, 7 * U, 0, 8, 2, 1, 0),
 b"hhea": struct.pack(">IhhhHhhhhhhhhhhhH", 0x10000, ASC, -DESC, 0, 6 * U, 0, 0, 5 * U, 1, 0, 0, 0, 0, 0, 0, 0, n),
 b"maxp": struct.pack(">IHHHHHHHHHHHHHH", 0x10000, n, max(s[1] for s in shapes), max(s[2] for s in shapes), 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0),
 b"OS/2": struct.pack(">HhHHHhhhhhhhhhhh10sIIII4sHHHhhhHHIIhhHHH", 4, 6 * U, 400, 5, 0, 512, 512, 0, 0, 512, 512, 0, 0, 100, 400, 0, bytes(10), 1, 0, 0, 0, b"CRMB", 0x40, 32, 0x2212, ASC, -DESC, 0, ASC, DESC, 1, 0, 5 * U, 7 * U, 0, 32, 0),
 b"hmtx": b"".join(struct.pack(">Hh", a, 0) for a in adv), b"cmap": cmap, b"loca": b"".join(struct.pack(">I", l) for l in loca), b"glyf": glyf,
 b"name": struct.pack(">HHH", 0, len(names), 6 + len(recs)) + recs + strs, b"post": struct.pack(">IIhhIIIII", 0x30000, 0, -U, U // 2, 0, 0, 0, 0, 0)}
def csum(b): b += b"\0" * (-len(b) % 4); return sum(struct.unpack(f">{len(b)//4}I", b)) & 0xFFFFFFFF
k = len(T); p = 1
while p * 2 <= k: p *= 2
off = 12 + 16 * k; dirs = body = b""
for tag in sorted(T):
    d = T[tag]; dirs += tag + struct.pack(">III", csum(d), off + len(body), len(d)); body += d + b"\0" * (-len(d) % 4)
f = bytearray(struct.pack(">IHHHH", 0x10000, k, p * 16, p.bit_length() - 1, k * 16 - p * 16) + dirs + body)
i = 12 + 16 * k + sum(len(T[t]) + (-len(T[t]) % 4) for t in sorted(T) if t < b"head") + 8
struct.pack_into(">I", f, i, (0xB1B0AFBA - csum(bytes(f))) & 0xFFFFFFFF)
open("public/fonts/crumble-pixel.ttf", "wb").write(f); print(len(f), "bytes", n, "glyphs")

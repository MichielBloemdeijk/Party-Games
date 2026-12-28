"""Makes small toy-like models with Blender, and writes all of them for one game into one .glb file.

    node scripts/make-models.mjs [war]

Everything is measured like in the games: y is up, and models look towards +z unless their game says otherwise.
A model is a list of simple parts with rounded edges. `write` then takes away what nobody can see, bakes soft shadows
into the colours of the corners, and packs it tightly. See README.md in this folder.
"""
import json
import math
import random
import struct
import sys
from contextlib import contextmanager

import bmesh
import bpy
from mathutils import Matrix, Vector, noise
from mathutils.bvhtree import BVHTree

PI = math.pi
# Colours that the game picks, such as the one of a player: A, B and C. A("0.8") would be a bit darker.
class Dye:
    def __init__(self, n, k=1.0): self.n, self.k = n, k
    def __call__(self, k): return Dye(self.n, k)
A, B, C = Dye(1), Dye(2), Dye(3)


def linear(c):
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4


def paint(c):
    """A colour as light, and which colour of the game it takes."""
    if isinstance(c, Dye): return (c.k, c.k, c.k, c.n)
    if isinstance(c, tuple): return c if len(c) == 4 else (*c, 0)
    return (*[linear(int(c[i:i + 2], 16) / 255) for i in (1, 3, 5)], 0)


def shade(c, k):
    r, g, b, n = paint(c)
    return (r * k, g * k, b * k, n)


def mix(a, b, t):
    a, b = paint(a), paint(b)
    return (*[a[i] + (b[i] - a[i]) * t for i in range(3)], a[3])


def turned(x=0, y=0, z=0):
    """The same order of turning as in three.js."""
    return Matrix.Rotation(x, 4, "X") @ Matrix.Rotation(y, 4, "Y") @ Matrix.Rotation(z, 4, "Z")


def place(at=(0, 0, 0), turn=(0, 0, 0), size=1):
    s = (size,) * 3 if isinstance(size, (int, float)) else size
    return Matrix.Translation(at) @ turned(*turn) @ Matrix.Diagonal((*s, 1))


def facing(d, up=(0, 1, 0)):
    """Turns +y towards d, for things that stand on a planet."""
    return Vector(up).rotation_difference(Vector(d).normalized()).to_matrix().to_4x4()


def sphere_spot(lat, lon):
    return Vector((math.cos(lat) * math.sin(lon), math.sin(lat), math.cos(lat) * math.cos(lon)))


class Model:
    """`ground`: does it stand on something, which makes its feet darker. `reach`: how far shadows go, as a part of its size."""
    def __init__(self, name, ground=True, dark=0.42, reach=0.3, fade=0.12, angle=50, rays=72):
        self.name, self.ground, self.dark, self.reach, self.fade, self.angle, self.rays = name, ground, dark, reach, fade, angle, rays
        self.parts, self.stack = [], [Matrix.Identity(4)]

    @contextmanager
    def at(self, at=(0, 0, 0), turn=(0, 0, 0), size=1, matrix=None):
        self.stack.append(self.stack[-1] @ (matrix or place(at, turn, size)))
        yield self
        self.stack.pop()

    def add(self, bm, col, at=(0, 0, 0), turn=(0, 0, 0), size=1, glow=False, flat=False, colors=None, keep=False):
        """`colors` gives every face its own colour. `keep` is for parts that are open, which can't hide anything."""
        m = self.stack[-1] @ place(at, turn, size)
        bm.transform(m)
        if m.determinant() < 0: bmesh.ops.reverse_faces(bm, faces=bm.faces[:])
        bm.normal_update()
        bm.verts.index_update()
        bm.faces.ensure_lookup_table()
        c = paint(col) if col is not None else (1, 1, 1, 0)
        self.parts.append({"v": [v.co.copy() for v in bm.verts], "f": [[v.index for v in f.verts] for f in bm.faces],
                           "c": [paint(colors[i]) if colors else c for i in range(len(bm.faces))], "glow": glow, "flat": flat, "open": keep or any(e.is_boundary for e in bm.edges)})
        bm.free()
        return self

    # ------------------------------------------------------------ parts

    def box(self, at, size, col, r=0.04, turn=(0, 0, 0), seg=2, top=(1, 1), cuts=0, **k):
        """`r` is how round the edges are, `top` how wide the upper side is compared to the lower one."""
        bm = bmesh.new()
        bmesh.ops.create_cube(bm, size=1)
        x, y, z = size
        for v in bm.verts:
            up = v.co.y > 0
            v.co = Vector((v.co.x * x * (top[0] if up else 1), v.co.y * y, v.co.z * z * (top[1] if up else 1)))
        if cuts: bmesh.ops.subdivide_edges(bm, edges=bm.edges[:], cuts=cuts, use_grid_fill=True)
        round_off(bm, min(r, x / 2.05, y / 2.05, z / 2.05), seg)
        return self.add(bm, col, at, turn, **k)

    def cyl(self, at, top, bottom, h, col, n=16, r=0.03, turn=(0, 0, 0), seg=2, **k):
        """Like CylinderGeometry: the radius at the top and at the bottom, and the height."""
        pts = [(0, -h / 2), (bottom, -h / 2), (top, h / 2), (0, h / 2)]
        r = min(r, h / 2.05, max(top, bottom) / 1.6)
        return self.lathe(at, soft(pts, r, seg), col, n, turn, **k)

    def lathe(self, at, pts, col, n=20, turn=(0, 0, 0), bands=None, **k):
        """Turns a line of (radius, height) around y, from the bottom to the top. `bands`: a colour for every piece of the line."""
        bm, rows = bmesh.new(), []
        for r, y in pts:
            if r < 1e-5: rows.append([bm.verts.new((0, y, 0))])
            else: rows.append([bm.verts.new((math.sin(i / n * 2 * PI) * r, y, math.cos(i / n * 2 * PI) * r)) for i in range(n)])
        colors = []
        for j in range(len(rows) - 1):
            a, b = rows[j], rows[j + 1]
            for i in range(n):
                l = i, (i + 1) % n
                if len(a) == 1 and len(b) == 1: continue
                f = [a[0], b[l[1]], b[l[0]]] if len(a) == 1 else [a[l[0]], a[l[1]], b[0]] if len(b) == 1 else [a[l[0]], a[l[1]], b[l[1]], b[l[0]]]
                bm.faces.new(f)
                colors.append(bands[min(j, len(bands) - 1)] if bands else None)
        return self.add(bm, col, at, turn, colors=colors if bands else None, **k)

    def ball(self, at, r, col, n=16, turn=(0, 0, 0), m=None, **k):
        s = (r,) * 3 if isinstance(r, (int, float)) else r
        m = m or max(5, round(n * 0.62))
        return self.lathe(at, [(math.sin(i / m * PI) if 0 < i < m else 0, -math.cos(i / m * PI)) for i in range(m + 1)], col, n, turn, size=s, **k)

    def dome(self, at, r, col, n=16, turn=(0, 0, 0), m=6, **k):
        s = (r,) * 3 if isinstance(r, (int, float)) else r
        return self.lathe(at, [(0, 0)] + [(math.cos(i / m * PI / 2) if i < m else 0, math.sin(i / m * PI / 2)) for i in range(m + 1)], col, n, turn, size=s, **k)

    def rock(self, at, r, col, detail=1, bumpy=0.15, seed=0, turn=(0, 0, 0), flat=True, **k):
        bm = bmesh.new()
        bmesh.ops.create_icosphere(bm, subdivisions=detail, radius=1)
        for v in bm.verts: v.co *= 1 + bumpy * noise.noise(v.co * 1.7 + Vector((seed * 3.7, seed, 0))) * 2
        return self.add(bm, col, at, turn, (r,) * 3 if isinstance(r, (int, float)) else r, flat=flat, **k)

    def ring(self, at, R, r, col, n=32, m=8, turn=(0, 0, 0), arc=2 * PI, tall=1, **k):
        """Lies flat. `tall` stretches it upwards."""
        full = arc > 2 * PI - 1e-3
        pts = [(math.sin(a) * R, 0, math.cos(a) * R) for a in (arc * i / n for i in range(n if full else n + 1))]
        return self.pipe(pts, r, col, m, loop=full, tall=tall, turn=turn, at=at, **k)

    def pipe(self, pts, r, col, n=8, loop=False, tall=1, at=(0, 0, 0), turn=(0, 0, 0), ends=True, **k):
        """A tube through these points. `r` can be one number for every point."""
        bm, P = bmesh.new(), [Vector(p) for p in pts]
        R = r if isinstance(r, (list, tuple)) else [r] * len(P)
        rows, side, N = [], None, len(P)
        for i, p in enumerate(P):
            t = ((P[(i + 1) % N] - P[i - 1]) if loop or 0 < i < N - 1 else P[1] - P[0] if i == 0 else P[-1] - P[-2]).normalized()
            if side is None: side = (Vector((0, 1, 0)) if abs(t.y) < 0.9 else Vector((1, 0, 0)))
            side = (side - t * side.dot(t)).normalized()
            other = t.cross(side)
            rows.append([bm.verts.new(p + (side * math.cos(a) * tall + other * math.sin(a)) * R[i]) for a in (j / n * 2 * PI for j in range(n))])
        for i in range(N if loop else N - 1):
            a, b = rows[i], rows[(i + 1) % N]
            for j in range(n): bm.faces.new([a[j], a[(j + 1) % n], b[(j + 1) % n], b[j]])
        if ends and not loop: bm.faces.new(rows[0][::-1]); bm.faces.new(rows[-1])
        return self.add(bm, col, at, turn, **k)

    def slab(self, at, shape, h, col, r=0.03, turn=(0, 0, 0), seg=2, **k):
        """A flat shape of (x, y) points with a thickness, standing up and facing +z. The points go counterclockwise."""
        bm = bmesh.new()
        a = [bm.verts.new((x, y, -h / 2)) for x, y in shape]
        b = [bm.verts.new((x, y, h / 2)) for x, y in shape]
        bm.faces.new(a[::-1]); bm.faces.new(b)
        for i in range(len(a)): bm.faces.new([a[i], a[(i + 1) % len(a)], b[(i + 1) % len(a)], b[i]])
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
        if r: round_off(bm, min(r, h / 2.05), seg)
        return self.add(bm, col, at, turn, **k)

    def melt(self, balls, col, grain=0.05, faces=700, smooth=6, colors=None, sticks=(), **k):
        """One soft body out of balls (x, y, z, r) or (x, y, z, rx, ry, rz) and sticks (from, to, r, r). `colors(p, n)` paints it."""
        bm = bmesh.new()
        def push(make):
            t = bmesh.new(); make(t); me = bpy.data.meshes.new("t"); t.to_mesh(me); t.free(); bm.from_mesh(me); bpy.data.meshes.remove(me)
        for b in balls:
            r = b[3:] if len(b) == 6 else (b[3],) * 3
            push(lambda t: bmesh.ops.create_icosphere(t, subdivisions=3, radius=1, matrix=place(b[:3], (0, 0, 0), r)))
        for p, q, r0, r1 in sticks:
            p, q = Vector(p), Vector(q); d = q - p
            mat = Matrix.Translation((p + q) / 2) @ Vector((0, 0, 1)).rotation_difference(d.normalized()).to_matrix().to_4x4()
            push(lambda t: bmesh.ops.create_cone(t, cap_ends=True, segments=16, radius1=r0, radius2=r1, depth=d.length, matrix=mat))
        me = bpy.data.meshes.new("melt"); bm.to_mesh(me); bm.free()
        o = bpy.data.objects.new("melt", me); bpy.context.scene.collection.objects.link(o)
        a = o.modifiers.new("a", "REMESH"); a.mode = "VOXEL"; a.voxel_size = grain
        s = o.modifiers.new("s", "SMOOTH"); s.iterations = smooth; s.factor = 0.5
        bpy.context.view_layer.update()
        n = len(o.evaluated_get(bpy.context.evaluated_depsgraph_get()).data.polygons) * 2
        d = o.modifiers.new("d", "DECIMATE"); d.ratio = min(1, faces / n)
        e = o.evaluated_get(bpy.context.evaluated_depsgraph_get())
        out = bmesh.new(); out.from_mesh(e.to_mesh()); e.to_mesh_clear()
        bpy.data.objects.remove(o); bpy.data.meshes.remove(me)
        out.normal_update()
        c = [colors(f.calc_center_median(), f.normal) for f in out.faces] if colors else None
        return self.add(out, col, colors=c, **k)


def soft(pts, r, seg=2):
    """Rounds the corners of a line, for `lathe`."""
    if r <= 0: return pts
    out = [pts[0]]
    for i in range(1, len(pts) - 1):
        p, a, b = Vector(pts[i]), Vector(pts[i - 1]), Vector(pts[i + 1])
        da, db = a - p, b - p
        k = min(r, da.length / 2.02, db.length / 2.02)
        if k < 1e-4: out.append(tuple(p)); continue
        s, e = p + da.normalized() * k, p + db.normalized() * k
        for j in range(seg + 1):
            t = j / seg
            q = s.lerp(p, t).lerp(p.lerp(e, t), t)
            out.append((max(0, q.x), q.y))
    return out + [pts[-1]]


def round_off(bm, r, seg):
    if r > 0.002: bmesh.ops.bevel(bm, geom=[e for e in bm.edges if e.calc_face_angle(0) > 0.35], offset=r, segments=seg, profile=0.6, affect="EDGES", clamp_overlap=True)


def star(n, a, b, turn=PI / 2):
    """The points of a star, for `slab`."""
    return [(math.cos(turn + i * PI / n) * (b if i % 2 else a), math.sin(turn + i * PI / n) * (b if i % 2 else a)) for i in range(n * 2)]


def disc(n, r, ry=None):
    return [(math.cos(i / n * 2 * PI) * r, math.sin(i / n * 2 * PI) * (ry or r)) for i in range(n)]


# ---------------------------------------------------------------- baking and writing

def inside(tree, p):
    n, q, d = 0, p.copy(), Vector((0.0123, 1, 0.0171)).normalized()
    while n < 40:
        hit = tree.ray_cast(q, d)
        if hit[0] is None: break
        n += 1; q = hit[0] + d * 1e-5
    return n % 2 == 1


def finish(m):
    """All parts as one mesh with shadows: a list of corners per material, and three of them per triangle."""
    trees = [None if p["open"] or p["glow"] else BVHTree.FromPolygons(p["v"], p["f"]) for p in m.parts]
    boxes = [(Vector([min(v[i] for v in p["v"]) for i in range(3)]), Vector([max(v[i] for v in p["v"]) for i in range(3)])) for p in m.parts]
    lo = Vector([min(b[0][i] for b in boxes) for i in range(3)]); hi = Vector([max(b[1][i] for b in boxes) for i in range(3)])
    size = (hi - lo).length
    verts, faces, colors, glows, flats = [], [], [], [], []
    for i, p in enumerate(m.parts):
        near = [j for j in range(len(m.parts)) if j != i and trees[j] and all(boxes[i][0][k] <= boxes[j][1][k] and boxes[i][1][k] >= boxes[j][0][k] for k in range(3))]
        buried = {j: [inside(trees[j], v) for v in p["v"]] for j in near}
        base, start = len(verts), len(faces)
        verts += p["v"]
        for f, c in zip(p["f"], p["c"]):
            if any(all(buried[j][v] for v in f) for j in near): continue
            faces.append([base + v for v in f]); colors.append(c); glows.append(p["glow"]); flats.append(p["flat"])
    me = bpy.data.meshes.new(m.name)
    me.from_pydata(verts, [], faces)
    me.shade_smooth()
    for i, p in enumerate(me.polygons): p.use_smooth = not flats[i]
    me.set_sharp_from_angle(angle=math.radians(m.angle))
    o = bpy.data.objects.new(m.name, me); bpy.context.scene.collection.objects.link(o)
    w = o.modifiers.new("w", "WEIGHTED_NORMAL"); w.keep_sharp = True; w.mode = "FACE_AREA"
    e = o.evaluated_get(bpy.context.evaluated_depsgraph_get()); em = e.to_mesh()
    corner = [n.vector.copy() for n in em.corner_normals]
    # How much of the sky every point sees.
    tree = BVHTree.FromPolygons(verts, faces)
    rnd = random.Random(5)
    dirs = []
    for i in range(m.rays):
        z = 1 - (i + 0.5) / m.rays * 0.98; a = i * 2.39996; r = math.sqrt(1 - z * z)
        dirs.append((Vector((r * math.cos(a), r * math.sin(a), z)), z))
    total, far, light = sum(z for _, z in dirs), size * m.reach, {}
    sums = {}
    for p in me.polygons:
        for l in p.loop_indices: v = me.loops[l].vertex_index; sums[v] = sums.get(v, Vector()) + p.normal * max(p.area, 1e-7)
    def sky(v, n):
        turn = Vector((0, 0, 1)).rotation_difference(n).to_matrix(); start, lost = verts[v] + n * size * 0.004, 0
        for d, z in dirs:
            q = turn @ d; hit = tree.ray_cast(start, q, far)
            if hit[0] is not None: lost += z * (1 - (hit[3] / far) ** 1.3)
            elif m.ground and q.y < -0.02 and (start.y - lo.y) / -q.y < far: lost += z * 0.75 * (1 - (start.y - lo.y) / -q.y / far)
        return 1 - lost / total
    for v, n in sums.items():
        if n.length > 0: light[v] = sky(v, n.normalized())
    tall = max(1e-6, hi.y - lo.y)
    def lit(v, c):
        k = m.dark + (1 - m.dark) * min(1, light.get(v, 1) * 1.12) ** 1.15
        k *= 1 - m.fade + m.fade * 1.5 * (verts[v].y - lo.y) / tall
        # Shadows are a bit purple, like in the pictures on the characters.
        s = max(0, 1 - k)
        return (c[0] * k * (1 - s * 0.08), c[1] * k * (1 - s * 0.16), min(1, c[2] * k * (1 + s * 0.12)), c[3])
    me.calc_loop_triangles()
    out = {False: ([], []), True: ([], [])}
    seen = {False: {}, True: {}}
    for t in me.loop_triangles:
        g = glows[t.polygon_index]; pts, idx = out[g]
        for v, l in zip(t.vertices, t.loops):
            c = colors[t.polygon_index]
            c = c if g else lit(v, c)
            n = corner[l]
            key = (v, tuple(round(x * 60) for x in n), tuple(round(min(1, x) * 4095) for x in c[:3]), c[3])
            if key not in seen[g]: seen[g][key] = len(pts); pts.append((verts[v], n, c))
            idx.append(seen[g][key])
    e.to_mesh_clear(); bpy.data.objects.remove(o); bpy.data.meshes.remove(me)
    return out


def write(models, path, color_bytes):
    """One file for all of them. Every model is a node with its name, `<name>_glow` has the parts that give light."""
    data, views, accessors, meshes, nodes = bytearray(), [], [], [], []
    def push(raw, target, **acc):
        while len(data) % 4: data.append(0)
        views.append({"buffer": 0, "byteOffset": len(data), "byteLength": len(raw), "target": target, **({"byteStride": acc.pop("stride")} if "stride" in acc else {})})
        data.extend(raw); accessors.append({"bufferView": len(views) - 1, **acc})
        return len(accessors) - 1
    color, limit, component = {1: ("<4B", 255, 5121), 2: ("<4H", 65535, 5123)}[color_bytes]
    count = 0
    for m in models:
        for glow, (pts, idx) in finish(m).items():
            if not idx: continue
            far = max(max(abs(x) for x in p) for p, _, _ in pts)
            pos = [[round(x / far * 32767) for x in p] for p, _, _ in pts]
            P = push(b"".join(struct.pack("<4h", *p, 0) for p in pos), 34962, componentType=5122, normalized=True, count=len(pts), type="VEC3", stride=8,
                     min=[max(-1, min(p[i] for p in pos) / 32767) for i in range(3)], max=[max(p[i] for p in pos) / 32767 for i in range(3)])
            N = push(b"".join(struct.pack("<4b", *[max(-127, min(127, round(x * 127))) for x in n], 0) for _, n, _ in pts), 34962, componentType=5120, normalized=True, count=len(pts), type="VEC3", stride=4)
            # The fourth number says which colour of the game it takes: none, A, B or C.
            K = push(b"".join(struct.pack(color, *[max(0, min(limit, round(x * limit))) for x in c[:3]], round(c[3] * (limit // 3))) for _, _, c in pts), 34962, componentType=component, normalized=True, count=len(pts), type="VEC4", stride=4 * color_bytes)
            I = push(struct.pack(f"<{len(idx)}H", *idx), 34963, componentType=5123, count=len(idx), type="SCALAR")
            meshes.append({"primitives": [{"attributes": {"POSITION": P, "NORMAL": N, "COLOR_0": K}, "indices": I, "material": 0}]})
            nodes.append({"name": m.name + ("_glow" if glow else ""), "mesh": len(meshes) - 1, "scale": [far] * 3})
            print(f"  {nodes[-1]['name']:<20} {len(idx) // 3:>5} triangles {len(pts):>5} points{'   MANY' if len(idx) > 9900 else ''}")
            count += 1
    while len(data) % 4: data.append(0)
    doc = {"asset": {"version": "2.0", "generator": "art/models"}, "extensionsUsed": ["KHR_mesh_quantization"], "extensionsRequired": ["KHR_mesh_quantization"], "scene": 0, "scenes": [{"nodes": list(range(len(nodes)))}],
           "nodes": nodes, "meshes": meshes, "materials": [{"name": "toy", "pbrMetallicRoughness": {"metallicFactor": 0, "roughnessFactor": 0.6}}], "accessors": accessors, "bufferViews": views, "buffers": [{"byteLength": len(data)}]}
    text = json.dumps(doc, separators=(",", ":")).encode()
    text += b" " * (-len(text) % 4)
    with open(path, "wb") as f:
        f.write(struct.pack("<4sII", b"glTF", 2, 28 + len(text) + len(data)) + struct.pack("<I4s", len(text), b"JSON") + text + struct.pack("<I4s", len(data), b"BIN\0") + data)
    print(f"{path}: {count} shapes, {(28 + len(text) + len(data)) // 1024} KB")


def main(make, *, color_bytes=2):
    """`make` is a list of functions that each return a model. `-- file.glb name name` makes only those."""
    args = sys.argv[sys.argv.index("--") + 1:]
    only = args[1:]
    bpy.ops.wm.read_factory_settings(use_empty=True)
    write([m for m in (f() for f in make) if not only or m.name in only], args[0], color_bytes)


# ---------------------------------------------------------------- planets

def rise(bm, field, height, top, cliff, layer, palette):
    """Lifts (or digs) everything where `field(direction)` is above zero, with a clean edge."""
    val = {v: field(v.co.normalized()) for v in bm.verts}
    # First pull the closest points onto the edge, and then cut what still crosses it.
    for v in list(val):
        best = None
        for e in v.link_edges:
            w = e.other_vert(v)
            if val[v] * val[w] < 0:
                t = val[v] / (val[v] - val[w])
                if t < 0.38 and (best is None or t < best[0]): best = (t, w)
        if best: v.co = v.co.lerp(best[1].co, best[0]); val[v] = 0
    for e in bm.edges[:]:
        a, b = e.verts
        if val[a] * val[b] < 0:
            t = val[a] / (val[a] - val[b]); _, n = bmesh.utils.edge_split(e, a, t); val[n] = 0
    for f in bm.faces[:]:
        s = [val[v] for v in f.verts]
        if min(s) < 0 < max(s):
            z = [v for v in f.verts if val[v] == 0]
            if len(z) == 2: bmesh.utils.face_split(f, z[0], z[1])
    bmesh.ops.triangulate(bm, faces=[f for f in bm.faces if len(f.verts) > 3])
    land = [f for f in bm.faces if min(val[v] for v in f.verts) >= 0 and max(val[v] for v in f.verts) > 0]
    if not land: return
    old = set(bm.faces) - set(land)
    r = bmesh.ops.extrude_face_region(bm, geom=land)
    up = [g for g in r["geom"] if isinstance(g, bmesh.types.BMVert)]
    tops = {g for g in r["geom"] if isinstance(g, bmesh.types.BMFace)}
    for v in up: v.co *= 1 + height / v.co.length
    bmesh.ops.delete(bm, geom=[f for f in land if f.is_valid and f not in tops], context="FACES_ONLY")
    palette += [paint(cliff), paint(top)]
    for f in bm.faces:
        if f in tops: f[layer] = len(palette) - 1
        elif f not in old: f[layer] = len(palette) - 2


def world(m, r, sea, steps, detail=4, bumpy=0.0):
    """A planet. `steps` are (field, height, colour on top, colour of the side), with heights as a part of the radius."""
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=detail, radius=1)
    if bumpy:
        for v in bm.verts: v.co *= 1 + bumpy * noise.noise(v.co * 2.3)
    layer, palette = bm.faces.layers.int.new("c"), [paint(sea)]
    for field, height, top, cliff in steps: rise(bm, field, height, top, cliff, layer, palette)
    bmesh.ops.triangulate(bm, faces=[f for f in bm.faces if len(f.verts) > 3])
    bm.faces.ensure_lookup_table()
    m.add(bm, None, size=r, colors=[palette[f[layer]] for f in bm.faces])


def hills(seed, wide=1.6, over=0.0):
    """A field for `world`: smooth land masses."""
    o = Vector((seed * 5.31, seed * 1.7, seed * 3.1))
    return lambda d: noise.noise(d * wide + o) + 0.4 * noise.noise(d * wide * 2.3 + o) - over


def craters(list_):
    """A field for `world`: round spots of (latitude, longitude, radius), all in radians."""
    c = [(sphere_spot(a, b), r) for a, b, r in list_]
    return lambda d: max(r - d.angle(p) * (1 + 0.1 * noise.noise(d * 6 + p * 9)) for p, r in c)

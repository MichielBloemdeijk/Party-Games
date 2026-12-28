import * as THREE from "three";
import { software, solid } from "../../../core/client/device.ts";
import { YARD, lineGap, type Country, type Road, type Sample } from "../country.ts";
import type { LevelDef } from "../spec.ts";

const small = software || matchMedia("(pointer: coarse)").matches;
/** Next to each other on one picture, in metres. It repeats every LONG metres along the road. */
const PARTS = { main: 17, road: 11, dirt: 8, plain: 8, side: 2.4, earth: 2.4 }, LONG = 16, ALL = Object.values(PARTS).reduce((a, b) => a + b);
type Part = keyof typeof PARTS;
const from = (p: Part) => { let x = 0; for (const [k, w] of Object.entries(PARTS)) { if (k === p) return x; x += w; } return 0; };
const noise = (n: number) => { const v = Math.sin(n * 91.7) * 43758.5453; return v - Math.floor(v); };

/** Tar with lines, tracks of tyres and patches, and earth with ruts. The second one has only what lights up in your lamps. */
function pictures(level: LevelDef): [THREE.CanvasTexture, THREE.CanvasTexture] {
  const a = document.createElement("canvas"), b = document.createElement("canvas"), W = small ? 1024 : 2048, H = small ? 256 : 512;
  a.width = b.width = W; a.height = b.height = H;
  const g = a.getContext("2d")!, l = b.getContext("2d")!, k = W / ALL, v = H / LONG;
  for (const p of [g, l]) p.setTransform(k, 0, 0, v, 0, 0);
  l.fillStyle = "#000"; l.fillRect(0, 0, ALL, LONG);
  const base = new THREE.Color(level.roadColor), dirt = new THREE.Color(level.dirtColor), tone = (c: THREE.Color, d: number) => c.clone().offsetHSL(0, 0, d).getStyle();
  const tar = (p: Part) => {
    const x = from(p), w = PARTS[p]; g.save(); g.beginPath(); g.rect(x, 0, w, LONG); g.clip(); g.fillStyle = base.getStyle(); g.fillRect(x, 0, w, LONG);
    for (let i = 0; i < w * 90; i++) { g.fillStyle = noise(i) > 0.5 ? "rgba(255,240,230,.09)" : "rgba(20,10,30,.12)"; g.fillRect(x + noise(i * 3 + 1) * w, noise(i * 7 + 2) * LONG, 0.07, 0.1); }
    if (p === "plain") { g.restore(); return; }
    // Where everybody drives it is smooth and a bit darker.
    const lanes = p === "main" ? [-6.3, -2.4, 2.4, 6.3] : [-2.7, 2.7];
    for (const c of lanes) for (const o of [-1, 1]) for (const [t, q] of [[0.5, 0.05], [0.32, 0.06], [0.16, 0.06]]) { g.fillStyle = `rgba(25,12,32,${q})`; g.fillRect(x + w / 2 + c + o - t, 0, t * 2, LONG); }
    for (let i = 0; i < 3; i++) { g.fillStyle = tone(base, noise(i + 4) > 0.5 ? -0.014 : 0.014); g.fillRect(x + 1 + noise(i + w) * (w - 4), 1 + i * 5, 1.6 + noise(i) * 1.6, 1.4 + noise(i + 8) * 2); }
    const paint = (at: number, wide: number, color: string, y = 0, long = LONG) => { for (const c of [g, l]) { c.fillStyle = color; c.fillRect(x + at - wide / 2, y, wide, long); } };
    paint(0.55, 0.24, "#f6eedb"); paint(w - 0.55, 0.24, "#f6eedb");
    if (p === "main") { paint(w / 2 - 0.3, 0.2, "#ffc94a"); paint(w / 2 + 0.3, 0.2, "#ffc94a"); for (const o of [-1, 1]) for (const y of [0, 8]) paint(w / 2 + o * 4.35, 0.2, "#f6eedb", y, 3.6); }
    else for (const y of [0, 8]) paint(w / 2, 0.22, "#ffd98a", y, 4);
    // Old paint has holes.
    for (let i = 0; i < 260; i++) { g.fillStyle = base.getStyle(); g.fillRect(x + noise(i * 5) * w, noise(i * 11) * LONG, 0.1, 0.08); }
    g.restore();
  };
  tar("main"); tar("road"); tar("plain");
  { const x = from("dirt"), w = PARTS.dirt; g.save(); g.beginPath(); g.rect(x, 0, w, LONG); g.clip(); g.fillStyle = dirt.getStyle(); g.fillRect(x, 0, w, LONG);
    for (const [c, t] of [[1.9, 0.8], [6.1, 0.8]]) for (const q of [1, 0.6, 0.35]) { g.fillStyle = "rgba(70,38,24,.14)"; g.fillRect(x + c - t * q, 0, t * 2 * q, LONG); }
    g.fillStyle = "rgba(120,140,70,.3)"; for (let i = 0; i < 60; i++) g.fillRect(x + 3.6 + noise(i) * 0.8, noise(i * 3) * LONG, 0.16, 0.5);
    for (let i = 0; i < 700; i++) { g.fillStyle = noise(i) > 0.45 ? "rgba(255,228,180,.16)" : "rgba(60,30,20,.16)"; const r = 0.05 + noise(i + 7) * 0.12; g.fillRect(x + noise(i * 3 + 1) * w, noise(i * 7 + 2) * LONG, r, r); } g.restore(); }
  // The edges fade away into the grass, with stones.
  for (const [p, c] of [["side", new THREE.Color("#a89272")], ["earth", dirt]] as const) {
    const x = from(p), w = PARTS[p]; g.clearRect(x, 0, w, LONG);
    for (let i = 0; i < 24; i++) { const at = i / 24; g.fillStyle = `rgba(${(c.clone().convertLinearToSRGB().toArray() as number[]).map((q) => Math.round(q * 255)).join()},${Math.min(1, (1 - at) * 1.7) * (1 - at)})`; g.fillRect(x + at * w, 0, w / 24 + 0.02, LONG); }
    for (let i = 0; i < 420; i++) { const at = noise(i * 3) ** 1.5, r = 0.05 + noise(i + 5) * 0.13; g.fillStyle = noise(i) > 0.5 ? `rgba(238,220,190,${0.75 * (1 - at)})` : `rgba(96,72,60,${0.7 * (1 - at)})`; g.fillRect(x + 0.05 + at * (w - 0.3), noise(i * 7) * LONG, r, r); }
  }
  return [a, b].map((c) => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapT = THREE.RepeatWrapping; t.anisotropy = small ? 4 : 12; return t; }) as [THREE.CanvasTexture, THREE.CanvasTexture];
}

/** The floor of a yard: bays to back into, places where loads wait, and what years of trucks left behind. */
function yardPicture(): [THREE.CanvasTexture, THREE.CanvasTexture] {
  const a = document.createElement("canvas"), b = document.createElement("canvas"), k = small ? 11 : 22, L = YARD.wide + 2, D = YARD.deep + 2;
  a.width = b.width = L * k; a.height = b.height = D * k;
  const g = a.getContext("2d")!, l = b.getContext("2d")!; l.fillStyle = "#000"; l.fillRect(0, 0, L * k, D * k);
  // x is along the building, and y goes from the building to the road.
  for (const p of [g, l]) p.setTransform(k, 0, 0, k, (L / 2) * k, 1 * k);
  g.fillStyle = "#b9b4b8"; g.fillRect(-L / 2, -1, L, D);
  for (let i = -6; i < 6; i++) for (let j = 0; j < 8; j++) { const q = noise(i * 13 + j * 7) - 0.5; g.fillStyle = q > 0 ? `rgba(255,250,240,${q * 0.16})` : `rgba(40,20,50,${-q * 0.16})`; g.fillRect(i * 6, j * 6 - 1, 5.94, 5.94); }
  g.fillStyle = "rgba(50,35,60,.3)"; for (let i = -6; i <= 6; i++) g.fillRect(i * 6 - 0.05, -1, 0.1, D); for (let j = 0; j < 9; j++) g.fillRect(-L / 2, j * 6 - 1.05, L, 0.1);
  for (let i = 0; i < 40; i++) { g.fillStyle = `rgba(35,22,45,${0.05 + noise(i) * 0.09})`; g.beginPath(); g.ellipse((noise(i * 3) - 0.5) * L, noise(i * 5) * D, 0.4 + noise(i + 9) * 1.6, 0.3 + noise(i + 2) * 0.9, noise(i) * 3, 0, 7); g.fill(); }
  for (let i = 0; i < 16; i++) { g.strokeStyle = "rgba(30,18,36,.1)"; g.lineWidth = 0.42; const x = (noise(i) - 0.5) * 50, y = 12 + noise(i + 4) * 16; g.beginPath(); g.arc(x, y, 9 + noise(i + 6) * 7, noise(i + 1) * 6, noise(i + 1) * 6 + 1.6); g.stroke(); }
  const both = (color: string, x: number, y: number, w: number, h: number) => { for (const p of [g, l]) { p.fillStyle = color; p.fillRect(x, y, w, h); } };
  for (let n = 0; n < 3; n++) {
    const x = -25 + n * 9.5;
    g.fillStyle = "rgba(70,60,90,.35)"; g.fillRect(x - 2.35, 0, 4.7, 14.4);
    both("#ffd23f", x - 2.5, 0, 0.3, 14.4); both("#ffd23f", x + 2.2, 0, 0.3, 14.4); both("#ffffff", x - 2.2, 0.4, 4.4, 0.7);
    for (let i = 0; i < 3; i++) both("#ffffff", x - 0.11, 3.6 + i * 3.5, 0.22, 1.7);
    // The number, for whoever comes out of the bay.
    for (const p of [g, l]) { p.save(); p.translate(x, 17.4); p.scale(-1, 1); p.rotate(Math.PI); p.scale(-1, 1); p.fillStyle = "#ffffff"; p.font = "900 4.2px Party, system-ui, sans-serif"; p.textAlign = "center"; p.textBaseline = "middle"; p.fillText(String(n + 1), 0, 0); p.restore(); }
    if (n < 2) for (let i = 0; i < 7; i++) { g.strokeStyle = "rgba(255,210,63,.65)"; g.lineWidth = 0.3; g.beginPath(); g.moveTo(x + 2.9, 1 + i * 1.9); g.lineTo(x + 6.6, 2.7 + i * 1.9); g.stroke(); }
  }
  for (let n = 0; n < 3; n++) { const x = 10.5 + n * 8.5; g.fillStyle = "rgba(255,250,235,.12)"; g.fillRect(x - 2.4, 6.4, 4.8, 13.2); for (const s of [-2.5, 2.2]) both("#f4efe2", x + s, 6.4, 0.24, 13.2); both("#f4efe2", x - 2.5, 6.2, 5, 0.24); }
  return [a, b].map((c) => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = small ? 2 : 8; return t; }) as [THREE.CanvasTexture, THREE.CanvasTexture];
}
const FLOORS: Record<string, string> = { harbour: "#c7ccd8", town: "#e6cdb4", hut: "#d8c4b0", market: "#eec9a0", quarry: "#e2b07a", zoo: "#e9cf98", mill: "#d8c3c0" };

/** Roads, crossings and yards: two draw calls. */
export class Roads {
  readonly obj = new THREE.Group();
  private tar: THREE.Material; private floor: THREE.Material; private gone: { dispose(): void }[] = [];
  private at: number[] = []; private uv: number[] = [];
  constructor(C: Country, level: LevelDef) {
    const [map, lit] = pictures(level), [yard, yardLit] = yardPicture();
    this.tar = solid({ map, emissiveMap: lit, emissive: "#ffffff", emissiveIntensity: 0, transparent: true, roughness: 0.9 });
    this.floor = solid({ map: yard, emissiveMap: yardLit, emissive: "#ffffff", emissiveIntensity: 0, vertexColors: true, roughness: 0.88 });
    for (const r of C.roads) this.ribbon(C, r);
    this.crossings(C);
    const g = new THREE.BufferGeometry(), n = this.at.length / 3, up = new Float32Array(n * 3); for (let i = 0; i < n; i++) up[i * 3 + 1] = 1;
    g.setAttribute("position", new THREE.Float32BufferAttribute(this.at, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(this.uv, 2)); g.setAttribute("normal", new THREE.BufferAttribute(up, 3));
    const road = new THREE.Mesh(g, this.tar); road.receiveShadow = true; road.matrixAutoUpdate = false; road.renderOrder = -1;
    this.obj.add(road, this.yards(C)); this.gone.push(g, map, lit, yard, yardLit, this.tar, this.floor); this.at = []; this.uv = [];
  }
  /** Lines and signs on the road light up in the dark, and rain makes it shine. */
  set(night: number, wet: number): void { for (const m of [this.tar, this.floor] as THREE.MeshStandardMaterial[]) { m.emissiveIntensity = 0.06 + night * 0.24; m.roughness = (m === this.tar ? 0.9 : 0.88) - wet * 0.5; } }

  private quad(p: [number, number, number][], part: Part, u0: number, u1: number, v0: number, v1: number): void {
    const x = from(part), w = PARTS[part], U = (u: number) => (x + 0.06 + u * (w - 0.12)) / ALL;
    const [a, b, c, d] = p, turn = (b[0] - a[0]) * (c[2] - a[2]) - (b[2] - a[2]) * (c[0] - a[0]) + (c[0] - a[0]) * (d[2] - a[2]) - (c[2] - a[2]) * (d[0] - a[0]);
    // Whichever way the corners go around, it looks up.
    for (const i of turn > 0 ? [0, 2, 1, 0, 3, 2] : [0, 1, 2, 0, 2, 3]) { this.at.push(...p[i]); this.uv.push(U(i === 0 || i === 3 ? u0 : u1), (i < 2 ? v0 : v1) / LONG); }
  }
  private ribbon(C: Country, r: Road): void {
    const others = C.roads.filter((o) => o !== r), gap = (q: { x: number; y: number }) => { let least = 99, in_ = false; for (const o of others) { const d = lineGap(o.pts, q.x, q.y) - o.half; if (d < least) least = d; if (o.n < r.n && d < -0.8) in_ = true; } return { least, in_ }; };
    const all: Sample[] = [], H = r.half, up = 0.05 + r.n * 0.006, tar: Part = r.kind, side: Part = r.kind === "dirt" ? "earth" : "side";
    // Small steps close to a crossing, so that lines stop where they should.
    for (let i = 0; i < r.pts.length - 1; i++) { const a = r.pts[i], b = r.pts[i + 1], n = gap(a).least < 9 || C.ground(a.x, a.y).depot >= 0 ? 4 : 1; for (let k = 0; k < n; k++) all.push(k ? C.at(r, a.s + ((b.s - a.s) * k) / n) : a); }
    all.push(r.pts[r.pts.length - 1]);
    const at = (q: Sample, o: number, low = 0): [number, number, number] => [q.x - q.dy * o, q.h + up - low, q.y + q.dx * o];
    for (let i = 0; i < all.length - 1; i++) {
      const p = all[i], q = all[i + 1], mid = { x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 }, { least, in_ } = gap(mid);
      if (!in_) this.quad([at(p, -H), at(p, H), at(q, H), at(q, -H)], least < 1.6 ? "plain" : tar, 0, 1, p.s, q.s);
      if (p.bridge || q.bridge) continue;
      for (const o of [1, -1]) {
        const x = mid.x - p.dy * o * (H + 0.8), y = mid.y + p.dx * o * (H + 0.8), g = C.ground(x, y);
        if (g.off < 0.2 || g.depot >= 0) continue;
        const a = at(p, o * H, 0.004), b = at(p, o * (H + 2.4), 0.3), c = at(q, o * (H + 2.4), 0.3), d = at(q, o * H, 0.004);
        this.quad([a, b, c, d], side, 0, 1, p.s, q.s);
      }
    }
  }
  /** Round ends, and round corners between two roads that meet. */
  private crossings(C: Country): void {
    const fan = (mid: [number, number, number], rim: [number, number, number][]) => { for (let i = 0; i < rim.length - 1; i++) this.quad([mid, rim[i], rim[i + 1], mid], "plain", 0.3, 0.6, 0, 2); };
    C.nodes.forEach((n, id) => {
      const ends = C.roads.filter((r) => [r.stops[0], r.stops[r.stops.length - 1]].some((s) => s.node === id));
      if (ends.length > 1 || ends.some((r) => C.roads.every((o) => o === r || !o.stops.some((s) => s.node === id)))) { const R = Math.max(...ends.map((r) => r.half)); fan([n.x, n.h + 0.045, n.y], Array.from({ length: 25 }, (_, i) => [n.x + Math.cos((i / 24) * 6.2832) * R, n.h + 0.045, n.y + Math.sin((i / 24) * 6.2832) * R])); }
      const arms = n.out.map((e) => { const r = C.roads[e.road], way = Math.sign(e.s1 - e.s0) || 1, q = C.at(r, e.s0 + way * 8); return { r, way, s: e.s0, a: Math.atan2(q.y - n.y, q.x - n.x) }; }).sort((a, b) => a.a - b.a);
      const edge = (k: (typeof arms)[number], d: number, side: number) => { const q = C.at(k.r, k.s + k.way * d), o = k.r.half * side * k.way; return { x: q.x - q.dy * o, y: q.y + q.dx * o, h: q.h }; };
      arms.forEach((k, i) => {
        const j = arms[(i + 1) % arms.length], open = (((j.a - k.a) % 6.2832) + 6.2832) % 6.2832;
        if (j === k || open < 0.35 || open > 2.8) return;
        for (let d = 2; d < 34; d += 0.5) {
          const p = edge(k, d, 1), q = edge(j, d, -1), away = Math.min(lineGap(j.r.pts, p.x, p.y) - j.r.half, lineGap(k.r.pts, q.x, q.y) - k.r.half);
          if (away < 0) continue;
          const more = Math.min(9, 4 + k.r.half * 0.6), a = edge(k, d + more, 1), b = edge(j, d + more, -1), c = { x: (p.x + q.x) / 2, y: (p.y + q.y) / 2, h: (p.h + q.h) / 2 };
          const rim: [number, number, number][] = []; for (let t = 0; t <= 8; t++) { const f = t / 8, e = 1 - f; rim.push([a.x * e * e + 2 * c.x * e * f + b.x * f * f, a.h * e * e + 2 * c.h * e * f + b.h * f * f + 0.04, a.y * e * e + 2 * c.y * e * f + b.y * f * f]); }
          fan([c.x, c.h + 0.04, c.y], rim); return;
        }
      });
    });
  }
  private yards(C: Country): THREE.Mesh {
    const at: number[] = [], uv: number[] = [], rgb: number[] = [], up: number[] = [], c = new THREE.Color(), D = YARD.deep / 2 + 1, L = YARD.wide / 2 + 1;
    for (const d of C.depots) { c.set(FLOORS[d.look] ?? "#cfcad0"); for (const [u, v] of [[-D, -L], [D, -L], [D, L], [-D, -L], [D, L], [-D, L]]) { const p = C.out(d, u, v); at.push(p.x, d.h + 0.075, p.y); up.push(0, 1, 0); rgb.push(c.r, c.g, c.b); uv.push((v + L) / (L * 2), 1 - (u + D) / (D * 2)); } }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(at, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(up, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(rgb, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
    // Seen from above, whichever way the corners went around.
    for (let i = 0; i < at.length; i += 9) { const s = (at[i + 3] - at[i]) * (at[i + 8] - at[i + 2]) - (at[i + 5] - at[i + 2]) * (at[i + 6] - at[i]); if (s > 0) for (const [list, n] of [[at, 3], [uv, 2]] as const) { const b = (i / 9) * 3 * n; for (let k = 0; k < n; k++) { const t = list[b + n + k]; list[b + n + k] = list[b + n * 2 + k]; list[b + n * 2 + k] = t; } } }
    g.setAttribute("position", new THREE.Float32BufferAttribute(at, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
    const m = new THREE.Mesh(g, this.floor); m.receiveShadow = true; m.matrixAutoUpdate = false; this.gone.push(g);
    return m;
  }
  dispose(): void { for (const g of this.gone) g.dispose(); }
}

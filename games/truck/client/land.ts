import * as THREE from "three";
import { software, solid } from "../../../core/client/device.ts";
import { dice } from "../../../core/client/nature.ts";
import { noiseUniform } from "../../../core/client/shade.ts";
import { surface } from "../../../core/client/surface.ts";
import { YARD, type Country } from "../country.ts";
import type { LevelDef } from "../spec.ts";

/** How far the land goes on past the edge of the world. */
export const PAST = 150;
const TILE = 6, small = software || matchMedia("(pointer: coarse)").matches;

export type Crop = "wheat" | "lavender" | "rape" | "corn" | "plough" | "meadow" | "tulips" | "pumpkins";
/** A field next to a road. `a` is the way the road goes, `l` its size along that and `d` its size away from it. */
export interface Field { x: number; y: number; a: number; l: number; d: number; crop: Crop; /** 1 when the road is on its left, -1 on its right. */ side: number }
const CROPS: Record<Crop, [ground: string, row: string, every: number]> = {
  wheat: ["#d9ae4a", "#b98a30", 1.6], lavender: ["#6f7a4a", "#8a5cc0", 2.6], rape: ["#e8cf3c", "#c4b02e", 2.2], corn: ["#6d7a35", "#4e7a2e", 2.2],
  plough: ["#8a5f43", "#6d4632", 1.8], meadow: ["#86b04e", "#74a044", 7], tulips: ["#5f8a3e", "#e2504a", 3.2], pumpkins: ["#6f8a3c", "#4f7030", 4],
};
const TULIPS = ["#e2504a", "#f4c63d", "#f08ab4", "#ffffff", "#b45ad0"];

/** Fields along the roads, wherever there is flat land and nobody lives. The same for everybody. */
export function fieldsOf(C: Country): Field[] {
  const all: Field[] = [], rnd = dice(41), order: Crop[] = ["wheat", "lavender", "meadow", "rape", "corn", "tulips", "wheat", "meadow", "pumpkins", "plough"];
  for (const r of C.roads) for (const side of [1, -1]) for (let s = 14; s < r.len - 14; ) {
    const l = 34 + rnd() * 22, d = 24 + rnd() * 24, q = C.at(r, Math.min(r.len, s + l / 2)), far = r.half + 6.5 + d / 2, x = q.x - q.dy * side * far, y = q.y + q.dx * side * far, a = Math.atan2(q.dy, q.dx), c = Math.cos(a), z = Math.sin(a);
    let ok = true, low = 99, high = -99;
    for (let i = -2; i <= 2 && ok; i++) for (let j = -2; j <= 2 && ok; j++) {
      const px = x + (c * i * l) / 4 - (z * j * d) / 4, py = y + (z * i * l) / 4 + (c * j * d) / 4, h = C.land(px, py);
      low = Math.min(low, h); high = Math.max(high, h);
      ok = px > 20 && py > 20 && px < C.w - 20 && py < C.d - 20 && h > 1.5 && C.ground(px, py).off > 3.5 && C.depots.every((o) => Math.hypot(o.x - px, o.y - py) > 50) && C.boxes.every((b) => b.kind === "shed" || Math.hypot(b.x - px, b.y - py) > b.r + 5) && !all.some((f) => inside(f, px, py, 3));
    }
    if (ok && high - low < 7 && high < 19) { all.push({ x, y, a, l, d, side, crop: order[Math.floor(rnd() * order.length)] }); s += l + 5 + rnd() * 12; } else s += 11;
  }
  return all;
}
export function inside(f: Field, x: number, y: number, more = 0): boolean { const c = Math.cos(f.a), s = Math.sin(f.a), dx = x - f.x, dy = y - f.y; return Math.abs(dx * c + dy * s) < f.l / 2 + more && Math.abs(dy * c - dx * s) < f.d / 2 + more; }

/** Height of what you see. Past the edge the hills go on, and so does the sea. */
export function landAt(C: Country, x: number, y: number): number {
  const cx = Math.max(0, Math.min(C.w, x)), cy = Math.max(0, Math.min(C.d, y)), past = Math.hypot(x - cx, y - cy), h = C.land(cx, cy);
  if (!past) return h;
  if (h < 0) return h;
  return h + past * (0.16 + 0.1 * Math.sin(cx * 0.021 + cy * 0.017)) + Math.sin(x * 0.05 + y * 0.021) * Math.sin(y * 0.043) * Math.min(6, past * 0.1);
}

/** Everything on the ground that is only colour: grass, sand, rock and snow, fields with their rows, earth along the roads and pavements. */
function picture(C: Country, level: LevelDef, fields: Field[]): THREE.CanvasTexture {
  const W = C.w + PAST * 2, D = C.d + PAST * 2, px = (small ? 1024 : 2048) / W, cv = document.createElement("canvas"), g = cv.getContext("2d")!;
  cv.width = Math.round(W * px); cv.height = Math.round(D * px);
  // The big colours come from a coarse grid, that gets smooth when it is drawn large.
  const N = 5, nx = Math.ceil(W / N), ny = Math.ceil(D / N), low = document.createElement("canvas"), img = new ImageData(nx, ny), c = new THREE.Color();
  const grass = new THREE.Color(level.grassColor), dry = new THREE.Color("#c2b45c"), deep = new THREE.Color("#5c9650"), rock = new THREE.Color("#a8968c"), sand = new THREE.Color("#ead2a0"), snow = new THREE.Color("#dfe5f3"), clay = new THREE.Color("#cf8a55"), quarry = C.depots.find((d) => d.look === "quarry");
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const x = (i + 0.5) * N - PAST, y = (j + 0.5) * N - PAST, h = landAt(C, x, y), sx = landAt(C, x + 3, y) - landAt(C, x - 3, y), sy = landAt(C, x, y + 3) - landAt(C, x, y - 3), steep = Math.hypot(sx, sy) / 6;
    const n = Math.sin(x * 0.031 + Math.sin(y * 0.023) * 2) * Math.cos(y * 0.037 + 1) * 0.5 + 0.5, m = Math.sin(x * 0.11 + y * 0.05) * Math.sin(y * 0.13 - x * 0.03);
    c.copy(grass).lerp(dry, Math.max(0, n - 0.45) * 1.1).lerp(deep, Math.max(0, 0.5 - n) * 1.1);
    if (quarry) { const k = 1 - Math.min(1, Math.max(0, Math.hypot(x - quarry.x - 38, y - quarry.y - 85) - 38) / 34); if (k > 0) { c.lerp(clay, k * 0.95); const band = Math.sin(h * 2.4); if (band > 0.2) c.offsetHSL(0, 0, 0.05 * k); else c.offsetHSL(-0.01, 0, -0.05 * k); } }
    c.lerp(rock, Math.min(1, Math.max(0, steep - 0.42 + m * 0.06) * 3.4)).lerp(snow, Math.min(1, Math.max(0, (h - 22 + m * 2.5 - steep * 4) / 5)));
    if (h < 2.3) c.lerp(sand, Math.min(1, (2.3 - h + m * 0.3) / 0.8));
    if (h < 0.35) c.multiplyScalar(0.7);
    const o = (j * nx + i) * 4; c.convertLinearToSRGB(); img.data[o] = c.r * 255; img.data[o + 1] = c.g * 255; img.data[o + 2] = c.b * 255; img.data[o + 3] = 255;
  }
  low.width = nx; low.height = ny; low.getContext("2d")!.putImageData(img, 0, 0);
  g.imageSmoothingQuality = "high"; g.drawImage(low, 0, 0, nx * N * px, ny * N * px);
  g.setTransform(px, 0, 0, px, PAST * px, PAST * px); g.lineJoin = "round"; g.lineCap = "round";
  // Spots, so that grass is never one flat colour.
  const rnd = dice(9);
  for (let i = 0; i < (small ? 900 : 2600); i++) { const x = rnd() * W - PAST, y = rnd() * D - PAST; g.fillStyle = rnd() < 0.5 ? "rgba(255,240,170,.07)" : "rgba(30,70,50,.08)"; g.beginPath(); g.ellipse(x, y, 2 + rnd() * 7, 1 + rnd() * 4, rnd() * 3, 0, 7); g.fill(); }
  const tulip = (n: number) => TULIPS[((n % 5) + 5) % 5];
  for (const f of fields) {
    const [ground, row, every] = CROPS[f.crop], L = f.l / 2, B = f.d / 2;
    g.save(); g.translate(f.x, f.y); g.rotate(f.a); g.fillStyle = "rgba(94,72,44,.4)"; g.fillRect(-L - 1.2, -B - 1.2, f.l + 2.4, f.d + 2.4); g.fillStyle = ground; g.fillRect(-L, -B, f.l, f.d);
    for (let v = -B + every / 2, n = 0; v < B; v += every, n++) { g.fillStyle = f.crop === "tulips" ? tulip(n) : row; if (f.crop !== "meadow" || n % 2) g.fillRect(-L + 0.5, v - every * (f.crop === "meadow" ? 0.5 : 0.24), f.l - 1, every * (f.crop === "meadow" ? 1 : 0.48)); }
    for (let i = 0; i < 26; i++) { g.fillStyle = rnd() < 0.5 ? "rgba(255,255,220,.1)" : "rgba(60,40,20,.09)"; g.beginPath(); g.ellipse((rnd() - 0.5) * f.l * 0.9, (rnd() - 0.5) * f.d * 0.9, 2 + rnd() * 6, 1 + rnd() * 2, 0, 0, 7); g.fill(); }
    g.restore();
  }
  const line = (pts: readonly { x: number; y: number }[], w: number, color: string) => { g.beginPath(); for (const p of pts) g.lineTo(p.x, p.y); g.lineWidth = w; g.strokeStyle = color; g.stroke(); };
  for (const r of C.roads) { const e = r.kind === "dirt" ? "150,108,70" : "168,146,108"; line(r.pts, r.half * 2 + 8, `rgba(${e},.12)`); line(r.pts, r.half * 2 + 5.4, `rgba(${e},.22)`); line(r.pts, r.half * 2 + 3, `rgba(${e},.5)`); }
  for (const d of C.depots) { g.save(); g.translate(d.x, d.y); g.rotate(d.a); for (const [o, a] of [[7, 0.2], [4, 0.35], [1.5, 0.6]]) { g.fillStyle = `rgba(140,116,84,${a})`; g.beginPath(); g.roundRect(-YARD.deep / 2 - YARD.shed - o, -YARD.wide / 2 - o, YARD.deep + YARD.shed + o * 2, YARD.wide + o * 2, 4); g.fill(); } g.restore(); }
  // Paving stones between a house and its street.
  for (const b of C.boxes) if (b.kind === "house") { const off = C.nearest(b.x, b.y).off; g.save(); g.translate(b.x, b.y); g.rotate(b.a); g.fillStyle = "#c9b7a4"; g.fillRect(-b.hx - 1, -b.hy - 0.8, b.hx + 1 + off + 1.5, b.hy * 2 + 1.6); g.fillStyle = "rgba(90,70,80,.25)"; for (let v = -b.hy; v < b.hy; v += 1.6) g.fillRect(b.hx, v, off - b.hx + 1, 0.22); for (let u = b.hx; u < off; u += 1.6) g.fillRect(u, -b.hy, 0.22, b.hy * 2); g.restore(); }
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = small ? 2 : 8; t.flipY = false;
  return t;
}

/** The land in pieces, with one big picture on it. */
export class Land {
  readonly obj = new THREE.Group();
  private gone: { dispose(): void }[] = [];
  constructor(C: Country, level: LevelDef, fields: Field[]) {
    const map = picture(C, level, fields), W = C.w + PAST * 2, D = C.d + PAST * 2, m = software ? solid({ map, roughness: 1 }) : (surface("grass", { color: "#ffffff", second: "#e6ecd6", size: 3, vertexColors: true, relief: 0.8 }) as THREE.MeshStandardMaterial);
    // Close by you see blades and earth, and further on broad stripes and patches, so that it is never one felt cloth.
    if (!software) { const before = m.onBeforeCompile, key = m.customProgramCacheKey(); m.onBeforeCompile = (s, r) => { before.call(m, s, r); s.uniforms.uNoise = noiseUniform; s.vertexShader = s.vertexShader.replace("void main() {", "varying vec3 vLand;\nvoid main() { vLand = position;"); s.fragmentShader = s.fragmentShader.replace("void main() {", "varying vec3 vLand; uniform sampler2D uNoise;\nvoid main() {").replace("#include <color_fragment>", `#include <color_fragment>
      { float far = length(vViewPosition), near = 1. - smoothstep(22., 60., far); vec4 fine = texture2D(uNoise, vLand.xz * .42), mid = texture2D(uNoise, vLand.zx * .09 + .3), big = texture2D(uNoise, vLand.xz * .017);
        float k = 1. + (fine.r - .5) * .5 * near + (fine.b - .5) * .3 * near + (mid.g - .5) * .3 * (1. - smoothstep(120., 300., far)) + (big.r - .5) * .22; diffuseColor.rgb *= k; diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.16, 1.04, .72), smoothstep(.5, .72, mid.r) * .5); }`); }; m.customProgramCacheKey = () => `${key}|land`; }
    m.map = map; m.needsUpdate = true; this.gone.push(map); if (software) this.gone.push(m);
    const PARTS = [7, 6], w = W / PARTS[0], d = D / PARTS[1];
    for (let i = 0; i < PARTS[0]; i++) for (let j = 0; j < PARTS[1]; j++) {
      const x0 = -PAST + w * i, y0 = -PAST + d * j, edge = i === 0 || j === 0 || i === PARTS[0] - 1 || j === PARTS[1] - 1, tile = edge ? 12 : TILE, nx = Math.round(w / tile), ny = Math.round(d / tile), g = new THREE.PlaneGeometry(w, d, nx, ny).rotateX(-Math.PI / 2).translate(x0 + w / 2, 0, y0 + d / 2), p = g.getAttribute("position"), nor = g.getAttribute("normal"), uv = g.getAttribute("uv"), rgb = new Float32Array(p.count * 3).fill(1);
      let top = -99;
      for (let k = 0; k < p.count; k++) {
        const x = p.getX(k), y = p.getZ(k), h = landAt(C, x, y), q = C.ground(x, y), on = !q.bridge && (q.off < 3 || q.depot >= 0);
        // Below a road and a yard it goes down a bit, so that it never comes through.
        const see = on ? Math.min(h, q.off < 3 ? (q.depot >= 0 ? Math.min(q.h, C.depots[q.depot].h) : C.at(C.roads[q.road], q.s).h) : q.h) - (q.off < 1.5 || q.depot >= 0 ? 0.42 : 0.2) : h;
        p.setY(k, see); top = Math.max(top, see); uv.setXY(k, (x + PAST) / W, (y + PAST) / D);
        const sx = (landAt(C, x + 3, y) - landAt(C, x - 3, y)) / 6, sy = (landAt(C, x, y + 3) - landAt(C, x, y - 3)) / 6, l = Math.hypot(sx, 1, sy);
        nor.setXYZ(k, -sx / l, 1 / l, -sy / l);
      }
      // Nobody ever sees the bottom of the sea far away.
      if (top < -1.5) { g.dispose(); continue; }
      g.setAttribute("color", new THREE.BufferAttribute(rgb, 3)); g.computeBoundingSphere();
      const o = new THREE.Mesh(g, m); o.receiveShadow = true; o.matrixAutoUpdate = false; this.obj.add(o); this.gone.push(g);
    }
  }
  dispose(): void { for (const g of this.gone) g.dispose(); }
}

import * as THREE from "three";
import { software, solid } from "../../../core/client/device.ts";
import { dice } from "../../../core/client/nature.ts";
import { YARD, type Country } from "../country.ts";
import { clears } from "./clear.ts";
import type { LevelDef } from "../spec.ts";
import type { Flock } from "./flock.ts";
import { PAST, inside, landAt, type Crop, type Field } from "./land.ts";
import { Mold } from "./shapes.ts";

/** Dark at the bottom and light on top, as if the sun shines on it. */
function shade(g: THREE.BufferGeometry, low: number, high: number, least = 0.62): THREE.BufferGeometry {
  const p = g.getAttribute("position"), n = g.getAttribute("normal"), c = g.getAttribute("color");
  for (let i = 0; i < p.count; i++) { const k = (least + (1.12 - least) * Math.max(0, Math.min(1, (p.getY(i) - low) / (high - low)))) * (0.9 + 0.14 * n.getY(i)); c.setXYZ(i, c.getX(i) * k, c.getY(i) * k, c.getZ(i) * k); }
  return g;
}
const TRUNK = "#a5683f", W = "#ffffff";
const blob = (m: Mold, x: number, y: number, z: number, r: number, fine: number, tall = 1, color = W) => m.add(new THREE.IcosahedronGeometry(r, fine), color, [x, y, z], [x, y, z], [1, tall, 1]);
const trunk = (m: Mold, h: number, r = 0.26, sides = 5) => m.add(new THREE.CylinderGeometry(r * 0.7, r * 1.25, h, sides, 1, true), TRUNK, [0, h / 2, 0]);
const cone = (m: Mold, y: number, r: number, h: number, sides: number, color: string = W) => m.add(new THREE.ConeGeometry(r, h, sides, 1), color, [0, y, 0], [0, y, 0]);
function round(far: boolean) { const m = new Mold(); if (far) { trunk(m, 2.4, 0.3, 3); blob(m, 0, 3.6, 0, 2.05, 0); } else { trunk(m, 2.6); clump(m, 0, 3.9, 0, 1.62, 0.9, 1); clump(m, 1.1, 3.1, 0.5, 1.15, 0.85, 4, 0); clump(m, -0.95, 3.2, -0.7, 1.2, 0.85, 7, 0); } return shade(m.make(), 1.8, 5.2); }
function pine(far: boolean, white: boolean) {
  const m = new Mold(), sides = far ? 5 : 7;
  if (!far) trunk(m, 1.6, 0.26, 4);
  for (const [y, r, h] of far ? [[2.6, 1.95, 3.4], [5, 1.35, 3.2]] : [[2.3, 2, 2.7], [4, 1.55, 2.5], [5.6, 1.05, 2.3]]) { cone(m, y, r, h, sides); if (white) cone(m, y + h * 0.14, r * 0.8, h * 0.8, sides, "#f4f6ff"); }
  return shade(m.make(), 0.8, 6.4, 0.58);
}
/** A clump of leaves: a ball with dents and bumps, darker below, so that it is no balloon. */
function clump(m: Mold, x: number, y: number, z: number, r: number, tall: number, seed: number, fine = 1): void {
  const g = new THREE.IcosahedronGeometry(r, fine), p = g.getAttribute("position"), v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).divideScalar(r); const k = 1 + 0.17 * Math.sin(v.x * 7.3 + seed) * Math.sin(v.z * 6.7 + seed * 2.1) + 0.13 * Math.sin(v.y * 9.1 + v.x * 5.3 + seed * 3.7); p.setXYZ(i, v.x * r * k, v.y * r * k * tall, v.z * r * k); }
  // Flat pieces catch the light like leaves do.
  const f = g.index ? g.toNonIndexed() : g; f.computeVertexNormals(); const n = f.getAttribute("normal"), q = f.getAttribute("position");
  for (let i = 0; i < q.count; i++) { v.set(q.getX(i), q.getY(i) / tall, q.getZ(i)).normalize().multiplyScalar(1.1).add(new THREE.Vector3(n.getX(i), n.getY(i), n.getZ(i))).normalize(); n.setXYZ(i, v.x, v.y, v.z); }
  m.add(f, W, [x, y, z]);
}
function poplar(far: boolean) {
  const m = new Mold(); trunk(m, 1.7, 0.24, far ? 3 : 5);
  if (far) { blob(m, 0, 4.7, 0, 1.2, 0, 2.7); return shade(m.make(), 0.8, 8.2, 0.55); }
  for (const [y, r, t, x, z] of [[2.6, 1.1, 1.35, 0.1, -0.1], [4.1, 1.22, 1.6, -0.12, 0.1], [5.7, 0.98, 1.7, 0.1, 0.08], [7.2, 0.6, 2, -0.04, -0.06]]) clump(m, x, y, z, r, t, y * 2.3, y > 7 ? 0 : 1);
  return shade(m.make(), 1, 8.4, 0.5);
}
function parasol(far: boolean) { const m = new Mold(); m.add(new THREE.CylinderGeometry(0.16, 0.34, 4.4, far ? 3 : 5, 1, true), TRUNK, [0.25, 2.2, 0], [0, 0, -0.12]); blob(m, 0.5, 4.7, 0, 2.5, far ? 0 : 1, 0.34); if (!far) blob(m, -0.8, 4.1, 0.5, 1.3, 0, 0.4); return shade(m.make(), 3.4, 5.4, 0.66); }
function bush(far: boolean) { const m = new Mold(); if (far) blob(m, 0, 0.55, 0, 0.95, 0, 0.8); else { clump(m, 0, 0.55, 0, 0.92, 0.8, 2); clump(m, 0.8, 0.38, 0.3, 0.6, 0.8, 5, 0); } return shade(m.make(), -0.2, 1.4); }
/** Blades that stand in a circle and lean out. */
function tuft(high: number, wide: number, blades: number, lean = 0.35, top?: string, leaf = "#ffffff"): THREE.BufferGeometry {
  const at: number[] = [], up: number[] = [], rgb: number[] = [], c = new THREE.Color(), t = new THREE.Color(top ?? "#ffffff"), rnd = dice(blades + 3);
  for (let i = 0; i < blades; i++) {
    const a = (i / blades) * 6.283 + rnd() * 0.6, x = Math.cos(a), z = Math.sin(a), h = high * (0.7 + rnd() * 0.5), r = wide * (0.2 + rnd() * 0.5), b = a + 1.57;
    for (const [px, py, pz, k] of [[x * r - Math.cos(b) * 0.09, 0, z * r - Math.sin(b) * 0.09, 0.5], [x * r + Math.cos(b) * 0.09, 0, z * r + Math.sin(b) * 0.09, 0.5], [x * (r + h * lean), h, z * (r + h * lean), 1.1]]) { at.push(px, py, pz); up.push(x * 0.25, 0.95, z * 0.25); c.set(leaf).multiplyScalar(k); rgb.push(c.r, c.g, c.b); }
    if (top) { const y = h * 0.98, q = 0.1, w = Math.cos(b) * q, d = Math.sin(b) * q; for (const [px, py, pz] of [[-w, 0.02, -d], [w, 0.02, d], [0, 0.17, 0], [-w, 0.02, -d], [0, -0.11, 0], [w, 0.02, d]]) { at.push(x * (r + h * lean) + px, y + py, z * (r + h * lean) + pz); up.push(0, 1, 0); rgb.push(t.r, t.g, t.b); } }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(at, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(up, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(rgb, 3));
  return g;
}
/** What stands on a field: its shape, its colour, how far apart, and its size. */
const GROWS: Partial<Record<Crop, [kind: string, color: string, every: number, size: number]>> = { wheat: ["straw", "#e6bd58", 2.7, 1], lavender: ["lavender", "#9a6cd4", 2.6, 1], rape: ["straw", "#f0d840", 2.8, 0.9], corn: ["corn", "#6fa53c", 2.5, 1], tulips: ["tulip", "#ffffff", 2.4, 1] };

/** Woods, trees along the road, crops, grass and flowers. */
export function plant(C: Country, level: LevelDef, F: Flock, fields: Field[]): void {
  const up = (m: THREE.Material) => { m.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace("#include <normal_fragment_begin>", THREE.ShaderChunk.normal_fragment_begin.replace("gl_FrontFacing ? 1.0 : - 1.0", "1.0")); }; return m; };
  const leaf = clears(solid({ vertexColors: true, roughness: 0.92 })), blade = clears(up(solid({ vertexColors: true, roughness: 0.95, side: THREE.DoubleSide }))), rnd = dice(17), base = new THREE.Color(level.treeColor), c = new THREE.Color(), tone = (h = 0, l = 0) => c.copy(base).offsetHSL(h + (rnd() - 0.5) * 0.05, 0.02, l + (rnd() - 0.5) * 0.09).getHex(), tree = { swap: 54, end: 620, look: leaf, shadow: true, hit: { r: 0.4, how: "bend" as const, sound: "tree" } };
  F.kind("round", { ...tree, near: round(false), far: round(true), size: 4 }); F.kind("pine", { ...tree, near: pine(false, false), far: pine(true, false), size: 4.6 }); F.kind("snowpine", { ...tree, near: pine(false, true), far: pine(true, true), size: 4.6 });
  F.kind("poplar", { ...tree, near: poplar(false), far: poplar(true), size: 5.5 }); F.kind("parasol", { ...tree, near: parasol(false), far: parasol(true), size: 4 }); F.kind("bush", { ...tree, near: bush(false), far: bush(true), size: 1.2, swap: 34, end: 230, hit: { r: 0.7, how: "bend", sound: "tree" } });
  F.kind("grass", { near: tuft(0.55, 0.5, software ? 3 : 6), end: 105, look: blade, size: 0.7 });
  F.kind("clump", { near: tuft(0.62, 1.15, software ? 5 : 10, 0.4), end: 72, look: blade, size: 1 }); { const m = new Mold(), g = new THREE.IcosahedronGeometry(0.6, 0); m.add(g, W, [0, 0.22, 0], [0.4, 0.2, 0.7], [1.2, 0.75, 1]); F.kind("stone", { near: shade(m.make(), -0.2, 0.8, 0.6), end: 110, look: leaf, size: 0.6 }); }
  for (const [k, color] of [["poppy", "#f4553d"], ["daisy", "#fff6e0"], ["bell", "#8f7bea"]]) F.kind(k, { near: tuft(0.55, 0.75, software ? 4 : 7, 0.28, color, "#7fae55"), end: 105, look: blade, size: 0.7 });
  const crop = { end: 125, look: blade, hit: { r: 0.3, how: "bend" as const, sound: "tree" } };
  F.kind("straw", { ...crop, near: tuft(1, 0.9, software ? 4 : 7, 0.2), size: 1 }); F.kind("lavender", { ...crop, near: tuft(0.8, 0.8, software ? 5 : 9, 0.4), size: 0.9 }); F.kind("corn", { ...crop, near: tuft(2.3, 0.8, software ? 4 : 7, 0.18), size: 1.8 }); F.kind("tulip", { ...crop, near: tuft(0.6, 0.8, software ? 4 : 6, 0.12, "#ffffff", "#6f9a4c"), size: 0.8 });

  const zoo = C.depots.find((d) => d.look === "zoo"), kindAt = (x: number, y: number, h: number, was = "") => (h > 21 ? "snowpine" : zoo && Math.hypot(x - zoo.x, y - zoo.y) < 130 && rnd() < 0.75 ? "parasol" : h > 11 || was === "pine" ? "pine" : "round");
  const put = (x: number, y: number, h: number, size: number, was = "") => { const k = kindAt(x, y, h, was); F.add(k, { x, y, h: h - 0.15, a: rnd() * 6.28, size, tall: 0.9 + rnd() * 0.25, color: k === "snowpine" ? tone(0.02, 0.06) : k === "pine" ? tone(0.03, -0.02) : k === "parasol" ? tone(-0.06, 0.1) : tone(-0.04 - (rnd() < 0.16 ? 0.13 : 0), 0.06) }); };
  for (const t of C.trees) if (!fields.some((f) => inside(f, t.x, t.y, 2.5))) put(t.x, t.y, t.h, t.size, t.kind);
  // A belt of woods around the edge, so that nobody sees where the world ends.
  for (let i = 0; i < (software ? 380 : 760); i++) {
    const side = Math.floor(rnd() * 3), along = rnd(), out = rnd() ** 1.5 * 95 - 14, x = side === 0 ? -out : side === 1 ? C.w + out : along * (C.w + 160) - 80, y = side === 2 ? -out : along * (C.d + 40) - 60, h = landAt(C, x, y);
    if (h < 2 || Math.max(-x, x - C.w, -y) > PAST - 12) continue;
    if (x > 0 && x < C.w && y > 0 && y < C.d && C.ground(x, y).off < 7) continue;
    put(x, y, h, 0.95 + rnd() * 0.8, rnd() < 0.55 ? "pine" : "");
  }
  // Close to the road: rows of poplars, single trees and bushes, grass and flowers.
  const free = (x: number, y: number, gap: number) => { const g = C.ground(x, y); return g.off > gap && g.depot < 0 && C.land(x, y) > 1.3 && C.boxesAt(x, y).every((b) => Math.hypot(b.x - x, b.y - y) > b.r + 1) && C.depots.every((d) => { const cs = Math.cos(d.a), sn = Math.sin(d.a), dx = x - d.x, dy = y - d.y; return Math.abs(dx * cs + dy * sn + YARD.shed / 2) > YARD.deep / 2 + YARD.shed / 2 + 2 || Math.abs(dy * cs - dx * sn) > YARD.wide / 2 + 2; }); };
  for (const r of C.roads) {
    for (const side of [1, -1]) {
      let row = 0;
      for (let s = 6; s < r.len - 6; ) {
        const q = C.at(r, s), at = (o: number) => ({ x: q.x - q.dy * side * (r.half + o), y: q.y + q.dx * side * (r.half + o) });
        if (row > 0) { row--; const p = at(7), ahead = C.at(r, Math.min(r.len, s + 16)), bend = (q.dx * ahead.dy - q.dy * ahead.dx) * side; if (bend < 0.12 && free(p.x, p.y, 5.4) && !q.bridge && !fields.some((f) => inside(f, p.x, p.y, 0.6))) F.add("poplar", { ...p, h: C.land(p.x, p.y) - 0.1, a: rnd() * 6, size: 0.95 + rnd() * 0.16, color: tone(-0.02, 0.03) }); s += 13; continue; }
        if (rnd() < 0.035 && r.kind !== "dirt" && q.h < 12) { row = 6 + Math.floor(rnd() * 6); continue; }
        if (rnd() < 0.24) { const p = at(4.4 + rnd() * 9); if (free(p.x, p.y, 3.6) && !fields.some((f) => inside(f, p.x, p.y, 1.5))) put(p.x, p.y, C.land(p.x, p.y), 0.8 + rnd() * 0.5); }
        if (rnd() < 0.3) { const p = at(3 + rnd() * 5), h = C.land(p.x, p.y); if (free(p.x, p.y, 2.6) && !fields.some((f) => inside(f, p.x, p.y, 0.5))) F.add("bush", { ...p, h: h - 0.1, a: rnd() * 6, size: 0.7 + rnd() * 0.7, color: h > 21 ? "#dfe6f2" : tone(-0.05, 0.05) }); }
        s += 7 + rnd() * 6;
      }
      // Clumps of grass and stones all over the land, further from the road. You only see them close by.
      for (let s = 3; s < r.len; s += software ? 3.4 : 1.5) {
        const q = C.at(r, s), o = r.half + 5 + rnd() * 37, x = q.x - q.dy * side * o, y = q.y + q.dx * side * o;
        if (q.bridge || x < 4 || y < 4 || x > C.w - 4 || y > C.d - 4) continue; const h = C.land(x, y); if (h < 1.5 || !free(x, y, 3) || fields.some((f) => inside(f, x, y, 0.5))) continue;
        const clay = C.depots.some((d) => d.look === "quarry" && Math.hypot(x - d.x - 38, y - d.y - 85) < 62), stone = rnd() < (h > 20 ? 0.8 : clay ? 0.6 : 0.12);
        if (stone) F.add("stone", { x, y, h: h - 0.08, a: rnd() * 6, size: 0.35 + rnd() ** 2 * 1.5, tall: 0.7 + rnd() * 0.5, color: h > 20 ? "#e4e9f4" : clay ? c.set("#c07a4c").offsetHSL(0, 0, (rnd() - 0.5) * 0.12).getHex() : c.set("#a59c98").offsetHSL(0, 0, (rnd() - 0.5) * 0.1).getHex() });
        else if (h < 21) F.add("clump", { x, y, h: h - 0.05, a: rnd() * 6, size: 0.75 + rnd() * 0.9, color: c.set(clay ? "#b8a04e" : level.grassColor).offsetHSL((rnd() - 0.5) * 0.06, 0.02, rnd() * 0.14 - 0.02).getHex() });
      }
      const patch = ["poppy", "daisy", "bell"];
      for (let s = 2, now = 0, left = 0; s < r.len; s += software ? 2.6 : 1.15) {
        const q = C.at(r, s), o = r.half + 1.3 + rnd() ** 1.6 * 4.6, x = q.x - q.dy * side * o, y = q.y + q.dx * side * o, h = C.land(x, y);
        if (--left < 0) { left = 6 + rnd() * 26; now = rnd() < 0.55 ? 0 : 1 + Math.floor(rnd() * 3); }
        if (q.bridge || h > 22 || !free(x, y, 0.9) || fields.some((f) => inside(f, x, y))) continue;
        const bloom = now > 0 && rnd() < 0.7; F.add(bloom ? patch[now - 1] : "grass", { x, y, h: C.height(x, y) - 0.05, a: rnd() * 6, size: 0.8 + rnd() * 0.9, color: bloom ? "#ffffff" : c.set(h < 2.2 ? "#d8cf86" : level.grassColor).offsetHSL((rnd() - 0.5) * 0.05, 0.03, rnd() * 0.12).getHex() });
      }
    }
  }
  const TULIP = ["#e2504a", "#f4c63d", "#f08ab4", "#ffffff", "#b45ad0"];
  for (const f of fields) {
    const g = GROWS[f.crop]; if (!g) continue;
    const [kind, color, every, size] = g, cs = Math.cos(f.a), sn = Math.sin(f.a), step = software ? every * 1.6 : every, near = Math.min(f.d, 30);
    for (let v = 1; v < near; v += step) for (let u = -f.l / 2 + 1; u < f.l / 2 - 0.5; u += step * (0.8 + rnd() * 0.3)) {
      const w = (-f.d / 2 + v) * f.side, x = f.x + cs * u - sn * w, y = f.y + sn * u + cs * w;
      if (!free(x, y, 3)) continue;
      F.add(kind, { x, y, h: C.land(x, y) - 0.05, a: rnd() * 6, size: size * (0.85 + rnd() * 0.35), color: f.crop === "tulips" ? TULIP[(((Math.round((w - (-f.d / 2)) / 3.2) % 5) + 5) % 5)] : c.set(color).offsetHSL((rnd() - 0.5) * 0.03, 0, (rnd() - 0.5) * 0.1).getHex() });
    }
  }
}

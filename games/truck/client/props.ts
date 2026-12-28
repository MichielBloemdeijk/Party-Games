import * as THREE from "three";
import { solid } from "../../../core/client/device.ts";
import { dice } from "../../../core/client/nature.ts";
import { YARD, type Country } from "../country.ts";
import { clears } from "./clear.ts";
import type { Flock, Knock } from "./flock.ts";
import type { Field } from "./land.ts";
import { Mold } from "./shapes.ts";

// Everything beside the road that a truck can drive into, and that nobody has to be sorry about.

const D = "#2c2a36", box = (m: Mold, c: string, x: number, y: number, z: number, w: number, h: number, d: number, turn: [number, number, number] = [0, 0, 0]) => m.add(new THREE.BoxGeometry(w, h, d), c, [x, y, z], turn), tube = (m: Mold, c: string, x: number, y: number, z: number, r: number, h: number, sides = 8, top = r, turn: [number, number, number] = [0, 0, 0]) => m.add(new THREE.CylinderGeometry(top, r, h, sides), c, [x, y, z], turn), ball = (m: Mold, c: string, x: number, y: number, z: number, r: number, size: [number, number, number] = [1, 1, 1], fine = 6) => m.add(new THREE.SphereGeometry(r, fine, Math.ceil(fine * 0.7)), c, [x, y, z], [0, 0, 0], size);
const SHAPES: Record<string, (m: Mold) => void> = {
  snowman: (m) => { ball(m, "#fbfcff", 0, 0.62, 0, 0.75, [1, 0.92, 1]); ball(m, "#fbfcff", 0, 1.6, 0, 0.55); ball(m, "#fbfcff", 0, 2.35, 0, 0.38); m.add(new THREE.ConeGeometry(0.09, 0.6, 5), "#f28a2e", [0.6, 2.35, 0], [0, 0, -1.57]); for (const z of [-0.15, 0.15]) ball(m, D, 0.34, 2.48, z, 0.06, [1, 1, 1], 5); tube(m, D, 0, 2.68, 0, 0.44, 0.07, 9); tube(m, D, 0, 2.92, 0, 0.28, 0.46, 9); tube(m, "#e4473c", 0, 2.02, 0, 0.42, 0.18, 9); for (const s of [1, -1]) box(m, "#7a5038", 0, 1.8, s * 0.85, 0.07, 0.07, 1, [s * -0.5, 0, 0]); },
  post: (m) => { box(m, "#f4f1ea", 0, 0.5, 0, 0.12, 1, 0.24); box(m, D, 0, 0.78, 0, 0.13, 0.22, 0.25); },
  cone: (m) => { box(m, "#e8532e", 0, 0.05, 0, 0.7, 0.1, 0.7); m.add(new THREE.ConeGeometry(0.28, 1, 8, 1, true), "#f0632f", [0, 0.58, 0]); tube(m, "#fff4e2", 0, 0.56, 0, 0.185, 0.24, 8, 0.12); },
  hay: (m) => { m.add(new THREE.CylinderGeometry(1, 1, 1.5, 10, 1, true), "#e2b956", [0, 0.98, 0], [Math.PI / 2, 0, 0]); for (const z of [0.77, -0.77]) m.add(new THREE.CircleGeometry(1, 10), "#cf9f40", [0, 0.98, z * 0.975], [0, z > 0 ? 0 : Math.PI, 0]); for (const z of [0.76, -0.76]) for (const [r, c] of [[0.72, "#b9852f"], [0.55, "#d9ad4e"], [0.28, "#b9852f"]] as const) m.add(new THREE.CircleGeometry(r, 7), c, [0, 0.98, z + Math.sign(z) * (0.8 - r) * 0.03], [0, z > 0 ? 0 : Math.PI, 0]); },
  fence: (m) => { for (const x of [-1.9, 1.9]) box(m, "#efe4cf", x, 0.6, 0, 0.2, 1.25, 0.2); for (const y of [0.5, 0.95]) box(m, "#fff6e3", 0, y, 0.02, 4.1, 0.2, 0.1); },
  mailbox: (m) => { box(m, "#8a5b3c", 0, 0.55, 0, 0.14, 1.1, 0.14); box(m, "#e4473c", 0, 1.22, 0, 0.75, 0.32, 0.4); m.add(new THREE.CylinderGeometry(0.2, 0.2, 0.75, 8, 1, false, 0, Math.PI), "#e4473c", [0, 1.38, 0], [Math.PI / 2, 0, Math.PI / 2]); box(m, "#ffd23f", 0.1, 1.62, 0.23, 0.08, 0.4, 0.05); },
  bench: (m) => { for (const x of [-0.8, 0.8]) box(m, D, x, 0.25, 0, 0.12, 0.5, 0.5); box(m, "#c98544", 0, 0.52, 0, 2.1, 0.1, 0.55); box(m, "#c98544", 0, 0.95, -0.26, 2.1, 0.4, 0.09); },
  bin: (m) => { tube(m, "#5b7a6e", 0, 0.55, 0, 0.36, 1.1, 9, 0.42); tube(m, "#3d5a50", 0, 1.16, 0, 0.46, 0.14, 9); },
  crate: (m) => { box(m, "#c08a4e", 0, 0.4, 0, 1.1, 0.8, 0.9); box(m, "#8b5c33", 0, 0.4, 0.46, 1.14, 0.14, 0.04); for (let i = 0; i < 6; i++) ball(m, ["#e4574f", "#f2b632", "#6fae49"][i % 3], -0.34 + (i % 3) * 0.34, 0.86, i < 3 ? -0.2 : 0.2, 0.22, [1, 1, 1], 4); },
  pumpkin: (m) => { ball(m, "#f08a2c", 0, 0.42, 0, 0.55, [1, 0.78, 1], 6); tube(m, "#5d7a34", 0, 0.9, 0, 0.08, 0.26, 4); },
  flamingo: (m) => { box(m, "#b8bccb", 0, 0.5, 0, 0.06, 1, 0.06); ball(m, "#ff7fb0", 0, 1.15, 0, 0.36, [1.3, 0.8, 0.7]); box(m, "#ff7fb0", 0.42, 1.55, 0, 0.12, 0.8, 0.12, [0, 0, -0.2]); ball(m, "#ff7fb0", 0.54, 1.98, 0, 0.16); m.add(new THREE.ConeGeometry(0.08, 0.3, 5), D, [0.74, 1.92, 0], [0, 0, -1.8]); },
  gnome: (m) => { tube(m, "#4c7fc0", 0, 0.32, 0, 0.32, 0.64, 7, 0.22); ball(m, "#f6c9a0", 0, 0.76, 0, 0.23); ball(m, "#ffffff", 0.12, 0.62, 0, 0.21, [0.8, 1.1, 1]); m.add(new THREE.ConeGeometry(0.27, 0.7, 7), "#e4382e", [0, 1.2, 0]); },
  arrow: (m) => { for (const z of [-0.6, 0.6]) box(m, "#d8dbe4", -0.08, 0.7, z, 0.1, 1.4, 0.1); box(m, "#ffffff", 0, 1.6, 0, 0.12, 1.3, 1.9); for (const o of [-0.55, 0.1]) for (const s of [1, -1]) box(m, "#e4342a", 0.08, 1.6 + s * 0.27, o + 0.22, 0.05, 0.28, 0.8, [s * 0.82, 0, 0]); },
  parasol2: (m) => { tube(m, "#f4efe2", 0, 1.1, 0, 0.06, 2.2, 5); for (let i = 0; i < 8; i++) { const a = (i / 8) * 6.2832, b = ((i + 1) / 8) * 6.2832, g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute([0, 2.75, 0, Math.cos(b) * 1.7, 2.1, Math.sin(b) * 1.7, Math.cos(a) * 1.7, 2.1, Math.sin(a) * 1.7], 3)); g.computeVertexNormals(); m.add(g, i % 2 ? "#ffffff" : "#ef5a4c"); } box(m, "#5aa9d6", 1.1, 0.12, 0.6, 1.9, 0.1, 0.8, [0, 0.4, 0]); },
  cow: (m) => {
    m.add(new THREE.CapsuleGeometry(0.62, 1.1, 3, 8), "#fffaf0", [0, 1.2, 0], [0, 0, Math.PI / 2], [1, 1, 0.92]); for (const [x, y, z] of [[0.35, 1.5, 0.42], [-0.5, 1.2, 0.5], [-0.1, 1.55, -0.4], [0.6, 1.1, -0.48]]) ball(m, "#3a2a34", x, y, z, 0.34, [1, 0.8, 0.5], 6);
    for (const x of [-0.75, 0.75]) for (const z of [-0.32, 0.32]) box(m, "#fffaf0", x, 0.36, z, 0.24, 0.72, 0.24); box(m, "#fffaf0", 1.35, 1.72, 0, 0.62, 0.52, 0.5); box(m, "#ffb3b3", 1.72, 1.6, 0, 0.24, 0.32, 0.46); for (const z of [-0.36, 0.36]) { box(m, "#3a2a34", 1.2, 1.9, z, 0.1, 0.16, 0.3); box(m, "#f3e3c0", 1.25, 2.08, z * 0.6, 0.09, 0.22, 0.09); box(m, "#241c28", 1.52, 1.82, z * 0.72, 0.1, 0.12, 0.03); } ball(m, "#ffb3b3", -0.35, 0.68, 0, 0.26, [1.1, 0.7, 1], 6); tube(m, "#ffcf4a", 1.02, 1.28, 0, 0.13, 0.22, 6, 0.08);
  },
  sheep: (m) => { ball(m, "#fff8ea", 0, 0.95, 0, 0.68, [1.25, 0.95, 1], 8); for (const [x, y, z] of [[0.4, 1.35, 0.2], [-0.4, 1.35, -0.2], [0, 1.4, 0.3], [-0.6, 1, 0.3]]) ball(m, "#ffffff", x, y, z, 0.36, [1, 1, 1], 6); for (const x of [-0.45, 0.45]) for (const z of [-0.26, 0.26]) box(m, D, x, 0.25, z, 0.14, 0.5, 0.14); ball(m, D, 0.95, 1.2, 0, 0.3, [1.2, 1, 0.8], 7); for (const z of [-0.26, 0.26]) { box(m, D, 0.85, 1.34, z, 0.1, 0.1, 0.3); ball(m, "#ffffff", 1.2, 1.28, z * 0.6, 0.07, [1, 1, 1], 5); } },
  dancer: (m) => { tube(m, "#4b4856", 0, 0.3, 0, 0.6, 0.6, 9); for (let i = 0; i < 5; i++) tube(m, i % 2 ? "#ffffff" : "#ffffff", Math.sin(i * 0.9) * 0.18, 1.2 + i * 1.25, 0, 0.42 - i * 0.02, 1.3, 7, 0.4 - i * 0.02, [0, 0, Math.sin(i * 1.7) * 0.14]); ball(m, "#fff6e0", 0.1, 7.2, 0, 0.62, [1, 1.05, 1]); for (const z of [-0.2, 0.2]) ball(m, D, 0.66, 7.35, z, 0.1, [1, 1.3, 1], 5); for (const s of [1, -1]) tube(m, "#ffffff", 0, 5.9 + s * 0.3, s * 1.15, 0.2, 2, 6, 0.14, [s * (1.57 - 0.5), 0, 0]); for (let i = 0; i < 5; i++) m.add(new THREE.ConeGeometry(0.1, 0.7, 4), "#ff5a4f", [0.1, 7.95, -0.3 + i * 0.15], [(i - 2) * 0.3, 0, 0]); },
};
const HITS: Record<string, [r: number, how: Knock, sound: string, end: number, size: number]> = {
  snowman: [0.6, "fly", "hay", 220, 1.4], post: [0.3, "fly", "rubber", 190, 0.8], cone: [0.45, "fly", "rubber", 200, 0.7], hay: [1, "fly", "hay", 300, 1.2], fence: [1.1, "fly", "wood", 260, 1.4], mailbox: [0.4, "fly", "metal", 190, 1], bench: [0.9, "fly", "wood", 190, 1.1], bin: [0.45, "fly", "metal", 190, 0.8], crate: [0.7, "fly", "wood", 190, 0.8], pumpkin: [0.5, "fly", "hay", 170, 0.6], flamingo: [0.4, "fly", "rubber", 190, 1.3], gnome: [0.3, "fly", "metal", 170, 0.8], arrow: [0.8, "fly", "metal", 320, 1.7], parasol2: [1, "fly", "wood", 240, 1.7], cow: [1, "hop", "cow", 300, 1.5], sheep: [0.8, "hop", "sheep", 280, 1.1], dancer: [0.7, "bend", "rubber", 420, 4.2],
};

/** Puts them everywhere that they make sense. */
export function furnish(C: Country, F: Flock, fields: Field[], color: (n: number) => string): void {
  const look = clears(solid({ vertexColors: true, roughness: 0.75 })), rnd = dice(23), R = (a: number, b: number) => a + rnd() * (b - a);
  for (const [name, draw] of Object.entries(SHAPES)) { const m = new Mold(), h = HITS[name]; draw(m); F.kind(name, { near: m.make(), end: h[3], look, shadow: name !== "post" && name !== "gnome", size: h[4], hit: { r: h[0], how: h[1], sound: h[2] } }); }
  const put = (kind: string, x: number, y: number, a = rnd() * 6.28, size = 1, tint?: string) => F.add(kind, { x, y, h: C.height(x, y), a, size, color: tint });
  const clear = (x: number, y: number, gap = 0.5) => { const g = C.ground(x, y); return g.off > gap && g.depot < 0 && C.land(x, y) > 1 && C.boxesAt(x, y).every((b) => Math.hypot(b.x - x, b.y - y) > b.r * 0.9 + 0.8); };
  const town = (x: number, y: number) => C.boxesAt(x, y).some((b) => b.kind === "house");
  for (const r of C.roads) {
    const at = (s: number, o: number) => { const q = C.at(r, s); return { x: q.x - q.dy * o, y: q.y + q.dx * o, q, a: Math.atan2(q.dy, q.dx) }; };
    // White posts on both sides, closer together where it bends. At night they say where the road goes.
    if (r.kind !== "dirt") for (let s = 10; s < r.len - 8; ) {
      const a = C.at(r, s), b = C.at(r, Math.min(r.len, s + 12)), bend = a.dx * b.dy - a.dy * b.dx;
      for (const o of [1, -1]) { const p = at(s, o * (r.half + 1.5)); if (clear(p.x, p.y, 1) && !p.q.bridge && !town(p.x, p.y)) put("post", p.x, p.y, p.a); }
      s += Math.abs(bend) > 0.2 ? 11 : 22;
    }
    // Arrows on the outside of a sharp bend.
    for (let s = 14; s < r.len - 14; s += 9) {
      const a = C.at(r, s - 8), b = C.at(r, s + 8), bend = a.dx * b.dy - a.dy * b.dx;
      if (Math.abs(bend) < 0.3) continue;
      const o = -Math.sign(bend), p = at(s, o * (r.half + 3.2)); if (!clear(p.x, p.y, 2.4) || p.q.bridge) continue;
      // One board for each way, with the arrow towards the inside.
      for (const w of [1, -1]) { const q = at(s + w * 0.6, o * (r.half + 3.2)); F.add("arrow", { x: q.x, y: q.y, h: C.height(q.x, q.y), a: q.a + (w > 0 ? Math.PI : 0) + 0, size: 1, tall: 1, color: "#ffffff" }); if (w * o < 0) break; }
    }
    for (let s = 8; s < r.len - 8; s += R(6, 11)) {
      const side = rnd() < 0.5 ? 1 : -1, o = side * (r.half + R(1.7, 3.6)), p = at(s, o); if (p.q.bridge || !clear(p.x, p.y, 1.2)) continue;
      if (town(p.x, p.y)) { put(["mailbox", "bench", "bin", "gnome", "crate", "gnome", "flamingo", "mailbox"][Math.floor(rnd() * 8)], p.x, p.y, p.a + (side > 0 ? -Math.PI / 2 : Math.PI / 2)); }
      else if (p.q.h > 20) { if (rnd() < 0.3) put("snowman", p.x, p.y, p.a - (side * Math.PI) / 2, R(0.9, 1.25)); } else if (rnd() < 0.13) put("hay", p.x, p.y); else if (rnd() < 0.05) put("mailbox", p.x, p.y, p.a); else if (rnd() < 0.03) put("sheep", p.x, p.y);
      else if (rnd() < 0.02) for (let i = 0; i < 5; i++) { const q = at(s + i * 1.7, side * (r.half + 1.3)); if (clear(q.x, q.y, 0.8)) put("cone", q.x, q.y); }
    }
  }
  for (const f of fields) {
    const c = Math.cos(f.a), s = Math.sin(f.a), to = (u: number, v: number) => ({ x: f.x + c * u - s * v * f.side, y: f.y + s * u + c * v * f.side });
    if (f.crop === "meadow") {
      for (let u = -f.l / 2 + 2; u < f.l / 2 - 1; u += 4.1) for (const v of [-f.d / 2 - 0.6, f.d / 2 + 0.6]) { const p = to(u, v); if (clear(p.x, p.y, 1.4)) put("fence", p.x, p.y, f.a); }
      for (let v = -f.d / 2 + 1.6; v < f.d / 2; v += 4.1) for (const u of [-f.l / 2, f.l / 2]) { const p = to(u, v); if (clear(p.x, p.y, 1.4)) put("fence", p.x, p.y, f.a + Math.PI / 2); }
      const who = rnd() < 0.6 ? "cow" : "sheep"; for (let i = 0; i < 5; i++) { const p = to(R(-f.l / 2 + 4, f.l / 2 - 4), R(-f.d / 2 + 3, f.d / 2 - 3)); if (clear(p.x, p.y)) put(who, p.x, p.y, undefined, R(0.9, 1.15)); }
    }
    if (f.crop === "wheat" || f.crop === "plough") for (let i = 0; i < 4; i++) { const p = to(R(-f.l / 2 + 3, f.l / 2 - 3), R(-f.d / 2, f.d / 2 - 3)); if (clear(p.x, p.y)) put("hay", p.x, p.y, undefined, R(0.95, 1.2)); }
    if (f.crop === "pumpkins") for (let u = -f.l / 2 + 2; u < f.l / 2; u += 3.4) for (let v = -f.d / 2 + 1.5; v < Math.min(f.d / 2, -f.d / 2 + 22); v += 4) { const p = to(u + R(-0.6, 0.6), v + R(-0.5, 0.5)); if (clear(p.x, p.y)) put("pumpkin", p.x, p.y, undefined, R(0.7, 1.7)); }
  }
  // Every yard has a man of air next to its entrance, in its own colour, and something of its own.
  for (const d of C.depots) {
    for (const v of [-YARD.wide / 2 - 4.6, YARD.wide / 2 + 4.6]) { const p = C.out(d, YARD.deep / 2 - 15, v); put("dancer", p.x, p.y, d.a, 1, color(d.n)); }
    for (const [v0, v1] of [[-1, -1], [1, 1]]) for (let u = -YARD.deep / 2 + 3; u < YARD.deep / 2 - 10; u += 4.1) { const p = C.out(d, u, v0 * (YARD.wide / 2 + 1.4) + v1 * 0); if (C.ground(p.x, p.y).off > 1.5) put(d.look === "harbour" || d.look === "quarry" ? "fence" : "fence", p.x, p.y, d.a); }
    const own = { harbour: "crate", town: "gnome", hut: "bench", market: "crate", quarry: "cone", zoo: "flamingo", mill: "bin" }[d.look] ?? "crate";
    for (let i = 0; i < 7; i++) { const p = C.out(d, -YARD.deep / 2 + 1.5 + (i % 2) * 1.3, 2.5 + (i >> 1) * 1.3 + (i > 5 ? 26 : 0)); put(own, p.x, p.y, d.a + R(-0.4, 0.4)); }
  }
  // Holidays at the sea.
  for (let x = 20; x < C.w - 20; x += R(9, 24)) for (let y = C.d; y > C.d - 90; y -= 2) { const h = C.land(x, y); if (h < 1.1) continue; if (clear(x, y, 4)) put(rnd() < 0.7 ? "parasol2" : "flamingo", x, y, undefined, 1, undefined); break; }
}

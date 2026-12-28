import * as THREE from "three";
import { solid } from "../../../core/client/device.ts";
import { BARRIER } from "../road.ts";
import type { Thing } from "../schema.ts";
import { board, GLOW, NEON } from "./dressing.ts";
import { G, drawn, mat, paint, put, sign, sprite, still } from "./shapes.ts";

const B = G.box, T = G.tube, S = G.ball, spark = paint("#ffd98a", 0.55, true);
const HALO = new THREE.SpriteMaterial({ map: drawn(128, (g, s) => { const r = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2); r.addColorStop(0, "#fff"); r.addColorStop(0.18, "#ffffffaa"); r.addColorStop(0.5, "#ffffff22"); r.addColorStop(1, "#ffffff00"); g.fillStyle = r; g.fillRect(0, 0, s, s); }), color: "#ffd98a", blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, fog: false });
export function halo(size: number, color?: string): THREE.Sprite { const m = color ? HALO.clone() : HALO; if (color) m.color.set(color); const s = new THREE.Sprite(m); s.scale.setScalar(size); return s; }

/** Anything that lies, stands or walks on the road. +x is forward. */
export function thing(t: Thing): THREE.Object3D {
  const g = new THREE.Group(), fixed = new THREE.Group();
  g.add(fixed);
  switch (t.kind) {
    case "water": put(fixed, T, mat("#7fd4ff", { glow: 0.25, rough: 0.2 }), 0, 0.3, 0, [0.15, 0.5, 0.15]); put(fixed, T, mat("#ffffff"), 0, 0.6, 0, [0.075, 0.12, 0.075]); put(fixed, T, mat("#2f7fd0"), 0, 0.32, 0, [0.155, 0.18, 0.155]); break;
    case "food": put(fixed, B, mat("#f0d7a2"), 0, 0.2, 0, [0.46, 0.09, 0.42]); put(fixed, B, mat("#7cc35a"), 0, 0.27, 0, [0.5, 0.05, 0.46]); put(fixed, B, mat("#f2b33c"), 0, 0.31, 0, [0.44, 0.05, 0.44]); put(fixed, B, mat("#e05b4b"), 0, 0.36, 0, [0.46, 0.05, 0.4]); put(fixed, B, mat("#f0d7a2"), 0, 0.43, 0, [0.46, 0.09, 0.42]); break;
    case "peel": for (let i = 0; i < 4; i++) { const a = i * 1.57 + 0.4, p = put(fixed, S, mat("#ffd93c", { glow: 0.12 }), Math.cos(a) * 0.2, 0.07, Math.sin(a) * 0.2, [0.24, 0.05, 0.09]); p.rotation.y = -a; } put(fixed, S, mat("#a57a1e"), 0, 0.17, 0, [0.06, 0.14, 0.06]); break;
    case "lamp": put(fixed, T, mat("#3a3440", { metal: 0.6 }), 0, 0.05, 0, [0.2, 0.09, 0.2]); put(fixed, T, new THREE.MeshBasicMaterial({ color: "#ffe9a8" }), 0, 0.26, 0, [0.14, 0.32, 0.14], false); put(fixed, G.cone, mat("#3a3440", { metal: 0.6 }), 0, 0.5, 0, [0.21, 0.16, 0.21]); put(fixed, G.ring, mat("#3a3440"), 0, 0.66, 0, [0.1, 0.1, 0.1]).rotation.x = Math.PI / 2; { const h = halo(2.6); h.position.y = 0.3; g.add(h); } break;
    case "piano": {
      const w = mat("#3b2030", { rough: 0.25 }), k = mat("#5a3346", { rough: 0.3 });
      put(fixed, B, w, 0.1, 0.95, 0, [0.7, 1.4, 1.9]); put(fixed, B, k, 0.1, 1.68, 0, [0.8, 0.08, 2]); put(fixed, B, k, -0.42, 0.86, 0, [0.42, 0.12, 1.9]); put(fixed, B, mat("#fffaf0"), -0.44, 0.94, 0, [0.32, 0.05, 1.7]);
      for (let i = 0; i < 11; i++) if (i % 7 !== 2 && i % 7 !== 6) put(fixed, B, mat("#14101a"), -0.38, 0.985, -0.75 + i * 0.15, [0.2, 0.05, 0.07]);
      put(fixed, B, mat("#f4ead0"), -0.3, 1.32, 0, [0.03, 0.4, 0.55]).rotation.z = 0.2; for (const s of [-0.85, 0.85]) put(fixed, B, w, -0.5, 0.45, s, [0.1, 0.75, 0.1]);
      for (const [x, z] of [[-0.45, -0.85], [-0.45, 0.85], [0.35, -0.85], [0.35, 0.85]]) put(fixed, S, mat("#d9a13b", { metal: 0.7 }), x, 0.12, z, 0.12);
      break;
    }
    case "cow": cow(g, fixed); break;
    case "coffee": put(fixed, G.cone, mat("#fff6e6"), 0, 1.02, 0, [0.17, 0.42, 0.17]).rotation.x = Math.PI; put(fixed, T, mat("#e0483c"), 0, 1.0, 0, [0.145, 0.12, 0.145]); put(fixed, G.coin, mat("#3a2418"), 0, 1.24, 0, [0.18, 0.06, 0.18]); break;
    case "umbrella": umbrella(g, fixed); break;
    case "bike": bicycle(g, fixed); break;
    case "van": van(g, fixed); break;
    case "train": train(g); return g;
    case "dog": dog(g, fixed); break;
    case "gate": {
      for (const s of [-1, 1]) { put(fixed, B, mat("#33485c"), 0, 0.6, s * 1.05, [0.35, 1.2, 0.3]); put(fixed, B, mat("#e0a92e"), 0, 1.24, s * 1.05, [0.4, 0.1, 0.35]); }
      const bar = put(g, B, mat("#ef4f45"), 0, 0.85, 0, [0.09, 0.09, 1.8]); bar.name = "bar"; const n = sprite(1.1); n.name = "n"; n.position.set(0, 2.1, 0); g.add(n);
      break;
    }
  }
  still(fixed);
  if (t.kind === "water" || t.kind === "food") { const r = new THREE.Mesh(G.flat, spark); r.scale.setScalar(0.55); r.position.y = 0.06; r.name = "ring"; g.add(r); }
  return g;
}
/** Big enough for three, if they are good friends. */
function umbrella(g: THREE.Group, f: THREE.Group): void {
  const o = new THREE.Group(); o.name = "umbrella"; g.add(o); f.removeFromParent(); o.add(f);
  const cloth = [mat("#e8463c", { rough: 0.5 }), mat("#fff3dc", { rough: 0.5 })];
  for (let i = 0; i < 10; i++) { const a = new THREE.SphereGeometry(1.55, 5, 6, (i / 10) * Math.PI * 2, Math.PI / 5, 0, Math.PI * 0.36), m = put(f, a, cloth[i % 2], 0, 0.35, 0, [1, 0.72, 1]); m.userData.own = true; }
  put(f, T, mat("#3a3440"), 0, 0.55, 0, [0.028, 1.9, 0.028]); put(f, S, mat("#3a3440"), 0, 1.5, 0, 0.06); put(f, G.ring, mat("#8a5a34"), 0.08, -0.42, 0, [0.09, 0.22, 0.09]).rotation.x = Math.PI / 2;
}
/** A friend who still had a bike. */
function bicycle(g: THREE.Group, f: THREE.Group): void {
  const teal = mat("#2fa8a0"), dark = mat("#262333"), skin = mat("#e8b08a"), coat = mat("#f2c53c"), jeans = mat("#3c4f8a");
  for (const [x, n] of [[-0.55, "wheel0"], [0.55, "wheel1"]] as const) { const w = new THREE.Group(); w.name = n; w.position.set(x, 0.36, 0); put(w, new THREE.TorusGeometry(0.34, 0.035, 8, 28), dark); for (let i = 0; i < 4; i++) put(w, B, mat("#c9ccd8"), 0, 0, 0, [0.015, 0.66, 0.015], false).rotation.z = i * 0.785; still(w); g.add(w); }
  const tube = (x: number, y: number, l: number, a: number, r = 0.03) => { put(f, T, teal, x, y, 0, [r, l, r]).rotation.z = a; };
  tube(0.12, 0.62, 0.72, -0.9); tube(-0.12, 0.6, 0.62, 0.35); tube(-0.32, 0.38, 0.5, 1.57); tube(0.42, 0.7, 0.72, 0.24); tube(0.1, 0.86, 0.62, 1.57);
  put(f, G.soft, dark, -0.22, 0.97, 0, [0.3, 0.08, 0.2]); put(f, B, dark, -0.62, 0.78, 0, [0.5, 0.05, 0.26]); put(f, B, dark, 0.38, 1.12, 0, [0.06, 0.05, 0.62]); put(f, S, new THREE.MeshBasicMaterial({ color: "#fff3c8" }), 0.56, 0.86, 0, 0.075, false); put(f, S, mat("#ff3a30", { glow: 1 }), -0.9, 0.72, 0, 0.05, false);
  put(f, G.plush, coat, -0.1, 1.38, 0, [0.42, 0.62, 0.5]).rotation.z = -0.22; put(f, S, skin, 0.06, 1.95, 0, 0.27); put(f, G.half, mat("#c2453f"), 0.04, 2.02, 0, [0.29, 0.24, 0.29]); put(f, S, mat("#fff6e6"), 0.04, 2.29, 0, 0.08); put(f, S, skin, 0.32, 1.93, 0, 0.06); for (const s of [-1, 1]) { put(f, S, mat("#17101a"), 0.29, 2.0, s * 0.1, 0.035, false); put(f, T, coat, 0.16, 1.36, s * 0.27, [0.065, 0.62, 0.065]).rotation.z = 1.05; const l = new THREE.Group(); l.name = `pedal${s}`; l.position.set(-0.1, 1.05, s * 0.17); put(l, T, jeans, 0.12, -0.25, 0, [0.08, 0.55, 0.08]).rotation.z = 0.5; put(l, T, jeans, 0.18, -0.6, 0, [0.065, 0.45, 0.065]).rotation.z = -0.25; put(l, G.soft, dark, 0.18, -0.84, 0, [0.24, 0.1, 0.12]); still(l); g.add(l); }
}
/** Light, smoke and a cone of meat that turns. The window looks at the road, which is to its left. */
function van(g: THREE.Group, f: THREE.Group): void {
  const cream = mat("#f6ead2", { rough: 0.4 }), red = mat("#d8443c", { rough: 0.4 }), dark = mat("#262333"), warm = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.6, 1.08, 0.5) }), steel = mat("#c9ccd8", { metal: 0.6, rough: 0.3 });
  put(f, G.soft, cream, 0, 1.55, 0.35, [4.6, 2.2, 2]); put(f, G.soft, red, 0, 0.78, 0.35, [4.66, 0.6, 2.06]); put(f, G.soft, cream, 2.6, 1.15, 0.35, [1.2, 1.5, 1.9]); put(f, B, mat("#7fa8c8", { rough: 0.1 }), 2.92, 1.5, 0.35, [0.62, 0.6, 1.7]);
  put(f, B, warm, -0.2, 1.75, -0.6, [2.9, 1, 0.12], false); put(f, G.soft, steel, -0.2, 1.2, -0.85, [3.1, 0.09, 0.6]);
  for (let i = 0; i < 9; i++) put(f, B, i % 2 ? mat("#fff8ea") : red, -1.6 + i * 0.35, 2.55, -1.2, [0.35, 0.06, 1.25]).rotation.x = -0.3;
  put(f, G.plush, mat("#f6f2ea"), 0.55, 1.6, -0.4, [0.55, 0.8, 0.4]); put(f, S, mat("#c98a62"), 0.55, 2.15, -0.45, 0.27); put(f, G.half, mat("#fffaf0"), 0.55, 2.25, -0.45, [0.29, 0.24, 0.29]); put(f, B, mat("#2a1810"), 0.55, 2.06, -0.72, [0.26, 0.06, 0.05], false); for (const s of [-1, 1]) put(f, S, mat("#17101a"), 0.55 + s * 0.1, 2.2, -0.7, 0.035, false);
  for (const x of [-1.6, 1.7]) for (const z of [-0.6, 1.3]) put(f, T, dark, x, 0.36, z, [0.36, 0.25, 0.36]).rotation.x = Math.PI / 2;
  put(f, B, dark, -0.1, 3.02, -0.55, [3.4, 0.72, 0.14]); put(f, new THREE.PlaneGeometry(3.2, 0.62).rotateY(Math.PI), board("KEBAB", "", "#2a1038", "#ffd24a", 5, 4.6), -0.1, 3.02, -0.63, 1, false); for (const y of [2.62, 3.42]) put(f, B, NEON, -0.1, y, -0.6, [3.5, 0.06, 0.06], false);
  const meat = new THREE.Group(); meat.name = "meat"; meat.position.set(-0.75, 1.72, -0.5); put(meat, new THREE.CylinderGeometry(0.3, 0.16, 0.82, 9), mat("#a8592e", { rough: 0.35 }), 0, 0, 0, 1, false); for (let i = 0; i < 6; i++) put(meat, B, mat("#7a3a1c"), Math.cos(i) * 0.22, i * 0.13 - 0.32, Math.sin(i) * 0.22, [0.14, 0.05, 0.14], false); still(meat); g.add(meat);
  const n = sprite(1.3); n.name = "n"; n.position.set(-0.1, 4.1, -0.6); g.add(n);
}
/** The barriers, two red lights on each side, and a train that is late as well. +z is where the train goes. */
function train(g: THREE.Group): void {
  const t = new THREE.Group(), body = new THREE.Group(), white = mat("#f2eee6"), red = mat("#e0382f"), dark = mat("#22202e"), yellow = mat("#ffc93c", { rough: 0.35 }), blue = mat("#2b4a9c", { rough: 0.35 });
  t.name = "train"; t.add(body);
  for (let i = 0; i < 4; i++) { const z = -8 - i * 15.6; put(body, new THREE.BoxGeometry(2.9, 2.8, 15), yellow, 0, 2.3, z); put(body, B, blue, 0, 1.25, z, [2.96, 0.7, 15.02]); put(body, G.soft, mat("#8a8d9c"), 0, 3.8, z, [2.6, 0.4, 14.8]); put(body, B, dark, 0, 0.55, z, [2.3, 0.7, 13.6]); for (const s of [-1, 1]) for (let k = 0; k < 7; k++) if (k !== 3) put(body, B, GLOW, s * 1.46, 2.6, z - 6 + k * 2, [0.06, 1, 1.4], false); }
  put(body, G.plush, yellow, 0, 2.1, 0.1, [2.9, 3, 2.6]); put(body, B, mat("#1d2438", { rough: 0.1 }), 0, 2.75, 1.22, [2.2, 0.9, 0.4]); for (const s of [-1, 1]) put(body, S, new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 2.8, 2.2) }), s * 0.95, 1.35, 1.36, 0.2, false);
  still(body); t.visible = false; g.add(t);
  const half = 3.5 + 0.9;
  for (const s of [-1, 1]) for (const side of [-1, 1]) {
    const p = new THREE.Group(), arm = new THREE.Group(), bar = new THREE.Group(); p.position.set(s * (BARRIER - 0.55), 0, side * half);
    put(p, B, dark, 0, 0.5, 0, [0.4, 1, 0.4]); put(p, T, white, 0, 1.6, side * 0.35, [0.07, 3.2, 0.07]); const x1 = put(p, B, white, s * 0.09, 3.1, side * 0.35, [0.05, 1.15, 0.17]), x2 = put(p, B, white, s * 0.09, 3.1, side * 0.35, [0.05, 1.15, 0.17]); x1.rotation.x = 0.9; x2.rotation.x = -0.9; put(p, G.soft, dark, s * 0.05, 2.35, side * 0.35, [0.14, 0.42, 0.9]);
    still(p); g.add(p);
    for (let i = 0; i < (side > 0 ? 9 : 0) || i < 4; i++) put(bar, B, i % 2 ? white : red, 0, 0, -side * (0.35 + i * 0.5), [0.09, 0.13, 0.5]);
    still(bar); arm.add(bar); arm.position.set(s * (BARRIER - 0.55), 1.02, side * (half - 0.1)); arm.name = "arm"; arm.userData.side = side; g.add(arm);
    for (const k of [0, 1]) { const l = put(g, S, new THREE.MeshBasicMaterial({ color: "#3a1018" }), s * (BARRIER - 0.55) + s * 0.14, 2.35, side * (half + 0.35) + (k ? 0.22 : -0.22), [0.05, 0.14, 0.14], false); l.name = `blink${k}`; }
  }
}
function legs(g: THREE.Group, m: THREE.Material, at: [number, number][], h: number, r: number): void { at.forEach(([x, z], i) => { const l = new THREE.Group(); l.position.set(x, h, z); l.name = `leg${i}`; put(l, B, m, 0, -h / 2, 0, [r, h, r]); g.add(l); }); }
export function cow(g: THREE.Group, f: THREE.Group): void {
  const w = mat("#f3ece0"), b = mat("#3a2c33"), pink = mat("#e8a5a0");
  put(f, S, w, 0, 1.05, 0, [0.95, 0.5, 0.46]); put(f, S, b, 0.25, 1.2, 0.2, [0.4, 0.36, 0.32]); put(f, S, b, -0.45, 1.15, -0.2, [0.36, 0.36, 0.32]); put(f, S, pink, -0.35, 0.66, 0, [0.2, 0.16, 0.18]);
  put(f, S, w, 1.1, 1.35, 0, [0.34, 0.28, 0.24]); put(f, S, pink, 1.36, 1.27, 0, [0.16, 0.16, 0.2]); for (const s of [-1, 1]) { put(f, S, b, 1.0, 1.5, s * 0.3, [0.07, 0.08, 0.17]); put(f, G.cone, mat("#d8c79f"), 1.02, 1.66, s * 0.15, [0.05, 0.2, 0.05]); put(f, S, mat("#120d16"), 1.28, 1.43, s * 0.17, 0.045); }
  put(f, T, w, -0.98, 0.95, 0, [0.03, 0.6, 0.03]); put(f, S, b, -0.98, 0.62, 0, [0.07, 0.12, 0.07]); put(f, T, mat("#d9a13b", { metal: 0.6 }), 0.92, 0.98, 0, [0.1, 0.16, 0.1]);
  legs(g, b, [[0.55, 0.26], [0.55, -0.26], [-0.55, 0.26], [-0.55, -0.26]], 0.7, 0.17);
}
function dog(g: THREE.Group, f: THREE.Group): void {
  const c = mat("#a8692e"), d = mat("#5a3518"), w = mat("#f1e2c8");
  put(f, S, c, 0, 0.5, 0, [0.46, 0.22, 0.2]); put(f, S, w, 0.2, 0.42, 0, [0.22, 0.17, 0.17]); put(f, S, c, 0.5, 0.74, 0, [0.21, 0.19, 0.18]); put(f, S, w, 0.68, 0.68, 0, [0.15, 0.09, 0.1]); put(f, S, mat("#17101a"), 0.82, 0.71, 0, 0.045);
  for (const s of [-1, 1]) { put(f, S, d, 0.44, 0.78, s * 0.18, [0.1, 0.16, 0.05]).rotation.x = s * 0.3; put(f, S, mat("#17101a"), 0.64, 0.8, s * 0.09, 0.032); }
  put(f, G.ring, mat("#e04a3a"), 0.36, 0.64, 0, [0.16, 0.2, 0.16]).rotation.z = 1; const tail = new THREE.Group(); tail.name = "tail"; tail.position.set(-0.44, 0.58, 0); put(tail, S, c, -0.16, 0.12, 0, [0.2, 0.055, 0.055]).rotation.z = -0.7; g.add(tail);
  legs(g, c, [[0.28, 0.11], [0.28, -0.11], [-0.3, 0.11], [-0.3, -0.11]], 0.38, 0.09);
}
/** Legs, tails and numbers. */
export function move(t: Thing, o: THREE.Object3D, speed: number, now: number): void {
  o.children.forEach((c) => { if (c.name.startsWith("leg")) c.rotation.z = Math.sin(now * (3 + speed * 2.4) + (c.name === "leg0" || c.name === "leg3" ? 0 : Math.PI)) * Math.min(0.8, speed * 0.16); });
  const tail = o.getObjectByName("tail"), ring = o.getObjectByName("ring"), n = o.getObjectByName("n") as THREE.Sprite | undefined, bar = o.getObjectByName("bar");
  const meat = o.getObjectByName("meat"), roof = o.getObjectByName("umbrella");
  if (meat) meat.rotation.y = now * 1.1;
  if (roof) { roof.position.y = t.owner ? 0.95 : 0.62; roof.rotation.z = t.owner ? Math.sin(now * 2.1) * 0.05 : -1.15; roof.rotation.x = Math.sin(now * 1.7) * 0.04; }
  if (t.kind === "bike") o.children.forEach((c) => { if (c.name.startsWith("wheel")) c.rotation.z -= speed * 0.045; if (c.name.startsWith("pedal")) c.rotation.z = Math.sin(now * Math.min(12, speed * 1.6) + (c.name === "pedal1" ? Math.PI : 0)) * Math.min(0.32, speed * 0.1); });
  if (t.kind === "van") { if (n) { n.material = sign(t.n ? `${t.n} left` : "Sold out", t.n ? "#ffe28a" : "#ff8a7a"); } return; }
  if (t.kind === "train") {
    const run = o.getObjectByName("train")!; run.visible = t.n === 2; run.position.z = t.y;
    o.children.forEach((c) => { if (c.name === "arm") { const to = t.n === 2 ? 0 : 1.35, k = (c.userData.at = (c.userData.at ?? to) + Math.max(-0.045, Math.min(0.045, to - (c.userData.at ?? to)))); c.rotation.x = c.userData.side * k; } if (c.name.startsWith("blink")) ((c as THREE.Mesh).material as THREE.MeshBasicMaterial).color.set(t.n && Math.sin(now * 8) > 0 === (c.name === "blink1") ? "#ff2a1a" : "#3a1018").multiplyScalar(t.n ? 2.6 : 1); });
    return;
  }
  if (tail) tail.rotation.y = Math.sin(now * 16) * 0.7;
  if (ring) ring.scale.setScalar(0.5 + 0.09 * Math.sin(now * 4));
  if (n) n.material = sign(t.n ? `${t.n} ${t.n > 1 ? "tickets" : "ticket"}` : "Full", t.n ? "#9dffb0" : "#ff8a7a");
  if (bar) bar.visible = !t.n;
}

/** A crow in the colour of its player, the small car, or what a fan holds. */
/** The garden hose of a fan: a coil in the grass, and the end of it over a stick. +x is the road. */
export function hose(): THREE.Group {
  const g = new THREE.Group(), c = mat("#3fa35a", { rough: 0.5 }), wood = mat("#6d5040");
  for (let i = 0; i < 4; i++) put(g, G.ring, c, -0.1 + i * 0.03, 0.05 + i * 0.075, (i % 2) * 0.04, 0.36 - (i % 3) * 0.03);
  put(g, T, wood, 0.5, 0.55, 0, [0.04, 1.1, 0.04]); const up = new THREE.CatmullRomCurve3([[0.26, 0.3, 0], [0.62, 0.3, 0.14], [0.4, 0.8, 0.1], [0.42, 1.1, 0], [0.66, 1.2, 0]].map((p) => new THREE.Vector3(...p as [number, number, number])));
  put(g, new THREE.TubeGeometry(up, 16, 0.045, 7), c, 0, 0, 0, 1); put(g, G.cone, mat("#ffcf4a", { rough: 0.4 }), 0.76, 1.24, 0, [0.075, 0.26, 0.075]).rotation.z = Math.PI / 2 - 0.25;
  return still(g);
}
export class Crow {
  readonly obj = new THREE.Group(); private wings: THREE.Group[] = [];
  constructor(color: string) {
    const f = new THREE.Group(), c = mat("#2b2833", { rough: 0.5 }), s = solid({ color, roughness: 0.6 }); this.obj.add(f);
    put(f, S, c, 0, 0, 0, [0.42, 0.2, 0.2]); put(f, S, c, 0.42, 0.14, 0, 0.18); put(f, G.cone, mat("#f0a93a"), 0.66, 0.12, 0, [0.07, 0.24, 0.07]).rotation.z = -Math.PI / 2; for (const z of [-0.11, 0.11]) { put(f, S, mat("#ffffff"), 0.52, 0.2, z, 0.055, false); put(f, S, mat("#0d0a12"), 0.56, 0.21, z * 1.1, 0.03, false); }
    put(f, G.ring, s, 0.26, 0.06, 0, [0.17, 0.3, 0.17]).rotation.z = 1.2; put(f, B, c, -0.5, 0.03, 0, [0.34, 0.04, 0.24]); put(f, G.cone, s, 0.4, 0.38, 0, [0.12, 0.26, 0.12]);
    for (const z of [-1, 1]) { const w = new THREE.Group(); w.position.z = z * 0.12; put(w, B, c, -0.03, 0, z * 0.36, [0.36, 0.04, 0.7]); put(w, B, c, -0.1, 0, z * 0.8, [0.22, 0.03, 0.36]); this.wings.push(w); this.obj.add(w); }
    f.traverse((o) => { o.castShadow = true; });
  }
  update(now: number, up: number): void { this.wings.forEach((w, i) => { w.rotation.x = (i ? -1 : 1) * (Math.sin(now * (9 + up * 5)) * 0.7 - 0.05); }); this.obj.children[0].rotation.z = up * 0.2; }
}
export class Car {
  readonly obj = new THREE.Group(); private wheels: THREE.Mesh[] = [];
  constructor(color: string) {
    const f = new THREE.Group(), c = solid({ color, roughness: 0.3 }), d = mat("#22202e"); this.obj.add(f);
    put(f, B, c, 0, 0.55, 0, [2.5, 0.5, 1.3]); put(f, B, c, 1.05, 0.72, 0, [0.7, 0.3, 1.2]); put(f, B, mat("#bfe0ee", { rough: 0.1 }), -0.2, 1.02, 0, [1.3, 0.5, 1.12]); put(f, B, c, -0.2, 1.3, 0, [1.4, 0.1, 1.2]);
    put(f, B, mat("#e9e4d8"), 1.45, 0.42, 0, [0.12, 0.14, 1.3]); for (const z of [-0.45, 0.45]) { put(f, S, new THREE.MeshBasicMaterial({ color: "#fff3cf" }), 1.38, 0.72, z, 0.13, false); const h = halo(1.3); h.position.set(1.55, 0.72, z); this.obj.add(h); }
    put(f, B, mat("#8a5a34"), -0.3, 1.5, 0, [0.9, 0.3, 0.7]); put(f, B, mat("#4b8a6a"), -0.25, 1.75, 0.1, [0.6, 0.2, 0.4]); put(f, T, d, -1.35, 0.32, 0.4, [0.05, 0.3, 0.05]).rotation.z = Math.PI / 2;
    for (const [x, z] of [[0.8, 0.62], [0.8, -0.62], [-0.8, 0.62], [-0.8, -0.62]]) { const w = put(this.obj, T, d, x, 0.32, z, [0.32, 0.2, 0.32]); w.rotation.x = Math.PI / 2; this.wheels.push(w); }
  }
  update(now: number): void { this.obj.children[0].position.y = Math.abs(Math.sin(now * 17)) * 0.05; this.obj.children[0].rotation.x = Math.sin(now * 13) * 0.03; }
}

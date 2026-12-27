import * as THREE from "three";
import { solid } from "../../../core/client/device.ts";
import type { Thing } from "../schema.ts";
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
function legs(g: THREE.Group, m: THREE.Material, at: [number, number][], h: number, r: number): void { at.forEach(([x, z], i) => { const l = new THREE.Group(); l.position.set(x, h, z); l.name = `leg${i}`; put(l, B, m, 0, -h / 2, 0, [r, h, r]); g.add(l); }); }
function cow(g: THREE.Group, f: THREE.Group): void {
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
  if (tail) tail.rotation.y = Math.sin(now * 16) * 0.7;
  if (ring) ring.scale.setScalar(0.5 + 0.09 * Math.sin(now * 4));
  if (n) n.material = sign(t.n ? `${t.n} ${t.n > 1 ? "tickets" : "ticket"}` : "Full", t.n ? "#9dffb0" : "#ff8a7a");
  if (bar) bar.visible = !t.n;
}

const POOL = drawn(256, (g, s) => { for (const y of [0.4, 0.6]) { const r = g.createRadialGradient(s * 0.2, s * y, 0, s * 0.35, s * y, s * 0.6); r.addColorStop(0, "#ffffffcc"); r.addColorStop(0.45, "#ffffff44"); r.addColorStop(1, "#ffffff00"); g.save(); g.translate(0, s * y * 0.55); g.scale(1, 0.45); g.fillStyle = r; g.fillRect(0, 0, s, s * 2); g.restore(); } g.globalCompositeOperation = "destination-in"; const e = g.createLinearGradient(0, 0, s, 0); e.addColorStop(0, "#fff0"); e.addColorStop(0.1, "#fff"); e.addColorStop(0.5, "#fffa"); e.addColorStop(1, "#fff0"); g.fillStyle = e; g.fillRect(0, 0, s, s); const v = g.createLinearGradient(0, 0, 0, s); v.addColorStop(0, "#fff0"); v.addColorStop(0.25, "#fff"); v.addColorStop(0.75, "#fff"); v.addColorStop(1, "#fff0"); g.fillStyle = v; g.fillRect(0, 0, s, s); });
/** The last bus, with its lights on. +x is its front, and its front is at 0. */
export class Bus {
  readonly obj = new THREE.Group();
  readonly light = new THREE.PointLight("#ffe3a8", 0, 26, 1.6);
  private wheels: THREE.Object3D[] = [];
  private body = new THREE.Group();
  private heads: THREE.Mesh[] = [];
  private door = new THREE.Group();
  private beams: THREE.Mesh[] = [];
  constructor() {
    const f = new THREE.Group(), red = mat("#c2413a", { rough: 0.32 }), cream = mat("#f2e5c6", { rough: 0.4 }), dark = mat("#22202e", { rough: 0.4 }), lit = new THREE.MeshBasicMaterial({ color: "#ffd890" }), chrome = mat("#c9ccd8", { metal: 0.8, rough: 0.25 });
    this.obj.add(this.body); this.body.add(f);
    put(f, B, red, -4.6, 1.05, 0, [9, 1.3, 2.6]); put(f, B, cream, -4.6, 1.72, 0, [9.02, 0.12, 2.64]); put(f, B, cream, -4.6, 3.02, 0, [9, 0.4, 2.6]); put(f, B, cream, -4.6, 3.25, 0, [8.4, 0.16, 2.2]);
    for (const z of [-1.29, 1.29]) for (let i = 0; i < 6; i++) { put(f, B, lit, -8.2 + i * 1.38, 2.3, z, [1.14, 0.96, 0.03], false); put(f, B, red, -8.9 + i * 1.38, 2.3, z, [0.16, 1.1, 0.06]); }
    put(f, B, red, -9.05, 2.3, 0, [0.14, 1.1, 2.6]); put(f, B, red, -4.6, 2.3, 0, [8.6, 1.1, 0.1]);
    // The face of the bus, a bit tired as well
    put(f, B, red, -0.06, 0.95, 0, [0.2, 1.1, 2.6]); put(f, B, mat("#8fb6cc", { rough: 0.1, glow: 0.25 }), -0.04, 2.24, 0, [0.12, 1.1, 2.36]); put(f, B, red, 0, 2.25, 0, [0.14, 1.14, 0.1]);
    put(f, B, new THREE.MeshBasicMaterial({ map: drawn(256, (g, s) => { g.fillStyle = "#1a1420"; g.fillRect(0, 0, s, s); g.fillStyle = "#ffb52e"; g.font = "900 46px system-ui, sans-serif"; g.textAlign = "center"; g.textBaseline = "middle"; g.scale(1, 4.6); g.fillText("LAST ONE", s / 2, s / 9.2); }) }), 0.04, 3.04, 0, [0.06, 0.38, 1.9], false);
    put(f, B, chrome, 0.1, 0.42, 0, [0.24, 0.22, 2.7]); for (let i = 0; i < 5; i++) put(f, B, dark, 0.06, 0.72 + i * 0.09, 0, [0.06, 0.04, 1]);
    for (const z of [-0.95, 0.95]) { put(f, T, chrome, 0.06, 0.95, z, [0.27, 0.12, 0.27]).rotation.z = Math.PI / 2; const h = put(this.body, S, new THREE.MeshBasicMaterial({ color: "#fff3cf" }), 0.1, 0.95, z, [0.1, 0.2, 0.2], false); this.heads.push(h); const s = halo(2.4); s.position.set(0.35, 0.95, z); this.body.add(s); put(f, B, mat("#14101a"), 0.02, 2.98, z * 1.45, [0.5, 0.05, 0.05]); put(f, B, dark, 0.35, 2.4, z * 1.5, [0.1, 0.46, 0.24]); }
    // Tired eyebrows
    for (const z of [-0.95, 0.95]) { const b = put(f, B, dark, 0.16, 1.27, z, [0.1, 0.09, 0.62]); b.rotation.x = -Math.sign(z) * 0.28; }
    this.door.position.set(-1.1, 0, 1.33); put(this.door, B, dark, 0, 1.55, 0, [1.1, 2.4, 0.06]); put(this.door, B, lit, 0, 1.9, 0.04, [0.8, 1.3, 0.02], false); this.body.add(this.door);
    still(f);
    for (const [x, z] of [[-1.9, 1.15], [-1.9, -1.15], [-7.2, 1.15], [-7.2, -1.15]]) { const w = new THREE.Group(); w.position.set(x, 0.5, z); put(w, T, dark, 0, 0, 0, [0.5, 0.34, 0.5]).rotation.x = Math.PI / 2; put(w, T, chrome, 0, 0, Math.sign(z) * 0.16, [0.22, 0.06, 0.22]).rotation.x = Math.PI / 2; put(w, B, dark, 0, 0, Math.sign(z) * 0.2, [0.34, 0.07, 0.04]); this.obj.add(w); this.wheels.push(w); }
    // What its lights do to the road
    const pool = new THREE.Mesh(new THREE.PlaneGeometry(15, 8).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: POOL, color: "#ffdf9a", transparent: true, opacity: 0.5, depthWrite: false, blending: THREE.AdditiveBlending })); pool.position.set(7.6, 0.1, 0); this.obj.add(pool); this.beams.push(pool);
    this.light.position.set(3.4, 2.1, 0); this.obj.add(this.light);
  }
  /** The people inside, as heads behind the windows. */
  private heads_ = new THREE.Group(); private who = "";
  passengers(colors: string[]): void {
    const key = colors.join(); if (key === this.who) return; this.who = key;
    if (!this.heads_.parent) this.body.add(this.heads_);
    this.heads_.clear();
    colors.slice(0, 12).forEach((c, i) => { for (const z of i % 2 ? [-1.33] : [1.33]) { const h = put(this.heads_, S, mat(c), -7.9 + Math.floor(i / 2) * 1.38, 2.12, z, [0.26, 0.3, 0.05], false); put(this.heads_, S, mat("#1b1626"), h.position.x + 0.05, 2.16, z * 1.03, [0.14, 0.06, 0.03], false); } });
  }
  update(speed: number, angry: boolean, close: number, dt: number, now: number): void {
    for (const w of this.wheels) w.rotation.z -= (speed / 0.5) * dt;
    this.body.position.y = Math.sin(now * 9) * 0.015 * Math.min(1, speed) + (angry ? Math.abs(Math.sin(now * 21)) * 0.06 : 0);
    this.body.rotation.z = Math.sin(now * 2.1) * 0.006 + (angry ? Math.sin(now * 17) * 0.01 : 0);
    this.light.intensity = 26 + close * 40; this.light.color.set(angry ? "#ff9a7a" : "#ffe3a8");
    const blink = angry && Math.sin(now * 14) < 0; for (const b of this.beams) b.visible = !blink;
    this.door.position.x = -1.1 - (speed < 0.3 ? 0.75 : 0);
  }
}

/** A crow in the colour of its player, the small car, or what a fan holds. */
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

import * as THREE from "three";
import { play } from "../../../../core/client/audio.ts";
import { solid, software } from "../../../../core/client/device.ts";
import { el, setText } from "../../../../core/client/dom.ts";
import type { Feel } from "../../../../core/client/feel.ts";
import { clock, patch } from "../../../../core/client/shade.ts";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { Fx } from "../../schema.ts";
import type { Stagehand } from "../stage.ts";
import type { View } from "../view.ts";
import { shape } from "./pub.ts";

// What The Last Bitterbal, Cheers and One Too Many share about people: what floats above their heads, drops that fly, and guests who look on.

const page = () => (window as { minigames?: { view: View } }).minigames?.view;
/** Time that stands still for a moment, and pushes for the camera. */
export const feel = (): Feel | undefined => page()?.feel;

/** One step of the screens on top: the same as --u in the styles. */
const unit = () => Math.max(0.8, Math.min(2, Math.min(innerWidth, innerHeight) / 720));

const hits: { x: number; y: number; t: number }[] = [];
/** A hit you can see through: a small star where they touch, never two in one spot, and both of them get squashed. Returns true, for `event`. */
export function smallHit(k: Stagehand, f: Extract<Fx, { k: "hit" }>, high = 0.75): boolean {
  const now = performance.now(), mine = f.id === k.me, near = mine ? 1 : k.near(f.x, f.y) * 0.5, a = k.actor(f.id);
  if (a) { a.flash = Math.min(0.7, f.power * 0.4); if (f.power > 0.9) a.hero.act("hit"); }
  for (let i = hits.length - 1; i >= 0; i--) if (now - hits[i].t > 260) hits.splice(i, 1);
  if (hits.every((h) => Math.hypot(h.x - f.x, h.y - f.y) > 1.1) && (f.power > 0.5 || mine)) { hits.push({ x: f.x, y: f.y, t: now }); k.fx.star(f.x - Math.cos(f.a) * 0.35, high, f.y - Math.sin(f.a) * 0.35 + 0.2, Math.min(0.8, 0.45 + f.power * 0.2), "#fff0b0", 0.12); }
  feel()?.hit(Math.min(0.07, 0.04 * f.power * near)); if (mine || f.power > 1) feel()?.kick(Math.cos(f.a), Math.sin(f.a), 0.16 * f.power * near);
  play("hit", near * 0.7, f.power * 0.6); if (mine) k.fx.shake(0.1 * f.power);
  return true;
}

/** Stars that turn around the head of whoever just fell. One draw call for everybody. Set them every frame. */
export class Dizzy {
  readonly mesh: THREE.InstancedMesh; private n = 0; private o = new THREE.Object3D();
  constructor() {
    this.mesh = new THREE.InstancedMesh(shape("dizzystar", () => { const s = new THREE.Shape(); for (let i = 0; i < 10; i++) { const a = (i / 10) * 6.2832 + 0.314, r = i % 2 ? 0.45 : 1; if (i) s.lineTo(Math.cos(a) * r, Math.sin(a) * r); else s.moveTo(Math.cos(a) * r, Math.sin(a) * r); } return new THREE.ExtrudeGeometry(s, { depth: 0.3, bevelEnabled: true, bevelSize: 0.1, bevelThickness: 0.1, bevelSegments: 1 }).translate(0, 0, -0.15); }), solid({ color: "#ffd23e", emissive: "#ff9a1e", emissiveIntensity: 0.7, roughness: 0.4 }), 48);
    this.mesh.count = 0; this.mesh.frustumCulled = false; this.mesh.userData.free = () => { (this.mesh.material as THREE.Material).dispose(); this.mesh.dispose(); };
  }
  add(x: number, y: number, z: number, time: number, k = 1): void {
    for (let i = 0; i < 4 && this.n < 48; i++) { const a = time * 5 + i * 1.571; this.o.position.set(x + Math.cos(a) * 0.5, y + Math.sin(a * 2) * 0.06, z + Math.sin(a) * 0.32); this.o.rotation.set(-0.4, time * 4 + i, 0); this.o.scale.setScalar(0.13 * k); this.o.updateMatrix(); this.mesh.setMatrixAt(this.n++, this.o.matrix); }
  }
  /** After everybody was added. */
  flush(): void { this.mesh.count = this.n; this.n = 0; this.mesh.instanceMatrix.needsUpdate = true; }
}

interface Shout { root: HTMLElement; name: HTMLElement; text: HTMLElement; id: string; t: number; life: number; up: number; w: number; x: number; y: number }
/**
 * Texts above heads, never more than one for each player and never on top of each other. Names of others are hidden while you play:
 * a dot in their colour is enough, and the name comes with whatever happens to them.
 */
export class Shouts {
  private k: Stagehand;
  private box = el("div", { className: "pub-shouts" });
  private list: Shout[] = [];
  private led = ""; private since = 0; private look = 0; private crowned = "";
  private watch = new MutationObserver(() => {
    // The points of a round are announced by the stage itself, when everybody has them.
    for (const c of document.querySelectorAll<HTMLElement>(".gh-calls > .gh-call")) if (c.textContent === "You lead!") c.style.display = "none";
  });
  constructor(k: Stagehand) {
    this.k = k; document.getElementById("plates")!.append(this.box);
    const calls = document.querySelector(".gh-calls"); if (calls) this.watch.observe(calls, { childList: true });
  }
  /** Shows a text above somebody. `kind` is "good", "bad", "gold" or "", and `who` adds the name of anybody but you. */
  say(id: string, text: string, kind = "", life = 1.1, who = true): void {
    const p = this.k.state().players.get(id); if (!p) return;
    let s = this.list.find((o) => o.id === id);
    if (!s) { const name = el("small"), t = el("b"); s = { root: el("div", {}, name, t), name, text: t, id, t: 0, life, up: 0, w: 0, x: 0, y: 0 }; this.list.push(s); this.box.append(s.root); }
    s.root.className = `pub-shout ${kind}${id === this.k.me ? " mine" : ""}`; s.root.style.setProperty("--c", this.k.color(id));
    setText(s.name, who && id !== this.k.me ? p.name : ""); setText(s.text, text); s.t = 0; s.life = life; s.w = s.root.offsetWidth;
  }
  clear(): void { for (const s of this.list) s.root.remove(); this.list.length = 0; }
  /** `quiet` hides the dots too, when the picture tells the story. `inside`: nobody has to know where the others are, so no small heads at the edge of the screen. */
  update(dt: number, quiet = false, inside = false): void {
    const v = page(), s0 = this.k.state(), on = s0.phase === "playing", c = document.body.classList;
    c.toggle("pub-quiet", on); c.toggle("pub-silent", on && quiet); c.toggle("pub-inside", s0.phase === "results" || inside);
    this.crown(dt, on);
    if (!v) return;
    const u = unit(), row = 30 * u;
    for (let i = this.list.length - 1; i >= 0; i--) {
      const s = this.list[i], a = this.k.actor(s.id); s.t += dt;
      if (s.t > s.life || !a || s0.phase === "lobby") { s.root.remove(); this.list.splice(i, 1); continue; }
      const o = (a.own.tip as THREE.Vector3 | null | undefined) ?? a.hero.obj.position, at = v.toScreen(o.x, o.y + (a.own.tip ? 0.05 : (a.own.head?.[0] ?? a.hero.top) + 0.35), o.z); s.root.hidden = at.x < -30 || at.x > innerWidth + 30 || at.y < 0 || at.y > innerHeight; s.x = Math.max(s.w / 2 + 6, Math.min(innerWidth - s.w / 2 - 6, at.x)); s.y = at.y - Math.min(1, s.t * 3) * 10 * u;
    }
    // The lowest one stays where it is, and the others step up.
    this.list.sort((a, b) => b.y - a.y);
    for (let i = 0; i < this.list.length; i++) { const s = this.list[i]; if (s.root.hidden) continue; let y = s.y; for (let j = 0; j < i; j++) { const o = this.list[j]; if (o.root.hidden) continue; const oy = o.y - o.up, high = s.name.textContent || o.name.textContent ? row * 1.5 : row * 1.1; if (Math.abs(o.x - s.x) < (o.w + s.w) / 2 && Math.abs(oy - y) < high) y = oy - high; } s.up += (s.y - y - s.up) * Math.min(1, s.t < 0.05 ? 1 : dt * 14); }
    for (const s of this.list) {
      const pop = s.t < 0.12 ? 0.5 + s.t * 5.8 : s.t < 0.22 ? 1.2 - (s.t - 0.12) * 2 : 1;
      s.root.style.transform = `translate(${s.x.toFixed(1)}px, ${(s.y - s.up).toFixed(1)}px) translate(-50%, -100%) scale(${pop.toFixed(3)})`; s.root.style.opacity = String(Math.min(1, (s.life - s.t) * 5));
    }
  }
  /** A small crown on the chip of whoever leads for more than a second. */
  private crown(dt: number, on: boolean): void {
    let best = "", most = 0, twice = false; for (const [id, p] of this.k.state().players) if (p.inGame) { if (p.score > most) { most = p.score; best = id; twice = false; } else if (p.score === most) twice = true; }
    if (twice || !on) best = ""; if (best !== this.led) { this.led = best; this.since = 0; } this.since += dt; if (this.since > 1) this.crowned = best; else if (!on) this.crowned = "";
    if ((this.look -= dt) > 0) return; this.look = 0.25;
    const name = this.k.state().players.get(this.crowned)?.name; for (const r of document.querySelectorAll<HTMLElement>(".gh-board .gh-row")) r.classList.toggle("pub-first", !!name && r.querySelector(".name")?.textContent === name);
  }
  /** Who leads, once that is clear. */
  get first(): string { return this.crowned; }
  dispose(): void { this.watch.disconnect(); this.clear(); this.box.remove(); document.body.classList.remove("pub-quiet", "pub-silent", "pub-inside"); for (const r of document.querySelectorAll(".pub-first")) r.classList.remove("pub-first"); }
}

interface Drop { x: number; y: number; z: number; vx: number; vy: number; vz: number; s: number; t: number; flat: number }
/** Round drops that stretch while they fly and splat on the floor. One draw call. */
export class Drops {
  readonly mesh: THREE.InstancedMesh;
  private list: Drop[] = []; private n = 0; private o = new THREE.Object3D(); private c = new THREE.Color(); private v = new THREE.Vector3(); private up = new THREE.Vector3(0, 1, 0);
  private max: number;
  constructor(max = software ? 50 : 170) {
    this.max = max; this.mesh = new THREE.InstancedMesh(shape("drop", () => new THREE.SphereGeometry(1, 12, 9)), patch(solid({ color: "#ffffff", roughness: 0.25 }) as THREE.MeshStandardMaterial, { key: "pubdrop", end: "outgoingLight = mix(outgoingLight, diffuseColor.rgb * 1.1, .65);" }), max);
    this.mesh.frustumCulled = false; this.mesh.castShadow = false; this.mesh.setColorAt(0, this.c); this.mesh.count = 0; this.mesh.userData.free = () => { (this.mesh.material as THREE.Material).dispose(); this.mesh.dispose(); };
  }
  /** `a` is the way they go, and `cone` how wide. */
  splash(x: number, y: number, z: number, count: number, color: THREE.ColorRepresentation, o: { a?: number; cone?: number; speed?: number; up?: number; size?: number } = {}): void {
    for (let i = 0; i < count; i++) {
      const k = this.n++ % this.max, a = o.a === undefined ? Math.random() * 6.283 : o.a + (Math.random() - 0.5) * (o.cone ?? 1), s = (o.speed ?? 4) * (0.3 + Math.random() * 0.7);
      this.list[k] = { x, y, z, vx: Math.cos(a) * s, vy: (o.up ?? 4) * (0.5 + Math.random() * 0.6), vz: Math.sin(a) * s, s: (o.size ?? 0.1) * (0.5 + Math.random() ** 2), t: 1.4, flat: 0 }; this.mesh.setColorAt(k, this.c.set(color));
    }
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }
  update(dt: number): void {
    const { list, o, v } = this; let on = false;
    for (let i = 0; i < list.length; i++) {
      const d = list[i]; if (d.t <= 0) { o.position.set(0, -99, 0); o.scale.setScalar(0.001); o.updateMatrix(); this.mesh.setMatrixAt(i, o.matrix); continue; }
      on = true; d.t -= dt;
      if (d.flat) { const k = Math.max(0.001, Math.min(1, d.t / 0.35)); o.quaternion.identity(); o.position.set(d.x, 0.03, d.z); o.scale.set(d.s * 1.35 * k, d.s * 0.15, d.s * 1.35 * k); }
      else {
        d.vy -= 17 * dt; d.x += d.vx * dt; d.y += d.vy * dt; d.z += d.vz * dt; if (d.y < 0.05 && d.y > -0.6) { d.flat = 1; d.t = 0.5; }
        const long = Math.min(1.1, v.set(d.vx, d.vy, d.vz).length() * 0.09); o.quaternion.setFromUnitVectors(this.up, v.normalize()); o.position.set(d.x, d.y, d.z); o.scale.set(d.s * (1 - long * 0.25), d.s * (1 + long), d.s * (1 - long * 0.25));
      }
      o.updateMatrix(); this.mesh.setMatrixAt(i, o.matrix);
    }
    this.mesh.count = on ? list.length : 0; this.mesh.instanceMatrix.needsUpdate = true;
  }
}

export interface Person {
  x: number; y: number; z: number; turn?: number; shirt: string; legs?: string; skin?: string; hair?: string; size?: number;
  /** 0 short, 1 a bun, 2 long, 3 curls, 4 bald with a beard, 5 a cap. */
  cut?: number;
  pose?: "sit" | "stand" | "dance" | "float" | "lie";
  /** What they hold in their right hand. */
  has?: "beer" | "horn" | "book" | "pan" | "";
}
/**
 * Guests with legs, hair and a mood, all in one draw call. Their arms, heads and hips move in the shader, so they cost nothing while they look on.
 * `cheer` goes from 0 to 1 and lifts every right arm.
 */
export function crowd(list: Person[], small = false): { mesh: THREE.Mesh; cheer: { value: number } } {
  const parts: THREE.BufferGeometry[] = [], cheer = { value: 0 }, seg = small ? 8 : 12, m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
  const ball = shape(`guestball${seg}`, () => new THREE.SphereGeometry(1, seg, Math.round(seg * 0.7))), half = shape(`guesthalf${seg}`, () => new THREE.SphereGeometry(1, seg, 6, 0, 6.2832, 0, 1.75)), limb = shape(`guestlimb${seg}`, () => new THREE.CapsuleGeometry(1, 2, 3, seg)), tube = shape(`guesttube${seg}`, () => new THREE.CylinderGeometry(1, 1, 1, seg)), trunk = shape(`guesttrunk${seg}`, () => new THREE.LatheGeometry([[0.01, 0], [0.24, 0], [0.3, 0.06], [0.3, 0.2], [0.33, 0.42], [0.31, 0.58], [0.2, 0.7], [0.01, 0.74]].map(([a, b]) => new THREE.Vector2(a, b)), seg));
  list.forEach((g, n) => {
    const size = g.size ?? 1, base = new THREE.Matrix4().makeRotationY(g.turn ?? 0).scale(new THREE.Vector3(size, size, size)).setPosition(g.x, g.y, g.z), pose = g.pose ?? "stand", sit = pose === "sit", dance = pose === "dance", skin = g.skin ?? ["#f3c9a4", "#e0a883", "#a8704c", "#f7d8bd"][n % 4], hair = g.hair ?? ["#4a2c22", "#c98a3a", "#2a2028", "#8f4a26", "#d8d2cc"][n % 5], legs = g.legs ?? ["#38405e", "#5a4038", "#3e5a5a"][n % 3], cut = g.cut ?? n % 5;
    if (pose === "lie") base.multiply(new THREE.Matrix4().makeRotationZ(Math.PI / 2));
    const right = new THREE.Vector3(1, 0, 0).transformDirection(base), front = new THREE.Vector3(0, 0, 1).transformDirection(base), hip = sit ? 0.52 : pose === "float" ? 0.1 : 0.62, bounce = dance ? 0.1 : 0;
    // way: how far it swings by itself, how far for a cheer, when, and how fast.
    const add = (geo: THREE.BufferGeometry, color: string, x: number, y: number, z: number, sx: number, sy = sx, sz = sx, rx = 0, rz = 0, pivot?: [number, number, number], way: [number, number, number, number] = [0, 0, 0, 0], axis = right) => {
      // Keep the triangle indices so neighbouring faces share the same animation data.
      const p = new THREE.BufferGeometry().copy(geo), count = p.getAttribute("position").count, c = new THREE.Color(color), col = new Float32Array(count * 3), pv = new Float32Array(count * 4), ax = new Float32Array(count * 3), wy = new Float32Array(count * 4), at = new THREE.Vector3(...(pivot ?? [0, 0, 0])).applyMatrix4(base);
      for (const k of Object.keys(p.attributes)) if (k !== "position" && k !== "normal") p.deleteAttribute(k);
      p.applyMatrix4(m.compose(new THREE.Vector3(x, y, z), q.setFromEuler(e.set(rx, 0, rz)), new THREE.Vector3(sx, sy, sz)).premultiply(base));
      for (let i = 0; i < count; i++) { col.set([c.r, c.g, c.b], i * 3); pv.set([at.x, at.y, at.z, y > 0.35 || sit ? bounce : 0], i * 4); ax.set([axis.x, axis.y, axis.z], i * 3); wy.set(way, i * 4); }
      p.setAttribute("color", new THREE.BufferAttribute(col, 3)); p.setAttribute("pivot", new THREE.BufferAttribute(pv, 4)); p.setAttribute("axle", new THREE.BufferAttribute(ax, 3)); p.setAttribute("way", new THREE.BufferAttribute(wy, 4)); parts.push(p);
    };
    const ph = n * 1.7, idle = dance ? 5.6 : 1.3, H = hip, neck: [number, number, number] = [0, H + 0.72, 0], turn: [number, number, number, number] = [dance ? 0.13 : 0.06, -0.12, ph, idle];
    // Legs with shoes on the floor, or folded below a table.
    if (sit) for (const s of [-1, 1]) { add(limb, legs, s * 0.15, H + 0.02, 0.2, 0.115, 0.115, 0.115, Math.PI / 2 - 0.08); add(limb, legs, s * 0.15, 0.3, 0.42, 0.095, 0.1, 0.095); add(ball, "#2a2230", s * 0.15, 0.07, 0.48, 0.11, 0.075, 0.18); }
    else if (pose !== "float") for (const s of [-1, 1]) { const w: [number, number, number, number] = dance ? [s * 0.2, 0, ph, idle] : [0, 0, 0, 0], p: [number, number, number] = [s * 0.14, H, 0]; add(limb, legs, s * 0.14, 0.36, 0, 0.11, 0.15, 0.115, 0, s * 0.05, p, w); add(ball, "#2a2230", s * 0.16, 0.07, 0.05, 0.115, 0.075, 0.18, 0, 0, p, w); }
    add(trunk, g.shirt, 0, H - 0.02, 0, 1, 1, 0.86); if (n % 3 === 1) add(tube, "#3a2a26", 0, H + 0.09, 0, 0.305, 0.07, 0.26);
    // The right arm holds something and goes up for a toast.
    for (const s of [-1, 1]) {
      const p: [number, number, number] = [s * 0.31, H + 0.56, 0], w: [number, number, number, number] = s < 0 ? [dance ? 0.75 : 0.07, -1.65, ph, idle] : [dance ? -0.75 : 0.05, dance ? -1.4 : -0.3, ph + 1, idle], fore = dance ? 1.5 : sit || g.has ? 0.95 : 0.25;
      add(limb, g.shirt, s * 0.36, H + 0.4, 0.06, 0.085, 0.085, 0.085, -0.35, s * 0.18, p, w);
      const y = H + 0.26 - Math.cos(fore) * 0.1, z = 0.12 + Math.sin(fore) * 0.17; add(limb, skin, s * 0.38, y, z, 0.065, 0.075, 0.065, -fore, 0, p, w); const hy = y - Math.cos(fore) * 0.2, hz = z + Math.sin(fore) * 0.2; add(ball, skin, s * 0.38, hy, hz, 0.09, 0.09, 0.09, 0, 0, p, w);
      if (s > 0 || !g.has) continue;
      if (g.has === "beer") { add(tube, "#f7a51f", s * 0.38, hy + 0.1, hz + 0.09, 0.1, 0.22, 0.1, 0, 0, p, w); add(ball, "#fff6df", s * 0.38, hy + 0.22, hz + 0.09, 0.12, 0.07, 0.12, 0, 0, p, w); }
      if (g.has === "book") { add(tube, "#b8402c", s * 0.2, hy + 0.12, hz + 0.05, 0.16, 0.05, 0.22, -0.7, 0, p, w); }
      if (g.has === "pan") { add(tube, "#4a5068", s * 0.38, hy + 0.05, hz + 0.22, 0.2, 0.06, 0.2, 0, 0, p, w); add(ball, "#ffd23e", s * 0.38, hy + 0.09, hz + 0.22, 0.07, 0.03, 0.07, 0, 0, p, w); }
    }
    const hd = (geo: THREE.BufferGeometry, color: string, x: number, y: number, z: number, sx: number, sy = sx, sz = sx, rx = 0) => add(geo, color, x, H + 1.0 + y, z, sx, sy, sz, rx, 0, neck, turn);
    hd(tube, skin, 0, -0.27, 0, 0.1, 0.16, 0.1); hd(ball, skin, 0, 0, 0, 0.3, 0.32, 0.29); hd(ball, skin, 0, -0.02, 0.29, 0.06, 0.05, 0.06); for (const s of [-1, 1]) { hd(ball, "#241c2a", s * 0.11, 0.05, 0.265, 0.035, 0.05, 0.03); hd(ball, skin, s * 0.29, -0.01, 0, 0.05, 0.075, 0.05); } hd(ball, "#9a3a3a", 0, -0.13, 0.255, 0.075, dance || g.has === "beer" ? 0.04 : 0.018, 0.03);
    if (cut !== 4) hd(half, hair, 0, 0.03, -0.035, 0.33, 0.33, 0.32, -0.35); if (cut === 1) hd(ball, hair, 0, 0.36, -0.1, 0.14); if (cut === 2) { hd(limb, hair, 0, -0.14, -0.2, 0.2, 0.13, 0.12); for (const s of [-1, 1]) hd(limb, hair, s * 0.27, -0.1, -0.04, 0.08, 0.12, 0.1); } if (cut === 3) for (let i = 0; i < 8; i++) { const a = i * 0.785; hd(ball, hair, Math.cos(a) * 0.22, 0.2 + (i % 2) * 0.1, Math.sin(a) * 0.2 - 0.05, 0.13); }
    if (cut === 4) { hd(ball, hair, 0, -0.2, 0.14, 0.21, 0.16, 0.16); for (const s of [-1, 1]) hd(ball, hair, s * 0.26, 0, -0.1, 0.09, 0.14, 0.14); } if (cut === 5) { hd(half, g.shirt, 0, 0.12, -0.02, 0.34, 0.26, 0.33); hd(ball, g.shirt, 0, 0.13, 0.3, 0.2, 0.03, 0.14); }
    void front;
  });
  const geo = mergeGeometries(parts); parts.forEach((p) => p.dispose());
  const mt = patch(solid({ vertexColors: true, roughness: 0.75 }) as THREE.MeshStandardMaterial, {
    key: "pubcrowd", uniforms: { time: clock, cheer }, attributes: "attribute vec4 pivot, way; attribute vec3 axle; uniform float time, cheer; vec3 around(vec3 v, vec3 k, float a) { float c = cos(a), s = sin(a); return v * c + cross(k, v) * s + k * dot(k, v) * (1. - c); } float swing() { return way.x * sin(time * way.w + way.z) + way.y * cheer * (.86 + .14 * sin(time * 9. + way.z * 2.)); }",
    bend: "if (dot(way, way) > 0.) objectNormal = around(objectNormal, axle, swing());", move: "if (dot(way, way) > 0.) transformed = pivot.xyz + around(transformed - pivot.xyz, axle, swing()); transformed.y += pivot.w * abs(sin(time * 5.6 + pivot.x * 3.)) + cheer * .05 * abs(sin(time * 11. + pivot.x * 5.));",
  });
  const mesh = new THREE.Mesh(geo, mt); mesh.castShadow = !small; mesh.receiveShadow = true; mesh.userData.free = () => { geo.dispose(); mt.dispose(); };
  return { mesh, cheer };
}

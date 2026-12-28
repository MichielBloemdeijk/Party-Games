import * as THREE from "three";
import { el } from "../../../core/client/dom.ts";
import { colorOf } from "../../../core/client/character.ts";
import { sign } from "../../../core/client/game-signs.ts";
import type { Fx, Ship, ShipState } from "../schema.ts";
import { MODELS, ball, box, cyl, fab, free, fuse, glow, group, mesh, ring } from "./kit.ts";
import { note, plop } from "./sounds.ts";
import { rope } from "./deco.ts";

// What you see of the small things that happen in a ship, see ../moments.ts: a parcel, a sheep, a table with tea and a camera.

type V = [number, number, number];
type Spray = (at: THREE.Vector3, n: number, color: string, how: object) => void;
interface Act { obj: THREE.Object3D; /** Where the sign floats. */ top: number; tick(dt: number, t: number, f: Ship["fun"]): void }
const of = fab, KRAFT = "#c98d52", BRASS = "#d9a441";
/** What the sign above it says, and what the ship says when it starts. */
export const TELLS: Record<string, { sign: string; start: string; gone: string; icon: string }> = {
  parcel: { sign: "Parcel!", start: "Knock knock! A parcel for whoever is first.", gone: "The parcel went back. Too bad!",  icon: '<path d="M2 8h9v5H2zM13 8h9v5h-9zM3 14.500h8V22H3zM13 14.500h8V22h-8zM12 7C6 7 5 5.500 5 4c0-3 5-3 7 1 2-4 7-4 7-1 0 1.500-1 3-7 3z"/>' },
  sheep: { sign: "Catch it!", start: "A sheep is loose in the ship! Catch it!", gone: "The sheep got away.",  icon: '<path d="M6 9a4 4 0 0 1 3-4 4.500 4.500 0 0 1 7 0 4 4 0 0 1 4 4.500 4 4 0 0 1-1 7V21h-3v-3.500H10V21H7v-4a4 4 0 0 1-2-3H3.500A2.500 2.500 0 0 1 1 11.500 2.500 2.500 0 0 1 3.500 9z"/>' },
  tea: { sign: "Tea!", start: "Tea is ready! Everybody to the table.", gone: "The tea went cold.",  icon: '<path d="M3 9h14v2h1.500a3.500 3.500 0 0 1 0 7H16a6 6 0 0 1-5 3H9a6 6 0 0 1-6-6zM17 13v3h1.500a1.500 1.500 0 0 0 0-3zM6 2h2.500v5H6zM11 2h2.500v5H11z"/>' },
  photo: { sign: "Photo!", start: "Photo time! Go and stand in front of the camera.", gone: "Nobody in the picture. Next time!", icon: "photo" },
};

const MAKE: Record<string, (near: (v: V, n: number, c: string, how?: object) => void, vol: () => number) => Act> = {
  parcel: (near, vol) => {
    const card = of(KRAFT, "card"), red = of("#d8433f", "cloth"), g = group(
      mesh(box(0.56, 0.4, 0.46, 0.025), card, [0, 0.2, 0]), mesh(box(0.575, 0.012, 0.09, 0.005), of("#e8c48e", "card"), [0, 0.402, 0]),
      mesh(box(0.07, 0.408, 0.468, 0.02), red, [-0.12, 0.202, 0]), mesh(box(0.568, 0.408, 0.05, 0.02), red, [0, 0.203, -0.06]),
      mesh(box(0.17, 0.11, 0.006, 0.002), of("#fff4d6", "card"), [0.12, 0.23, 0.232], [0, 0, 0.05]), mesh(box(0.1, 0.01, 0.004, 0), "#5b5262", [0.11, 0.245, 0.237], [0, 0, 0.05]), mesh(box(0.07, 0.01, 0.004, 0), "#5b5262", [0.1, 0.22, 0.237], [0, 0, 0.05]), mesh(box(0.045, 0.05, 0.004, 0), "#4cc9f0", [0.18, 0.31, 0.234], [0, 0, 0.09]));
    const bow = group(...[-1, 1].map((s) => mesh(ring(0.075, 0.018, 20), red, [s * 0.085 - 0.12, 0.47, -0.06], [0.5, 0, s * 0.5], [1.25, 0.7, 1.6])), mesh(ball(0.036, 12), red, [-0.12, 0.44, -0.06]), ...[-1, 1].map((s) => mesh(box(0.045, 0.006, 0.2, 0.002), red, [s * 0.07 - 0.12, 0.415, 0.05], [0.12, s * 0.5, 0])));
    fuse(g); fuse(bow); const all = group(g, bow), o = group(all); let last = 0;
    return { obj: o, top: 0.95, tick: (_dt, t) => {
      const c = t % 1.5, up = c < 0.42 ? Math.sin((c / 0.42) * Math.PI) : 0, sq = c > 0.42 && c < 0.7 ? Math.sin(((c - 0.42) / 0.28) * Math.PI) * 0.16 : 0;
      all.position.y = up * 0.2; all.rotation.z = up * Math.sin(Math.floor(t / 1.5) * 2.3) * 0.22; all.scale.set(1 + sq * 0.6, 1 - sq, 1 + sq * 0.6);
      if (c > 0.42 && Math.floor(t / 1.5) !== last) { last = Math.floor(t / 1.5); note(150, 0.09, "triangle", 90, vol()); setTimeout(() => note(170, 0.08, "triangle", 100, vol()), 130); near([0, 0.04, 0], 5, "#d8c3a0", { speed: 0.8, size: 0.07, life: 0.5 }); }
    } };
  },
  sheep: (near, vol) => {
    const s = MODELS.sheep(), legs = s.children.filter((q) => Math.abs(q.position.y - 0.14) < 0.01), body = group(), bell = group(mesh(ring(0.15, 0.018, 20), of("#d8433f", "cloth"), [0, 0.57, 0.28], [0.5, 0, 0]), mesh(ball(0.045, 12), of(BRASS, "metal"), [0, 0.47, 0.41]));
    const hips = legs.map((l) => { const h = group(l); h.position.set(l.position.x, 0.28, l.position.z); l.position.set(0, -0.14, 0); return h; });
    body.add(s, bell); fuse(body); const o = group(body, ...hips); o.scale.setScalar(0.92);
    let x = 0, z = 0, gait = 0, run = 0, baa = 1;
    return { obj: o, top: 1.2, tick: (dt, t, f) => {
      const v = Math.min(5, Math.hypot(f.x - x, f.y - z) / Math.max(dt, 0.004)); x = f.x; z = f.y; run += (v - run) * Math.min(1, dt * 7); gait += dt * (4 + run * 4.2);
      const k = Math.min(1, run / 1.6); hips.forEach((h, i) => { h.rotation.x = Math.sin(gait + (i % 3 === 0 ? 0 : Math.PI)) * 0.85 * k; });
      body.position.y = Math.abs(Math.sin(gait)) * 0.1 * k; body.rotation.x = Math.sin(gait * 1) * 0.1 * k; body.rotation.z = Math.sin(gait * 0.5) * 0.08 * k + (1 - k) * Math.sin(t * 2) * 0.03;
      if ((baa -= dt) < 0) { baa = 1.6 + ((t * 7.3) % 1) * 2.4; for (let i = 0; i < 6; i++) setTimeout(() => note(i % 2 ? 430 : 500, 0.07, "sawtooth", 440, vol() * 0.5), i * 55); }
      if (k > 0.6 && Math.sin(gait) > 0.96) near([0, 0.05, -0.2], 1, "#e9dfc8", { speed: 0.6, size: 0.08, life: 0.5 });
    } };
  },
  tea: (near) => {
    const cloth = of("#f6efe0", "cloth"), blue = of("#3f7fc0", "china"), white = of("#fdf8ee", "china"), g = group(
      mesh(cyl(0.05, 0.05, 0.56, 12), of("#7a4a2a", "wood"), [0, 0.28, 0]), mesh(cyl(0.2, 0.25, 0.05, 18), of("#7a4a2a", "wood"), [0, 0.025, 0]),
      mesh(new THREE.LatheGeometry([[0.53, 0.33], [0.515, 0.42], [0.49, 0.52], [0.48, 0.585], [0.46, 0.6], [0, 0.6]].map(([x, y]) => new THREE.Vector2(x, y)), 40), cloth), mesh(new THREE.RingGeometry(0.4, 0.435, 40), of("#d8433f", "cloth"), [0, 0.603, 0], [-Math.PI / 2, 0, 0]));
    // The edge of the cloth hangs in folds.
    const cp = (g.children[2] as THREE.Mesh).geometry as THREE.BufferGeometry, P = cp.attributes.position; for (let i = 0; i < P.count; i++) { const y = P.getY(i); if (y < 0.55) { const a = Math.atan2(P.getZ(i), P.getX(i)), k = 1 + Math.sin(a * 9) * 0.05 * (0.6 - y) * 4; P.setX(i, P.getX(i) * k); P.setZ(i, P.getZ(i) * k); } } cp.computeVertexNormals();
    for (let i = 0; i < 4; i++) { const a = i * 1.571 + 0.5, x = Math.cos(a) * 0.32, z = Math.sin(a) * 0.32, c = of(["#e2574c", "#f2b632", "#4aa564", "#3f7fc0"][i], "china"); g.add(mesh(cyl(0.085, 0.05, 0.014, 20), white, [x, 0.61, z]), mesh(new THREE.LatheGeometry([[0, 0], [0.032, 0.004], [0.052, 0.05], [0.056, 0.075], [0.05, 0.07], [0.02, 0.01]].map(([u, v]) => new THREE.Vector2(u, v)), 20), c, [x, 0.618, z]), mesh(cyl(0.05, 0.05, 0.004, 18), of("#8a4b22", "china"), [x, 0.682, z]), mesh(ring(0.024, 0.007, 12), c, [x + Math.cos(a) * 0.068, 0.66, z + Math.sin(a) * 0.068], [0, -a, 0])); }
    for (let i = 0; i < 5; i++) g.add(mesh(ball(0.035, 10), of("#d99a52", "card"), [Math.cos(i * 1.26) * 0.05 + 0.02, 0.625, Math.sin(i * 1.26) * 0.05 - 0.19], [0, i, 0], [1, 0.4, 1]));
    g.add(mesh(cyl(0.12, 0.08, 0.014, 22), white, [0.02, 0.608, -0.19])); fuse(g);
    const pot = group(mesh(ball(0.13, 22), blue, [0, 0.11, 0], [0, 0, 0], [1, 0.86, 1]), mesh(ring(0.124, 0.007, 26), white, [0, 0.14, 0], [Math.PI / 2, 0, 0]), mesh(cyl(0.065, 0.075, 0.02, 18), white, [0, 0.225, 0]), mesh(ball(0.022, 10), of(BRASS, "metal"), [0, 0.248, 0]), rope([[0.1, 0.08, 0], [0.17, 0.11, 0], [0.2, 0.19, 0], [0.235, 0.21, 0]], 0.02, blue, 10, 8), rope([[-0.1, 0.17, 0], [-0.19, 0.18, 0], [-0.2, 0.09, 0], [-0.11, 0.06, 0]], 0.014, white, 12, 8));
    fuse(pot); pot.position.set(0, 0.6, 0.04); const o = group(g, pot); let puff = 0;
    return { obj: o, top: 1.35, tick: (dt, t, f) => { pot.rotation.y = t * 0.4; const pour = f.n > 0; pot.position.y += ((pour ? 0.82 : 0.6) - pot.position.y) * Math.min(1, dt * 5); pot.rotation.z += ((pour ? -0.75 : Math.sin(t * 21) * 0.02) - pot.rotation.z) * Math.min(1, dt * 6); if ((puff -= dt) < 0) { puff = 0.3; near([Math.cos(t * 0.4) * 0.22, 0.86, -Math.sin(t * 0.4) * 0.22 + 0.04], 1, "#ffffff", { speed: 0.12, up: 0.5, size: 0.05, life: 0.9, gravity: -0.4, smoke: true }); if (pour) near([Math.cos(t * 0.4) * 0.26, 0.74, -Math.sin(t * 0.4) * 0.26], 2, "#c9762f", { speed: 0.2, size: 0.045, life: 0.35, gravity: 5 }); } } };
  },
  photo: (_near, vol) => {
    const wood = of("#8a5230", "wood"), dark = of("#2b2635", "rubber"), brass = of(BRASS, "metal"), g = group(...[0.3, 2.4, 4.5].map((a) => { const q = mesh(cyl(0.016, 0.024, 1.06, 8), wood, [Math.cos(a) * 0.15, 0.5, Math.sin(a) * 0.15]); q.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(-Math.cos(a) * 0.3, 1, -Math.sin(a) * 0.3).normalize()); return q; }), mesh(cyl(0.06, 0.07, 0.05, 14), brass, [0, 1.02, 0]));
    // The box looks along +z.
    const cam = group(mesh(box(0.34, 0.3, 0.13, 0.02), wood, [0, 0.17, -0.12]), ...[0, 1, 2, 3].map((i) => mesh(box(0.27 - i * 0.025, 0.24 - i * 0.022, 0.04, 0.012), dark, [0, 0.17, -0.03 + i * 0.042])), mesh(box(0.2, 0.2, 0.03, 0.012), wood, [0, 0.17, 0.14]), mesh(cyl(0.066, 0.074, 0.09, 24), brass, [0, 0.17, 0.19], [Math.PI / 2, 0, 0]), mesh(cyl(0.05, 0.05, 0.01, 22), of("#1c2350", "china"), [0, 0.17, 0.237], [Math.PI / 2, 0, 0]), mesh(ball(0.012, 8), glow("#ffffff", 1), [0.018, 0.19, 0.242]), mesh(cyl(0.013, 0.013, 0.22, 8), brass, [0.2, 0.37, -0.08]), mesh(new THREE.CylinderGeometry(0.13, 0.035, 0.07, 22, 1, true), of("#e8e4da", "metal", { side: THREE.DoubleSide }), [0.2, 0.52, -0.05], [Math.PI / 2, 0, 0]));
    fuse(g); fuse(cam); const bulb = mesh(ball(0.035, 12), glow("#fff1c0", 1.4), [0.2, 0.52, -0.04]); const lamp = mesh(ball(0.016, 8), glow("#ff3b30", 2), [-0.12, 0.35, -0.05]); const head = group(cam, bulb, lamp); head.position.y = 1.04;
    let last = 99;
    return { obj: group(g, head), top: 1.95, tick: (_dt, t, f) => { const on = f.n > 0 && f.left <= 5; head.rotation.z = Math.sin(t * 2) * 0.03; head.scale.setScalar(on ? 1 + Math.max(0, Math.sin(t * 6.28)) * 0.05 : 1); lamp.visible = on ? t % 0.5 < 0.25 : true; if (on && f.left !== last && f.left > 0) note(f.left === 1 ? 1320 : 880, f.left === 1 ? 0.3 : 0.1, "square", undefined, 0.5 * vol()); last = f.left; } };
  },
};

export class MomentsView {
  readonly obj = new THREE.Group();
  private act: Act | null = null;
  private kind = "";
  private t = 0;
  private x = 0; private y = 0; private z = 0; private a = 0;
  private near = 1;
  private spray: Spray;
  /** The camera clicks: this many frames until the picture is taken. */
  private click = 0;
  private lens = new THREE.PerspectiveCamera(52, 1.12, 0.12, 60);
  private flash = el("div", { id: "flash" });
  private say: (text: string) => void = () => {};
  constructor(spray: Spray) { this.spray = spray; document.body.append(this.flash); }
  hear(say: (text: string) => void): void { this.say = say; }
  /** Where the sign floats, in the ship. */
  get spot(): THREE.Vector3 | null { return this.act ? new THREE.Vector3(this.x, this.z + this.act.top, this.y) : null; }
  get what(): string { return this.kind; }
  /** Somebody is going to be in the picture, so your own body has to be there. */
  get poses(): boolean { return this.kind === "photo" || this.click > 0; }

  update(ship: Ship, eye: THREE.Vector3 | null, dt: number): void {
    const f = ship.fun; this.t += dt;
    if (f.k !== this.kind) {
      if (this.act && !(this.click > 0)) { this.act.obj.removeFromParent(); free(this.act.obj); this.act = null; }
      if (this.click > 0) return;
      this.kind = f.k;
      if (f.k && MAKE[f.k]) {
        this.x = f.x; this.y = f.y; this.z = f.z; this.a = f.a; this.t = 0;
        this.act = MAKE[f.k]((at, n, c, how = {}) => { const p = new THREE.Vector3(...at).applyEuler(this.act!.obj.rotation).add(this.act!.obj.position); this.obj.localToWorld(p); this.spray(p, n, c, how); }, () => this.near);
        this.obj.add(this.act.obj);
        if (eye && f.left > 3) { this.say(TELLS[f.k].start); if (f.k === "parcel") for (const i of [0, 1, 2]) setTimeout(() => note(190, 0.09, "triangle", 90, 1.4), i * 160); else for (const [i, hz] of (f.k === "tea" ? [1568, 1318, 1568, 1318] : f.k === "sheep" ? [392, 523, 392, 523] : [659, 880, 1108]).entries()) setTimeout(() => note(hz, 0.13, "triangle"), i * 110); }
      }
    }
    if (!this.act) return;
    // The ship tells it about twenty times a second, and it goes smoothly.
    const k = Math.min(1, dt * 14), turn = Math.atan2(Math.sin(f.a - this.a), Math.cos(f.a - this.a));
    if (f.k) { this.x += (f.x - this.x) * k; this.y += (f.y - this.y) * k; this.z += (f.z - this.z) * k; this.a += turn * Math.min(1, dt * 9); }
    const o = this.act.obj, born = Math.min(1, this.t * 2.6), pop = born < 1 ? 1 + Math.sin(born * Math.PI) * 0.25 : 1;
    o.position.set(this.x, this.z, this.y); o.rotation.y = Math.PI / 2 - this.a; if (this.kind !== "sheep") o.scale.setScalar(Math.max(0.01, born * pop));
    this.near = eye ? 1 / (1 + eye.distanceTo(o.position) * 0.25) : 0;
    this.act.tick(dt, this.t, { ...f, x: this.x, y: this.y, left: f.left, n: f.n, k: f.k } as Ship["fun"]);
  }
  /** It went well, or it went away. */
  event(f: Fx & { k: "moment" }, state: ShipState, me: string): void {
    const p = new THREE.Vector3(f.x, 0.6, f.y); this.obj.localToWorld(p);
    if (f.does === "gone") { this.spray(p, 14, "#d8cfe0", { speed: 1.2, size: 0.25, life: 0.7, smoke: true }); note(420, 0.3, "triangle", 210); this.say(TELLS[f.what].gone); return; }
    for (const c of ["#ff5a5f", "#ffd166", "#4cc9f0", "#7fd069", "#ff8fc7"]) this.spray(p, 14, c, { speed: 3.4, up: 3, size: 0.09, life: 1.1, gravity: 6 });
    for (const [i, hz] of [523, 659, 784, 1047].entries()) setTimeout(() => note(hz, 0.16, "triangle"), i * 75);
    if (f.what === "sheep") for (let i = 0; i < 7; i++) setTimeout(() => note(i % 2 ? 500 : 600, 0.08, "sawtooth", 520, 0.5), i * 60);
    if (f.what === "photo") {
      this.click = 2; this.who = f.who.split(",").map((q) => ({ name: state.players.get(q)?.name ?? "", color: state.players.has(q) ? colorOf(state.players.get(q)!) : "#ffffff" })).filter((q) => q.name); this.mine = f.who.split(",").includes(me);
      this.flash.classList.remove("on"); void this.flash.offsetWidth; this.flash.classList.add("on"); plop(); note(2400, 0.05, "square", 900);
    } else if (f.what === "tea") for (let i = 0; i < 3; i++) setTimeout(() => plop(), 200 + i * 160);
  }
  private who: { name: string; color: string }[] = [];
  private mine = false;
  /** Takes the picture through the lens, right before the real one is drawn. */
  shoot(r: THREE.WebGLRenderer, scene: THREE.Scene, crew: (on: boolean) => void): void {
    if (!this.click || --this.click) return;
    const c = this.lens, o = this.act?.obj; if (!o) return;
    c.position.set(this.x, 1.3, this.y); this.obj.localToWorld(c.position); const to = new THREE.Vector3(this.x + Math.cos(this.a) * 3, 0.95, this.y + Math.sin(this.a) * 3); this.obj.localToWorld(to); c.lookAt(to); c.updateMatrixWorld();
    const w = Math.min(560, r.domElement.clientWidth, Math.floor(r.domElement.clientHeight * 1.12)), h = Math.round(w / 1.12), k = r.getPixelRatio(), size = new THREE.Vector2(); r.getSize(size);
    const tall = Math.min(h, size.y); o.visible = false; crew(true); r.setViewport(0, size.y - tall, w, h); r.setScissor(0, size.y - tall, w, tall); r.setScissorTest(true); r.render(scene, c);
    const shot = document.createElement("canvas"); shot.width = 560; shot.height = 500; shot.getContext("2d")!.drawImage(r.domElement, 0, 0, w * k, h * k, 0, 0, 560, 500);
    r.setScissorTest(false); r.setViewport(0, 0, size.x, size.y); crew(false); o.visible = true;
    if (!this.mine) return;
    const names = this.who.map((q) => q.name), card = el("div", { className: "polaroid" }, shot, el("b", {}, names.length > 3 ? `${names.slice(0, 2).join(", ")} and ${names.length - 2} more` : names.join(" and ")));
    document.querySelector(".polaroid")?.remove(); document.body.append(card); setTimeout(() => card.classList.add("off"), 5200); setTimeout(() => card.remove(), 5900);
  }
}

/** The sign that floats above it, or waits at the edge of the screen on the side where it is. */
export class MomentSign {
  private e = el("div", { id: "moment", hidden: true }); private word = el("b"); private time = el("i"); private arrow = el("s"); private kind = ""; private n = "";
  constructor(host: HTMLElement) { this.e.append(this.arrow, el("span", {}), this.word, this.time); host.append(this.e); }
  update(view: MomentsView, f: Ship["fun"] | undefined, cam: THREE.Camera, to: (v: THREE.Vector3) => THREE.Vector3, on: boolean): void {
    const at = on && f?.k ? view.spot : null; if (this.e.hidden !== !at) this.e.hidden = !at;
    if (!at || !f) return;
    if (this.kind !== f.k) { this.kind = f.k; this.e.children[1].replaceChildren(sign(TELLS[f.k].icon)); this.e.dataset.k = f.k; }
    const count = f.k === "photo" && f.n > 0 && f.left <= 5, word = count ? String(Math.max(1, f.left)) : f.k === "tea" && f.n > 0 ? "Stay!" : TELLS[f.k].sign;
    if (word !== this.n) { this.n = word; this.word.textContent = word; this.e.classList.toggle("count", count); }
    this.time.style.setProperty("--k", String(Math.min(1, f.left / 45)));
    const p = to(at), v = p.clone().applyMatrix4(cam.matrixWorldInverse), behind = v.z > -0.1, q = p.project(cam), w = innerWidth, h = innerHeight, tall = h > w;
    let x = (q.x * 0.5 + 0.5) * w, y = (0.5 - q.y * 0.5) * h; const l = 86, top = Math.max(tall ? 196 : 90, h * 0.24), low = h - (tall ? 250 : 130);
    const out = behind || x < l || x > w - l; if (out) { x = (behind ? v.x : x - w / 2) < 0 ? l : w - l; y = behind ? h * 0.42 : y; }
    this.e.dataset.side = out ? (x < w / 2 ? "l" : "r") : "";
    this.e.style.transform = `translate(${x.toFixed(1)}px, ${Math.max(top, Math.min(low, y)).toFixed(1)}px) translate(-50%, -100%)`;
  }
}

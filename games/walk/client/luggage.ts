import * as THREE from "three";
import { Ribbon, type Effects } from "../../../core/client/effects.ts";
import { bevel } from "../../../core/client/surface.ts";
import type { BusState, Case } from "../schema.ts";
import { release } from "./release.ts";
import { G, mat, paint, put, still } from "./shapes.ts";
import { tone } from "./sounds.ts";

interface Piece { body: THREE.Group; shadow: THREE.Mesh; x: number; y: number; h: number; vh: number; vx: number; vy: number; gone: number; turn: number; tip: number; tipV: number; was: number; squash: number; squashV: number; gold: boolean; big: number; /** Behind it in the air, in the colour of whoever threw it. */ trail: Ribbon | null; faint: number }
const KINDS = 4, GOLD = 4, smooth = (v: number) => { const k = Math.max(0, Math.min(1, v)); return k * k * (3 - 2 * k); };

/** Four things that people forget on a bus, and one from the crow. Each is one draw call, with the middle of its bottom at 0. */
function make(kind: number): THREE.Group {
  const g = new THREE.Group(), dark = mat("#3a2c33"), gold = mat("#ffcf4a", { rough: 0.35 }), cream = mat("#fff1d6");
  if (kind === 3) {
    // A box with holes, and somebody inside.
    const card = mat("#d9a066"), tape = mat("#f3ddb0"); put(g, bevel(0.82, 0.58, 0.6, 0.05), card, 0, 0.3, 0); put(g, bevel(0.84, 0.05, 0.62, 0.02), tape, 0, 0.58, 0); put(g, bevel(0.16, 0.6, 0.63, 0.02), tape, 0, 0.31, 0); for (const x of [-0.24, 0.24]) put(g, G.ball, dark, x, 0.36, 0.29, [0.07, 0.07, 0.03], false);
    put(g, G.ball, cream, 0.16, 0.72, 0, [0.17, 0.2, 0.16]); put(g, G.cone, mat("#ff9f1c"), 0.36, 0.7, 0, [0.05, 0.14, 0.05], false).rotation.z = -Math.PI / 2; put(g, G.ball, mat("#ef476f"), 0.14, 0.93, 0, [0.09, 0.07, 0.04], false); for (const z of [-0.1, 0.1]) put(g, G.ball, dark, 0.28, 0.77, z, 0.028, false);
  } else {
    const main = kind === GOLD ? mat("#ffc928", { glow: 0.75, rough: 0.25 }) : mat(["#2ec4b6", "#ffb52e", "#ef6f9a"][kind], { rough: 0.45 }), deep = mat(["#1a8f86", "#d98412", "#c0436f", "", "#f08c00"][kind]);
    put(g, bevel(0.92, 0.62, 0.34, 0.1), main, 0, 0.33, 0); put(g, bevel(0.94, 0.62, 0.06, 0.02), deep, 0, 0.33, 0); for (const x of [-0.27, 0.27]) put(g, bevel(0.09, 0.65, 0.37, 0.03), kind === 1 ? dark : cream, x, 0.33, 0);
    for (const x of [-0.42, 0.42]) for (const y of [0.07, 0.59]) put(g, G.ball, gold, x, y, 0, [0.07, 0.07, 0.19], false);
    put(g, bevel(0.3, 0.06, 0.09, 0.02), dark, 0, 0.74, 0); for (const x of [-0.13, 0.13]) put(g, bevel(0.05, 0.12, 0.07, 0.02), dark, x, 0.69, 0);
    put(g, G.ball, mat("#ff5a4f"), 0.02, 0.4, 0.17, [0.12, 0.12, 0.02], false); put(g, G.ball, cream, 0.02, 0.4, 0.18, [0.06, 0.06, 0.02], false);
  }
  still(g); const o = new THREE.Group(); g.scale.setScalar(1.22); o.add(g); return o;
}

/** The suitcases on the bus: they slide, somebody carries them, they fly, and in the end they lie on the road. */
export class Luggage {
  private list: Piece[] = []; private ring: THREE.Mesh;
  private deck: THREE.Object3D;
  private scene: THREE.Object3D;
  constructor(deck: THREE.Object3D, scene: THREE.Object3D) {
    this.deck = deck; this.scene = scene;
    this.ring = new THREE.Mesh(new THREE.RingGeometry(0.62, 0.76, 32).rotateX(-Math.PI / 2), paint("#ffffff", 0.9)); this.ring.userData.hero = true; this.ring.renderOrder = 2; this.ring.visible = false; deck.add(this.ring);
  }
  private piece(i: number, c: Case): Piece {
    let p = this.list[i]; if (p && p.gold === c.gold) return p; if (p) this.drop(p);
    const body = make(c.gold ? GOLD : i % KINDS), shadow = new THREE.Mesh(G.spot, paint("#140a1e", 0.34)); body.userData.hero = shadow.userData.hero = true; shadow.renderOrder = 1; shadow.scale.setScalar(0.5); this.deck.add(body, shadow);
    p = { body, shadow, x: c.x, y: c.y, h: 0, vh: 0, vx: 0, vy: 0, gone: 0, turn: i * 1.3, tip: 0, tipV: 0, was: c.up, squash: 0, squashV: 0, gold: c.gold, big: 1, trail: null, faint: 0 }; this.list[i] = p; return p;
  }
  private drop(p: Piece): void { release(p.body); p.body.removeFromParent(); p.shadow.removeFromParent(); p.trail?.dispose(); }
  /** `tint` is the colour of somebody, and `carried` says where the hands of somebody are, in the bus. `near` is the one that you can pick up now, or -1. */
  update(state: BusState, near: number, carried: (id: string) => { x: number; y: number; h: number; aim: number } | null, tint: (id: string) => string, fx: Effects, place: (x: number, y: number, h: number) => THREE.Vector3, dt: number, now: number): void {
    while (this.list.length > state.cases.length) this.drop(this.list.pop()!);
    this.ring.visible = false;
    for (let i = 0; i < state.cases.length; i++) {
      const c = state.cases[i], p = this.piece(i, c), { body } = p;
      // Large while it flies, with a line behind it.
      const air = c.fly > 0 && !c.who && !c.up; p.big += ((air ? 1.5 : 1) - p.big) * Math.min(1, dt * (air ? 26 : 12)); p.faint = air ? 1 : Math.max(0, p.faint - dt * 5);
      if (air && c.by && !p.trail) { p.trail = new Ribbon(c.gold ? "#ffd34d" : tint(c.by), 0.85, 16, 1.5); this.scene.add(p.trail.obj); } if (p.trail) { p.trail.strength = p.faint; if (p.faint > 0) { const at = place(p.x, p.y, p.h + 0.4); p.trail.add(at.x, at.y, at.z); } else { p.trail.dispose(); p.trail = null; } }
      if (c.gold && !c.up && Math.random() < dt * 7) { const at = place(p.x, p.y, p.h + 0.6); fx.burst(at.x, at.y, at.z, 1, "#ffe27a", { speed: 1.5, up: 2, size: 0.06, life: 0.6 }); }
      if (c.up > 0 && p.was <= 0) { p.gone = 0.001; p.vx = Math.max(-11, Math.min(11, c.vx || p.vx)); p.vy = p.vy || c.vy; p.vh = 2.6; }
      p.was = c.up; const hands = c.who ? carried(c.who) : null;
      if (p.gone > 0) {
        // Over the edge, and gone.
        p.gone += dt; p.vh -= 17 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.h += p.vh * dt; body.position.set(p.x, p.h, p.y); body.rotation.set(p.gone * 6, p.turn, -p.gone * 9); body.scale.setScalar(1); p.shadow.visible = false; body.visible = p.h > -1.2; if (p.gone > 1.1 || !body.visible) p.gone = 0; continue;
      }
      if (c.up > 0.42) { body.visible = p.shadow.visible = false; continue; }
      body.visible = true;
      if (hands) {
        const k = 1 - Math.exp(-26 * dt); p.x += (hands.x - p.x) * k; p.y += (hands.y - p.y) * k; p.h += (hands.h - p.h) * k; p.vh = 0; p.turn = -hands.aim; body.position.set(p.x, p.h, p.y); body.rotation.set(Math.sin(now * 13) * 0.05, p.turn, Math.sin(now * 9 + 1) * 0.07); body.scale.setScalar(1); p.shadow.visible = false; continue;
      }
      // Where it is and where it goes: the network is a moment behind.
      const far = Math.hypot(c.x - p.x, c.y - p.y) > 3, k = far || c.up > 0 ? 1 : 1 - Math.exp(-18 * dt), ox = p.x, oy = p.y; p.x += c.vx * dt; p.y += c.vy * dt; p.x += (c.x + c.vx * 0.05 - p.x) * k; p.y += (c.y + c.vy * 0.05 - p.y) * k;
      const v = Math.min(16, Math.hypot(c.vx, c.vy)); if (!far && dt > 0) { p.vx = (p.x - ox) / Math.max(dt, 0.004); p.vy = (p.y - oy) / Math.max(dt, 0.004); }
      if (c.up > 0) { p.h = (c.up / 0.42) ** 0.8 * 7; p.vh = -14; p.turn += dt * 5; }
      else if (c.fly > 0) { p.h += (1.15 - p.h) * Math.min(1, dt * 9); p.vh = -1; p.turn += dt * 22; if (Math.random() < dt * 40) { const at = place(p.x, p.y, p.h + 0.3); fx.dust(at.x, at.z, 1, { y: at.y, color: "#ffffff", alpha: 0.5 }); } }
      else if (p.h > 0 || p.vh > 0) {
        p.vh -= 24 * dt; p.h += p.vh * dt;
        if (p.h <= 0) { p.h = 0; if (p.vh < -4) { const at = place(p.x, p.y, 0.1); fx.dust(at.x, at.z, 7, { y: at.y }); tone("land", 0.35); p.squashV = -p.vh * 1.1; } p.vh = p.vh < -4 ? -p.vh * 0.28 : 0; }
      }
      // Heavy things lean back when they start, and nod when they stop.
      p.tipV += ((v > 2 ? 0.34 : 0) - p.tip) * 130 * Math.min(dt, 0.03) - p.tipV * 9 * Math.min(dt, 0.03); p.tip += p.tipV * dt; p.squashV += -p.squash * 420 * Math.min(dt, 0.03) - p.squashV * 13 * Math.min(dt, 0.03); p.squash += p.squashV * dt;
      const a = Math.atan2(c.vy, c.vx || 0.001), flying = c.fly > 0; body.position.set(p.x, p.h + Math.abs(Math.sin(p.tip)) * 0.3, p.y); body.rotation.set(flying ? 0 : -Math.sin(a) * p.tip, p.turn, flying ? p.turn * 0.4 : Math.cos(a) * p.tip); const s = Math.max(-0.4, Math.min(0.4, p.squash)); body.scale.set((1 + s * 0.5) * p.big, (1 - s) * p.big, (1 + s * 0.5) * p.big);
      if (v > 4 && !flying && p.h < 0.1 && Math.random() < dt * 22) { const at = place(p.x, p.y, 0.1); fx.dust(at.x, at.z, 1, { y: at.y, alpha: 0.5 }); }
      p.shadow.visible = true; p.shadow.position.set(p.x, 0.052, p.y); (p.shadow.material as THREE.MeshBasicMaterial).opacity = 0.36 * (1 - smooth(p.h / 7) * 0.8); p.shadow.scale.setScalar(0.46 + p.h * 0.05);
      if (i === near) { this.ring.visible = true; this.ring.position.set(p.x, 0.066, p.y); this.ring.scale.setScalar(1 + Math.sin(now * 8) * 0.06); }
    }
  }
}

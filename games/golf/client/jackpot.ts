import * as THREE from "three";
import { Clay, ball, rod } from "../../../core/client/clay.ts";
import { CUP } from "../course.ts";
import { worthOf, type Spot } from "../jackpot.ts";
import type { GolfState } from "../schema.ts";
import type { ModeDef } from "../spec.ts";
import { Cup } from "./cup.ts";
import { atEdge } from "./map.ts";
import type { View } from "./view.ts";

/** The colours of easy cups, hard ones and the jackpot, everywhere: on their flags, on the map and at the edge of the screen. The second one is for the number. */
export const TINT: readonly [string, string][] = [["#fff8ee", "#20304a"], ["#ff7a2f", "#ffffff"], ["#ffcf1f", "#5a2a00"]];
/** How high the flag of each kind is, and how large its number. */
const HIGH = [2.7, 3.5, 4.9], SIZE = [1.75, 2.2, 3.3];
/** A cup closes this long after the ball dropped in, so that you see it fall. */
const SHUT = 0.85;

/** What it pays, on a sign that always looks at you. */
class Sign {
  readonly obj: THREE.Sprite; private canvas = document.createElement("canvas"); private map: THREE.CanvasTexture; private said = -1; private kind: number; private jump = 0;
  constructor(kind: number) {
    this.kind = kind; this.canvas.width = 192; this.canvas.height = 128; this.map = new THREE.CanvasTexture(this.canvas); this.map.colorSpace = THREE.SRGBColorSpace; this.map.anisotropy = 4;
    this.obj = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.map, transparent: true, alphaTest: 0.5, fog: false, toneMapped: false })); this.obj.center.set(0.5, 0.15); this.obj.renderOrder = 4;
  }
  say(n: number): void {
    if (n === this.said) return; if (this.said >= 0) this.jump = 1; this.said = n;
    const g = this.canvas.getContext("2d")!, [back, ink] = TINT[this.kind]; g.clearRect(0, 0, 192, 128); g.lineJoin = "round";
    // A point below it shows which cup it is about.
    g.beginPath(); g.roundRect(8, 8, 176, 92, 26); g.fillStyle = back; g.strokeStyle = "#0b1030"; g.lineWidth = 9; g.stroke(); g.fill(); g.beginPath(); g.moveTo(76, 98); g.lineTo(96, 121); g.lineTo(116, 98); g.fill();
    g.fillStyle = ink; g.font = `900 ${n > 99 ? 76 : 82}px system-ui, sans-serif`; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(String(n), 96, 59); this.map.needsUpdate = true;
  }
  update(dt: number, grown: number): void { this.jump = Math.max(0, this.jump - dt * 2.5); const s = SIZE[this.kind] * grown * (1 + Math.sin(this.jump * Math.PI) * 0.3); this.obj.scale.set(Math.max(0.001, s * 1.5), Math.max(0.001, s), 1); }
  dispose(): void { this.map.dispose(); this.obj.material.dispose(); }
}

interface One { spot: Spot; cup: Cup; lid: THREE.Object3D; flag: THREE.Group; sign: Sign; open: boolean; /** 0 is closed and 1 is open. */ k: number; wait: number; up: number }
/** All cups of a field: open ones have a flag with what they pay, and closed ones a lid. */
export class Cups {
  readonly obj = new THREE.Group(); private all: One[]; private beam: THREE.Mesh; private fresh = true;
  constructor(spots: readonly Spot[]) {
    this.all = spots.map((spot) => {
      const cup = new Cup({ cup: spot }), kind = spot.kind, lid = new Clay(), pole = new Clay(), flag = new THREE.Group(), sign = new Sign(kind), high = HIGH[kind]; cup.flag.visible = false;
      lid.add(rod(CUP - 0.02, 0.12, CUP - 0.02, 28), "#8a5a34", 0, -0.06, 0); lid.add(rod(CUP * 0.62, 0.02, CUP * 0.62, 24), "#a87445", 0, 0.01, 0); lid.add(ball(10), "#6b4326", 0, 0.01, 0, { size: 0.09 });
      for (let i = 0; i < 6; i++) pole.add(rod(0.07, high / 6, 0.07, 10), i % 2 ? TINT[kind][0] : "#fff8ee", 0, (high / 6) * (i + 0.5) - 0.4, 0);
      sign.obj.position.y = high - 0.45; flag.add(pole.bake(), sign.obj); flag.position.set(spot.x, 0, spot.y); const top = lid.bake(); top.position.set(spot.x, 0, spot.y); this.obj.add(cup.obj, top, flag);
      return { spot, cup, lid: top, flag, sign, open: false, k: 0, wait: 0, up: 0 };
    });
    // Light above the jackpot, so that you find it from the other side of the field.
    const g = new THREE.CylinderGeometry(0.5, 0.95, 15, 24, 1, true).translate(0, 7.5, 0), at = g.getAttribute("position"), rgb: number[] = []; for (let i = 0; i < at.count; i++) { const v = at.getY(i) > 7 ? 0 : 0.55; rgb.push(v, v * 0.78, v * 0.2); }
    g.setAttribute("color", new THREE.Float32BufferAttribute(rgb, 3)); this.beam = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false })); this.obj.add(this.beam);
    this.obj.traverse((o) => { o.userData.own = true; });
  }
  /** `balls` is where everybody is: a flag goes up when somebody comes close. */
  update(open: number, pot: number, mode: ModeDef, balls: readonly { x: number; y: number }[], t: number, dt: number): void {
    let lit = false;
    this.all.forEach((o, i) => {
      const on = !!(open & (1 << i)), { spot } = o; if (on !== o.open) { o.open = on; o.wait = on || this.fresh ? 0 : SHUT; } if (this.fresh) o.k = +on;
      o.wait = Math.max(0, o.wait - dt); if (!o.wait) o.k = Math.max(0, Math.min(1, o.k + (on ? dt : -dt) * 3));
      const k = o.k, near = balls.some((b) => Math.hypot(b.x - spot.x, b.y - spot.y) < 3.2); o.up += ((near ? 1.5 : 0) - o.up) * Math.min(1, dt * 7);
      // It jumps out of the ground.
      const grown = on ? k * (1 + Math.sin(k * Math.PI) * 0.25) : Math.max(0, k * 2 - 1); o.flag.visible = grown > 0.01; o.flag.scale.setScalar(Math.max(0.01, grown)); o.flag.position.y = o.up + (spot.kind === 2 ? 0.12 * Math.sin(t * 3) : 0); o.sign.update(dt, 1);
      if (on || spot.kind < 2) o.sign.say(worthOf(spot, mode, pot));
      o.cup.obj.visible = k > 0.01; o.lid.visible = k < 0.99; o.lid.position.y = 0.03 - k * 1.05;
      if (spot.kind === 2 && k > 0.5 && on) { lit = true; this.beam.position.set(spot.x, 0, spot.y); }
    });
    this.beam.visible = lit; this.beam.scale.x = this.beam.scale.z = 1 + 0.12 * Math.sin(t * 2.4); this.fresh = false;
  }
  dispose(): void { for (const o of this.all) o.sign.dispose(); }
}

/** What the open cups that you don't see are worth, at the edge of the screen: always the jackpot, and the closest others. */
export class Edges {
  readonly root = document.createElement("div"); private chips: HTMLElement[] = [];
  constructor() { this.root.className = "golf-edges"; }
  update(view: View | null, state: GolfState, mode: ModeDef, me: { x: number; y: number }): void {
    const spots = view?.hole?.spots, seen: { x: number; y: number }[] = []; let n = 0; this.root.hidden = !view || !spots; if (!view || !spots) return;
    const list = spots.filter((_, i) => state.open & (1 << i)).sort((a, b) => +(b.kind === 2) - +(a.kind === 2) || Math.hypot(a.x - me.x, a.y - me.y) - Math.hypot(b.x - me.x, b.y - me.y));
    // Not on top of the map in the corner, see .golf-map.
    const map = Math.min(190, Math.max(96, Math.min(innerWidth, innerHeight) * 0.21)) + 40;
    for (const s of list) {
      if (n >= 4) break; const at = atEdge(view, s, HIGH[s.kind]); if (at && at.x < map && at.y > innerHeight - map) { if (at.x < 31) at.y = innerHeight - map; else at.x = map; } if (!at || seen.some((q) => Math.hypot(q.x - at.x, q.y - at.y) < 46)) continue;
      seen.push(at); let c = this.chips[n]; if (!c) { c = document.createElement("div"); c.append(document.createElement("i"), document.createElement("b")); this.root.append(c); this.chips.push(c); }
      c.hidden = false; c.className = ["easy", "hard", "pot"][s.kind]; c.style.translate = `${at.x.toFixed(1)}px ${at.y.toFixed(1)}px`; c.style.setProperty("--way", `${at.way.toFixed(2)}rad`); const text = String(worthOf(s, mode, state.pot)); if (c.lastChild!.textContent !== text) c.lastChild!.textContent = text; n++;
    }
    for (; n < this.chips.length; n++) this.chips[n].hidden = true;
  }
}

import * as THREE from "three";
import { play } from "../../../core/client/audio.ts";
import { Clay, ball, hoop } from "../../../core/client/clay.ts";
import { solid } from "../../../core/client/device.ts";
import { el, setText } from "../../../core/client/dom.ts";
import { hint } from "../../../core/client/pad.ts";
import { bevel } from "../../../core/client/surface.ts";
import type { Point } from "../course.ts";
import { ABOUT, against, powerOf, type Power } from "../powers.ts";
import type { Player } from "../schema.ts";

// What you see of the power-ups: the presents on the grass, what a ball looks like meanwhile, and the button.

const INK = 'stroke="#0b1030" stroke-width="3" stroke-linejoin="round"';
const ART: Record<Power, string> = {
  heavy: `<circle cx="24" cy="27" r="17" fill="#4a5374" ${INK}/><path d="M17 11h14v7H17z" fill="#8c96ba" ${INK}/><path d="M12 25a12 12 0 0 1 8-8" fill="none" stroke="#c9d1ee" stroke-width="3.500" stroke-linecap="round"/><path d="M19 27l5-5v14" fill="none" stroke="#ffd23f" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>`,
  sticky: `<path d="M5 22C5 10 14 5 24 5s19 5 19 17c0 5-1 8-1 12 0 5-6 5-6 0 0-4-4-4-4 0v6c0 5-7 5-7 0v-8c0-4-5-4-5 0v3c0 5-7 5-7 0 0-5-8-5-8-13z" fill="#6fdc3c" ${INK}/><path d="M12 19c1-5 5-8 10-8" fill="none" stroke="#e2ffc9" stroke-width="4" stroke-linecap="round"/>`,
  magnet: `<path d="M7 6h11v18a6 6 0 0 0 12 0V6h11v18a17 17 0 0 1-34 0z" fill="#ff4f5e" ${INK}/><path d="M7 6h11v8H7zM30 6h11v8H30z" fill="#fff" ${INK}/>`,
  egg: `<path d="M24 4c8 0 15 13 15 23a15 16 0 0 1-30 0C9 17 16 4 24 4z" fill="#fff3d6" ${INK}/><g fill="#ff9f43"><circle cx="19" cy="19" r="3"/><circle cx="30" cy="25" r="3.500"/><circle cx="19" cy="33" r="3.500"/></g>`,
  freeze: `<circle cx="24" cy="24" r="20" fill="#43b8f0" ${INK}/><g stroke="#fff" stroke-width="3.500" stroke-linecap="round" fill="none"><path d="M24 9v30M11 16.500l26 15M37 16.500l-26 15"/><path d="M20 11.500l4 4 4-4M20 36.500l4-4 4 4"/></g>`,
  swap: `<path d="M4 17L16 6v7h22v8H16v7z" fill="#ffd23f" ${INK}/><path d="M44 32L32 21v7H10v8h22v7z" fill="#c07bff" ${INK}/>`,
};
const TINT: Record<Power, string> = { heavy: "#aab4d6", sticky: "#8df05a", magnet: "#ff6b78", egg: "#ffd9a0", freeze: "#7fd8ff", swap: "#c79bff" };
export const tintOf = (item: number): string => TINT[powerOf(item) ?? "egg"];

// ---------------------------------------------------------------- on the grass

/** Every present of this hole. They hang a little above the grass and turn. */
export class Presents {
  readonly obj = new THREE.Group();
  private list: { at: Point; obj: THREE.Object3D; size: number }[] = []; private of: Point[] | null = null; private model: THREE.Group | null = null;
  private make(): THREE.Object3D {
    if (!this.model) {
      const c = new Clay(), paper = "#8a4dff", band = "#ffd23f";
      c.add(bevel(0.84, 0.66, 0.84, 0.07), paper, 0, 0.33, 0, { top: "#b184ff" }); c.add(bevel(0.94, 0.2, 0.94, 0.06), paper, 0, 0.7, 0, { top: "#c3a0ff" });
      c.add(bevel(0.2, 0.83, 0.97, 0.03), band, 0, 0.405, 0, { top: "#fff0a0" }); c.add(bevel(0.97, 0.83, 0.2, 0.03), band, 0, 0.405, 0, { top: "#fff0a0" });
      for (const s of [-1, 1]) c.add(hoop(0.15, 0.055, Math.PI * 2, 18), band, s * 0.17, 0.93, 0, { turn: [0, 0, s * 0.5], size: [1.2, 0.85, 1.5], top: "#fff0a0" });
      c.add(ball(12), band, 0, 0.87, 0, { size: 0.1 }); this.model = c.bake();
    }
    return this.model.clone();
  }
  /** `pads` is null when there are none in this match. Bit number i of `taken` says that one is gone for a moment. */
  update(pads: Point[] | null, taken: number, time: number, dt: number): void {
    if (pads !== this.of) { this.obj.clear(); this.of = pads; this.list = (pads ?? []).map((at) => { const obj = this.make(); this.obj.add(obj); return { at, obj, size: 0 }; }); }
    this.list.forEach((o, i) => {
      const there = !(taken & (1 << i)); o.size = there ? Math.min(1, o.size + dt * 3) : Math.max(0, o.size - dt * 9);
      const k = o.size, s = there ? k * (1 + Math.sin(k * Math.PI) * 0.4) : k; o.obj.visible = k > 0.01;
      o.obj.position.set(o.at.x, 0.2 + 0.1 * Math.sin(time * 2.6 + i * 1.7), o.at.y); o.obj.rotation.y = time * 1.1 + i; o.obj.scale.setScalar(Math.max(0.01, s * 1.1));
    });
  }
}

// ---------------------------------------------------------------- on a ball

let stuff: { iron: THREE.Material; egg: THREE.Material; goo: THREE.Material; ice: THREE.Material; puddle: THREE.Material; blob: THREE.BufferGeometry; cube: THREE.BufferGeometry; round: THREE.BufferGeometry } | null = null;
function parts() {
  if (stuff) return stuff;
  const c = document.createElement("canvas"); c.width = 256; c.height = 128; const g = c.getContext("2d")!; g.fillStyle = "#fff3d6"; g.fillRect(0, 0, 256, 128); g.fillStyle = "#ff9f43";
  for (const [x, y, r] of [[20, 40, 11], [70, 78, 14], [120, 36, 12], [165, 84, 13], [215, 48, 14], [40, 100, 9], [100, 108, 9], [190, 20, 9]]) { g.beginPath(); g.ellipse(x, y, r, r * 0.9, 0, 0, 7); g.fill(); }
  const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace;
  // Drops that hang from the ball, all around.
  const goo = new Clay(); for (let i = 0; i < 9; i++) { const a = (i / 9) * Math.PI * 2 + (i % 2) * 0.2, low = 0.25 + (i % 3) * 0.16; goo.add(ball(10), "#ffffff", Math.cos(a) * 0.86, -low, Math.sin(a) * 0.86, { size: [0.26, 0.42, 0.26] }); } goo.add(ball(18), "#ffffff", 0, 0.05, 0, { size: [1.12, 0.95, 1.12] });
  return (stuff = {
    iron: solid({ color: "#3d4562", roughness: 0.28, metalness: 0.75 }), egg: solid({ map, roughness: 0.35 }), blob: goo.shape(), cube: bevel(2.5, 2.2, 2.5, 0.3), round: new THREE.CircleGeometry(1, 36).rotateX(-Math.PI / 2),
    goo: solid({ color: "#62d92e", roughness: 0.12, transparent: true, opacity: 0.72, depthWrite: false }), ice: solid({ color: "#a9e6ff", roughness: 0.08, transparent: true, opacity: 0.42, depthWrite: false }), puddle: solid({ color: "#d2f4ff", roughness: 0.06, transparent: true, opacity: 0.75, depthWrite: false }),
  });
}
/** What lies around the ball of one player. It is only made for whoever needs it. */
export class Coat {
  private goo?: THREE.Mesh; private ice?: THREE.Mesh; private puddle?: THREE.Mesh; private root: THREE.Object3D; private shown = 0;
  constructor(root: THREE.Object3D) { this.root = root; }
  /** Changes the look of `b`, after its size and colour are set. `r` is how large it is, and `t` the clock of the hole. */
  dress(p: Player, b: THREE.Mesh, r: number, t: number, dt: number): void {
    const s = parts(), sticky = p.sticky > 0, cold = p.frost > t, hang = (o: THREE.Mesh | undefined, g: THREE.BufferGeometry, m: THREE.Material) => { if (!o) { o = new THREE.Mesh(g, m); this.root.add(o); } return o; };
    if (p.heavy > t) { b.material = s.iron; b.scale.setScalar(r * 1.18); b.position.y = r * 1.18; }
    if (p.egg > t) { b.material = s.egg; b.scale.set(r * 0.92, r * 1.32, r * 0.92); b.position.y = r * 1.1; }
    if (sticky || this.goo) { const o = (this.goo = hang(this.goo, s.blob, s.goo)); o.visible = sticky; o.position.y = r; o.scale.setScalar(r * 1.04); }
    this.shown = Math.max(0, Math.min(1, this.shown + (cold ? dt : -dt) * 4));
    if (cold || this.ice) {
      const o = (this.ice = hang(this.ice, s.cube, s.ice)), w = (this.puddle = hang(this.puddle, s.round, s.puddle)); o.visible = w.visible = this.shown > 0; o.position.y = r * 1.1; o.scale.setScalar(Math.max(0.01, r * this.shown)); w.position.y = 0.03; w.scale.setScalar(Math.max(0.01, 0.85 * this.shown));
    }
  }
}

// ---------------------------------------------------------------- the button

const NEW = 4200;
/** At the bottom right, under a thumb. It only takes the touches on itself, so you can pull right next to it. */
export class PowerButton {
  private button = el("button", { type: "button", className: "gp-power" }); private note = el("div", { className: "gp-note" }); private root = el("div", { className: "gp-hold" }, this.note, this.button);
  private pic = el("i", { className: "pic" }); private word = el("b"); private key = el("kbd"); private item = 0; private since = 0; private asked = false; private sorry = false; private now = false; private target: string | null = null;
  constructor() {
    this.root.hidden = true; this.button.append(this.pic, this.word, this.key); document.getElementById("hud")!.prepend(this.root);
    this.button.addEventListener("pointerdown", (e) => { e.preventDefault(); if (e.button > 0) return; this.press(); });
    // Somebody who gets here with the keyboard. A touch has already done it.
    this.button.addEventListener("click", (e) => { if (!e.detail) this.press(); });
  }
  press(): void {
    if (this.root.hidden || !this.item) return;
    if (this.now) { this.asked = true; return; }
    play("chip", 0.7); this.button.classList.remove("no"); void this.button.offsetWidth; this.button.classList.add("no"); this.since = performance.now(); this.tell(true);
  }
  /** True once after you pressed it. */
  take(): boolean { const a = this.asked && this.now; this.asked = false; return a; }
  /** `failed`: you pressed it, and there is nobody. */
  private tell(failed = false): void {
    const power = powerOf(this.item); if (!power) return;
    this.sorry = failed;
    this.note.replaceChildren(el("b", {}, ABOUT[power].name), el("span", {}, failed ? (power === "swap" ? "Wait until you both lie still" : "Nobody to hit right now") : ABOUT[power].about));
  }
  /** `who` is the name of whoever it hits, and null when there is nobody. */
  update(item: number, who: string | null, able: boolean, touch: boolean): void {
    const power = able ? powerOf(item) : null; this.root.hidden = !power; if (!power) { this.item = 0; this.asked = false; return; }
    const now = !against(power) || who !== null;
    if (item !== this.item) { this.item = item; this.since = performance.now(); this.target = null; this.now = now; this.pic.innerHTML = `<svg viewBox="0 0 48 48" aria-hidden="true">${ART[power]}</svg>`; this.root.style.setProperty("--p", TINT[power]); this.root.classList.remove("in"); void this.root.offsetWidth; this.root.classList.add("in"); this.button.classList.remove("no"); this.tell(); }
    // Now there is somebody.
    if (now && this.sorry) this.tell();
    this.now = now; const word = against(power) ? who ?? "Nobody" : "Use it"; if (word !== this.target) { this.target = word; this.word.textContent = word; this.button.setAttribute("aria-label", `${ABOUT[power].name}: ${word}`); }
    this.button.classList.toggle("off", !now); this.key.hidden = touch; setText(this.key, hint("E")); this.note.classList.toggle("gone", performance.now() - this.since > NEW);
  }
}

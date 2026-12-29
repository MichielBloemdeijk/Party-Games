import * as THREE from "three";
import { el } from "../../../core/client/dom.ts";
import { roundMusic } from "../../../core/client/round-music.ts";
import { urgency } from "../../../core/client/round-score.ts";
import { C, PARTS, isPart } from "../parts.ts";
import type { Fx, Ship, ShipState } from "../schema.ts";
import { LAMPS } from "./craft.ts";
import { cyl, fab, fuse, group, mesh, ring } from "./kit.ts";
import { note, plop } from "./sounds.ts";

// What people do together in an evening, see ../evening.ts: a star for everything they catch, on the big screen and for a moment on yours, and a party
// for enough of them. Then the lamps go down, a ball of mirrors comes out of the ceiling, and at the end there is a new room for everybody.

/** For the big screen on the bridge. */
export const eve = { n: 0, of: 0, left: 0, stamp: 0 };
const STAR = "M12 1.6l3.1 6.6 7.2.9-5.3 5 1.4 7.1L12 17.7 5.6 21.2 7 14.1 1.7 9.1l7.2-.9z", BOX = "M3 8h8v4H3zM13 8h8v4h-8zM4 13.5h7V22H4zM13 13.5h7V22h-7zM12 7C6 7 5 5.5 5 4c0-3 5-3 7 1 2-4 7-4 7-1 0 1.5-1 3-7 3z";
const PATHS = typeof Path2D === "undefined" ? null : { star: new Path2D(STAR), box: new Path2D(BOX) };
const COLORS = ["#ff5a5f", "#ffd166", "#4cc9f0", "#7fd069", "#ff8fc7"];

/** The row of stars, painted on a screen. */
export function stars(g: CanvasRenderingContext2D, x: number, y: number, size: number): void {
  if (!PATHS) return;
  for (let i = 0; i <= eve.of; i++) {
    const on = i < eve.n || eve.left > 0, last = i === eve.of, r = size * (last ? 0.62 : 0.5), cx = x + i * size * 1.16 + size / 2 + (last ? size * 0.18 : 0), cy = y + size / 2;
    g.fillStyle = on ? "#ffc94d" : "#12204c"; g.beginPath(); g.arc(cx, cy, r, 0, 7); g.fill(); g.strokeStyle = on ? "#fff3cf" : last ? "#ffc94d" : "#4a63a8"; g.lineWidth = size * 0.045; g.setLineDash([size * 0.11, size * 0.075]); g.beginPath(); g.arc(cx, cy, r * 0.84, 0, 7); g.stroke(); g.setLineDash([]);
    g.save(); const k = (r * 1.12) / 12; g.translate(cx - 12 * k, cy - 12 * k); g.scale(k, k); g.fillStyle = on ? "#8a4b00" : last ? "#ffc94d" : "#33498a"; g.fill(last ? PATHS.box : PATHS.star); g.restore();
  }
}
/** What the screen says next to them. */
export const wish = (): [string, string] => { const n = eve.of - eve.n; return [n === 1 ? "One more star" : `${n} more stars`, "and there is a party for everybody"]; };

type Spray = (at: THREE.Vector3, n: number, color: string, how: object) => void;
const svg = (d: string) => { const s = document.createElementNS("http://www.w3.org/2000/svg", "svg"), p = document.createElementNS(s.namespaceURI, "path"); s.setAttribute("viewBox", "0 0 24 24"); p.setAttribute("d", d); s.append(p); return s; };
// Four chords, a bass that walks and a tune on top, in steps of an eighth.
const BASS = [131, 131, 196, 131, 110, 110, 165, 110, 175, 175, 131, 175, 196, 196, 147, 196], CHORD = [[523, 659, 784], [440, 523, 659], [440, 523, 698], [494, 587, 784]];
const TUNE = [784, 0, 659, 784, 0, 880, 784, 0, 659, 0, 523, 659, 0, 784, 659, 0, 698, 0, 880, 698, 0, 1047, 880, 0, 784, 0, 988, 784, 988, 0, 1175, 0], STEP = 0.235;

export class EveningView {
  /** How far the party is on, 0 to 1. */
  on = 0;
  readonly obj = new THREE.Group();
  private balls: THREE.Group[] = [];
  private spray: Spray;
  private t = 0; private step = -1; private rain = 0; private off = 0; private hurry = 0;
  private row = el("div", { id: "eve", hidden: true }); private title = el("div", { id: "party", hidden: true }, el("b", {}, "PARTY!"));
  /** A picture of a room, from pictures.ts. */
  picture: (part: string) => HTMLElement | null = () => null;
  constructor(spray: Spray) { this.spray = spray; document.body.append(this.row, this.title); }

  private build(): void {
    const glass = new THREE.MeshStandardMaterial({ color: "#eef2ff", metalness: 0.9, roughness: 0.15, flatShading: true, emissive: "#8a7fd0", emissiveIntensity: 0.4 }), orb = new THREE.IcosahedronGeometry(0.2, 4);
    for (let i = 0; i < LAMPS.balls.value.length; i++) { const top = group(mesh(cyl(0.008, 0.008, 1.4, 5), fab("#cfd6e2", "metal"), [0, 0.92, 0]), mesh(ring(0.05, 0.012, 14), fab("#d9a441", "metal"), [0, 0.21, 0], [Math.PI / 2, 0, 0])); fuse(top); const b = group(mesh(orb, glass), top); b.visible = false; this.balls.push(b); this.obj.add(b); }
  }
  /** `at` is where you are in your ship, or null when you are not in it. */
  update(state: ShipState, ship: Ship, at: { x: number; y: number } | null, dt: number, quiet: boolean): void {
    const e = state.eve; if (!e) return;
    if (e.n !== eve.n || e.of !== eve.of || e.left !== eve.left) { if (e.n !== eve.n || e.of !== eve.of || !e.left !== !eve.left) eve.stamp++; eve.n = e.n; eve.of = e.of; eve.left = e.left; }
    const goal = e.left > 0 && at ? 1 : 0; this.on += (goal - this.on) * Math.min(1, dt * 1.4); if (!goal && this.on < 0.004) this.on = 0;
    if (this.off && (this.off -= dt) <= 0) { this.off = 0; this.row.classList.remove("in"); } if (this.hurry && (this.hurry -= dt) <= 0) { this.hurry = 0; this.title.hidden = true; }
    this.obj.visible = this.on > 0; if (!this.on) { this.step = -1; this.t = 0; return; }
    this.t += dt;
    // The room that you are in has the first ball. A disco has one already.
    if (!this.balls.length) this.build();
    const B = LAMPS.balls.value, rooms = this.rooms; rooms.length = 0;
    for (const r of ship.rooms.values()) rooms.push({ x: r.x * C, y: r.y * C, own: r.part === "disco" || r.theme === 4, bridge: r.part === "bridge", d: at ? Math.hypot(r.x * C - at.x, r.y * C - at.y) : 0 });
    rooms.sort((a, b) => a.d - b.d); const drop = 1 - (1 - Math.min(1, this.on * 1.15)) ** 3;
    for (let i = 0; i < B.length; i++) { const r = rooms[i], b = this.balls[i]; b.visible = !!r && !r.own; if (!r) { B[i].w = 0; continue; } const y = r.y - (r.bridge ? 1.1 : 0); /* Not in front of the big screen. */ B[i].set(r.x, 2.32, y, this.on); b.position.set(r.x, 2.95 - drop * 0.8 + Math.sin(this.t * 1.3 + i) * 0.012, y); b.rotation.y = this.t * 0.7 + i; }
    if (!at || !goal) return;
    // Confetti out of the ceiling around you.
    if ((this.rain -= dt) <= 0) { this.rain = this.t < 3 ? 0.09 : 0.32; const p = new THREE.Vector3(at.x + (Math.random() - 0.5) * 3.4, 2.35, at.y + (Math.random() - 0.5) * 3.4); this.obj.localToWorld(p); this.spray(p, 5, COLORS[Math.floor(Math.random() * 5)], { speed: 0.9, up: 0.2, size: 0.055, life: 1.9, gravity: 1.5 }); }
    const s = Math.floor(this.t / STEP); if (s === this.step || quiet || !roundMusic.allowed()) return; this.step = s;
    const play = (hz: number, time: number, type: OscillatorType, to?: number, near?: number) => note(hz, time, type, to, near, "music");
    const bar = Math.floor(s / 8) % 4, b = BASS[Math.floor((s % 32) / 2)]; if (s % 2 === 0) { play(b, 0.2, "triangle", b, 0.9); play(120, 0.09, "sine", 46, 0.9); } else for (const hz of CHORD[bar]) play(hz, 0.07, "triangle", hz, 0.22);
    const rush = urgency(e.left);
    if (rush === 2 || (rush && s % 2)) play(CHORD[bar][s % 3] / 2, 0.18, "triangle", undefined, 0.42);
    const hz = TUNE[s % 32]; if (hz && s >= 16) play(hz, 0.16, "triangle", hz, 0.5); if (s % 4 === 2) play(5200, 0.03, "square", 3800, 0.18);
  }
  private rooms: { x: number; y: number; own: boolean; bridge: boolean; d: number }[] = [];

  event(f: Fx & { k: "party" }): void {
    if (f.does === "gift") { this.gift(f.what); return; }
    this.row.replaceChildren(...Array.from({ length: eve.of || f.n }, (_, i) => { const s = el("i", { className: i < f.n ? i === f.n - 1 ? "on new" : "on" : "" }); s.append(svg(STAR)); return s; }), (() => { const s = el("i", { className: "box" }); s.append(svg(BOX)); return s; })());
    if (f.does === "star") { this.row.hidden = false; void this.row.offsetWidth; this.row.classList.add("in"); this.off = 3.6; setTimeout(() => { plop(); for (const [i, hz] of [784, 988, 1175].entries()) setTimeout(() => note(hz * (1 + f.n * 0.06), 0.14, "triangle"), i * 70); }, 420); return; }
    this.title.hidden = false; this.hurry = 3.4; for (const [i, hz] of [523, 523, 659, 784, 1047].entries()) setTimeout(() => note(hz, 0.2, "triangle"), i * 110);
  }
  private gift(what: string): void {
    const part = isPart(what) ? PARTS[what] : null, pic = part && this.picture(what), card = el("div", { id: "gift" }, el("small", {}, "For everybody"), ...(pic ? [pic] : [(() => { const s = svg(STAR); return s; })()]), el("b", {}, part ? part.name : "A new sticker"), el("span", {}, part ? "A new room. Tap Build." : "It is in your sticker book."));
    document.getElementById("gift")?.remove(); document.body.append(card); for (const [i, hz] of [659, 784, 988, 1319].entries()) setTimeout(() => note(hz, 0.24, "triangle"), i * 95); setTimeout(() => card.classList.add("off"), 6400); setTimeout(() => card.remove(), 7000);
  }
}

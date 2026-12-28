import * as THREE from "three";
import { el, setText } from "../../../../core/client/dom.ts";
import { sign, type Sign } from "../../../../core/client/game-signs.ts";
import { clock } from "../../../../core/client/shade.ts";

// What the games with a show have in common: their own clock and words, beams of light, and drawn faces for a big screen.

/** A clock, a line of text below it and a word in the middle, dressed like the rest of the screen on top of a game. */
export class Board {
  private time = el("b"); private box = el("div", { className: "gh-clock", hidden: true });
  private line = el("div", { className: "gh-line", hidden: true });
  private calls = el("div", { className: "gh-calls" });
  private last = -1; private left = 0; private call_: HTMLElement | null = null;
  /** `top` = where the words are. `low` = the line of text goes near the bottom. */
  constructor(icon: Sign | (string & {}), top = "", private low = false) {
    this.box.append(sign(icon), this.time); if (top) this.calls.style.top = top;
    (document.getElementById("gh") ?? document.body).append(this.box, this.line, this.calls);
  }
  /** Pass null to hide the clock. `late` makes it red. */
  clock(text: string | null, whole = 0, late = false): void {
    this.box.hidden = text === null; if (text === null) return;
    setText(this.time, text); this.box.classList.toggle("late", late);
    if (whole !== this.last) { this.last = whole; if (late) { this.box.classList.remove("beat"); void this.box.offsetWidth; this.box.classList.add("beat"); } }
  }
  /** The line. It makes room for a big word. */
  say(text: string): void { if (this.call_) text = ""; this.line.hidden = !text; if (text && this.line.textContent !== text) { setText(this.line, text); this.line.classList.remove("new"); void this.line.offsetWidth; this.line.classList.add("new"); } }
  /** One big word, with a short line below it. A new one takes the place of the old one. */
  call(big: string, small = "", color = "", seconds = 1.2, icon?: Sign): void {
    this.call_?.remove(); const e = (this.call_ = el("div", { className: "gh-call" })), b = el("b", {}, big); if (color) b.style.setProperty("--c", color);
    if (icon) { const i = sign(icon); i.style.cssText = `font-size:calc(74 * var(--u));color:${color || "var(--accent)"};filter:drop-shadow(0 .06em 0 var(--ink)) drop-shadow(0 0 .04em var(--ink))`; e.append(i); }
    e.append(b); if (small) e.append(el("span", {}, small)); this.calls.append(e); this.left = seconds;
  }
  hush(): void { this.left = 0; this.call_?.remove(); this.call_ = null; }
  update(dt: number): void { if (this.low) this.line.style.top = innerWidth > innerHeight ? "86%" : "76%"; if (!this.call_) return; this.left -= dt; if (this.left < 0.2) this.call_.classList.add("off"); if (this.left < 0) this.hush(); }
  dispose(): void { this.box.remove(); this.line.remove(); this.calls.remove(); }
}

/** A beam of light in air with some smoke in it. It starts at its own origin and goes along +y. */
export function beam(long: number, wide: number, color: string, power = 0.3): THREE.Mesh {
  const g = new THREE.ConeGeometry(wide, long, 28, 1, true).translate(0, -long / 2, 0).rotateX(Math.PI), m = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { time: clock, c: { value: new THREE.Color(color).multiplyScalar(power) }, on: { value: 1 } },
    vertexShader: `varying float h; varying vec3 n, v; varying vec3 q; void main() { q = position; h = position.y / ${long.toFixed(1)}; vec4 m = modelViewMatrix * vec4(position, 1.); n = normalize(normalMatrix * normal); v = normalize(-m.xyz); gl_Position = projectionMatrix * m; }`,
    fragmentShader: "varying float h; varying vec3 n, v, q; uniform vec3 c; uniform float time, on; void main() { float k = pow(abs(dot(n, v)), 2.) * pow(1. - h, 1.5) * (.85 + .15 * sin(q.y * .9 + q.x + time * .7)); gl_FragColor = vec4(c * k * on, 0.); }",
  });
  const o = new THREE.Mesh(g, m); o.frustumCulled = false; o.userData.free = () => { g.dispose(); m.dispose(); }; o.renderOrder = 7;
  return o;
}

export type Face = "smile" | "laugh" | "shock" | "sad";
/** The head of a player, drawn on paper: their colour, a visor and two eyes. `nose` is as long as you like. */
export function face(g: CanvasRenderingContext2D, x: number, y: number, r: number, color: string, how: Face, nose = 0, way = 1): void {
  const dot = (c: string, dx: number, dy: number, w: number, h = w) => { g.fillStyle = c; g.beginPath(); g.ellipse(x + dx * r, y + dy * r, w * r, h * r, 0, 0, 7); g.fill(); };
  g.lineJoin = g.lineCap = "round"; dot("#0b1030", 0, 0, 1.12); dot(color, 0, 0, 1); g.save(); g.globalAlpha = 0.28; dot("#ffffff", -0.3, -0.62, 0.42, 0.2); g.restore();
  g.fillStyle = "#101634"; g.beginPath(); g.roundRect(x - 0.76 * r, y - 0.42 * r, 1.52 * r, 0.92 * r, 0.4 * r); g.fill();
  g.strokeStyle = g.fillStyle = "#e8fbff"; g.lineWidth = r * 0.13;
  for (const s of [-1, 1]) {
    const ex = x + s * 0.34 * r, ey = y - 0.02 * r; g.beginPath();
    if (how === "laugh") { g.moveTo(ex - 0.17 * r, ey + 0.08 * r); g.lineTo(ex, ey - 0.13 * r); g.lineTo(ex + 0.17 * r, ey + 0.08 * r); g.stroke(); }
    else if (how === "shock") { g.arc(ex, ey, 0.2 * r, 0, 7); g.stroke(); }
    else if (how === "sad") { g.moveTo(ex - 0.15 * r, ey - 0.13 * r); g.lineTo(ex + 0.15 * r, ey + 0.13 * r); g.moveTo(ex + 0.15 * r, ey - 0.13 * r); g.lineTo(ex - 0.15 * r, ey + 0.13 * r); g.stroke(); }
    else { g.ellipse(ex, ey, 0.11 * r, 0.2 * r, 0, 0, 7); g.fill(); }
  }
  if (nose > 0) { const ny = y + 0.24 * r, tip = x + way * (0.2 + nose) * r; g.strokeStyle = "#0b1030"; g.lineWidth = r * 0.34; g.beginPath(); g.moveTo(x, ny); g.lineTo(tip, ny); g.stroke(); g.strokeStyle = "#ffb37f"; g.lineWidth = r * 0.22; g.beginPath(); g.moveTo(x, ny); g.lineTo(tip, ny); g.stroke(); g.fillStyle = "#0b1030"; g.beginPath(); g.arc(tip, ny, r * 0.25, 0, 7); g.fill(); g.fillStyle = "#ff4b3e"; g.beginPath(); g.arc(tip, ny, r * 0.19, 0, 7); g.fill(); }
}

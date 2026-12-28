import { el } from "../../../core/client/dom.ts";

/**
 * The way from one page to the other. The camera flies into the light of a hatch until that fills the screen, there the pages change,
 * and then the same light opens as a round door on the other side. For a planet it is a dive through clouds.
 */
export type Way = "door" | "cloud";
interface Puff { a: number; at: number; big: number; turn: number }
const FILL = 0.44, OPEN = 0.62, ease = (t: number) => t * t * (3 - 2 * t), clamp = (v: number) => Math.min(1, Math.max(0, v));
export class Gate {
  private box = el("canvas", { id: "gate", hidden: true }); private x = this.box.getContext("2d")!;
  private state: "" | "fill" | "open" = ""; private t = 0; private way: Way = "door"; private out = false; private cut: (() => void) | null = null; private after: (() => void) | null = null;
  private puffs: Puff[] = Array.from({ length: 70 }, (_, i) => { const r = (k: number) => { const v = Math.sin(i * 12.99 + k * 78.2) * 43758.5; return v - Math.floor(v); }; return { a: r(1) * 6.283, at: r(2), big: 0.35 + r(3) * 0.75, turn: r(4) * 6 }; });
  private puff: HTMLCanvasElement | null = null;
  constructor() { document.body.append(this.box); }
  /** Where on the screen the light is, as parts of its size. */
  x0 = 0.5; y0 = 0.5;
  get busy(): boolean { return this.state !== ""; }
  /** `out` is the way back: the door closes first, and the light goes away after. `cut` is the moment that nobody can see what changes. */
  go(way: Way, out: boolean, cut: () => void, after?: () => void): void {
    // In the middle of another one: the light is there already, or it goes there from where it is.
    if (this.state) { const old = this.cut; this.cut = null; if (this.state === "fill") old?.(); this.after?.(); }
    this.way = way; this.out = out; this.cut = cut; this.after = after ?? null; this.t = 0; this.state = "fill"; this.box.hidden = false;
    this.box.width = Math.round(innerWidth * 0.75); this.box.height = Math.round(innerHeight * 0.75);
  }
  update(dt: number): void {
    if (!this.state) return;
    // A page that wakes up can take a moment. The picture goes on where it was.
    this.t += Math.min(dt, 0.034) / (this.state === "fill" ? (this.out ? OPEN * 0.72 : FILL) : this.out ? FILL * 1.2 : OPEN);
    if (this.state === "fill" && this.t >= 1) { this.draw(1, this.out ? "door" : "glow"); this.state = "open"; this.t = -0.12; const f = this.cut; this.cut = null; f?.(); return; }
    if (this.state === "open" && this.t >= 1) { this.state = ""; this.box.hidden = true; const f = this.after; this.after = null; f?.(); return; }
    const t = clamp(this.t);
    if (this.state === "fill") this.draw(this.out ? 1 - t : t, this.out ? "door" : "glow"); else this.draw(this.out ? 1 - t : t, this.out ? "glow" : "door");
  }
  private draw(t: number, what: "glow" | "door"): void {
    const { x } = this, W = this.box.width, H = this.box.height, door = what === "door", cx = W * (door ? 0.5 : this.x0), cy = H * (door ? 0.5 : this.y0), long = Math.hypot(W, H) / 2, low = Math.min(W, H);
    x.globalCompositeOperation = "source-over"; x.globalAlpha = 1; x.clearRect(0, 0, W, H);
    if (this.way === "cloud") { this.clouds(what === "glow" ? t : 1 - t, what === "glow" ? t * 0.6 : 0.6 + t * 0.6, W, H, long); return; }
    if (what === "glow") {
      // The light of the hatch comes at you.
      const k = ease(t), r = Math.max(1, long * (0.05 + 1.9 * k * k)), g = x.createRadialGradient(cx, cy, 0, cx, cy, r);
      g.addColorStop(0, "#fff8e6"); g.addColorStop(0.45, "#ffe6b0"); g.addColorStop(0.75, "#ffb765cc"); g.addColorStop(1, "#ff9a4d00");
      x.globalAlpha = clamp(t * 5); x.fillStyle = g; x.fillRect(0, 0, W, H);
      x.globalAlpha = ease(clamp((t - 0.66) / 0.3)); x.fillStyle = "#ffeec6"; x.fillRect(0, 0, W, H);
      return;
    }
    // A round door opens in the light: a metal rim with bolts, and through it you see the other side.
    const k = ease(clamp(t)), r = long * 1.12 * k * k + low * 0.12 * k, w = low * (0.05 + 0.09 * k), g = x.createRadialGradient(cx, cy, r, cx, cy, r + long * 0.9);
    g.addColorStop(0, "#ffe2a4"); g.addColorStop(0.3, "#ffeec6"); g.addColorStop(1, "#fff6e0"); x.fillStyle = g; x.fillRect(0, 0, W, H);
    if (r < 2) return;
    const ring = (a: number, b: number, c: string | CanvasGradient) => { x.beginPath(); x.arc(cx, cy, b, 0, Math.PI * 2); x.moveTo(cx + a, cy); x.arc(cx, cy, a, 0, Math.PI * 2, true); x.fillStyle = c; x.fill(); }, metal = x.createLinearGradient(0, cy - r, 0, cy + r);
    metal.addColorStop(0, "#f3f6ff"); metal.addColorStop(0.5, "#8d98b8"); metal.addColorStop(1, "#4a5375");
    ring(r, r + w, metal); ring(r + w * 0.12, r + w * 0.2, "#2a3150"); ring(r + w * 0.94, r + w * 1.02, "#2a3150");
    for (let i = 0; i < 16; i++) { const a = i / 16 * 6.283 + t * 0.7, bx = cx + Math.cos(a) * (r + w * 0.58), by = cy + Math.sin(a) * (r + w * 0.58); x.beginPath(); x.arc(bx, by, w * 0.13, 0, 7); x.fillStyle = "#39425f"; x.fill(); x.beginPath(); x.arc(bx, by - w * 0.03, w * 0.09, 0, 7); x.fillStyle = "#dfe6f7"; x.fill(); }
    x.globalCompositeOperation = "destination-out"; x.beginPath(); x.arc(cx, cy, r, 0, 7); x.fillStyle = "#000"; x.fill(); x.globalCompositeOperation = "source-over";
  }
  /** `thick` is how much you still see, `on` is how far you flew. */
  private clouds(thick: number, on: number, W: number, H: number, long: number): void {
    const { x } = this;
    this.puff ??= (() => { const c = el("canvas", { width: 256, height: 256 }), p = c.getContext("2d")!; for (let i = 0; i < 40; i++) { const a = i * 2.4, d = 62 * Math.sqrt(i / 40), r = 44 + (i * 37) % 30, g = p.createRadialGradient(128 + Math.cos(a) * d, 128 + Math.sin(a) * d, 0, 128 + Math.cos(a) * d, 128 + Math.sin(a) * d, r); g.addColorStop(0, i % 3 ? "#ffffff30" : "#dfeaff34"); g.addColorStop(1, "#ffffff00"); p.fillStyle = g; p.fillRect(0, 0, 256, 256); } return c; })();
    for (const q of this.puffs) {
      const z = (q.at + on * 1.9) % 1, d = long * 1.5 * z * z + long * 0.04, s = long * (0.14 + 1.5 * z * z) * q.big;
      x.globalAlpha = clamp(thick * 2.4 - (1 - z) * 0.5) * clamp(z * 5) * clamp((1 - z) * 4); x.save(); x.translate(W / 2 + Math.cos(q.a) * d, H / 2 + Math.sin(q.a) * d); x.rotate(q.turn); x.drawImage(this.puff, -s, -s, s * 2, s * 2); x.restore();
    }
    x.globalAlpha = ease(clamp((thick - 0.42) / 0.45)); const g = x.createLinearGradient(0, 0, 0, H); g.addColorStop(0, "#ffffff"); g.addColorStop(1, "#dbe8fb"); x.fillStyle = g; x.fillRect(0, 0, W, H); x.globalAlpha = 1;
  }
}

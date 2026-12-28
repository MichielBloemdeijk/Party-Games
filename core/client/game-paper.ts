import { unit } from "./game-bits.ts";
import { el } from "./dom.ts";

interface Bit { x: number; y: number; vx: number; vy: number; a: number; va: number; w: number; c: string; t: number; /** A spark of fireworks: how long it lives. */ life: number }

/** Paper that rains down, and fireworks. Only draws while there is some. */
export class Confetti {
  readonly canvas = el("canvas", { className: "gh-confetti" });
  private g = this.canvas.getContext("2d")!;
  private bits: Bit[] = [];
  private w = 0; private h = 0; private owed = 0;
  private colors: string[] = []; private many = 0;
  private fit(): void {
    if (this.w === innerWidth && this.h === innerHeight) return;
    this.w = innerWidth; this.h = innerHeight;
    const k = Math.min(1.5, devicePixelRatio);
    this.canvas.width = Math.round(this.w * k); this.canvas.height = Math.round(this.h * k); this.g.setTransform(k, 0, 0, k, 0, 0);
  }
  private piece(x: number, y: number, vx: number, vy: number, i: number): void { this.bits.push({ x, y, vx, vy, a: Math.random() * 6, va: (Math.random() - 0.5) * 14, w: (8 + Math.random() * 11) * unit(), c: this.colors[i % this.colors.length], t: -Math.random() * 0.4, life: 0 }); }
  /** Two cannons at the sides, and after that it keeps raining: so many pieces a second. */
  throw(colors: string[], n: number, rain: number): void {
    this.fit(); this.colors = colors; this.many = rain; this.owed = 0;
    for (let i = 0; i < n; i++) { const left = i % 2 === 0; this.piece(left ? -10 : this.w + 10, this.h * (0.55 + Math.random() * 0.3), (left ? 1 : -1) * this.w * (0.15 + Math.random() * 0.75), -this.h * (0.7 + Math.random() * 0.75), i >> 1); }
  }
  /** One rocket that bursts. */
  burst(x: number, y: number, color: string, n = 46): void {
    this.fit();
    const s = unit(), far = 330 * s;
    for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2, v = far * (i % 3 ? 1 : 0.55) * (0.85 + Math.random() * 0.3); this.bits.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, a, va: 0, w: (i % 3 ? 5 : 7) * s, c: i % 3 ? color : "#ffffff", t: 0, life: 0.8 + Math.random() * 0.4 }); }
  }
  /** No new paper. What is in the air comes down. */
  calm(): void { this.many = 0; }
  clear(): void { this.many = 0; if (this.bits.length) { this.bits = []; this.g.clearRect(0, 0, this.w, this.h); } }
  draw(dt: number): void {
    if (this.many) for (this.owed += dt * this.many; this.owed >= 1; this.owed--) this.piece(Math.random() * innerWidth, -20, (Math.random() - 0.5) * 80, innerHeight * 0.2, Math.floor(Math.random() * 99));
    if (!this.bits.length) return;
    this.fit();
    const { g, h: H } = this;
    g.clearRect(0, 0, this.w, H);
    let kept = 0;
    for (const b of this.bits) {
      b.t += dt;
      if (b.t < 0) { this.bits[kept++] = b; continue; }
      if (b.life) {
        const drag = Math.exp(-2.6 * dt), left = 1 - b.t / b.life;
        if (left <= 0) continue;
        b.vx *= drag; b.vy = b.vy * drag + H * 0.16 * dt; const x = b.x, y = b.y; b.x += b.vx * dt; b.y += b.vy * dt;
        g.strokeStyle = b.c; g.lineCap = "round"; g.lineWidth = b.w * Math.min(1, left * 2); g.beginPath(); g.moveTo(x - b.vx * 0.045, y - b.vy * 0.045); g.lineTo(b.x, b.y); g.stroke();
        this.bits[kept++] = b; continue;
      }
      const drag = Math.exp(-1.6 * dt);
      b.vx *= drag; b.vy = Math.min(b.vy * drag + H * 1.05 * dt, H * 0.34);
      b.x += (b.vx + Math.sin(b.t * 3 + b.va) * 40) * dt; b.y += b.vy * dt; b.a += b.va * dt;
      if (b.y > H + 20) continue;
      this.bits[kept++] = b;
      g.save(); g.translate(b.x, b.y); g.rotate(b.a); g.scale(1, Math.cos(b.t * 7 + b.va)); g.fillStyle = b.c; g.fillRect(-b.w / 2, -b.w * 0.3, b.w, b.w * 0.6); g.restore();
    }
    this.bits.length = kept;
    if (!kept) g.clearRect(0, 0, this.w, H);
  }
}

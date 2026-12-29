import { colorOf } from "../../../core/client/character.ts";
import { drawing } from "../../../core/client/drawing.ts";
import { countryOf, YARD, type Country } from "../country.ts";
import type { TruckState } from "../schema.ts";
import type { LevelDef } from "../spec.ts";
import type { Pos } from "./view.ts";
import { yardColor } from "./world.ts";

/** The whole country, for the menu. */
export const countryMap = (l: LevelDef): SVGSVGElement => drawing(JSON.stringify(l), () => {
  const C = countryOf(l), line = (pts: readonly { x: number; y: number }[], w: number, c: string) => `<polyline points="${pts.map((p) => `${p.x.toFixed(0)},${p.y.toFixed(0)}`).join(" ")}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
  return { viewBox: `0 0 ${C.w} ${C.d}`, svg: `<rect width="${C.w}" height="${C.d}" fill="${l.grassColor}"/>${C.rivers.map((r) => line(r.pts, r.half * 2, l.waterColor)).join("")}${[...C.roads].reverse().map((r) => line(r.pts, r.half * 2 + 6, r.kind === "dirt" ? l.dirtColor : l.roadColor)).join("")}${C.depots.map((d) => `<circle cx="${d.x}" cy="${d.y}" r="26" fill="${yardColor(d.n)}" stroke="#17142a" stroke-width="6"/>`).join("")}` };
});

/** The small map in the corner: roads once, and everything that moves every few frames. */
export class MiniMap {
  readonly root = document.createElement("canvas");
  private base = document.createElement("canvas"); private of: Country | null = null; private wait = 0;
  /** The way to go, in pixels, and seconds until we look again. */
  private way: number[] = []; private look = 0;
  constructor() { this.root.className = "tk-map"; }
  update(C: Country, state: TruckState, me: string, pos: Pos, goal: number, color: string, dt: number): void {
    if ((this.wait -= dt) > 0) return;
    this.wait = 0.08;
    const W = 300, k = W / C.w, H = Math.round(C.d * k), g = this.root.getContext("2d")!;
    if (this.of !== C) {
      this.of = C; this.root.width = this.base.width = W; this.root.height = this.base.height = H;
      const b = this.base.getContext("2d")!; b.lineCap = b.lineJoin = "round";
      const line = (pts: readonly { x: number; y: number }[], w: number, c: string) => { b.beginPath(); for (const p of pts) b.lineTo(p.x * k, p.y * k); b.lineWidth = w; b.strokeStyle = c; b.stroke(); };
      b.fillStyle = "#1d2443"; b.fillRect(0, 0, W, H);
      for (const r of C.rivers) line(r.pts, r.half * 2 * k, "#2f6b93");
      for (const r of C.roads) if (r.kind === "dirt") line(r.pts, 3, "#8c7355");
      for (const r of C.roads) if (r.kind !== "dirt") line(r.pts, r.kind === "main" ? 6 : 4, "#c9d1ee");
    }
    g.drawImage(this.base, 0, 0);
    // The road ahead in the colour of the yard.
    const self = state.players.get(me);
    if ((this.look -= 0.08) <= 0 && self) {
      this.look = 0.4; this.way.length = 0;
      if (goal >= 0 && color) { const s = pos(me, self); this.way.push(s.x * k, s.y * k); for (let a = 8; a < 1600; a += 14) { const q = C.guide(s.x, s.y, s.dir, goal, a); this.way.push(q.x * k, q.y * k); if (q.left <= 0) break; } }
    }
    if (this.way.length > 2 && color) for (const [w, c] of [[9, "#0b1030"], [5, color]] as const) { g.beginPath(); for (let i = 0; i < this.way.length; i += 2) g.lineTo(this.way[i], this.way[i + 1]); g.lineWidth = w; g.lineCap = g.lineJoin = "round"; g.strokeStyle = c; g.stroke(); }
    const t = performance.now() / 1000, beat = 0.5 + 0.5 * Math.sin(t * 6);
    // A closed yard is a small grey dot.
    for (const d of C.depots) { const on = d.n === goal, shut = state.want[d.n] === 0, r = on ? 9 + beat * 3 : shut ? 4 : 7.5; g.fillStyle = shut ? "#5d6688" : yardColor(d.n); g.strokeStyle = "#0b1030"; g.lineWidth = 2.5; g.beginPath(); g.arc((d.x + Math.cos(d.a) * YARD.deep * 0.1) * k, (d.y + Math.sin(d.a) * YARD.deep * 0.1) * k, r, 0, 7); g.fill(); g.stroke(); }
    // Somebody there wants something badly.
    for (const d of C.depots) if ((state.want[d.n] ?? 1) >= 1.6) { const x = (d.x + 14) * k + 8, y = d.y * k - 9; g.fillStyle = "#ffd34d"; g.strokeStyle = "#0b1030"; g.lineWidth = 4; g.font = "900 19px sans-serif"; g.textAlign = "center"; g.strokeText("$$", x, y + 6); g.fillText("$$", x, y + 6); }
    const gold = state.gold ? state.trailers.get(state.gold) : undefined;
    for (const [, q] of state.trailers) if (q.rush) { g.strokeStyle = "#ff5a4f"; g.fillStyle = "#ff5a4f66"; g.lineWidth = 3; g.beginPath(); g.arc(q.x * k, q.y * k, 8 + beat * 7, 0, 7); g.fill(); g.stroke(); }
    if (gold) { g.strokeStyle = "#ffd34d"; g.lineWidth = 3; g.beginPath(); g.arc(gold.x * k, gold.y * k, 10 + beat * 7, 0, 7); g.stroke(); }
    // Whoever has the most wears the crown.
    let lead = "", most = 0; for (const [id, p] of state.players) if (p.inGame && p.kos > most) { most = p.kos; lead = id; }
    for (const [id, p] of state.players) {
      if (!p.inGame) continue;
      const s = pos(id, p), mine = id === me, r = mine ? 9 : 5.5, x = s.x * k, y = s.y * k, c = Math.cos(s.dir), z = Math.sin(s.dir);
      g.fillStyle = colorOf(p); g.strokeStyle = mine ? "#fff" : "#0b1030"; g.lineWidth = mine ? 3 : 2; g.beginPath(); g.moveTo(x + c * r * 1.3, y + z * r * 1.3); g.lineTo(x - c * r - z * r * 0.85, y - z * r + c * r * 0.85); g.lineTo(x - c * r + z * r * 0.85, y - z * r - c * r * 0.85); g.closePath(); g.fill(); g.stroke();
      if (id === lead) { g.fillStyle = "#ffd34d"; g.strokeStyle = "#0b1030"; g.lineWidth = 2; g.beginPath(); for (const [a, b] of [[-8, -9], [-9, -19], [-4, -14], [0, -21], [4, -14], [9, -19], [8, -9]]) g.lineTo(x + a, y + b); g.closePath(); g.fill(); g.stroke(); }
    }
  }
}

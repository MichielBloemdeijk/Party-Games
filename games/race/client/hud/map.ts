import { drawing } from "../../../../core/client/drawing.ts";
import { colorOf } from "../../../../core/client/character.ts";
import type { LevelDef } from "../../spec.ts";
import { trackOf, type Path, type Track } from "../../track.ts";
import { TRACKS } from "../../tracks/index.ts";
import type { Seen } from "../seen.ts";

const trackIn = (l: LevelDef): Track => trackOf(TRACKS[l.track as keyof typeof TRACKS] ?? TRACKS.harbour);
const lineOf = (p: Path) => { let d = ""; for (let i = 0; i < p.n; i += 4) d += `${d ? "L" : "M"}${p.x[i].toFixed(0)} ${p.y[i].toFixed(0)}`; return p.closed ? `${d}Z` : `${d}L${p.x[p.n - 1].toFixed(0)} ${p.y[p.n - 1].toFixed(0)}`; };
function box(t: Track): [number, number, number, number] { const p = t.paths[0], x0 = Math.min(...p.x), x1 = Math.max(...p.x), y0 = Math.min(...p.y), y1 = Math.max(...p.y), m = 34; return [x0 - m, y0 - m, x1 - x0 + 2 * m, y1 - y0 + 2 * m]; }
const shape = (t: Track) => `${t.paths.slice(1).map((p) => `<path d="${lineOf(p)}" fill="none" stroke="#ffffff88" stroke-width="9" stroke-dasharray="14 12"/>`).join("")}<path d="${lineOf(t.paths[0])}" fill="none" stroke="#10142c" stroke-width="34" stroke-linejoin="round"/><path d="${lineOf(t.paths[0])}" fill="none" stroke="#fff" stroke-width="17" stroke-linejoin="round"/>`;

/** A small drawing of a track, for the menu. */
export const levelMap = (l: LevelDef): SVGSVGElement => drawing(JSON.stringify(l), () => { const t = trackIn(l), p = t.paths[0]; return { viewBox: box(t).join(" "), svg: `${shape(t)}<circle cx="${p.x[0]}" cy="${p.y[0]}" r="20" fill="#ff4d6d" stroke="#10142c" stroke-width="7"/>` }; });

/** The track in the corner, with a dot for everybody. */
export class MiniMap {
  readonly root = document.createElement("canvas");
  private track: Track | null = null; private back = document.createElement("canvas"); private k = 1; private ox = 0; private oy = 0;
  constructor() { this.root.className = "race-map"; }
  draw(t: Track, list: readonly Seen[]): void {
    const c = this.root, w = 210, h = 160;
    if (t !== this.track) {
      this.track = t; const [x, y, bw, bh] = box(t); this.k = Math.min(w / bw, h / bh); this.ox = -x + (w / this.k - bw) / 2; this.oy = -y + (h / this.k - bh) / 2;
      for (const e of [c, this.back]) { e.width = w * 2; e.height = h * 2; }
      const g = this.back.getContext("2d")!; g.scale(2 * this.k, 2 * this.k); g.translate(this.ox, this.oy); g.lineJoin = "round";
      for (const p of t.paths.slice(1)) { g.strokeStyle = "#ffffff70"; g.lineWidth = 5 / this.k / 2; g.stroke(new Path2D(lineOf(p))); }
      const p = new Path2D(lineOf(t.paths[0])); g.strokeStyle = "#0b1030cc"; g.lineWidth = 9 / this.k; g.stroke(p); g.strokeStyle = "#ffffff"; g.lineWidth = 4 / this.k; g.stroke(p);
      g.fillStyle = "#ff4d6d"; g.beginPath(); g.arc(t.paths[0].x[0], t.paths[0].y[0], 4 / this.k, 0, 7); g.fill();
    }
    const g = c.getContext("2d")!; g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, c.width, c.height); g.drawImage(this.back, 0, 0);
    g.setTransform(2 * this.k, 0, 0, 2 * this.k, 2 * this.k * this.ox, 2 * this.k * this.oy);
    for (const o of [...list].sort((a, b) => b.p.place - a.p.place)) { if (o.mine) continue; g.fillStyle = colorOf(o.p); g.strokeStyle = "#0b1030"; g.lineWidth = 2 / this.k; g.beginPath(); g.arc(o.x, o.y, 5 / this.k, 0, 7); g.fill(); g.stroke(); }
    // Yours is an arrow: larger, with a dark edge around the light one, so that it is never one of the dots.
    const me = list.find((o) => o.mine); if (!me) return;
    g.translate(me.x, me.y); g.rotate(me.aim); g.scale(1 / this.k, 1 / this.k); g.beginPath(); g.moveTo(13, 0); g.lineTo(-8, 9); g.lineTo(-4, 0); g.lineTo(-8, -9); g.closePath(); g.lineJoin = "round";
    g.strokeStyle = "#0b1030"; g.lineWidth = 9; g.stroke(); g.strokeStyle = "#fff"; g.lineWidth = 4.5; g.stroke(); g.fillStyle = colorOf(me.p); g.fill();
  }
}

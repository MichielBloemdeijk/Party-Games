import { drawing } from "../../../core/client/drawing.ts";
import { colorOf } from "../../../core/client/character.ts";
import { CUP, holeFrom, millAt, sliderAt, type Hole, type Point } from "../course.ts";
import { poolsOf, ringsOf } from "../round.ts";
import type { GolfState } from "../schema.ts";
import type { Content, LevelDef, ModeDef } from "../spec.ts";
import { TINT } from "./jackpot.ts";
import type { Pos, View } from "./view.ts";

const FILL: ["~" | "," | "i", string][] = [["~", "#3fa9d8"], [",", "#e8cf8a"], ["i", "#cfeffb"]];
/** A small drawing of a course: its first hole. */
export function levelMap(level: LevelDef, content: Content): SVGSVGElement {
  const text = content.holes[level.holes.split(",")[0]?.trim()]?.map ?? "";
  return drawing(text + level.grass + level.trim, () => {
    const h = holeFrom(text); let svg = "";
    const line = `M${ringsOf(h).map((r) => r.map((p) => `${p.x.toFixed(2)} ${p.y.toFixed(2)}`).join("L")).join("ZM")}Z`, id = `golf${text.length}-${Math.round(h.cup.x)}-${h.cells.length}`;
    svg += `<clipPath id="${id}"><path d="${line}" clip-rule="evenodd"/></clipPath><path d="${line}" fill="${level.grass}" fill-rule="evenodd"/><g clip-path="url(#${id})">`;
    for (const [k, fill] of FILL) for (const r of poolsOf(h, k)) svg += `<path d="M${r.map((p) => `${p.x.toFixed(2)} ${p.y.toFixed(2)}`).join("L")}Z" fill="${fill}"/>`;
    svg += `</g><path d="${line}" fill="none" stroke="${level.trim}" stroke-width=".5"/>`;
    for (const w of h.walls) if (w.r) svg += `<path d="M${w.ax} ${w.ay}L${w.bx} ${w.by}" stroke="${level.trim}" stroke-width=".5" stroke-linecap="round"/>`;
    for (const p of h.posts) svg += `<circle cx="${p.x}" cy="${p.y}" r="${p.r}" fill="${p.bouncy ? "#ff5f8a" : level.trim}"/>`;
    for (const m of h.mills) svg += `<path d="M${m.x - m.long * 0.7} ${m.y - m.long * 0.7}l${m.long * 1.4} ${m.long * 1.4}M${m.x + m.long * 0.7} ${m.y - m.long * 0.7}l${-m.long * 1.4} ${m.long * 1.4}" stroke="#ef476f" stroke-width=".5"/>`;
    svg += `<circle cx="${h.cup.x}" cy="${h.cup.y}" r="${CUP}" fill="#20222e"/><path d="M${h.cup.x} ${h.cup.y}v-3.400l2 .9-2 .9" fill="#ef476f" stroke="#fff" stroke-width=".25"/>`;
    const r = Math.max(h.w, h.h) + 2;
    return { viewBox: `${h.w / 2 - r / 2} ${h.h / 2 - r / 2} ${r} ${r}`, svg };
  });
}

/** A drawing of a mode, for as long as there is no picture of it in rounds/. */
export function modeMap(mode: ModeDef): SVGSVGElement {
  const strokes = mode.count === "strokes", many = mode.count === "cups";
  return drawing(`mode ${mode.count}`, () => {
    const ball = (x: number, y: number, c: string) => `<ellipse cx="${x + 1}" cy="${y + 4}" rx="5" ry="2" fill="#0b103055"/><circle cx="${x}" cy="${y}" r="4.500" fill="${c}" stroke="#0b1030" stroke-width="1.200"/><path d="M${x - 2.4} ${y - 1.600}a3 3 0 0 1 2.400-1.600" fill="none" stroke="#fff" stroke-width="1.200" stroke-linecap="round"/>`;
    const trail = (x: number, y: number) => `<path d="M${x - 7} ${y + 5}l-9 7M${x - 9} ${y + 1}l-7 5" stroke="#ffffffb0" stroke-width="1.600" stroke-linecap="round"/>`;
    const flag = '<ellipse cx="74" cy="34" rx="8" ry="3.600" fill="#0b1030"/><path d="M74 34V8" stroke="#fff" stroke-width="2" stroke-linecap="round"/><path d="M75 8l15 5-15 5z" fill="#ff3b5c"/>';
    const arm = (a: number) => `<rect x="-3" y="-20" width="6" height="17" rx="2" fill="#ef476f" stroke="#0b1030" stroke-width="1.200" transform="rotate(${a})"/>`;
    const things = `<g transform="translate(46 42) rotate(20)">${[0, 90, 180, 270].map(arm).join("")}<circle r="4.500" fill="#fff8ee" stroke="#0b1030" stroke-width="1.200"/></g><rect x="64" y="56" width="26" height="7" rx="2" fill="#ffb703" stroke="#0b1030" stroke-width="1.200" transform="rotate(-14 77 60)"/>`;
    const race = [[26, 62, "#ffd23f"], [40, 50, "#4cc9f0"], [55, 42, "#ff5f8a"]] as const;
    return { viewBox: "0 0 100 80", svg: `<path d="M-60-40h220v160H-60z" fill="#2f8f55"/><path d="M-60 90C10 40 60 90 160 20v100H-60z" fill="#46a764"/>${many ? `<g transform="translate(-52 22)">${flag}</g><g transform="translate(-22 -2)">${flag}</g>` : ""}${flag}${many ? ball(28, 66, "#4cc9f0") : strokes ? things + ball(20, 64, "#4cc9f0") : race.map(([x, y, c]) => trail(x, y) + ball(x, y, c)).join("")}` };
  });
}

const INK = "#0b1030";
/** The whole hole in the corner, with everybody on it. */
export class MiniMap {
  readonly root = document.createElement("canvas");
  private base = document.createElement("canvas"); private of: Hole | null = null; private next = 0;
  constructor() { this.root.className = "golf-map"; this.root.hidden = true; }
  update(view: View | null, state: GolfState, me: string, pos: Pos): void {
    const h = view?.hole, level = view?.level;
    this.root.hidden = !h || !level;
    if (!h || !level || performance.now() < this.next) return;
    this.next = performance.now() + 60;
    // Two dots of the picture for one on the screen, and a little room around the walls.
    const edge = 1, k = 300 / Math.max(h.w + edge * 2, h.h + edge * 2), g = this.root.getContext("2d")!;
    if (this.of !== h) {
      this.of = h; for (const c of [this.root, this.base]) { c.width = Math.round((h.w + edge * 2) * k); c.height = Math.round((h.h + edge * 2) * k); }
      this.root.style.setProperty("--wide", String(h.w + edge * 2)); this.root.style.setProperty("--high", String(h.h + edge * 2));
      const b = this.base.getContext("2d")!; b.setTransform(k, 0, 0, k, edge * k, edge * k); b.lineCap = "round";
      const line = (rings: Point[][]) => { b.beginPath(); for (const r of rings) { r.forEach((p, i) => (i ? b.lineTo(p.x, p.y) : b.moveTo(p.x, p.y))); b.closePath(); } }, all = ringsOf(h);
      b.fillStyle = level.grass; line(all); b.fill("evenodd"); b.save(); b.clip("evenodd"); for (const [kind, fill] of FILL) { b.fillStyle = fill; line(poolsOf(h, kind)); b.fill("evenodd"); } b.restore();
      b.strokeStyle = level.trim; b.lineWidth = 0.6; line(all); b.stroke(); for (const w of h.walls) if (w.r) { b.beginPath(); b.moveTo(w.ax, w.ay); b.lineTo(w.bx, w.by); b.stroke(); }
      for (const p of h.patches) { b.fillStyle = FILL.find(([k]) => k === p.k)![1]; b.beginPath(); b.arc(p.x, p.y, p.r, 0, 7); b.fill(); }
      const dot = (x: number, y: number, r: number, c: string) => { b.fillStyle = c; b.beginPath(); b.arc(x, y, r, 0, 7); b.fill(); };
      for (const p of h.posts) dot(p.x, p.y, p.r, p.bouncy ? "#ff5f8a" : level.trim);
      for (const p of h.pipes) { dot(p.x, p.y, 0.8, INK); dot(p.tx, p.ty, 0.5, INK); }
      for (const p of h.boosts) dot(p.x, p.y, 0.8, "#ffe45c");
      for (const f of h.fans) dot(f.x, f.y, 0.8, "#39b6e8");
    }
    g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, this.root.width, this.root.height); g.drawImage(this.base, 0, 0);
    g.setTransform(k, 0, 0, k, edge * k, edge * k); g.lineCap = "round"; g.strokeStyle = "#ef476f"; g.lineWidth = 0.6;
    const t = view!.clock;
    for (const m of h.mills) for (let i = 0; i < m.arms; i++) { const a = millAt(m, t) + (i * Math.PI * 2) / m.arms; g.beginPath(); g.moveTo(m.x, m.y); g.lineTo(m.x + Math.cos(a) * m.long, m.y + Math.sin(a) * m.long); g.stroke(); }
    g.fillStyle = "#ffb347"; for (const s of h.sliders) { const at = sliderAt(s, t); g.fillRect(at.x - s.w / 2, at.y - s.h / 2, s.w, s.h); }
    const { cup } = h, line = 2.2 / k;
    if (h.spots) h.spots.forEach((s, i) => {
      if (!(state.open & (1 << i))) return; const r = s.kind === 2 ? 2.1 + 0.25 * Math.sin(t * 4) : s.kind ? 1.35 : 1;
      g.fillStyle = TINT[s.kind][0]; g.strokeStyle = INK; g.lineWidth = line; g.beginPath(); g.arc(s.x, s.y, r, 0, 7); g.fill(); g.stroke(); if (s.kind === 2) { g.fillStyle = INK; g.beginPath(); g.arc(s.x, s.y, 0.7, 0, 7); g.fill(); }
    });
    else {
    g.fillStyle = INK; g.beginPath(); g.arc(cup.x, cup.y, 0.9, 0, 7); g.fill();
    g.lineWidth = line * 1.6; g.strokeStyle = "#fff"; g.beginPath(); g.moveTo(cup.x, cup.y); g.lineTo(cup.x, cup.y - 4.6); g.stroke();
    g.fillStyle = "#ff3b5c"; g.lineWidth = line; g.beginPath(); g.moveTo(cup.x, cup.y - 4.6); g.lineTo(cup.x + 3, cup.y - 3.5); g.lineTo(cup.x, cup.y - 2.3); g.closePath(); g.fill(); g.stroke();
    }
    for (const p of view!.pads) { g.fillStyle = "#b184ff"; g.strokeStyle = "#ffd23f"; g.lineWidth = line * 0.9; g.beginPath(); g.rect(p.x - 0.55, p.y - 0.55, 1.1, 1.1); g.fill(); g.stroke(); }
    // You last, so on top.
    for (const mine of [false, true]) for (const [id, p] of state.players) {
      if ((id === me) !== mine || !p.inGame || !p.alive || p.sunk) continue;
      const at = pos(p); g.fillStyle = colorOf(p); g.strokeStyle = mine ? "#fff" : INK; g.lineWidth = line * (mine ? 2 : 1); g.beginPath(); g.arc(at.x, at.y, mine ? 1.25 : 0.7, 0, 7); g.fill(); g.stroke();
    }
  }
}

/** Where something outside of the picture is at the edge of the screen, and which way to go. Null when you can see it. `high` is how high above the ground it is. */
export function atEdge(view: View, cup: Point, high = 0): { x: number; y: number; way: number } | null {
  // The score, the clock and a line of text are at the top, and on a large screen the list is on the right.
  const W = innerWidth, H = innerHeight, tall = H > W, m = 30, right = !tall && W > 860 ? 190 : m, at = view.toScreen(cup.x, high, cup.y), low = Math.abs(at.x - W / 2) < 130 ? (tall ? 140 : H < 500 ? 76 : 106) : tall ? 62 : 56, top = low + 30;
  if (at.x > 6 && at.x < W - (right === m ? 6 : right) && at.y > low && at.y < H - 6) return null;
  const x = Math.min(W - right, Math.max(m, at.x)), y = Math.min(H - m, Math.max(top, at.y)); return { x, y, way: Math.atan2(at.y - y, at.x - x) };
}
/** A flag at the edge of the screen, with an arrow towards the cup, for when you can't see it. */
export class Pointer {
  readonly root = document.createElement("div");
  constructor() {
    this.root.className = "golf-flag"; this.root.hidden = true;
    this.root.innerHTML = '<i></i><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 3v18" stroke="#fff" stroke-width="2.600" stroke-linecap="round"/><path d="M9 3l10 4.500L9 12z" fill="#ff3b5c"/></svg>';
  }
  update(view: View | null): void {
    const cup = view?.hole?.cup; if (!view || !cup) { this.root.hidden = true; return; }
    const at = atEdge(view, cup); this.root.hidden = !at; if (!at) return;
    this.root.style.translate = `${at.x.toFixed(1)}px ${at.y.toFixed(1)}px`; this.root.style.setProperty("--way", `${at.way.toFixed(2)}rad`);
  }
}

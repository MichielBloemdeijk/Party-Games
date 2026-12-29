import { el, setText } from "../../../core/client/dom.ts";
import { frame } from "../../../core/client/frame.ts";
import type { Someone } from "../../../core/client/game-hud.ts";
import { face } from "../../../core/client/portraits.ts";
import { raceOrder } from "../stakes.ts";

const again = (e: HTMLElement, name: string) => { e.classList.remove(name); void e.offsetWidth; e.classList.add(name); };
const head = (p: Someone): HTMLElement => { const i = el("i", {}, face(p.color, p.skin)); i.style.setProperty("--c", p.color); return i; };
const looks = (p: Someone) => p.id + p.color + JSON.stringify(p.skin);

/** Where something is on the page, which is a small window in practice. */
export const boxOf = (e: Element): DOMRect => { const r = e.getBoundingClientRect(); return frame.on ? new DOMRect(r.x - frame.x, r.y - frame.y, r.width, r.height) : r; };

/** Only solo KO Race breaks ties by falls. */
export type Standing = Someone & { falls?: number };
const order = (a: Standing, b: Standing): number => raceOrder(a.points ?? 0, a.falls ?? 0, b.points ?? 0, b.falls ?? 0);

/** Who is winning: a row of faces with a number, the first three and you. In a round for the last one standing that is everybody, small, and crossed out when they are out. */
export class Score {
  readonly root = el("div", { className: "score", hidden: true });
  /** How many are still standing, next to the clock. */
  readonly left = el("div", { className: "standing", hidden: true });
  private spots = new Map<string, { root: HTMLElement; n: HTMLElement; rank: HTMLElement; key: string; points: number; at: number }>(); private t = 0; private sorted: Standing[] = [];
  update(people: Standing[], me: string, on: boolean, dt: number, last = false): void {
    if (this.root.hidden === on) this.root.hidden = !on; this.left.hidden = !on || !last; if (!on) return;
    this.t -= dt; if (this.t > 0) return; this.t = 0.2;
    const was = this.sorted; this.sorted = [...people].sort((a, b) => Number(!!a.out) - Number(!!b.out) || order(a, b) || was.indexOf(a) - was.indexOf(b));
    const own = this.sorted.findIndex((p) => p.id === me), shown = this.sorted.slice(0, last ? 99 : own > 2 ? 3 : 4); if (own > 2 && !last) shown.push(this.sorted[own]);
    for (const [id, s] of this.spots) if (!shown.some((p) => p.id === id && looks(p) === s.key)) { s.root.remove(); this.spots.delete(id); }
    shown.forEach((p, i) => {
      let s = this.spots.get(p.id); const points = p.points ?? 0, place = 1 + this.sorted.filter((q) => order(q, p) < 0).length;
      if (!s) { const n = el("b"), rank = el("em"); s = { root: el("div", { className: p.id === me ? "me" : "" }, head(p), n, rank), n, rank, key: looks(p), points, at: -1 }; this.spots.set(p.id, s); this.root.append(s.root); }
      if (s.at !== i) { s.at = i; s.root.style.setProperty("--i", String(i)); }
      setText(s.n, String(points)); setText(s.rank, place === 1 && points > 0 ? "1" : p.id === me && points > 0 ? String(place) : ""); s.root.classList.toggle("first", place === 1 && points > 0); s.root.classList.toggle("out", !!p.out);
      if (points > s.points) again(s.root, "up"); s.points = points;
    });
    this.root.style.setProperty("--n", String(shown.length)); this.root.classList.toggle("all", last); this.root.classList.toggle("many", last && shown.length > 8);
    const alive = people.filter((p) => !p.out).length, text = `${alive} left`;
    if (last && this.left.textContent !== text) { if (this.left.textContent) again(this.left, "up"); setText(this.left, text); }
  }
}

/** Small arrows with a face at the border of the screen, for who is just outside of it. */
export class Arrows {
  readonly root = el("div", { className: "arrows" });
  private list = new Map<string, { root: HTMLElement; key: string; seen: number }>(); private wait = 0; private taken: { x0: number; x1: number; y: number }[] = []; private row = { x0: 1e9, x1: 0, y: 0 };
  /** Where the buttons are, on the left and on the right. An arrow on top of one would be hard to see, and in the way. */
  private buttons(): void {
    const e = document.querySelector(".score:not([hidden])"), s = e && boxOf(e); this.row = s?.width ? { x0: s.left, x1: s.right, y: s.bottom } : { x0: 1e9, x1: 0, y: 0 };
    this.taken = []; for (const right of [false, true]) { let x0 = 1e9, x1 = -1e9, y = 1e9; for (const b of document.querySelectorAll<HTMLElement>(".gh-acts, .act, .stick")) { const r = boxOf(b); if (!r.width || r.top < innerHeight / 2 || r.left + r.width / 2 > innerWidth / 2 !== right) continue; x0 = Math.min(x0, r.left); x1 = Math.max(x1, r.right); y = Math.min(y, r.top); } if (x1 > x0) this.taken.push({ x0, x1, y }); }
  }
  /** `where` gives a place on the screen, also outside of it, or null for who is not there. */
  update(people: Someone[], me: string, on: boolean, most: number, where: (id: string) => { x: number; y: number; far: number } | null, dt: number): void {
    if ((this.wait -= dt) <= 0) { this.wait = 1; if (on) this.buttons(); }
    const W = innerWidth, H = innerHeight, m = W < 700 || H < 520 ? 20 : 30, out: { p: Someone; x: number; y: number; far: number }[] = [];
    if (on) for (const p of people) { if (p.id === me) continue; const s = where(p.id); if (s && (s.x < 4 || s.x > W - 4 || s.y < 4 || s.y > H + 6)) out.push({ p, ...s }); }
    out.sort((a, b) => a.far - b.far); out.length = Math.min(out.length, most);
    for (const [id, a] of this.list) if (!out.some((o) => o.p.id === id)) { a.seen -= dt * 6; if (a.seen <= 0) { a.root.remove(); this.list.delete(id); } else a.root.style.opacity = a.seen.toFixed(2); }
    const put: { x: number; y: number }[] = [];
    for (const { p, x, y } of out) {
      let a = this.list.get(p.id); if (a && a.key !== looks(p)) { a.root.remove(); this.list.delete(p.id); a = undefined; }
      if (!a) { a = { root: el("div", {}, el("u"), head(p)), key: looks(p), seen: 0 }; a.root.style.setProperty("--c", p.color); this.root.append(a.root); this.list.set(p.id, a); }
      const cx = W / 2, cy = H / 2, dx = x - cx, dy = y - cy, k = Math.min((cx - m) / Math.max(1, Math.abs(dx)), (cy - m) / Math.max(1, Math.abs(dy))), side = cx - Math.abs(dx * Math.min((cx - m) / Math.max(1, Math.abs(dx)), (cy - m) / Math.max(1, Math.abs(dy)))) < m + 2; let px = cx + dx * k, py = Math.max(m + (Math.abs(dx * k) > W * 0.12 ? 44 : 60), Math.min(H - m, cy + dy * k)); for (const t of this.taken) if (px > t.x0 - m && px < t.x1 + m && py > t.y - m) py = Math.max(H * 0.4, t.y - m);
      if (px > this.row.x0 - m && px < this.row.x1 + m) py = Math.max(py, this.row.y + m * 1.2);
      // Never on top of each other: the one that is further away makes room along the border.
      for (const o of put) if (Math.abs(o.x - px) < m * 1.3 && Math.abs(o.y - py) < m * 1.3) { if (side) py = o.y + (py < o.y ? -1 : 1) * m * 1.3; else px = o.x + (px < o.x ? -1 : 1) * m * 1.3; }
      put.push({ x: px, y: py });
      a.seen = Math.min(1, a.seen + dt * 6); a.root.style.opacity = a.seen.toFixed(2); a.root.style.transform = `translate(${px.toFixed(1)}px, ${py.toFixed(1)}px)`; a.root.style.setProperty("--a", `${Math.atan2(dy, dx).toFixed(2)}rad`);
    }
  }
}

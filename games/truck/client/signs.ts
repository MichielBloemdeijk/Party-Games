import { el, setText } from "../../../core/client/dom.ts";
import { hint } from "../../../core/client/pad.ts";
import type { Country } from "../country.ts";
import { deliveryPay, type Player, type TruckState } from "../schema.ts";
import type { Content } from "../spec.ts";
import { loadPicture, show } from "./pictures.ts";
import type { Pos, View } from "./view.ts";
import { yardColor } from "./world.ts";

/** From here on they stand in a row, so that you can compare them. Further away they hang above the loads. */
const ROW = 46, SEEN = 80;
interface Label { root: HTMLElement; pic: HTMLElement; name: HTMLElement; pay: HTMLElement; way: HTMLElement; to: HTMLElement; far: HTMLElement; tag: HTMLElement; key: string; x: number; y: number; id: string }
interface Place { id: string; far: number; x: number; y: number; off: number; best: boolean }

/** What waits close to you: what it is, where it goes and what it pays. Nobody has to look behind the truck for it. */
export class Signs {
  private labels: Label[] = [];
  /** Some are in a row at the top of the picture now. */
  row = false;

  update(state: TruckState, content: Content, C: Country, self: Player | undefined, view: View, pos: Pos, me: string, on: boolean, touch: boolean, dt: number): void {
    const all: Place[] = [], W = innerWidth, H = innerHeight, tall = W < H, flat = !tall && H < 520, u = Math.max(0.8, Math.min(2, Math.min(W, H) / 720));
    const wide = (tall ? 176 : 236) * u, high = (tall ? 132 : 82) * u, right = touch ? (flat ? W - 150 : W - 8) : W - 212 * u, left = 8;
    this.row = false;
    if (on && self && !self.trailer) {
      const s = pos(me, self), c = Math.cos(s.dir), z = Math.sin(s.dir);
      for (const [id, t] of state.trailers) {
        const dx = t.x - s.x, dy = t.y - s.y, far = Math.hypot(dx, dy);
        if (t.by || far > SEEN) continue;
        const at = view.screen(t.x - Math.cos(t.a) * 4.6, t.y - Math.sin(t.a) * 4.6, 6.6), near = far < ROW, side = dy * c - dx * z;
        // Beside you or behind you: at the edge, with an arrow.
        const x = at ? at.x : W / 2 + side * 40, off = x < left - 30 ? -1 : x > right + 30 ? 1 : 0;
        if (!near && (!at || off || at.y < 40 || at.y > H - 20)) continue;
        all.push({ id, far, x, y: near || !at ? 0 : at.y, off, best: self.can === "hitch" && self.what === id });
      }
      all.sort((a, b) => Number(b.best) - Number(a.best) || a.far - b.far); all.length = Math.min(all.length, touch ? 2 : 3);
      const row = all.filter((a) => !a.y).sort((a, b) => a.x - b.x || (a.id < b.id ? -1 : 1)), lane = tall ? 300 * u : flat ? 150 * u : 168 * u;
      this.row = row.length > 0;
      // As close to their loads as they can be without covering each other.
      const gap = wide + (tall ? 4 : 9) * u, first = left + wide / 2, last = right - wide / 2;
      row.forEach((a, i) => { a.x = Math.max(first + i * gap, Math.min(last - (row.length - 1 - i) * gap, a.x)); a.y = lane + (a.best ? 0 : -4 * u); });
      for (let i = 1; i < row.length; i++) row[i].x = Math.max(row[i].x, row[i - 1].x + gap);
      for (let i = row.length - 2; i >= 0; i--) row[i].x = Math.min(row[i].x, row[i + 1].x - gap);
      const free = all.filter((a) => !row.includes(a));
      free.forEach((a, i) => { a.x = Math.max(first, Math.min(last, a.x)); for (let k = 0; k < 4; k++) for (const b of [...row, ...free.slice(0, i)]) if (Math.abs(a.x - b.x) < wide && Math.abs(a.y - b.y) < high) a.y = b.y - high; });
      // None climbs over the clock, the scores or the map: the nearest ones stay, the others wait.
      const roof = tall ? lane + high * 0.85 : lane;
      for (const f of free) if (f.y < roof) all.splice(all.indexOf(f), 1);
    }
    while (this.labels.length < all.length) this.labels.push(this.make());
    // Everybody keeps their own sign, so that they glide to a new place.
    const left2 = [...all];
    for (const l of this.labels) { const n = left2.findIndex((a) => a.id === l.id); if (n >= 0) this.put(l, left2.splice(n, 1)[0], state, content, C, touch, dt); else l.id = ""; }
    for (const l of this.labels) if (!l.id) { const a = left2.shift(); if (a) this.put(l, a, state, content, C, touch, 9); else if (!l.root.hidden) l.root.hidden = true; }
  }
  private make(): Label {
    const pic = el("i", { className: "pic" }), name = el("b"), pay = el("span"), way = el("small"), to = el("span"), far = el("small"), tag = el("u"), root = el("div", { className: "tk-sign", hidden: true }, pic, name, el("em", {}, pay, way), el("div", {}, el("i"), to, far), tag);
    document.getElementById("plates")!.append(root);
    return { root, pic, name, pay, way, to, far, tag, key: "", x: 0, y: 0, id: "" };
  }
  private put(l: Label, a: Place, state: TruckState, content: Content, C: Country, touch: boolean, dt: number): void {
    const t = state.trailers.get(a.id)!, K = content.loads[t.kind], pay = deliveryPay(t, state, content).pay, key = `${a.id}|${t.kind}|${t.to}|${pay}|${t.left.toFixed(2)}|${t.steals}|${t.rush}`, k = l.root.hidden ? 1 : 1 - Math.exp(-14 * dt);
    l.id = a.id; l.x += (a.x - l.x) * k; l.y += (a.y - l.y) * k;
    if (l.root.hidden) l.root.hidden = false;
    if (key !== l.key) {
      l.key = key;
      const want = state.want[t.to] ?? 1;
      show(l.pic, loadPicture(K?.looks ?? "", t.left)); setText(l.name, K?.name ?? t.kind); setText(l.pay, `$${pay}`); setText(l.to, C.depots[t.to]?.name ?? ""); const far = `${Math.round(C.guide(t.x, t.y, t.a, t.to, 1).left / 10) * 10} m`; setText(l.far, far); setText(l.way, far);
      setText(l.tag, a.id === state.gold ? "GOLD" : t.rush ? `RUSH ${t.rush}` : t.steals > 1 ? `STOLEN ${t.steals}x` : t.steals ? "STOLEN" : want >= 1.6 ? "HUNGRY" : "");
      l.root.style.setProperty("--c", yardColor(t.to)); l.root.classList.toggle("gold", a.id === state.gold); l.root.classList.toggle("hot", want >= 1.6 || t.steals > 0 || t.rush > 0); l.root.classList.toggle("rush", t.rush > 0);
    }
    l.root.classList.toggle("best", a.best); l.root.classList.toggle("key", a.best && !touch); l.root.dataset.key = hint("Space"); l.root.dataset.off = String(a.off);
    l.root.style.transform = `translate(${l.x.toFixed(1)}px, ${l.y.toFixed(1)}px) translate(-50%, -100%)`;
  }
}

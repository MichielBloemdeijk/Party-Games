import { el, setText } from "../../../core/client/dom.ts";
import { again, unit, type Someone } from "../../../core/client/game-bits.ts";
import { face } from "../../../core/client/portraits.ts";

interface Row { root: HTMLElement; box: HTMLElement; rank: HTMLElement; name: HTMLElement; value: HTMLElement; points: number; key: string; at: string }

/**
 * Who is in front, in the look of the board of the other games. With nine empires that one is a long column over the map, so this one is short:
 * the first three and you on a large screen, and on a phone three plates from left to right, always from first to last. A tap shows everybody.
 */
export class Ranks {
  readonly root = el("div", { className: "gh-board fl-board" });
  private more = el("div", { className: "gh-left" });
  private rows = new Map<string, Row>(); private order: string[] = []; private open = 0; private shape = ""; private wait = 0;
  constructor() { this.root.append(this.more); this.root.addEventListener("pointerdown", (e) => { e.stopPropagation(); this.open = this.open ? 0 : 5; this.shape = ""; }); }

  update(people: readonly Someone[], me: string, on: boolean, dt: number): void {
    if (this.root.hidden !== !on) this.root.hidden = !on;
    if (!on) return;
    if (this.open && (this.open -= dt) <= 0) { this.open = 0; this.shape = ""; }
    for (const [id, r] of this.rows) if (!people.some((p) => p.id === id)) { r.root.remove(); this.rows.delete(id); this.shape = ""; }
    for (const p of people) {
      let r = this.rows.get(p.id); const key = `${p.color}${JSON.stringify(p.skin)}${p.name}`, mine = p.id === me;
      if (r && r.key !== key) { r.root.remove(); this.rows.delete(p.id); r = undefined; }
      if (!r) {
        const rank = el("i", { className: "rank" }), name = el("span", { className: "name" }, mine ? "You" : p.name), value = el("b", { className: "value" }, String(p.points ?? 0)), box = el("div", {}, rank, el("i", { className: "pic" }, face(p.color, p.skin)), el("div", { className: "what" }, name, el("div", {}, value))), root = el("div", { className: `gh-row${mine ? " me" : ""}` }, box);
        root.style.setProperty("--c", p.color); this.root.append(root); this.rows.set(p.id, (r = { root, box, rank, name, value, points: p.points ?? 0, key, at: "" })); this.shape = "";
      }
      const n = p.points ?? 0; if (n !== r.points) { again(r.value, n > r.points ? "up" : "down"); r.points = n; setText(r.value, String(n)); this.wait = this.wait || 0.25; }
    }
    // Whoever had it first stays in front, and a change of places waits for a moment, so that it can be followed.
    const W = innerWidth, H = innerHeight, small = W < 700 || H < 520, shape = `${W}x${H}${small}${this.open > 0}`;
    if (this.wait && (this.wait -= dt) <= 0) { this.wait = 0; this.shape = ""; }
    if (shape === this.shape) return;
    this.shape = shape;
    const u = unit(), was = this.order, all = [...people].sort((a, b) => (b.points ?? 0) - (a.points ?? 0) || was.indexOf(a.id) - was.indexOf(b.id)), n = all.length, spot = all.findIndex((p) => p.id === me); this.order = all.map((p) => p.id);
    const top = small ? new Set(spot < 2 ? [0, 1, 2] : [0, spot - 1, spot]) : new Set(spot < 3 ? [0, 1, 2, 3] : [0, 1, 2, spot]), shown = all.map((_, i) => i).filter((i) => this.open > 0 || top.has(i)), same = (all[0]?.points ?? 0) === (all[n - 1]?.points ?? 0);
    this.root.classList.toggle("small", small); this.root.classList.toggle("open", this.open > 0); let y = 0;
    const wide = (i: number) => (i === spot ? 108 : 96) * u, gap = 5 * u, high = small ? 46 * u : Math.min(46 * u, (H * 0.62) / Math.max(1, shown.length));
    all.forEach((p, i) => {
      const r = this.rows.get(p.id)!, k = shown.indexOf(i), show = k >= 0, mine = i === spot; let x = 0, t = 0, h = high;
      if (small && show) { const row = Math.floor(k / 3), line = shown.slice(row * 3, row * 3 + 3); x = -line.slice((k % 3) + 1).reduce((s, j) => s + wide(j) + gap, 0); t = row * 52 * u; }
      else if (show) { h = mine ? high * 1.2 : high; if (mine && spot > 3 && !this.open) y += 9 * u; t = y; y += h; }
      const place = same ? 0 : 1 + all.filter((q) => (q.points ?? 0) > (p.points ?? 0)).length, at = `translate(${x.toFixed(1)}px, ${t.toFixed(1)}px)`;
      if (show && r.at !== at) { if (!r.at || r.root.classList.contains("away")) { r.root.style.transition = "none"; requestAnimationFrame(() => { r.root.style.transition = ""; }); } r.root.style.transform = r.at = at; }
      r.root.classList.toggle("away", !show); r.root.style.setProperty("--h", `${(h - (small ? 0 : 6 * u)).toFixed(1)}px`); r.root.style.zIndex = mine ? "40" : "30"; r.root.classList.toggle("first", place === 1);
      setText(r.rank, place ? String(place) : ""); r.rank.dataset.n = place ? String(place) : "";
    });
    const left = n - shown.length; this.more.hidden = left <= 0; if (left > 0) { setText(this.more, `+${left}`); this.more.style.transform = small ? `translate(${(-shown.reduce((s, i) => s + wide(i) + gap, 0)).toFixed(1)}px, ${(9 * u).toFixed(1)}px)` : `translate(${(-6 * u).toFixed(1)}px, ${(y + 2 * u).toFixed(1)}px)`; }
    this.root.style.height = `${(small ? 60 * u + Math.floor((shown.length - 1) / 3) * 52 * u : y + (left > 0 ? 28 * u : 0)).toFixed(0)}px`;
  }
}

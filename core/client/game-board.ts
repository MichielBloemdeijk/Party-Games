import { el, setText } from "./dom.ts";
import { HEART, again, better, type Frame, type Someone } from "./game-bits.ts";
import { sign } from "./game-signs.ts";
import { sounds } from "./game-sounds.ts";
import { face } from "./portraits.ts";
import type { RoundRanks } from "../shared/round.ts";

interface Row { root: HTMLElement; box: HTMLElement; rank: HTMLElement; tie: HTMLElement; name: HTMLElement; value: HTMLElement; hearts: HTMLElement; most: number; had: number; points: number; text: string; out: boolean; outAt: number; x: number; y: number; key: string; place: number; moving: number }

/** Who is winning. On a large screen everybody in a list. On a phone whoever leads, whoever is right above you, you, and the rest behind a tap. */
export class Board {
  readonly root = el("div", { className: "gh-board gh-scores" });
  private readonly left = el("div", { className: "gh-left", hidden: true });
  private readonly rows = new Map<string, Row>();
  private order: string[] = [];
  private ranks?: RoundRanks;
  private sortAt = 0;
  private t = 0;
  private open = 0;
  private shape = "";
  /** The most hearts that anybody had, and how much wider the rows of the others and your own became to show all of theirs. */
  private most = 0; private more = [0, 0];
  /** Somebody just lost their last life. */
  onOut: (id: string) => void = () => {};

  constructor() {
    this.root.append(this.left);
    this.root.addEventListener("pointerdown", (e) => { if (!this.root.classList.contains("small")) return; e.stopPropagation(); this.open = this.open ? 0 : 4; this.sortAt = -1; });
  }
  clear(): void { for (const r of this.rows.values()) r.root.remove(); this.rows.clear(); this.order = []; this.sortAt = 0; this.open = 0; this.t = 0; this.shape = ""; this.most = 0; this.widen(0, 0); }
  /** Seconds after the start that somebody went out, or 0. */
  outAt(id: string): number { return this.rows.get(id)?.outAt ?? 0; }
  isOut(id: string): boolean { return !!this.rows.get(id)?.out; }

  private row(p: Someone): Row {
    const rank = el("i", { className: "rank" }), name = el("span", { className: "name" }), value = el("b", { className: "value" }), hearts = el("span", { className: "hearts" }), pic = el("i", { className: "pic" }, face(p.color, p.skin)), tie = el("small", { className: "tie" }), box = el("div", {}, rank, pic, el("div", { className: "what" }, name, el("div", {}, value, hearts, tie)));
    const root = el("div", { className: "gh-row" }, box);
    root.dataset.id = p.id;
    root.style.setProperty("--c", p.color); this.root.append(root);
    const r: Row = { root, box, rank, tie, name, value, hearts, most: 0, had: -1, points: 0, text: "", out: !!p.out, outAt: 0, x: -1, y: -1, key: "", place: 0, moving: 0 };
    r.root.classList.toggle("out", r.out);
    this.rows.set(p.id, r);
    return r;
  }

  update(f: Frame, dt: number, W: number, H: number, u: number, ranks?: RoundRanks): void {
    const { people } = f, live = f.phase === "playing";
    if (this.root.hidden !== !live) this.root.hidden = !live;
    if (!live && f.phase !== "results") return;
    if (live) this.t += dt;
    if (people.length !== this.rows.size) for (const [id, r] of this.rows) if (!people.some((p) => p.id === id)) { r.root.remove(); this.rows.delete(id); }
    let moved = false;
    for (const p of people) {
      let r = this.rows.get(p.id);
      if (!r) { r = this.row(p); this.sortAt = -1; }
      const name = p.id === f.me ? "You" : p.name; if (r.name.textContent !== name) setText(r.name, name);
      if (p.hearts !== undefined) {
        const h = p.hearts;
        if (h !== r.had) {
          const lost = r.had > h; r.most = Math.max(r.most, h);
          this.most = Math.max(this.most, r.most); r.hearts.classList.toggle("one", r.most > 4);
          if (r.most > 4) { r.hearts.innerHTML = HEART; r.text = String(h); setText(r.value, r.text); }
          else { while (r.hearts.childElementCount < r.most) r.hearts.insertAdjacentHTML("beforeend", HEART); for (let i = 0; i < r.hearts.childElementCount; i++) r.hearts.children[i].classList.toggle("lost", i >= h); }
          if (lost) again(r.box, "hit");
          r.had = h; moved = true;
        }
      } else {
        const text = p.text ?? String(p.points ?? 0);
        if (text !== r.text) { const n = p.points ?? 0; if (r.text !== "" && Math.abs(n - r.points) > 0.5) again(r.value, n > r.points ? "up" : "down"); r.text = text; setText(r.value, text); r.value.classList.toggle("long", text.length > 2); }
      }
      if ((p.points ?? 0) !== r.points) { r.points = p.points ?? 0; moved = true; }
      if (!!p.out !== r.out) {
        r.out = !!p.out; r.root.classList.toggle("out", r.out); moved = true; r.outAt = this.t;
        if (r.out && live) this.onOut(p.id);
      }
      if (r.moving && (r.moving -= dt) <= 0) { r.moving = 0; r.root.classList.remove("moving"); r.root.style.zIndex = p.id === f.me ? "40" : "30"; }
    }
    if (!live) return;
    if (this.open && (this.open -= dt) <= 0) { this.open = 0; this.sortAt = -1; }
    const shape = `${W}x${H}${!!f.own}`;
    if (shape !== this.shape) { this.shape = shape; this.sortAt = -1; this.widen(0, 0); }
    if (this.ranks !== ranks) { this.ranks = ranks; this.sortAt = -1; }
    if (this.sortAt < 0) this.sortAt = this.t;
    else if (moved && !this.sortAt) this.sortAt = this.t + 0.3;
    if (!this.sortAt || this.t < this.sortAt) return;
    this.sortAt = 0;
    // The game can know who reached a score first, even when both changes arrived in one frame.
    const was = this.order, at = (id: string) => this.rows.get(id)!.outAt;
    const places = ranks && new Map(ranks.order.map((p) => [p.id, p.place]));
    const compare = places && people.every((p) => places.has(p.id)) ? (a: Someone, b: Someone) => places.get(a.id)! - places.get(b.id)! : (a: Someone, b: Someone) => better(a, b, at);
    const sorted = [...people].sort((a, b) => compare(a, b) || was.indexOf(a.id) - was.indexOf(b.id));
    this.order = sorted.map((p) => p.id);
    this.place(f, sorted, W, H, u, compare);
  }

  private widen(others: number, mine: number): void {
    this.more = [others, mine];
    this.root.style.setProperty("--more", `${others}px`); this.root.style.setProperty("--more-mine", `${mine}px`);
  }
  /** Four hearts and a number behind them need a wider row. It stays that wide, because a list that keeps moving is hard to read. */
  private room(me: string, u: number): void {
    const more: [number, number] = [0, 0];
    for (const [id, r] of this.rows) { const line = r.hearts.parentElement!, over = line.scrollWidth - line.clientWidth, i = id === me ? 1 : 0; if (over > 0) more[i] = Math.max(more[i], over + 5 * u); }
    if (more[0] || more[1]) this.widen(this.more[0] + more[0], this.more[1] + more[1]);
  }

  /** Puts everybody where they belong. They slide there. */
  private place(f: Frame, sorted: Someone[], W: number, H: number, u: number, compare: (a: Someone, b: Someone) => number): void {
    const small = W < 700 || H < 520, n = sorted.length, lives = sorted.some((p) => p.hearts !== undefined);
    const open = small && this.open > 0;
    this.root.classList.toggle("small", small); this.root.classList.toggle("open", open); this.root.classList.toggle("many", small && this.most > 3);
    if (!n) { this.left.hidden = true; return; }
    // As long as everybody has the same, nobody is first.
    const same = compare(sorted[0], sorted[n - 1]) === 0, places: number[] = [];
    sorted.forEach((p, i) => { places[i] = i && compare(sorted[i - 1], p) === 0 ? places[i - 1] : i + 1; });
    const high = small ? 44 * u : Math.min(46 * u, (H * 0.66) / (n + 0.4)), own = 50 * u, wide = 96 * u, mineWide = 108 * u;
    let y = 0, hidden = 0;
    // On a phone only the two that matter: whoever leads, and whoever is right above you. When you lead, who is right behind you.
    const others = sorted.filter((p) => p.id !== f.me), spot = sorted.findIndex((p) => p.id === f.me), lead = others[0], close = spot > 1 ? sorted[spot - 1] : spot < 0 ? others[1] : others[1] && spot === 1 ? sorted[2] : others[1];
    // On a narrow phone leave room for Menu, or for the clock when held sideways.
    const tight = W < (W < H ? 460 : 940) * u, slots = tight && !open ? 1 : 2;
    const list = small && !open ? [lead, close, ...others.filter((p) => p !== lead && p !== close)].filter((p): p is Someone => !!p) : others;
    // What decides between people with just as many hearts, as soon as it does.
    const near = (a?: Someone, b?: Someone) => !!a && !!b && lives && !a.out && !b.out && a.hearts === b.hearts && Math.round(a.points ?? 0) !== Math.round(b.points ?? 0);
    sorted.forEach((p, i) => {
      const r = this.rows.get(p.id)!, mine = p.id === f.me, place = same || (!lives && !(p.points ?? 0) && !mine) ? 0 : places[i];
      // A game watching this round needs the real place even when a phone pins the player to one corner.
      if (r.root.dataset.place !== String(places[i])) r.root.dataset.place = String(places[i]);
      let x = 0, top = 0, show = true, h = high;
      if (!small) { h = mine ? high * 1.26 : high; top = y; y += h; }
      else if (mine) h = own;
      else {
        const k = list.indexOf(p), first = Math.min(slots, list.length); show = k < slots || open;
        // The leader on the left, like people read. The rest hangs below, in rows of three.
        x = k < first ? -(mineWide + 6 * u + (first - 1 - k) * (wide + 5 * u)) : -(2 - (k - first) % 3) * (wide + 5 * u);
        top = k < first ? 0 : (Math.floor((k - first) / 3) + 1) * 52 * u + 4 * u;
        if (k >= first) hidden++;
      }
      const tie = sorted.some((q) => q.hearts === p.hearts && near(p, q)) ? String(Math.round(p.points ?? 0)) : "";
      if (r.tie.dataset.n !== tie) { r.tie.dataset.n = tie; r.tie.replaceChildren(...(tie ? [sign(f.tie ?? "hit"), tie] : [])); }
      if (r.x !== x || r.y !== top) {
        if (r.x === -1) { r.root.style.transition = "none"; requestAnimationFrame(() => { r.root.style.transition = ""; }); }
        r.root.style.transform = `translate(${x.toFixed(1)}px, ${top.toFixed(1)}px)`; r.x = x; r.y = top;
      }
      r.root.classList.toggle("away", !show);
      const key = `${place}${mine}${small}`;
      if (key !== r.key) {
        const up = r.place > place && place > 0; r.key = key; r.place = place;
        r.root.classList.toggle("me", mine); r.root.classList.toggle("first", place === 1 && !p.out);
        setText(r.rank, place ? String(place) : ""); r.rank.dataset.n = place && !p.out ? String(place) : "";
        // Only whoever goes up comes loose from the board, so that nobody lies on somebody else.
        if (up && this.t > 1) { r.moving = 0.5; r.root.classList.add("moving"); r.root.style.zIndex = "50"; if (mine) { again(r.box, "rise"); sounds.up(); } }
      }
      r.root.style.setProperty("--h", `${(h - (small ? 0 : 6 * u)).toFixed(1)}px`);
      if (!r.moving) r.root.style.zIndex = mine ? "40" : "30";
    });
    if (!small && lives) this.room(f.me, u);
    if (small) {
      this.root.style.setProperty("--columns", String(Math.min(slots, list.length)));
      this.root.style.setProperty("--extra", String(open ? Math.ceil(hidden / 3) : 0));
    }
    this.left.hidden = !small || (!lives && (!hidden || open)) || (open && tight);
    if (!this.left.hidden) {
      const text = lives ? `${sorted.filter((p) => !p.out).length} in` : `+${hidden}`;
      if (this.left.textContent !== text) { this.left.innerHTML = lives ? HEART : ""; this.left.append(text); again(this.left, "beat"); }
      this.left.style.transform = `translate(${(-(mineWide + 6 * u + Math.min(slots, list.length) * (wide + 5 * u))).toFixed(1)}px, ${(9 * u).toFixed(1)}px)`;
    }
  }
}

import "./game-hud.css";
import type { SkinDef } from "../shared/common.ts";
import { takerOf, type Stake } from "../shared/round.ts";
import { software } from "./device.ts";
import { el, setText } from "./dom.ts";
import { sign, signFor, type Sign } from "./game-signs.ts";
import { sounds } from "./game-sounds.ts";
import { LineUp, face } from "./portraits.ts";
import { stakeOf } from "./session.ts";

// The screen on top of a game, the same in every game: docs/screen.md tells how to use it.

/** Somebody in the match, with what the board says about them. */
export interface Someone {
  id: string; name: string; color: string; skin: SkinDef;
  /** Lives, drawn as hearts. Leave it out in a game about points. */
  hearts?: number;
  /** Points to compare people by. `text` is what the board says instead of the number. */
  points?: number; text?: string;
  /** Can't win any more. */
  out?: boolean;
  /** Once it is over: 1 is the winner. A team shares a place. */
  place?: number;
}
export interface Action {
  /** One word: "Push". "" hides it. */
  label: string;
  key: string;
  /** What it does, for the card before the start. The label when left out. */
  how?: string;
  /** 0..1, for the sweep while it cools down. */
  ready?: number;
  /** Left out, the word decides. */
  sign?: Sign;
  /** It is pressed right now. The key hint goes away once somebody knows it. */
  down?: boolean;
}
/** What the card before the start says. */
export interface Card {
  name: string;
  /** The inside of an SVG of 24 by 24, like the icons in game.json. */
  icon: string;
  /** Two to four words: what to do. */
  goal: string;
  /** One or two short sentences. */
  about: string;
  /** Background, a darker one, and one that jumps out. */
  colors: [string, string, string];
}
export interface Frame {
  phase: string;
  /** Seconds left before the start, while phase is "countdown". */
  timer: number;
  me: string; touch: boolean;
  card: Card;
  people: Someone[];
  actions: Action[];
  /** Seconds left, or null when nobody knows. */
  clock?: number | null;
  /** What is going on. */
  line?: string;
  /** The game has a panel of its own at the top in the middle, so there is no clock and no line. */
  own?: boolean;
  /** Where the top of every head is on the screen. */
  heads: ReadonlyMap<string, { x: number; y: number }>;
  /** A word above somebody's head. */
  badge?: (id: string) => string;
  /** The end has to wait for the picture: a replay, slow motion. */
  hold?: boolean;
  /** Who won, when that is not a person. */
  winner?: string;
}

interface Row { root: HTMLElement; box: HTMLElement; rank: HTMLElement; name: HTMLElement; value: HTMLElement; hearts: HTMLElement; most: number; had: number; points: number; text: string; out: boolean; outAt: number; x: number; y: number; key: string; big: boolean; looks: string }
interface Tag { root: HTMLElement; badge: HTMLElement; name: HTMLElement; w: number; text: string; up: number; seen: number; arrow: boolean }

const nth = (n: number) => `${n}${n % 10 === 1 && n % 100 !== 11 ? "st" : n % 10 === 2 && n % 100 !== 12 ? "nd" : n % 10 === 3 && n % 100 !== 13 ? "rd" : "th"}`;
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
/** The size of everything: 1 on a laptop of 720 high. The same as --u in the stylesheet. */
const unit = () => clamp(Math.min(innerWidth, innerHeight) / 720, 0.8, 2);
/** Restarts an animation. */
const again = (e: HTMLElement, name: string) => { e.classList.remove(name); void e.offsetWidth; e.classList.add(name); };
const HEART = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21.500C5.500 16.500 2 12.800 2 8.200A5.200 5.200 0 0 1 12 5.800 5.200 5.200 0 0 1 22 8.200C22 12.800 18.500 16.500 12 21.500z"/></svg>';

/** Paper that rains down. Only draws while there is some. */
class Confetti {
  readonly canvas = el("canvas", { className: "gh-confetti" });
  private g = this.canvas.getContext("2d")!;
  private bits: { x: number; y: number; vx: number; vy: number; a: number; va: number; w: number; c: string; t: number }[] = [];
  throw(colors: string[], n: number): void {
    const W = innerWidth, H = innerHeight, s = unit(), k = Math.min(1.5, devicePixelRatio);
    this.canvas.width = Math.round(W * k); this.canvas.height = Math.round(H * k); this.g.setTransform(k, 0, 0, k, 0, 0);
    for (let i = 0; i < n; i++) {
      const left = i % 2 === 0, up = 0.55 + Math.random() * 0.6;
      this.bits.push({ x: left ? -10 : W + 10, y: H * (0.55 + Math.random() * 0.3), vx: (left ? 1 : -1) * W * (0.15 + Math.random() * 0.75), vy: -H * up * 1.25, a: Math.random() * 6, va: (Math.random() - 0.5) * 14, w: (7 + Math.random() * 9) * s, c: colors[i % colors.length], t: -Math.random() * 0.5 });
    }
  }
  clear(): void { if (this.bits.length) { this.bits = []; this.g.clearRect(0, 0, innerWidth, innerHeight); } }
  draw(dt: number): void {
    if (!this.bits.length) return;
    const { g } = this, H = innerHeight;
    g.clearRect(0, 0, innerWidth, H);
    let left = 0;
    for (const b of this.bits) {
      b.t += dt;
      if (b.t < 0) { left++; continue; }
      const drag = Math.exp(-1.6 * dt);
      b.vx *= drag; b.vy = b.vy * drag + H * 1.05 * dt; b.vy = Math.min(b.vy, H * 0.34);
      b.x += (b.vx + Math.sin(b.t * 3 + b.va) * 40) * dt; b.y += b.vy * dt; b.a += b.va * dt;
      if (b.y > H + 20) continue;
      left++;
      const flip = Math.cos(b.t * 7 + b.va);
      g.save(); g.translate(b.x, b.y); g.rotate(b.a); g.scale(1, flip); g.fillStyle = b.c; g.fillRect(-b.w / 2, -b.w * 0.3, b.w, b.w * 0.6); g.restore();
    }
    if (!left) this.clear();
  }
}

/** Everything on top of the picture: who is winning, the clock, your buttons, the card before the start and the party at the end. */
export class GameHud {
  readonly root = el("div", { id: "gh" });
  private readonly menu: HTMLButtonElement;
  private readonly clock = el("div", { className: "gh-clock", hidden: true }, sign("wait"), el("b"));
  private readonly line = el("div", { className: "gh-line", role: "status", hidden: true }, el("span"));
  private readonly stakeChip = el("div", { className: "gh-stake", hidden: true });
  private readonly board = el("div", { className: "gh-board" });
  private readonly acts = el("div", { className: "gh-acts" });
  private readonly feed = el("div", { className: "gh-feed" });
  private readonly count = el("div", { className: "gh-count" });
  private readonly calls = el("div", { className: "gh-calls" });
  private readonly card = el("div", { className: "gh-card", hidden: true });
  private readonly end = el("div", { className: "gh-end", hidden: true });
  private readonly paper = new Confetti();
  private readonly tagsIn: HTMLElement;
  private readonly rows = new Map<string, Row>();
  private readonly tags = new Map<string, Tag>();
  private readonly buttons: { root: HTMLElement; sign: HTMLElement; word: HTMLElement; key: HTMLElement; label: string; pressed: boolean; uses: number; fresh: number }[] = [];
  private readonly blame = new Map<string, string>();
  private losses: { id: string; at: number }[] = [];
  private phase = "";
  /** Seconds since this phase began, and since this page began. */
  private t = 0; private time = 0;
  private total = 0; private counted = 9; private cardKey = ""; private folded = false;
  private stuck = 0; private lastTimer = -1;
  private second = 99;
  private alive = 0; private led = false; private ledAt = -9;
  private stake: Stake | null = null;
  private act = 0;
  private line3d: LineUp | null = null;
  private people: Someone[] = [];
  private order: string[] = [];
  private sortAt = 0;

  /** `menu` is what the round button does. Names above heads go into `tags`, below everything else. */
  constructor(o: { menu: () => void; into?: HTMLElement; tags?: HTMLElement }) {
    this.menu = el("button", { className: "gh-menu", title: "Menu (Esc)", onclick: (e) => { o.menu(); (e.currentTarget as HTMLElement).blur(); } }, sign("menu"));
    this.menu.setAttribute("aria-label", "Menu");
    this.root.append(this.board, this.stakeChip, this.clock, this.line, this.acts, this.feed, this.calls, this.card, this.end, this.count, this.menu, this.paper.canvas);
    (o.into ?? document.getElementById("hud")!).append(this.root);
    this.tagsIn = o.tags ?? document.getElementById("plates")!;
  }

  // ---------------------------------------------------------------- what a game can say

  /** A word in the middle: "Double!". Keep it short. */
  call(text: string, o: { small?: string; color?: string; seconds?: number } = {}): void {
    const e = el("div", { className: "gh-call" }, el("b", {}, text), ...(o.small ? [el("span", {}, o.small)] : []));
    if (o.color) e.style.setProperty("--c", o.color);
    this.calls.replaceChildren(e);
    setTimeout(() => e.classList.add("off"), (o.seconds ?? 1.3) * 1000); setTimeout(() => e.remove(), (o.seconds ?? 1.3) * 1000 + 260);
  }
  /** Says who did it, just before or after somebody loses a life or is out. */
  by(victim: string, killer: string): void { if (killer && killer !== victim) this.blame.set(victim, killer); }
  /** A line at the side, with somebody's portrait. */
  tell(who: string, text: string, other = ""): void {
    const a = this.people.find((p) => p.id === who), b = this.people.find((p) => p.id === other);
    if (a) this.push([this.head(a), el("b", {}, text), ...(b ? [this.head(b)] : [])], a.color);
  }
  private head(p: Someone): HTMLElement { const i = el("i", { className: "gh-head" }, face(p.color, p.skin)); i.style.setProperty("--c", p.color); return i; }
  private push(kids: (Node | string)[], color: string): void {
    const e = el("div", { className: "gh-news" }, ...kids);
    e.style.setProperty("--c", color);
    this.feed.append(e);
    while (this.feed.childElementCount > 3) this.feed.firstElementChild!.remove();
    setTimeout(() => e.classList.add("off"), 2600); setTimeout(() => e.remove(), 2900);
  }
  /** A number or word that hits the middle of the screen. */
  private hit(text: string, how: string): void {
    const e = el("b", { className: how }, text);
    this.count.replaceChildren(el("i", { className: how }), e);
  }

  // ---------------------------------------------------------------- every frame

  update(f: Frame, dt: number): void {
    this.time += dt; this.t += dt; this.people = f.people;
    if (f.phase !== this.phase) this.turn(f);
    const live = f.phase === "playing", W = innerWidth, H = innerHeight, u = unit(), me = f.people.find((p) => p.id === f.me);
    if (f.phase === "countdown") this.before(f);
    if (live) this.during(f, me);
    if (f.phase === "results") this.after(f, me);
    this.ranks(f, live, W, H, u);
    this.press(f, live && !f.touch);
    this.names(f, live, dt, u, W);
    this.paper.draw(dt);
  }

  /** Another phase: put the old one away. */
  private turn(f: Frame): void {
    const before = this.phase;
    this.phase = f.phase; this.t = 0;
    if (f.phase === "countdown" || f.phase === "lobby") {
      for (const r of this.rows.values()) r.root.remove();
      this.rows.clear(); this.order = []; this.losses = []; this.blame.clear(); this.calls.replaceChildren(); this.feed.replaceChildren();
      this.total = 0; this.counted = 9; this.stuck = 0; this.lastTimer = -1; this.folded = false; this.alive = 0; this.led = false; this.second = 99; this.cardKey = "";
    }
    if (f.phase !== "results") { this.end.hidden = true; this.end.replaceChildren(); this.end.className = "gh-end"; this.paper.clear(); this.line3d = null; this.act = 0; document.body.classList.remove("gh-over"); }
    if (f.phase !== "countdown" && !this.card.hidden) this.dropCard(f.phase === "playing");
    if (f.phase === "playing") {
      this.stake ??= stakeOf();
      if (before === "countdown") { this.hit("GO!", "go"); sounds.go(); }
    } else if (f.phase !== "countdown") this.count.replaceChildren();
    if (f.phase === "lobby") this.stake = null;
    if (f.phase === "results" && before) {
      this.hit("Finish!", "finish"); sounds.finish(); again(this.root, "flash");
      this.calls.replaceChildren(); this.feed.replaceChildren();
    }
    this.line.hidden = this.clock.hidden = true;
    this.root.dataset.phase = f.phase;
    this.showStake();
  }
  private showStake(): void {
    const s = this.stake;
    this.stakeChip.hidden = !s || this.phase !== "playing";
    if (s && !this.stakeChip.childElementCount) { this.stakeChip.append(sign("flag"), el("b", {}, s.title)); this.stakeChip.style.setProperty("--c", s.color ?? "#ffc94d"); }
    if (!s) this.stakeChip.replaceChildren();
  }

  // ---------------------------------------------------------------- before the start

  private before(f: Frame): void {
    this.stake = stakeOf();
    this.total = Math.max(this.total, f.timer);
    const key = [f.card.name, f.touch, this.stake?.title, ...f.actions.map((a) => a.how ?? a.label)].join("|");
    if (key !== this.cardKey) { const first = !this.cardKey; this.cardKey = key; this.build(f, first); }
    // In a round of another game the start waits for everybody.
    this.stuck = f.timer === this.lastTimer ? this.stuck + 1 : 0; this.lastTimer = f.timer;
    this.card.classList.toggle("waiting", this.stuck > 45);
    // The card leaves while there is still time to find yourself.
    if (!this.folded && f.timer < clamp(this.total - 2.4, 1.6, 3.05)) { this.folded = true; this.card.classList.add("fold"); sounds.away(); }
    document.body.classList.toggle("gh-titled", !this.folded);
    const n = Math.ceil(f.timer);
    if (n <= 3 && n >= 1 && n < this.counted) { this.counted = n; this.count.classList.toggle("side", !this.folded); this.hit(String(n), `n${n}`); sounds.count(n); }
  }
  private build(f: Frame, first: boolean): void {
    const { card } = f, s = this.stake, root = this.card, style = root.style;
    style.setProperty("--a", card.colors[0]); style.setProperty("--b", card.colors[1]); style.setProperty("--c", card.colors[2]);
    const keys = (a: Action, i: number) => f.touch ? el("i", { className: `gh-thumb ${i ? "two" : "one"}` }, sign(a.sign ?? signFor(a.label || a.how || ""))) : el("kbd", { className: "gh-key" }, a.key);
    const move = f.touch ? el("i", { className: "gh-stick" }, el("i")) : el("i", { className: "gh-wasd" }, ...["W", "A", "S", "D"].map((k) => el("kbd", { className: "gh-key" }, k)));
    const words = card.name.split(" ");
    // As big as the longest word allows, and smaller for a name of many lines.
    let lines = 1, on = 0; const longest = Math.max(7, ...words.map((w) => w.length)); for (const w of words) { if (on && on + w.length + 1 > longest + 1) { lines++; on = 0; } on += w.length + 1; }
    style.setProperty("--fit", String(Math.min(12.5 / longest, 3.1 / lines, 1.5)));
    root.replaceChildren(
      el("div", { className: "gh-panel back" }), el("div", { className: "gh-panel gold" }),
      el("div", { className: "gh-panel front" }, el("i", { className: "dots" }), sign(card.icon, "ghosted")),
      el("div", { className: "gh-badge" }, el("i", { className: "burst" }), sign(card.icon)),
      el("div", { className: "gh-words" },
        ...(s ? [this.stakeRibbon(s, f.people, f.me)] : []),
        el("h1", {}, ...words.map((w) => el("span", {}, w))),
        el("p", { className: "goal" }, card.goal), el("p", { className: "about" }, card.about),
        el("div", { className: "gh-how" }, el("div", {}, move, el("span", {}, "Move")), ...f.actions.map((a, i) => (a.how ?? a.label) ? el("div", {}, keys(a, i), ...(f.touch ? [] : [sign(a.sign ?? signFor(a.label || a.how || ""))]), el("span", {}, a.how ?? a.label)) : ""))),
      el("div", { className: "gh-wait" }, "Waiting for the others", el("i"), el("i"), el("i")),
    );
    root.hidden = false; root.classList.remove("gone"); root.classList.toggle("fold", this.folded);
    if (first) { again(root, "in"); sounds.card(); }
  }
  private stakeRibbon(s: Stake, people: Someone[], me: string): HTMLElement {
    const about = s.own?.[me] ? `You: ${s.own[me]}` : s.about, who = people.filter((p) => p.id !== s.holder && s.wants?.includes(p.id)), has = people.find((p) => p.id === s.holder);
    const e = el("div", { className: "gh-ribbon" }, sign("flag"), el("div", {}, el("b", {}, s.title), ...(about ? [el("small", {}, about)] : [])),
      ...(who.length || has ? [el("div", { className: "sides" }, ...who.slice(0, 5).map((p) => this.head(p)), ...(has ? [el("em", {}, "vs"), this.head(has)] : []))] : []));
    e.style.setProperty("--c", s.color ?? has?.color ?? "#ffc94d");
    return e;
  }
  private dropCard(slow: boolean): void {
    document.body.classList.remove("gh-titled");
    const c = this.card;
    if (!slow) { c.hidden = true; return; }
    c.classList.add("fold", "gone");
    setTimeout(() => { if (this.phase !== "countdown") c.hidden = true; }, 1700);
  }

  // ---------------------------------------------------------------- while it is going on

  private during(f: Frame, me: Someone | undefined): void {
    const left = f.clock ?? null, n = left === null ? 99 : Math.max(0, Math.ceil(left));
    this.clock.hidden = !!f.own || left === null || left > 600;
    if (n !== this.second && left !== null) {
      this.second = n;
      setText(this.clock.lastElementChild!, n >= 60 ? `${Math.floor(n / 60)}:${String(n % 60).padStart(2, "0")}` : String(n));
      this.clock.classList.toggle("late", n <= 10); this.clock.classList.toggle("last", n <= 5);
      if (n <= 10 && n > 0 && this.t > 1) { again(this.clock, "beat"); sounds.tick(n); if (n <= 5) this.hit(String(n), "late"); }
    }
    const line = f.own ? "" : f.line ?? "";
    if (this.line.hidden !== !line) this.line.hidden = !line;
    if (line && this.line.textContent !== line) { setText(this.line.firstElementChild!, line); again(this.line, "new"); }

    // Who lost their last life, a moment later, so that the game had time to say who did it.
    for (let i = this.losses.length - 1; i >= 0; i--) {
      const l = this.losses[i];
      if (this.time < l.at) continue;
      this.losses.splice(i, 1);
      const p = f.people.find((q) => q.id === l.id), by = f.people.find((q) => q.id === this.blame.get(l.id));
      this.blame.delete(l.id);
      if (!p) continue;
      const mine = p.id === f.me, place = f.people.filter((q) => !q.out).length + 1;
      sounds.out(mine);
      if (mine) { this.call("You're out!", { small: place > 1 ? `${nth(place)} place` : "", color: "#ff5a4f", seconds: 2 }); again(this.root, "hurt"); }
      else if (by) this.push([this.head(by), sign("hit"), this.head(p), el("b", {}, by.id === f.me ? `You got ${p.name}!` : `${p.name} is out`)], by.color);
      else this.push([this.head(p), el("b", {}, `${p.name} is out`)], p.color);
    }
    const lives = f.people.some((p) => p.hearts !== undefined), up = f.people.filter((p) => !p.out);
    if (lives && f.people.length > 2 && up.length === 2 && this.alive > 2) {
      const [a, b] = up[1].id === f.me ? [up[1], up[0]] : up, e = el("div", { className: "gh-versus" }, el("div", {}, this.head(a), el("b", {}, a.name)), el("em", {}, "vs"), el("div", {}, el("b", {}, b.name), this.head(b)));
      e.style.setProperty("--c", a.color); e.style.setProperty("--d", b.color);
      this.calls.replaceChildren(e); sounds.versus();
      setTimeout(() => e.classList.add("off"), 1700); setTimeout(() => e.remove(), 2000);
    }
    this.alive = up.length;
    // Only good news about points: you just went past everybody.
    if (!lives && me && this.t > 3) {
      const best = Math.max(...f.people.filter((p) => p !== me).map((p) => p.points ?? 0)), leads = (me.points ?? 0) > best;
      if (leads && !this.led && this.time - this.ledAt > 7) { this.ledAt = this.time; this.call("You lead!", { color: me.color, seconds: 1 }); sounds.up(); }
      this.led = leads;
    }
  }

  // ---------------------------------------------------------------- the board

  private row(p: Someone): Row {
    const rank = el("i", { className: "rank" }), name = el("span", { className: "name" }), value = el("b", { className: "value" }), hearts = el("span", { className: "hearts" }), pic = el("i", { className: "pic" }), box = el("div", {}, pic, el("div", { className: "what" }, name, el("div", {}, value, hearts)));
    const root = el("div", { className: "gh-row" }, box, rank);
    pic.append(face(p.color, p.skin)); root.style.setProperty("--c", p.color);
    this.board.append(root);
    const r: Row = { root, box, rank, name, value, hearts, most: 0, had: -1, points: 0, text: "", out: !!p.out, outAt: 0, x: -1, y: -1, key: "", big: false, looks: p.color + JSON.stringify(p.skin) };
    this.rows.set(p.id, r);
    return r;
  }
  private ranks(f: Frame, live: boolean, W: number, H: number, u: number): void {
    const { people } = f, gone = people.length !== this.rows.size;
    if (this.board.hidden !== !live) this.board.hidden = !live;
    if (f.phase !== "playing" && f.phase !== "results") return;
    if (gone) for (const [id, r] of this.rows) if (!people.some((p) => p.id === id)) { r.root.remove(); this.rows.delete(id); }
    let moved = false;
    for (const p of people) {
      let r = this.rows.get(p.id);
      if (!r) { r = this.row(p); moved = true; }
      if (r.name.textContent !== p.name) setText(r.name, p.name);
      if (p.hearts !== undefined) {
        const h = p.hearts;
        if (h !== r.had) {
          const lost = r.had > h; r.most = Math.max(r.most, h);
          if (r.most > 4) { r.hearts.innerHTML = HEART; r.text = String(h); setText(r.value, r.text); }
          else { while (r.hearts.childElementCount < r.most) r.hearts.insertAdjacentHTML("beforeend", HEART); [...r.hearts.children].forEach((e, i) => e.classList.toggle("lost", i >= h)); }
          if (lost) again(r.box, "hit");
          r.had = h; moved = true;
        }
      } else {
        const text = p.text ?? String(p.points ?? 0);
        if (text !== r.text) { const n = p.points ?? 0; if (r.text !== "" && Math.abs(n - r.points) > 0.5) again(r.value, n > r.points ? "up" : "down"); r.text = text; setText(r.value, text); }
        if ((p.points ?? 0) !== r.points) { r.points = p.points ?? 0; moved = true; }
      }
      if (!!p.out !== r.out) {
        r.out = !!p.out; r.root.classList.toggle("out", r.out); moved = true; r.outAt = this.t;
        if (r.out && live) this.losses.push({ id: p.id, at: this.time + 0.14 });
      }
    }
    if (!live) return;
    if (moved && this.time > this.sortAt) this.sortAt = this.time + 0.25;
    else if (!this.sortAt || this.time < this.sortAt) return;
    this.sortAt = 0;
    const lives = people.some((p) => p.hearts !== undefined), was = this.order;
    const sorted = [...people].sort((a, b) => Number(!!a.out) - Number(!!b.out) || (lives ? (b.hearts ?? 0) - (a.hearts ?? 0) || this.rows.get(b.id)!.outAt - this.rows.get(a.id)!.outAt : (b.points ?? 0) - (a.points ?? 0)) || Number(b.id === f.me) - Number(a.id === f.me) || was.indexOf(a.id) - was.indexOf(b.id));
    this.order = sorted.map((p) => p.id);
    this.place(f, sorted, W, H, u);
  }
  /** Puts the board where it belongs. Everything slides there. */
  private place(f: Frame, sorted: Someone[], W: number, H: number, u: number): void {
    const small = W < 700 || H < 520, n = sorted.length, lives = sorted.some((p) => p.hearts !== undefined);
    this.board.classList.toggle("small", small);
    const cols = W > H && f.own ? 4 : 6, high = small ? 0 : Math.min(46 * u, (H * 0.66) / (n + 0.4));
    let y = 0, shared = 1;
    sorted.forEach((p, i) => {
      const r = this.rows.get(p.id)!, mine = p.id === f.me;
      if (i && (p.points ?? 0) !== (sorted[i - 1].points ?? 0)) shared = i + 1;
      const place = lives || !(sorted[0].points ?? 0) || (!mine && !(p.points ?? 0)) ? 0 : shared, x = small ? -(i % cols) * 59 * u : 0, top = small ? Math.floor(i / cols) * 40 * u : y;
      y += mine ? high * 1.26 : high;
      if (r.x !== x || r.y !== top) {
        if (r.x === -1) { r.root.style.transition = "none"; requestAnimationFrame(() => { r.root.style.transition = ""; }); }
        r.root.style.transform = `translate(${x.toFixed(1)}px, ${top.toFixed(1)}px)`; r.x = x; r.y = top;
      }
      const key = `${place}${mine}${i === 0 && !lives && (p.points ?? 0) > 0}`;
      if (key !== r.key) {
        const better = r.key && parseInt(r.key) > place; r.key = key;
        r.root.classList.toggle("me", mine); r.root.classList.toggle("first", !lives && place === 1 && (p.points ?? 0) > 0);
        setText(r.rank, place ? String(place) : "");
        if (mine && better && this.t > 2) { again(r.box, "rise"); sounds.up(); }
      }
      r.root.style.setProperty("--h", `${(small ? 34 * u : (mine ? high * 1.26 : high) - 6 * u).toFixed(1)}px`);
      r.root.style.zIndex = String(mine ? 40 : 30 - i);
    });
  }

  // ---------------------------------------------------------------- your buttons

  /** Gives the round buttons of a phone their symbol. `button` is the element, which may have its own text. */
  dress(button: HTMLElement, word: string, s?: Sign): void {
    const name = s ?? signFor(word);
    if (button.dataset.sign === name) return;
    button.dataset.sign = name;
    button.querySelector(":scope > .gh-sign")?.remove();
    // Behind its text, because that is what the controls of a game fill in.
    button.append(sign(name));
  }
  private press(f: Frame, on: boolean): void {
    if (this.acts.hidden !== !on) this.acts.hidden = !on;
    f.actions.forEach((a, i) => {
      let b = this.buttons[i];
      if (!b) {
        const pic = sign("star"), word = el("span"), key = el("kbd", { className: "gh-key" }), root = el("div", { className: "gh-act", hidden: true }, el("div", { className: "round" }, pic), el("div", { className: "hint" }, key, word));
        this.acts.append(root);
        this.buttons.push((b = { root, sign: pic, word, key, label: "", pressed: false, uses: 0, fresh: 0 }));
      }
      if (a.down && !b.pressed && on && a.label) { b.uses++; again(b.root, "press"); }
      b.pressed = !!a.down;
      if (!on) return;
      const now = performance.now();
      if (a.label !== b.label) {
        if (a.label) { const next = sign(a.sign ?? signFor(a.label)); b.sign.replaceWith(next); b.sign = next; setText(b.word, a.label); setText(b.key, a.key); b.fresh = now; if (b.label) again(b.root, "swap"); }
        b.label = a.label; b.root.hidden = !a.label;
      }
      if (!a.label) return;
      const ready = clamp(a.ready ?? 1, 0, 1), sweep = `${Math.round(ready * 100)}%`;
      if (b.root.style.getPropertyValue("--ready") !== sweep) {
        const was = b.root.classList.contains("wait");
        b.root.style.setProperty("--ready", sweep); b.root.classList.toggle("wait", ready < 1);
        if (was && ready >= 1) again(b.root, "back");
      }
      b.root.classList.toggle("known", b.uses >= 3 && now - b.fresh > 2500);
    });
  }

  // ---------------------------------------------------------------- names

  private readonly taken: number[] = [];
  private names(f: Frame, live: boolean, dt: number, u: number, W: number): void {
    if (this.tags.size > f.people.length) for (const [id, t] of this.tags) if (!f.people.some((p) => p.id === id)) { t.root.remove(); this.tags.delete(id); }
    const taken = this.taken, h = 15 * u; taken.length = 0;
    // You first, then whoever is in front.
    for (let pass = 0; pass < 2; pass++) for (const p of f.people) {
      const mine = p.id === f.me;
      if (mine !== (pass === 0)) continue;
      let t = this.tags.get(p.id);
      if (!t) {
        const badge = el("b"), name = el("span");
        t = { root: el("div", { className: "plate gh-tag" }, badge, name), badge, name, w: 0, text: "", up: 0, seen: 1, arrow: false };
        this.tagsIn.append(t.root); this.tags.set(p.id, t);
      }
      const at = f.phase === "lobby" ? undefined : f.heads.get(p.id), badge = live && f.badge ? f.badge(p.id) : "";
      if (!at) { if (t.root.style.display !== "none") t.root.style.display = "none"; continue; }
      if (t.root.style.display) t.root.style.display = "";
      if (t.arrow !== mine) { t.arrow = mine; t.root.classList.toggle("mine", mine); }
      if (t.root.dataset.c !== p.color) { t.root.dataset.c = p.color; t.root.style.setProperty("--c", p.color); }
      setText(t.badge, badge); if (badge) t.root.style.setProperty("--spot-x", `${at.x.toFixed(1)}px`);
      const text = mine ? (f.phase === "countdown" ? "You" : "") : p.name;
      if (text !== t.text || !t.w) { t.text = text; setText(t.name, text); const w = t.root.offsetWidth; t.w = w && w + 4; }
      // Names step aside upwards. When there is no room at all, they wait.
      let up = 0, free = true;
      for (; up < 3; up++) {
        const x = at.x, y = at.y - up * h; free = true;
        for (let i = 0; i < taken.length; i += 3) if (Math.abs(taken[i] - x) < (taken[i + 2] + t.w) / 2 && Math.abs(taken[i + 1] - y) < h * 0.94) { free = false; break; }
        if (free) break;
      }
      if (free) taken.push(at.x, at.y - up * h, t.w); else up = 1;
      const k = 1 - Math.exp(-14 * dt);
      t.up += (up * h - t.up) * k; t.seen += ((free || badge || mine ? 1 : 0) - t.seen) * k;
      const x = clamp(at.x, t.w / 2 + 2, W - t.w / 2 - 2);
      t.root.style.transform = `translate(${x.toFixed(1)}px, ${(at.y - t.up).toFixed(1)}px) translate(-50%, -100%)`;
      const seen = t.seen.toFixed(2); if (t.root.style.opacity !== seen) t.root.style.opacity = seen;
    }
  }

  // ---------------------------------------------------------------- the end

  private after(f: Frame, me: Someone | undefined): void {
    const done = f.people.filter((p) => p.place).sort((a, b) => a.place! - b.place!);
    if (f.hold || this.t < 1 || !done.length) return;
    if (this.act === 0) { this.act = 1; this.t = 1; this.win(f, done); }
    if (this.act === 1 && this.t > 2.7) { this.act = 2; this.list(f, done, me); }
    if (this.line3d) {
      const first = done.filter((p) => p.place === 1).slice(0, 4);
      if (!software || Math.random() < 0.5) this.line3d.draw(first.map((p) => ({ id: p.id, color: p.color, skin: p.skin, happy: true })), (id) => this.end.querySelector(`[data-hero="${CSS.escape(id)}"]`));
    }
  }
  private win(f: Frame, done: Someone[]): void {
    const first = done.filter((p) => p.place === 1), s = this.stake, taker = s?.prize && takerOf(s, done.map((p) => ({ id: p.id, place: p.place! }))), who = taker ? f.people.find((p) => p.id === taker.id) : undefined;
    // What it was about counts more than who came first, and they are not always the same.
    const heroes = first.slice(0, 4), color = heroes[0].color, own = first.some((p) => p.id === f.me), name = f.winner || (own && first.length === 1 ? "You" : first.map((p) => p.name).join(" & "));
    this.count.replaceChildren();
    this.end.style.setProperty("--c", color);
    this.line3d = new LineUp();
    const wins = (taker && s ? taker.kept ? s.keeps ?? s.prize : s.prize : "");
    const prize = s && who && taker ? el("p", { className: `gh-prize${taker.id === heroes[0].id ? "" : " other"}` }, sign("flag"), ...(taker.id === heroes[0].id ? [] : [this.head(who)]), el("span", {}, `${who.id === f.me ? "You " : taker.id === heroes[0].id ? "" : `${who.name} `}${who.id === f.me ? wins.replace(/^(\w+)s\b/, "$1") : wins}!`)) : null;
    if (prize) prize.style.setProperty("--c", s!.color ?? "#ffc94d");
    this.end.replaceChildren(
      el("div", { className: "gh-rays" }),
      el("div", { className: "gh-hero" }, el("div", { className: `figures n${heroes.length}` }, ...heroes.map((p) => { const i = el("i"); i.dataset.hero = p.id; return i; }), this.line3d.canvas),
        el("div", { className: "gh-name" }, sign("crown"), el("b", { className: name.length > 14 ? "long" : name.length > 8 ? "mid" : "" }, name), el("em", {}, own && !f.winner ? "win!" : first.length > 1 && !f.winner ? "win!" : "wins!"), ...(prize ? [prize] : []))),
    );
    this.end.hidden = false; again(this.end, "in"); document.body.classList.add("gh-over");
    this.paper.throw([color, "#ffffff", "#ffd34d", color, "#ff5a8a", "#4cc9f0"], software ? 50 : 150);
    sounds.fanfare();
  }
  /** Everybody in order, with how close it was. */
  private list(f: Frame, done: Someone[], me: Someone | undefined): void {
    const lives = done.some((p) => p.hearts !== undefined), top = Math.max(...done.map((p) => p.points ?? 0), 1), stay = (p: Someone) => { const r = this.rows.get(p.id); return r?.out && r.outAt ? r.outAt : this.lasted(done); }, long = this.lasted(done);
    const much = (p: Someone) => stay(p) / long + (this.rows.get(p.id)?.out ? 0 : 0.35 * (p.hearts ?? 0)), most = Math.max(...done.map(much));
    const size = (p: Someone, i: number) => lives ? much(p) / most : done.some((q) => (q.points ?? 0) > 0) ? (p.points ?? 0) / top : 1 - i / done.length;
    const value = (p: Someone): Node | string => !lives ? p.text ?? String(p.points ?? 0) : this.rows.get(p.id)?.out ? `${Math.round(stay(p))}s` : el("span", { className: "hearts", innerHTML: HEART.repeat(Math.min(3, p.hearts ?? 1)) });
    const rows = done.map((p, i) => {
      const e = el("div", { className: `gh-line-up${p.id === f.me ? " me" : ""}${p.place === 1 ? " first" : ""}` }, el("b", { className: "nr" }, String(p.place)), this.head(p), el("div", { className: "bar" }, el("i"), el("span", {}, p.id === f.me ? "You" : p.name)), el("b", { className: "how" }, value(p)));
      e.style.setProperty("--c", p.color); e.style.setProperty("--i", String(i)); e.style.setProperty("--w", String(clamp(size(p, i), 0.03, 1)));
      return e;
    });
    const box = el("div", { className: "gh-order" }, ...rows);
    box.style.setProperty("--n", String(done.length));
    // The one line that a loser wants to know.
    const close = me && me.place && me.place > 1 ? this.close(done, me, lives, stay) : "";
    if (close) box.append(el("p", { className: "gh-close" }, close));
    this.end.classList.add("listed"); this.end.append(box);
    sounds.stamp(); rows.slice(0, 6).forEach((_, i) => setTimeout(() => { if (this.phase === "results") sounds.row(i); }, 80 + i * 60));
  }
  private lasted(done: Someone[]): number { return Math.max(1, ...done.map((p) => this.rows.get(p.id)?.outAt ?? 0)); }
  private close(done: Someone[], me: Someone, lives: boolean, stay: (p: Someone) => number): string {
    const next = done.findLast((p) => p.place! < me.place!);
    if (!next) return "";
    const win = next.place === 1 ? "the win" : next.name;
    if (lives && !me.out) { const d = (next.hearts ?? 0) - (me.hearts ?? 0); return d > 0 ? `${d === 1 ? "1 life" : `${d} lives`} from ${win}` : `So close to ${win}!`; }
    if (lives) { const d = stay(next) - stay(me); return d < 0.1 ? `So close to ${win}!` : d < 12 ? `${d < 1.5 ? "1 second" : `${Math.round(d)} seconds`} from ${win}` : ""; }
    const d = Math.round((next.points ?? 0) - (me.points ?? 0));
    return d <= 0 ? me.points || me.text ? `So close to ${win}!` : "" : `${d} ${d === 1 ? "point" : "points"} from ${win}`;
  }
}

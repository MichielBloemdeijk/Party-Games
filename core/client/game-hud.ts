import "./game-hud.css";
import type { Stake } from "../shared/round.ts";
import { el, setText } from "./dom.ts";
import { again, clamp, head, nth, prizePicture, unit, type Frame, type Free, type Someone } from "./game-bits.ts";
import { Board } from "./game-board.ts";
import { StartCard } from "./game-card.ts";
import { Ending } from "./game-end.ts";
import { sign, signFor, type Sign } from "./game-signs.ts";
import { sounds } from "./game-sounds.ts";
import { hint } from "./pad.ts";
import { practising, showPractice } from "./practice.ts";
import { roundMusic } from "./round-music.ts";
import { ranksOf, stakeOf } from "./session.ts";
import { explain } from "./tooltip.ts";

// The screen on top of a game, the same in every game: docs/screen.md tells how to use it.
export type { Action, Card, Frame, Free, Someone } from "./game-bits.ts";

interface Tag { id: string; root: HTMLElement; badge: HTMLElement; name: HTMLElement; w: number; text: string; said: string; /** Their head at the edge of the screen, for when they are outside of it. */ far: HTMLElement | null; up: number; seen: number; big: boolean; hearts: number; points: number; fresh: number }

/** Everything on top of the picture: who is winning, the clock, your buttons, the card before the start and the party at the end. */
export class GameHud {
  readonly root = el("div", { id: "gh" });
  private readonly menu: HTMLButtonElement;
  private readonly clock = el("div", { className: "gh-clock", hidden: true }, sign("wait"), el("b"));
  private readonly line = el("div", { className: "gh-line", role: "status", hidden: true }, el("span"));
  private readonly stakeChip = el("div", { className: "gh-stake", hidden: true });
  private readonly board = new Board();
  private readonly acts = el("div", { className: "gh-acts" });
  private readonly feed = el("div", { className: "gh-feed" });
  private readonly count = el("div", { className: "gh-count" });
  private readonly calls = el("div", { className: "gh-calls" });
  private readonly card = new StartCard();
  private readonly end = new Ending(this.board);
  /** Your own arrow, over everything else. */
  private readonly mine = el("div", { className: "gh-mine" });
  private readonly tagsIn: HTMLElement;
  private readonly tags = new Map<string, Tag>();
  private readonly buttons: { root: HTMLElement; sign: HTMLElement; word: HTMLElement; key: HTMLElement; label: string; pressed: boolean; uses: number; fresh: number }[] = [];
  private readonly blame = new Map<string, string>();
  private losses: { id: string; at: number }[] = [];
  private phase = "";
  /** Seconds since this phase began, and since this page began. */
  private t = 0; private time = 0;
  private counted = 9;
  private second = 99;
  private alive = 0; private led = false; private ledAt = -9; private suddenly = -9;
  private stake: Stake | null = null;
  private people: Someone[] = [];
  /** Until when the line and the clock stay out of the way of your own head. */
  private aside = 0;
  private open: Free | null = null;

  /** `menu` is what the round button does. Names above heads go into `tags`, below everything else. */
  constructor(o: { menu: () => void; into?: HTMLElement; tags?: HTMLElement }) {
    this.menu = el("button", { className: "gh-menu", ariaLabel: "Menu", onclick: (e) => { o.menu(); (e.currentTarget as HTMLElement).blur(); } }, sign("menu"));
    this.root.append(this.stakeChip, this.clock, this.line, this.board.root, this.acts, this.feed, this.calls, this.card.root, this.end.root, this.mine, this.count, this.menu);
    (o.into ?? document.getElementById("hud")!).append(this.root);
    this.tagsIn = o.tags ?? document.getElementById("plates")!;
    this.board.onOut = (id) => this.losses.push({ id, at: this.time + 0.14 });
  }

  // ---------------------------------------------------------------- what a game can say

  /** The part of the picture that nothing covers while a card is up, or null when that is nearly all of it. Point the camera there. */
  get free(): Free | null { return this.open; }
  /** The part of the picture where the game can happen: below the board and the clock, and on a phone above the thumbs. */
  get safe(): Free { const W = innerWidth, H = innerHeight, u = unit(), tall = W < H, top = tall ? 118 * u / H : 0.02; return { x: 0, y: top, w: 1, h: (tall ? 0.8 : 1) - top }; }
  /** True once the ending covers the whole game: you don't have to draw it then. */
  get covers(): boolean { return this.phase === "results" && this.end.covers; }
  /** A word in the middle: "Double!". Keep it short. */
  call(text: string, o: { small?: string; color?: string; seconds?: number } = {}): void {
    const e = el("div", { className: "gh-call" }, el("b", {}, text), ...(o.small ? [el("span", {}, o.small)] : []));
    if (o.color) e.style.setProperty("--c", o.color);
    this.calls.replaceChildren(e);
    setTimeout(() => e.classList.add("off"), (o.seconds ?? 1.3) * 1000); setTimeout(() => e.remove(), (o.seconds ?? 1.3) * 1000 + 260);
  }
  /** Time is up, but the best have just as many lives, so they play on with one each. */
  sudden(): void { this.suddenly = this.time; this.losses = []; this.call("Sudden death!", { small: "One heart each", color: "#ff5a4f", seconds: 1.9 }); sounds.sudden(); again(this.root, "hurt"); }
  /** Says who did it, just before or after somebody loses a life or is out. Without a killer it was nobody, and not whoever got them before. */
  by(victim: string, killer: string): void { if (killer && killer !== victim) this.blame.set(victim, killer); else this.blame.delete(victim); }
  /** A line at the side, with somebody's portrait. */
  tell(who: string, text: string, other = ""): void {
    const a = this.people.find((p) => p.id === who), b = this.people.find((p) => p.id === other);
    if (a) this.push([head(a), el("b", {}, text), ...(b ? [head(b)] : [])], a.color);
  }
  private push(kids: (Node | string)[], color: string): void {
    const e = el("div", { className: "gh-news" }, ...kids);
    e.style.setProperty("--c", color);
    this.feed.append(e);
    while (this.feed.childElementCount > 3) this.feed.firstElementChild!.remove();
    setTimeout(() => e.classList.add("off"), 2600); setTimeout(() => e.remove(), 2900);
  }
  /** Was there a drawing in the previous frame? */
  private told = false;
  /** How much of the bottom right corner your buttons take, in pixels. Nothing else goes there. */
  private readonly keys = { w: 0, h: 0 };
  private corner(f: Frame, u: number, on: boolean): void {
    let n = 0; if (on) for (const a of f.actions) if (a.label) n++;
    this.keys.w = !n ? 0 : f.touch ? (n > 1 ? 210 : 134) : (n * 122 + 18) * u; this.keys.h = !n ? 0 : f.touch ? (n > 1 ? 190 : 146) : 118 * u;
  }
  /** A number or word that hits the screen, in the largest gap between the people. `star` is somebody it may not cover at all. */
  private hit(text: string, how: string, f: Frame, star = f.me): void {
    this.gap(text, f, star);
    this.count.replaceChildren(el("i", { className: how }), el("b", { className: how }, text));
  }
  private gap(text: string, f: Frame, star: string): void {
    const W = innerWidth, H = innerHeight, u = unit(), tall = W < H, small = tall || H < 520, wide = (text.length > 3 ? 330 : text.length > 1 ? (small ? 190 : 310) : 120) * u, high = (small ? 105 : 150) * u, box = this.safe, live = this.phase === "playing", keys = this.keys; this.corner(f, u, live || f.touch);
    // What a game explains right now stays readable.
    const read = [...document.querySelectorAll("#gh .gh-calls > :not(.off), #gh .gh-told, #gh .pub-board:not([hidden]), #gh .gh-card .gh-how")].map((e) => e.getBoundingClientRect());
    let x = 0, y = 0, most = -Infinity;
    if (this.phase === "countdown" && !this.card.folded) { const o = this.card.free(W, H); x = (o.x + o.w / 2 - 0.5) * W; y = tall ? (o.y - 0.5) * H - 20 * u : -0.14 * H; }
    else for (const cx of tall ? [0.5] : [0.5, 0.3, 0.7]) for (let cy = Math.max(0.16, box.y + (tall ? 0.13 : 0.06)); cy < (tall ? 0.7 : 0.6); cy += 0.05) {
      let free = 2.6;
      for (const [id, h] of f.heads) { const d = Math.hypot((h.x - cx * W) / (wide * 0.62 + 34 * u), (h.y + 34 * u - cy * H) / (high * 0.6 + 46 * u)); free = Math.min(free, id === star ? d * 0.6 : d); }
      // Your buttons, and the clock with the line below it, are what you read next.
      const over = (cx * W + wide / 2 > W - keys.w && cy * H + high / 2 > H - keys.h) || (live && !tall && cy * H - high / 2 < 128 * u) || read.some((r) => Math.abs(r.x + r.width / 2 - cx * W) < (r.width + wide) / 2 && Math.abs(r.y + r.height / 2 - cy * H) < (r.height + high) / 2);
      const score = free - Math.abs(cy - 0.4) * 0.8 - Math.abs(cx - 0.5) * 1.2 - (over ? 3 : 0); if (score > most) { most = score; x = (cx - 0.5) * W; y = (cy - 0.5) * H; }
    }
    this.count.style.translate = `${x.toFixed(0)}px ${y.toFixed(0)}px`;
  }

  // ---------------------------------------------------------------- every frame

  update(f: Frame, dt: number): void {
    // In practice only you, your buttons and the names: what else there is to say is around the window.
    if (practising()) { showPractice(f); f = { ...f, phase: "practice" }; }
    this.time += dt; this.t += dt; this.people = f.people;
    if (f.phase !== this.phase) this.turn(f);
    const live = f.phase === "playing", W = innerWidth, H = innerHeight, u = unit(), me = f.people.find((p) => p.id === f.me);
    const music = f.music || undefined, left = music?.left === undefined ? f.clock : music.left;
    roundMusic.update(live && me && f.music !== false ? left ?? null : null, music?.theme, music?.from);
    if (f.phase === "countdown") this.before(f);
    if (live) this.during(f, me, H, u, dt);
    const ranks = live && this.stake?.individual ? ranksOf() : null;
    this.board.update(f, dt, W, H, u, ranks && !ranks.teams ? ranks : undefined);
    if (f.phase === "results") this.end.update(f, this.stake, me, this.t, dt);
    this.open = f.phase === "countdown" && !this.card.folded ? this.card.free(W, H) : null;
    this.press(f, (live || f.phase === "practice") && !f.touch);
    this.names(f, live || f.phase === "practice", dt, u, W, H);
  }

  /** Another phase: put the old one away. */
  private turn(f: Frame): void {
    const before = this.phase;
    explain(this.menu, { name: "Menu", key: "Esc", text: f.phase === "playing" ? f.card?.goal : undefined });
    this.phase = f.phase; this.t = 0;
    if (f.phase === "countdown" || f.phase === "lobby" || f.phase === "practice") {
      this.board.clear(); this.card.clear(); this.losses = []; this.blame.clear(); this.calls.replaceChildren(); this.feed.replaceChildren();
      this.counted = 9; this.alive = 0; this.led = false; this.second = 99; this.suddenly = -9; this.aside = 0;
    }
    if (f.phase !== "results") this.end.clear();
    if (f.phase !== "countdown") this.card.drop(f.phase === "playing");
    if (f.phase === "playing") {
      this.stake ??= stakeOf();
      if (before === "countdown") { this.hit("GO!", "go", f); sounds.go(); }
    } else if (f.phase !== "countdown") this.count.replaceChildren();
    if (f.phase === "lobby") this.stake = null;
    if (f.phase === "results" && before) {
      // On the side where the winner is not, because they are what everybody wants to see.
      const first = f.people.find((p) => p.place === 1);
      this.hit("Finish!", "finish", f, first?.id); sounds.finish(); again(this.root, "flash");
      this.calls.replaceChildren(); this.feed.replaceChildren();
    }
    this.line.hidden = this.clock.hidden = true; this.root.classList.remove("edge", "aside");
    this.root.dataset.phase = f.phase;
    this.showStake(f.me);
  }
  private showStake(me: string): void {
    const s = this.stake;
    this.stakeChip.hidden = !s || this.phase !== "playing";
    this.stakeChip.replaceChildren();
    const planet = s?.goals?.[me]?.planet ?? s?.planet;
    if (s) { this.stakeChip.append(planet ? prizePicture(planet) : sign("flag"), el("b", {}, (s.goals?.[me]?.title ?? s.title).replace(/!$/, ""))); this.stakeChip.style.setProperty("--c", s.color ?? "#ffc94d"); }
  }

  private before(f: Frame): void {
    this.stake = stakeOf();
    this.card.update(f, this.stake);
    const n = Math.ceil(f.timer);
    if (n <= 3 && n >= 1 && n < this.counted) { this.counted = n; this.hit(String(n), `n${n}`, f); sounds.count(n); }
    // A drawing that comes up just after the number pushes it aside.
    const told = !!this.root.querySelector(".gh-told"); if (told !== this.told) { this.told = told; if (told && this.counted <= 3) this.gap(String(this.counted), f, f.me); }
  }

  // ---------------------------------------------------------------- while it is going on

  private during(f: Frame, me: Someone | undefined, H: number, u: number, dt: number): void {
    const left = f.clock ?? null, n = left === null ? 99 : Math.max(0, Math.ceil(left));
    this.clock.hidden = !!f.own || left === null || left > 600;
    if (n !== this.second && left !== null) {
      this.second = n;
      setText(this.clock.lastElementChild!, n >= 60 ? `${Math.floor(n / 60)}:${String(n % 60).padStart(2, "0")}` : String(n));
      this.clock.classList.toggle("late", n <= 10); this.clock.classList.toggle("last", n <= 5);
      if (n <= 10 && n > 0 && this.t > 1) { again(this.clock, "beat"); sounds.tick(n); if (n <= 5) again(this.root, "edge"); }
    }
    const line = f.own ? "" : f.line ?? "";
    if (this.line.hidden !== !line) this.line.hidden = !line;
    const previous = this.line.firstElementChild!.textContent ?? "";
    if (line && previous !== line) {
      // A height or distance can change every frame. Let the words pop in just once.
      setText(this.line.firstElementChild!, line);
      if (line.replace(/\d+(?:\.\d+)?/g, "#") !== previous.replace(/\d+(?:\.\d+)?/g, "#")) again(this.line, "new");
    }
    // Your own head always comes first: the line goes down, and you see through the clock.
    const at = me?.out ? undefined : f.heads.get(f.me), portrait = innerWidth < H, low = (portrait ? 190 : 124) * u;
    this.aside = at && at.y < low && Math.abs(at.x - innerWidth / 2) < 330 * u ? 0.8 : Math.max(0, this.aside - dt);
    this.root.classList.toggle("aside", this.aside > 0);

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
      else if (this.time - this.suddenly < 1) continue;
      else if (by) this.push([head(by), sign("hit"), head(p), el("b", {}, by.id === f.me ? `You got ${p.name}!` : `${p.name} is out`)], by.color);
      else this.push([head(p), el("b", {}, `${p.name} is out`)], p.color);
    }
    const lives = f.people.some((p) => p.hearts !== undefined), up = f.people.filter((p) => !p.out);
    if (lives && f.people.length > 2 && up.length === 2 && this.alive > 2 && this.time - this.suddenly > 2) {
      const [a, b] = up[1].id === f.me ? [up[1], up[0]] : up, e = el("div", { className: "gh-versus" }, el("div", {}, head(a), el("b", {}, a.name)), el("em", {}, "vs"), el("div", {}, el("b", {}, b.name), head(b)));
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
        if (a.label) { const next = sign(a.sign ?? signFor(a.label)); b.sign.replaceWith(next); b.sign = next; setText(b.word, a.label); b.fresh = now; if (b.label) again(b.root, "swap"); }
        b.label = a.label; b.root.hidden = !a.label;
      }
      if (!a.label) return;
      setText(b.key, hint(a.key));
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

  private readonly edges: number[] = [];
  /** Somebody who can still win but is outside the picture: their head at the edge, with an arrow towards them. */
  private edge(t: Tag, p: Someone, at: { x: number; y: number; behind?: boolean } | undefined, W: number, H: number, u: number, box: Free): void {
    const m = 24 * u, top = box.y * H + m, low = (box.y + box.h) * H - m, off = at && !at.behind && (at.x < -4 || at.x > W + 4 || at.y < box.y * H * 0.4 || at.y > H + 30 * u);
    if (!off) { if (t.far && !t.far.hidden) t.far.hidden = true; return; }
    if (!t.far) { t.far = head(p); t.far.classList.add("gh-far"); this.tagsIn.append(t.far); }
    const x = clamp(at.x, m, W - m); let y = clamp(at.y, top, low);
    // Above your buttons, and a pile grows away from them.
    const keys = this.keys, above = x > W - keys.w - m && y > H - keys.h - m, first = above ? (y = H - keys.h - m) : clamp(at.y, top, low), way = above ? -36 * u : 36 * u;
    // Next to each other, and not on top of each other.
    for (let i = 0; i < this.edges.length; i += 2) if (Math.abs(this.edges[i] - x) < 30 * u && Math.abs(this.edges[i + 1] - y) < 34 * u) { y = this.edges[i + 1] + way; }
    // No more than three in a pile: a whole crowd at the edge would hide whoever stands there.
    const pile = Math.abs(y - first) > 80 * u; if (!pile) this.edges.push(x, y);
    t.far.hidden = pile || y > low + 40 * u; t.far.style.translate = `${(x - 12.5 * u).toFixed(1)}px ${(y - 12.5 * u).toFixed(1)}px`; t.far.style.setProperty("--way", `${Math.atan2(at.y - y, at.x - x).toFixed(2)}rad`);
  }
  private readonly taken: number[] = [];
  private readonly visible: Tag[] = [];
  private names(f: Frame, live: boolean, dt: number, u: number, W: number, H: number): void {
    if (this.tags.size > f.people.length) for (const [id, t] of this.tags) if (!f.people.some((p) => p.id === id)) { t.root.remove(); t.far?.remove(); this.tags.delete(id); }
    const visible = this.visible, box = this.safe, rehearsing = f.phase === "practice", early = !live || this.t < 4 || rehearsing;
    visible.length = this.edges.length = 0; this.corner(f, u, live);
    // You first, then whoever is in front.
    for (let pass = 0; pass < 2; pass++) for (const p of f.people) {
      const mine = p.id === f.me;
      if (mine !== (pass === 0)) continue;
      let t = this.tags.get(p.id);
      if (!t) {
        const badge = el("b"), name = el("span");
        t = { id: p.id, root: el("div", { className: `plate gh-tag${mine ? " mine" : ""}` }, badge, name), badge, name, w: 0, text: "", said: "", far: null, up: 0, seen: 1, big: false, hearts: -1, points: 0, fresh: 0 };
        t.root.style.setProperty("--c", p.color);
        (mine ? this.mine : this.tagsIn).append(t.root); this.tags.set(p.id, t);
      }
      const at = f.phase === "lobby" || (f.phase === "results" && this.t > 1) ? undefined : f.heads.get(p.id), badge = live && f.badge ? f.badge(p.id) : "";
      // Nobody needs the name of somebody they can't see. You are always somewhere.
      this.edge(t, p, live && !mine && !p.out ? at : undefined, W, H, u, box);
      if (!at || (!mine && (at.x < 4 || at.x > W - 4 || at.y < 0 || at.y > H))) { if (t.root.style.display !== "none") t.root.style.display = "none"; continue; }
      if (t.root.style.display) t.root.style.display = "";
      if (t.root.dataset.c !== p.color) { t.root.dataset.c = p.color; t.root.style.setProperty("--c", p.color); }
      if (t.said !== badge) { t.said = badge; setText(t.badge, badge); t.w = 0; }
      if (badge) t.root.style.setProperty("--spot-x", `${at.x.toFixed(1)}px`);
      const text = mine ? (f.phase === "countdown" || rehearsing ? "You" : "") : p.name;
      if (t.big !== early) { t.big = early; t.root.classList.toggle("big", early); t.w = 0; }
      if (text !== t.text) { t.text = text; setText(t.name, text); t.w = 0; }
      // Something happened to them, so for a moment it matters who it is.
      const had = p.hearts ?? -1, got = p.points ?? 0;
      if (had !== t.hearts || Math.abs(got - t.points) > 0.9) { if (live && this.t > 0.5) t.fresh = 1.6; t.hearts = had; t.points = got; }
      t.fresh = Math.max(0, t.fresh - dt);
      visible.push(t);
    }

    // Measure changed names and badges together so the browser lays them all out in one go.
    for (const t of visible) if (!t.w) { const w = t.root.offsetWidth; t.w = w && w + 4; }

    const taken = this.taken, h = (early ? 20 : 15) * u, near = 58 * u, k = 1 - Math.exp(-14 * dt);
    taken.length = 0;
    for (const t of visible) {
      const mine = t.id === f.me, at = f.heads.get(t.id)!, badge = t.said;
      // In a crowd names only hide faces. Alone they step aside upwards, and wait when there is no room.
      let up = 0, free = true;
      if (live && !mine && !early && !badge && !t.fresh) for (const q of f.people) { const o = q.id === t.id ? undefined : f.heads.get(q.id); if (o && Math.abs(o.x - at.x) < near && Math.abs(o.y - at.y) < near) { free = false; break; } }
      if (free) for (; up < 3; up++) {
        const x = at.x, y = at.y - up * h; free = true;
        for (let i = 0; i < taken.length; i += 3) if (Math.abs(taken[i] - x) < (taken[i + 2] + t.w) / 2 && Math.abs(taken[i + 1] - y) < h * 0.94) { free = false; break; }
        if (free) break;
      }
      if (free) taken.push(at.x, at.y - up * h, t.w); else up = 0;
      // Behind the card of the start your arrow would point at nothing.
      const under = mine && !!this.open && (at.x < this.open.x * W || at.y < this.open.y * H);
      t.up += (up * h - t.up) * k; t.seen = under ? 0 : t.seen + ((free || badge || mine ? 1 : 0) - t.seen) * k;
      const x = clamp(at.x, t.w / 2 + 2, W - t.w / 2 - 2), y = mine ? clamp(at.y, 34 * u, H - 8 * u) : at.y - t.up;
      t.root.style.transform = `translate(${x.toFixed(1)}px, ${(y - 3 * u).toFixed(1)}px) translate(-50%, -100%)`;
      const seen = t.seen.toFixed(2); if (t.root.style.opacity !== seen) t.root.style.opacity = seen;
    }
  }
}

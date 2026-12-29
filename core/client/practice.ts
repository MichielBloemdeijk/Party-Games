import "./practice.css";
import { LAWS } from "../shared/laws.ts";
import { COUNT, GROW, PRACTICE } from "../shared/match.ts";
import { colorOf, skinOf } from "./character.ts";
import { el, setText } from "./dom.ts";
import { frame, screenSize, setFrame, told } from "./frame.ts";
import { again, clamp, head, prizePicture, type Action, type Frame, type Someone } from "./game-bits.ts";
import { stakeFor } from "./game-card.ts";
import { LAW_SIGNS, sign, signFor } from "./game-signs.ts";
import { sounds } from "./game-sounds.ts";
import { hint, hintsNow, padOn } from "./pad.ts";
import { lawsNow, now, sayReady, stakeOf } from "./session.ts";

// Practice before a match: the game in a small window, with what to do next to it and who is ready below it. Every game gives a Lesson
// (core/shared/practice.ts), and does the rest of its page as always. "Practice" in CONTRIBUTING.md says how.

/** How long the curtain takes to close, and to open again. */
const CLOSE = 0.15, OPEN = 0.24;
type Stage = "off" | "opening" | "on" | "closing" | "growing";
type Shape = "wide" | "tall" | "flat";
interface Spot { x: number; y: number; z?: number }
interface Taught { readonly got: boolean; readonly sim: { state: { players: { forEach(f: (p: any, id: string) => void): void } } }; step(command: any, dt: number): void }

const key = (name: string) => el("kbd", { className: "gh-key" }, name);
const typing = (t: EventTarget | null) => t instanceof HTMLElement && t.matches("textarea, select, input:not([type=range]):not([type=checkbox]):not([type=color])");
/** The menu or the console is open, and that needs the whole screen. */
const away = (): boolean => document.body.classList.contains("in-menu") || document.body.classList.contains("console");

/** Everything around the window. There is one, because a page has one game. */
class Around {
  stage: Stage = "off";
  private readonly behind = el("div", { id: "practice-behind", hidden: true }, el("i", { className: "dots" }));
  private readonly clock = el("b");
  private readonly title = el("h2");
  private readonly goal = el("p", { className: "goal" });
  private readonly tip = el("p", { className: "tip" });
  private readonly how = el("div", { className: "how" });
  /** What this round is about, and the laws that count in it. */
  private readonly why = el("div", { className: "why", hidden: true });
  private readonly card = el("div", { className: "card" });
  private readonly folk = el("div", { className: "folk" });
  private readonly word = el("b");
  private readonly wait = el("small");
  private readonly undo = el("em", {}, sign("turn"), el("span", {}, "Undo"));
  private readonly enter = key("Enter");
  private readonly button = el("button", { type: "button", className: "ready" }, el("span", {}, el("i", { className: "tick" }), this.word, this.enter), this.wait, this.undo);
  /** Ready does not mean that you have to stop. */
  private readonly more = el("p", { className: "more", hidden: true }, "Keep playing!");
  private readonly stamp = el("div", { className: "got", hidden: true }, el("i", { className: "burst" }), el("b", {}, "You got it!"));
  private readonly tag = el("div", { className: "tag" }, el("b", {}, "Practice"), el("span", {}, sign("wait"), this.clock));
  private readonly rim = el("div", { className: "rim" });
  private readonly badge = el("div", { className: "badge" });
  private readonly root = el("section", { id: "practice", hidden: true, ariaLabel: "Practice" },
    this.rim, this.stamp, this.more,
    this.card, this.tag, this.folk, this.button);
  /** Over the picture itself, so that it grows along. */
  private readonly curtain = el("div", { id: "practice-curtain", hidden: true }, el("i"));
  private since = 0; private frames = 0; private built = ""; private who = ""; private got = false; private second = 0;
  private lesson: Taught | null = null;

  constructor() {
    this.card.append(this.badge, this.title, el("div", { className: "say" }, this.goal, this.tip), this.how);
    document.documentElement.append(this.behind, this.root);
    this.button.onpointerdown = (e) => e.stopPropagation();
    this.button.onclick = (e) => { e.stopPropagation(); this.button.blur(); this.toggle(); };
    // The first of all listeners, so that the games hear the right size.
    addEventListener("resize", () => { if (!told && this.boxed) this.place(); });
    // Enter is never part of a game while people practise.
    addEventListener("keydown", (e) => {
      if (e.code !== "Enter" || !this.on || away() || typing(e.target)) return;
      e.preventDefault(); e.stopImmediatePropagation();
      if (!e.repeat) this.toggle();
    }, true);
    addEventListener("pad-ready", (e) => { if (this.on && !away()) { e.preventDefault(); this.toggle(); } });
  }
  /** The small window is what people see now. */
  get on(): boolean { return this.stage === "opening" || this.stage === "on" || this.stage === "closing"; }
  private get boxed(): boolean { return this.on && !away(); }
  private get age(): number { return (performance.now() - this.since) / 1000; }
  private turn(stage: Stage): void { this.stage = stage; this.since = performance.now(); this.frames = 0; }
  private toggle(): void {
    const s = now(), me = s?.state.players.get(s.me);
    if (!me || this.stage !== "on" || s!.state.practice !== PRACTICE.on) return;
    const yes = !me.ready;
    sayReady(yes); if (yes) sounds.ready(); else sounds.unready();
    // Only when somebody else is still busy: otherwise the match starts.
    const busy = yes && [...s!.state.players].some(([id, p]) => id !== s!.me && p.inGame && !p.bot && !p.ready);
    this.more.hidden = !busy; if (busy) again(this.more, "in");
    again(this.button, "press");
  }

  open(lesson: Taught): void {
    this.lesson = lesson; this.got = false; this.built = this.who = ""; this.stamp.hidden = this.more.hidden = true; this.second = 0;
    this.root.className = this.behind.className = "";
    document.body.append(this.curtain); this.shut(true);
    this.turn("opening");
  }
  /** Every frame. Returns whether the practice game still runs. */
  step(wanted: boolean): boolean {
    this.frames++;
    const hide = !this.boxed;
    if (this.root.hidden !== hide) { this.root.hidden = this.behind.hidden = hide; if (!hide) this.place(); else if (this.on) setFrame(null); }
    if (this.stage === "opening") {
      // The first pictures are slow, and the flight from another page may still be in front of it.
      if (this.frames > 3 && this.built && !flying()) { this.shut(false); this.turn("on"); this.root.classList.add("in"); sounds.card(); }
    } else if (this.stage === "on" && !wanted) {
      // Somebody stopped it, or went to the menu: no show then.
      if (now()?.state.phase !== "countdown" || away()) { this.close(); return false; }
      this.shut(true); this.turn("closing"); sounds.away(); this.more.hidden = true; this.root.classList.add("leave");
    } else if (this.stage === "closing" && this.age > CLOSE) return false;
    return true;
  }
  /** The window grows until it is the match. The game drew its first picture behind the curtain. */
  grow(): void {
    const { x, y, w, h } = frame, s = screenSize();
    setFrame(null); this.lesson = null; document.documentElement.classList.add("growing");
    // The middle of the picture shows through the window, as large as it takes to fill it.
    const k = Math.max(w / s.w, h / s.h), cx = x + w / 2 - s.w / 2, cy = y + h / 2 - s.h / 2, ix = (s.w - w / k) / 2, iy = (s.h - h / k) / 2;
    const from = { transform: `translate(${cx}px, ${cy}px) scale(${k})`, clipPath: `inset(${iy}px ${ix}px round ${18 / k}px)` };
    // The line around the window grows along with it, and at the end it is just outside of the screen.
    const line = Array.from({ length: 13 }, (_, i) => {
      const t = i / 12, r = 1 - t, size = k + (1 - k) * t, wide = (s.w - 2 * ix * r) * size, high = (s.h - 2 * iy * r) * size, out = 14 * t * t;
      return { left: `${cx * r + (s.w - wide) / 2 - out}px`, top: `${cy * r + (s.h - high) / 2 - out}px`, width: `${wide + 2 * out}px`, height: `${high + 2 * out}px` };
    });
    Object.assign(this.rim.style, line[0]);
    Object.assign(document.body.style, from);
    this.turn("growing");
    this.start = () => {
      for (const k of ["transform", "clipPath"] as const) document.body.style[k] = "";
      const o = { duration: (GROW - CLOSE - 0.12) * 1000, easing: "cubic-bezier(.5, 0, .15, 1)" };
      document.body.animate([from, { transform: "none", clipPath: "inset(0 round 0)" }], o).onfinish = () => { if (this.stage === "growing") this.close(); };
      this.rim.animate(line, { ...o, fill: "forwards" });
      this.shut(false); sounds.grow();
    };
  }
  private start: (() => void) | null = null;
  growing(): void { if (this.stage === "growing" && ++this.frames > 2 && this.start) { this.start(); this.start = null; } }
  close(): void {
    this.lesson = null; this.start = null;
    for (const k of ["transform", "clipPath"] as const) document.body.style[k] = "";
    if (frame.on) setFrame(null);
    document.documentElement.classList.remove("growing"); this.rim.style.cssText = ""; for (const a of this.rim.getAnimations()) a.cancel();
    this.root.hidden = this.behind.hidden = this.curtain.hidden = true;
    this.turn("off");
  }
  private shut(on: boolean): void {
    const c = this.curtain; c.hidden = false;
    c.style.setProperty("--time", `${on ? CLOSE : OPEN}s`);
    // It comes from the left and leaves to the right. At the very start it is closed already.
    if (on && this.stage !== "off") { c.className = "now"; void c.offsetWidth; }
    c.className = on ? (this.stage === "off" ? "shut now" : "shut") : "open";
  }

  // ---------------------------------------------------------------- where everything is

  private get shape(): Shape { const { w, h } = screenSize(); return h > w ? "tall" : h < 520 ? "flat" : "wide"; }
  private place(): void {
    const { w: W, h: H } = screenSize(), shape = this.shape, u = clamp(Math.min(W, H) / 720, 0.8, 2);
    this.root.dataset.shape = this.behind.dataset.shape = shape;
    // On a big screen what it is about stands above the window, and on a phone below the words.
    const home = shape === "wide" ? this.root : this.card; if (this.why.parentElement !== home) home.append(this.why);
    let at: { x: number; y: number; w: number; h: number };
    if (shape === "wide") { const pad = 26 * u, card = clamp(312 * u, 250, W * 0.3), top = (this.why.hidden ? 50 : 114) * u, foot = 92 * u; at = { x: pad, y: top, w: W - card - pad * 2.6, h: H - top - foot }; }
    else {
      // The card is as high as its words, and the picture gets the rest.
      const edge = (side: string) => parseFloat(getComputedStyle(this.root).getPropertyValue(side)) || 0, box = this.card.getBoundingClientRect();
      if (shape === "tall") { const top = Math.max(96, box.bottom) + 7 + (this.root.classList.contains("many") ? 38 : 0); at = { x: 7, y: top, w: W - 14, h: H - top - 8 - edge("padding-bottom") }; }
      else { const left = Math.max(150, box.right) + 9, right = 8 + edge("padding-right"); at = { x: left, y: 9, w: W - left - right, h: H - 18 }; }
    }
    setFrame(at);
  }

  // ---------------------------------------------------------------- what it says

  /** The game tells every frame what it is showing, see game-hud.ts. */
  show(f: Frame): void {
    if (!this.lesson || !this.on) return;
    const s = now()!, { card } = f, stake = stakeOf(), why = [stake && Object.values(stakeFor(stake, s.me)).join(), ...lawsNow().map((l) => l.law + l.title)].join(), acts = f.actions.filter((a) => a.how ?? a.label);
    const built = [card.name, f.touch, hintsNow(), why, this.shape, ...acts.map((a) => a.how ?? a.label)].join("|");
    if (built !== this.built) { this.built = built; this.build(f, acts, s.me); if (this.boxed) this.place(); }
    const left = Math.max(0, Math.ceil(s.state.timer - COUNT));
    if (left !== this.second && s.state.practice === PRACTICE.on) { this.second = left; setText(this.clock, String(left)); this.tag.classList.toggle("late", left <= 10); if (left <= 5 && left > 0 && this.stage === "on") again(this.tag, "beat"); }
    this.ready(s.me);
    if (this.lesson.got && !this.got) { this.got = true; this.stamp.hidden = false; again(this.stamp, "in"); this.root.classList.add("done"); sounds.got(); }
  }
  private about(me: string): void {
    const stake = stakeOf(), s = stake && stakeFor(stake, me), item = (kind: string, picture: Node, title: string, text: string) => el("div", { className: kind }, picture, el("p", {}, el("b", {}, title), ...(text ? [el("small", {}, text)] : [])));
    const all = [...(s ? [item("stake", s.planet ? prizePicture(s.planet) : sign("flag"), s.title, s.about)] : []), ...lawsNow().map((l) => item("law", sign(LAW_SIGNS[l.law]), l.title || LAWS[l.law][0], LAWS[l.law][1]))];
    this.why.replaceChildren(...all); this.why.hidden = !all.length; this.root.classList.toggle("why-any", all.length > 0); this.root.classList.toggle("why-full", all.length > 2);
    this.why.style.setProperty("--c", stake?.color ?? "#ffc94d");
  }
  private build(f: Frame, acts: Action[], me: string): void {
    const { card, touch } = f;
    card.colors.forEach((c, i) => document.documentElement.style.setProperty(`--practice-${"abc"[i]}`, c));
    this.behind.replaceChildren(this.behind.firstElementChild!, sign(card.icon, "ghosted"));
    this.curtain.firstElementChild!.replaceChildren(sign(card.icon));
    this.badge.replaceChildren(el("i", { className: "burst" }), sign(card.icon));
    setText(this.title, card.name); setText(this.goal, card.goal); setText(this.tip, card.tip ?? ""); this.about(me);
    const longest = Math.max(7, ...card.name.split(" ").map((w) => w.length)); this.title.style.setProperty("--fit", String(Math.min(1, 10.5 / longest, 21 / card.name.length)));
    const move = touch || padOn() ? el("i", { className: "gh-stick" }, el("i")) : el("i", { className: "gh-wasd" }, ...["W", "A", "S", "D"].map((k) => key(hint(k))));
    setText(this.enter, hint("Enter"));
    this.how.replaceChildren(...(card.still ? [] : [el("div", {}, move, el("span", {}, "Move"))]), ...acts.map((a, i) => el("div", {}, touch ? el("i", { className: `gh-thumb ${i ? "two" : "one"}` }, sign(a.sign ?? signFor(a.label || a.how || ""))) : key(hint(a.key)), el("span", {}, a.how ?? a.label), ...(touch ? [] : [el("i", { className: `gh-thumb ${i ? "two" : "one"}` }, sign(a.sign ?? signFor(a.label || a.how || "")))]))));
    // A shooter has more keys than fit below each other.
    this.how.classList.toggle("lots", acts.length > 3);
    this.root.classList.toggle("touched", touch);
  }
  private ready(me: string): void {
    const s = now()!, people: { p: Someone; on: boolean }[] = [];
    for (const [id, p] of s.state.players) if (p.inGame && !p.bot) people.push({ p: { id, name: p.name, color: colorOf(p), skin: s.skins ? skinOf({ skins: s.skins }, p) : (p.skin as never) }, on: p.ready });
    const k = this.shape + people.map(({ p, on }) => `${p.id}${p.name}${p.color}${on}`).join();
    if (k === this.who) return;
    const first = !this.who; this.who = k;
    // You first, and then who we are waiting for.
    people.sort((a, b) => Number(b.p.id === me) - Number(a.p.id === me) || Number(a.on) - Number(b.on));
    const most = this.shape === "wide" ? 14 : 12, shown = people.length > most ? people.slice(0, most - 1) : people, n = shown.length + Number(shown.length < people.length);
    const mine = !!people.find((q) => q.p.id === me)?.on, wait = people.filter((q) => !q.on && q.p.id !== me).map((q) => q.p.name), old = new Map([...this.folk.children].map((e) => [(e as HTMLElement).dataset.id, e as HTMLElement]));
    // Upright, more than three do not fit next to the words. They get a row of their own, and the window moves down for it.
    const row = n > 3, moved = row !== this.root.classList.contains("many") || n !== Number(this.folk.style.getPropertyValue("--n"));
    this.root.classList.toggle("many", row); this.root.style.setProperty("--n", String(n)); this.folk.style.setProperty("--n", String(n));
    if (moved && this.shape !== "wide" && this.boxed) this.place();
    this.folk.replaceChildren(...shown.map(({ p, on }) => {
      const e = old.get(p.id) ?? el("div", { className: "one" }, head(p), el("span")); e.dataset.id = p.id;
      setText(e.lastElementChild!, p.id === me ? "You" : p.name);
      if (on !== e.classList.contains("on")) { e.classList.toggle("on", on); if (on && !first) { again(e, "pop"); if (p.id !== me) sounds.up(); } }
      return e;
    }), ...(shown.length < people.length ? [el("b", { className: "rest" }, `+${people.length - shown.length}`)] : []));
    this.root.classList.toggle("said", mine);
    setText(this.word, mine ? "Ready!" : "I'm ready");
    setText(this.wait, !mine ? "" : wait.length ? `Waiting for ${wait.length > 1 ? wait.length : wait[0]}` : "Here we go!");
  }
}
/** The flight from another page still covers everything. */
const flying = (): boolean => { const box = (window as { flight?: { box: HTMLElement | null } }).flight?.box; return !!box && !box.classList.contains("up"); };

let around: Around | null = null;
/** Is the small window what people see now? */
export const practising = (): boolean => !!around?.on;
/** For the screen on top of a game. */
export const showPractice = (f: Frame): void => around?.show(f);

/**
 * Practice in the page of a game:
 *
 *     const practice = new Practice(() => new Lesson(me, plan(state, content), (f) => view.event(f)), () => controls.reset());
 *     // every frame, before anything is drawn:
 *     const lesson = practice.update();
 *     // for every step: with a lesson its game gets the input, and the match gets nothing
 *     if (lesson) practice.step(command, 1 / TICK_RATE);
 *     // and then draw lesson.sim instead of the match, with everybody at practice.at(id, p)
 */
export class Practice<L extends Taught> {
  private lesson: L | null = null;
  private mode = ""; private level = "";
  private readonly make: () => L;
  private readonly done: () => void;
  /** Where everybody was one step ago, and how much time went by since then. */
  private was = new Map<string, Spot>(); private last = 0; private rest = 0; private length = 1 / 60;
  /** `done` cleans up when the lesson is thrown away. */
  constructor(make: () => L, done: () => void = () => {}) { this.make = make; this.done = done; around ??= new Around(); }
  /** The lesson that is going on, or null. */
  update(): L | null {
    const s = now(), a = around!, me = s?.state.players.get(s.me), wanted = !!me?.inGame && s!.state.phase === "countdown" && s!.state.practice === PRACTICE.on;
    // A host can change the game or level while the room stays in practice.
    if (wanted && (!this.lesson || this.mode !== s!.state.mode || this.level !== s!.state.level)) {
      if (this.lesson) { this.lesson = null; this.done(); }
      if (a.stage !== "off") a.close();
      this.mode = s!.state.mode; this.level = s!.state.level;
      this.was.clear();
      this.lesson = this.make(); a.open(this.lesson);
    }
    if (this.lesson && !a.step(wanted)) { this.lesson = null; this.done(); if (a.stage === "closing") a.grow(); }
    else a.growing();
    const t = performance.now(); this.rest = Math.min(this.length, this.rest + (t - this.last) / 1000); this.last = t;
    return this.lesson;
  }
  /** Nothing moves until the curtain opens, so that nobody misses the beginning. */
  step(command: object, dt: number): void {
    if (!this.lesson || (around!.stage !== "on" && around!.stage !== "closing")) return;
    this.length = dt; this.rest = Math.max(0, this.rest - dt);
    this.was.clear(); this.lesson.sim.state.players.forEach((p: Spot, id) => this.was.set(id, { x: p.x, y: p.y, z: p.z }));
    this.lesson.step(command, dt);
  }
  /** Where to draw somebody of the lesson. Many screens are faster than the rules, so this is somewhere between the last two steps. */
  at(id: string, p: Spot): { x: number; y: number; z: number } {
    const w = this.was.get(id), z = p.z ?? 0, k = clamp(this.rest / this.length, 0, 1);
    // Somebody who was put somewhere else does not fly there.
    if (!w || Math.hypot(p.x - w.x, p.y - w.y, z - (w.z ?? 0)) > 2) return { x: p.x, y: p.y, z };
    return { x: w.x + (p.x - w.x) * k, y: w.y + (p.y - w.y) * k, z: (w.z ?? 0) + (z - (w.z ?? 0)) * k };
  }
}

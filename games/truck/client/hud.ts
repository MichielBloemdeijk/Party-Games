import { colorOf, skinOf } from "../../../core/client/character.ts";
import { el, setText } from "../../../core/client/dom.ts";
import { head } from "../../../core/client/game-bits.ts";
import { GameHud, type Action, type Card, type Someone } from "../../../core/client/game-hud.ts";
import { sign } from "../../../core/client/game-signs.ts";
import { practising } from "../../../core/client/practice.ts";
import { WAKE } from "../cargo.ts";
import type { Country } from "../country.ts";
import { better, bonusOf, type Fx, type Player, type Trailer, type TruckState } from "../schema.ts";
import type { Content } from "../spec.ts";
import type { stepOf } from "../practice.ts";
import { titlesOf } from "../titles.ts";
import type { Act, Controls } from "./controls.ts";
import { MiniMap } from "./map.ts";
import { goosePicture, loadPicture, show } from "./pictures.ts";
import { PitStop } from "./pitstop.ts";
import { Signs } from "./signs.ts";
import type { Pos, View } from "./view.ts";
import { yardColor } from "./world.ts";

export const money = (n: number) => `$${Math.round(n)}`;
const HOOK = '<path d="M9 1h6v7h-2v3.500a5.800 5.800 0 1 1-7.700 5.500H9a2.300 2.300 0 1 0 2.300-2.300H9.500V8H9z"/>', BACK = '<path d="M4 3h16v4H4zM12 23l-8-9h5V8h6v6h5z"/>', HORN = '<path d="M1 9h5l9-6v18l-9-6H1z"/><path d="M17 8q3 4 0 8M20 5q5 7 0 14" fill="none" stroke="currentColor" stroke-width="2.500"/>', FIRE = '<path d="M13 0c1 5 7 7 7 14a8 8 0 0 1-16 0c0-4 2-6 4-9 0 3 1 4 2 4 2-2 3-5 3-9z"/>', TRUCK = '<path d="M1 5h13v11H1zM15 8h4.500l3.500 4v4h-8z"/><circle cx="6" cy="18.500" r="2.800"/><circle cx="18" cy="18.500" r="2.800"/>';
/** What the button does now. */
const WORDS: Record<string, string> = { hitch: "Hitch", steal: "Steal", unhook: "Unhitch", dump: "Dump", drop: "Leave" };
const weatherOf = (c: Content, mode: Content["modes"][string]): Record<string, [name: string, small: string, color: string]> => ({
  dusk: ["First shift", "Pick a load and go", "#ffb02e"], night: ["Night shift", c.world.main.nightSteal < 1 ? "Thieves are faster now" : "Follow your lights", "#9db2ff"], storm: ["Storm", `Danger money: ${mode.stormPay} times the pay`, "#8fd4e8"], rush: ["Rush hour", `Everything pays ${mode.rushPay} times as much`, "#ff7a5c"],
});

/** Everything on top of the picture that is only about this game. The board, the clock, the names and the end come from the kit. */
export class Hud {
  readonly kit: GameHud;
  readonly map = new MiniMap();
  readonly stop = new PitStop();
  readonly signs = new Signs();
  /** What you have to do now during practice, where the kit has no line. Empty in a match. */
  step: ReturnType<typeof stepOf> | "" = "";
  private pic = el("i", { className: "pic" });
  private cargo = el("div", { className: "tk-cargo", hidden: true }, this.pic, el("b", { className: "what" }), el("em"), el("div", { className: "bar" }, el("i")), el("div", { className: "to" }, el("i"), el("span"), el("small")));
  private gauge = el("div", { className: "tk-gauge", hidden: true }, el("div", { className: "dial" }, el("i"), el("b")), el("span"), el("em"));
  private alert = el("div", { className: "tk-alert", hidden: true });
  private chip = el("div", { className: "tk-teach", hidden: true, role: "status" });
  private words: { e: HTMLElement; x: number; y: number; up: number; t: number }[] = [];
  private people: Someone[] = []; private heads = new Map<string, { x: number; y: number }>();
  private stage = ""; private left = 1; private towed = ""; private card: Card | null = null; private t = 0; private titles: ReturnType<typeof titlesOf> | null = null;
  /** Something everybody should know, for a moment, and what a new load wants from you. */
  private news = { text: "", until: 0 }; private taught = new Map<string, number>();
  /** Who has been close behind you for how long, and until when we do not say it again. */
  private tail = { id: "", t: 0, quiet: 0 };
  /** Seconds in which the receipt has the middle of the screen for itself. */
  private quiet = 0;

  constructor(onMenu: () => void) {
    this.kit = new GameHud({ menu: onMenu });
    document.getElementById("hud")!.prepend(this.map.root, this.cargo, this.gauge, this.alert, this.chip, this.stop.root);
  }
  get pick(): number { return this.stop.pick; }
  set pick(n: number) { this.stop.pick = n; }
  /** Nothing of the last match or of practice stays on the screen. */
  clear(): void { for (const w of this.words) w.e.remove(); this.words = []; this.stage = ""; this.news.until = 0; this.step = ""; this.towed = ""; this.tail = { id: "", t: 0, quiet: 0 }; }
  private say(text: string, x: number, y: number, up: number, color: string, big = false): void {
    const e = el("div", { className: `tk-word${big ? " big" : ""}` }, text); e.style.setProperty("--c", color);
    document.getElementById("plates")!.append(e); this.words.push({ e, x, y, up, t: 0 });
  }
  private tell(text: string, seconds = 3.2): void { this.news.text = text; this.news.until = this.t + seconds; }

  event(f: Fx, state: TruckState, content: Content, C: Country, me: string): void {
    const mine = f.id === me, by = "by" in f ? f.by : "", kit = this.kit, load = (id: string) => content.loads[state.trailers.get(state.players.get(id)?.trailer ?? "")?.kind ?? ""], kind = (id: string) => load(id)?.name.toLowerCase() ?? "load", W = content.world.main;
    if (f.k === "paid") {
      const word = f.grade < 0 ? "Dumped" : f.grade >= 99 ? "Flawless!" : f.grade >= W.perfectAt ? "Perfect!" : f.grade >= W.goodAt ? "Nice!" : "Crooked...", K = content.loads[f.load];
      // The receipt: why it is this much.
      const parts = [...(f.left < 0.985 ? [`${Math.round(f.left * 100)}% of it left`] : ["All in one piece"]), ...(f.grade < 0 ? [`not parked x${Math.round((f.park ?? 0.5) * 100) / 100}`] : f.park !== 1 ? [`parking x${f.park}`] : []), ...(f.extra !== 1 ? [`${state.weather === "storm" ? "storm" : "rush hour"} x${f.extra}`] : [])];
      if (mine) this.quiet = 1.7;
      if (mine) kit.call(`${word} +${money(f.n)}`, { small: parts.join(", "), color: f.grade >= W.perfectAt ? "#ffd34d" : f.grade >= W.goodAt ? "#7dff8f" : "#fff", seconds: 1.9 });
      else { this.say(`+${money(f.n)}`, f.x, f.y, 5, "#ffd34d"); if (K?.trick === "gold") kit.tell(f.id, `brought ${K.name.replace(/^The /, "the ")}`); }
    } else if (f.k === "steal") {
      if (by === me) kit.call("Stolen!", { small: `Your ${kind(me)} now, and worth more`, color: "#7dff8f", seconds: 1.4 }); else if (mine) kit.call("Robbed!", { small: "You are faster now. Get it back!", color: "#ff5a4f", seconds: 1.6 });
      kit.tell(by, "robbed", f.id);
    } else if (f.k === "unhook") { if (mine) kit.call("Unhitched!", { small: "It is behind you", color: "#ff5a4f", seconds: 1.3 }); else if (by === me) kit.call("Unhitched them!", { color: "#7dff8f", seconds: 1 }); }
    else if (f.k === "wake") { if (!mine) this.say("AAAH!", f.x, f.y, 7, "#ffd34d", true); else kit.call("It is awake!", { small: "Hold on until it sleeps again", color: "#ffb02e", seconds: 1.3 }); }
    else if (f.k === "shave" && mine) this.say(`Close! +${money(f.n)}`, f.x, f.y, 3, "#8fe0ff");
    else if (f.k === "bang") this.say("BANG!", f.x, f.y, 6, "#ff8f5c", true);
    else if (f.k === "gold") kit.call(`${content.loads[state.trailers.get(state.gold)?.kind ?? ""]?.name ?? "Gold"}!`, { small: `At ${this.near(C, f.x, f.y).replace(/^The /, "the ")}. Everybody wants it`, color: "#ffd34d", seconds: 2 });
    else if (f.k === "back" && mine && !f.n) kit.call("Back on the road", { seconds: 0.9 });
    else if (f.k === "splash" && mine) kit.call("Splash!", { color: "#8fe0ff", seconds: 0.9 });
    else if (f.k === "geese") this.say("HONK!", f.x, f.y, 3, "#ffffff", mine);
    else if (f.k === "goose") { if (mine) kit.call("Goose in your cab!", { small: "It hoots by itself", color: "#ffffff", seconds: 1.5 }); else kit.tell(f.id, "has a goose in the cab"); }
    else if (f.k === "guest" && mine) this.say("Hop in!", f.x, f.y, 5, "#7dff8f", true);
    else if (f.k === "tip" && mine) this.say(`Thanks! +${money(f.n)}`, f.x, f.y, 5, "#7dff8f", true);
    else if (f.k === "flash" && mine) this.say(`${Math.round(f.n)} km/h`, f.x, f.y, 5, "#ffffff", true);
    else if (f.k === "record") { if (mine) kit.call(`Fastest so far! +${money(f.n)}`, { color: "#8fe0ff", seconds: 1.3 }); else if (by === me) kit.tell(f.id, "was faster than you"); }
    else if (f.k === "hungry") { const d = C.depots[Math.round(f.n)]; if (d) this.tell(`${d.name} is hungry: loads for it pay more`); }
  }
  private near(C: Country, x: number, y: number): string { return C.depots.reduce((a, b) => (Math.hypot(b.x - x, b.y - y) < Math.hypot(a.x - x, a.y - y) ? b : a)).name; }

  update(state: TruckState, content: Content, C: Country, me: string, view: View, pos: Pos, controls: Controls, goal: number, dt: number): void {
    const self = state.players.get(me), live = state.phase === "playing", drive = live && state.stage === "shift", touch = controls.touching, W = content.world.main, mode = content.modes[state.mode] ?? Object.values(content.modes)[0], level = content.levels[state.level] ?? Object.values(content.levels)[0], sky = weatherOf(content, mode), lesson = practising();
    this.t += dt;
    const now = `${state.phase}${state.stage}${state.shift}`;
    if (now !== this.stage) {
      this.stage = now;
      const w = sky[state.weather];
      // The first time everybody just read what to do, and the loads are what matters.
      if (drive && w && state.shift > 1) this.kit.call(w[0], { small: w[1], color: w[2], seconds: 1.8 });
      if (state.phase === "countdown") this.taught.clear();
      this.left = 1; this.since = 0;
    }
    if (drive) this.since += dt;
    this.quiet = Math.max(0, this.quiet - dt);
    this.board(state, content);
    const can = self?.can ?? "";
    const actions: Action[] = [
      { label: state.phase === "countdown" ? "Hitch" : WORDS[can] ?? "", key: "Space", how: "Hitch, steal", down: controls.down("hook"), sign: HOOK as never },
      { label: "Boost", key: "Shift", how: "Boost", ready: self?.burn ? 1 : self?.tank ?? 1, down: controls.down("boost"), sign: FIRE as never },
      { label: "Hoot", key: "E", how: lesson ? "" : "Hoot", ready: 1 - (self?.honkCd ?? 0) / 0.7, down: controls.down("honk"), sign: HORN as never },
    ];
    this.heads.clear();
    for (const [id, p] of state.players) if (p.inGame) { const s = pos(id, p), at = view.screen(s.x, s.y, 5.4); if (at && at.far < 150) this.heads.set(id, at); }
    this.card ??= { name: "Mind the Giraffe", icon: TRUCK, goal: "Haul it. Park it backwards!", tip: "Hitch a load and follow the arrows.", about: "", demo: "haul", colors: ["#e0703a", "#4a2450", "#ffd34d"] };
    this.card.about = `Hitch a load, bring it home in one piece, and back it into a bay. A perfect parking pays ${W.perfect} times as much. Most money wins.`;
    this.kit.update({
      phase: state.phase, timer: state.timer, me, touch, card: this.card, people: this.people, heads: this.heads, actions, clock: drive ? state.clock : null, line: drive && !lesson ? this.line(state, self, C, view.backing >= 0, touch) : "",
      badge: (id) => { const p = state.players.get(id); return p?.trailer && p.trailer === state.gold ? "GOLD" : ""; },
    }, dt);
    controls.show(drive && !!self?.inGame);
    if (touch) {
      const dress: Record<Act, [string, string, number]> = { hook: [WORDS[can] ?? "Hitch", HOOK, can ? 1 : 0], back: ["Back", BACK, 1], boost: ["Boost", FIRE, self?.tank ?? 1], honk: ["Hoot", HORN, 1] };
      for (const [k, [word, pic, ready]] of Object.entries(dress) as [Act, [string, string, number]][]) { const b = controls.buttons[k]; setText(b.querySelector("span")!, word); this.kit.dress(b, word, pic as never); b.style.setProperty("--ready", `${Math.round(ready * 100)}%`); b.classList.toggle("idle", k === "hook" && !can); b.classList.toggle("now", (k === "hook" && (can === "hitch" || can === "steal")) || (k === "back" && view.backing >= 0 && !!self && self.v > -0.5)); }
    }
    const t = self?.trailer ? state.trailers.get(self.trailer) : undefined;
    this.plate(state, content, C, self, t, me, pos, drive && !(this.since < 4 && !touch && state.shift === 1 && !lesson), mode);
    this.parking(self, t, drive, W, bonusOf(state.weather, mode));
    this.warn(state, content, self, t, me, drive, can, dt);
    this.learned = this.step === "done" ? this.learned + dt : 0;
    const teach = this.step && lesson && (!this.learned || (this.learned > 2.2 && this.learned < 6)) ? this.teach(this.step, C, t, touch) : "";
    this.chip.hidden = !teach; if (teach && this.chip.textContent !== teach) { this.chip.textContent = teach; this.chip.classList.remove("new"); void this.chip.offsetWidth; this.chip.classList.add("new"); }
    // The keys stand in that corner at the very start.
    this.map.root.hidden = !drive || (this.since < 4 && !touch && state.shift === 1 && !lesson);
    if (drive) this.map.update(C, level, state, me, pos, goal, t ? yardColor(t.to) : "", dt);
    this.signs.update(state, content, C, self, view, pos, me, drive && this.quiet <= 0 && (!lesson || this.learned > 6) && (state.shift === 1 || this.since > 1.5), touch, dt);
    document.body.classList.toggle("tk-picking", this.signs.row);
    this.stop.update(state, content, self, live && state.stage === "rest", sky[state.next]);
    this.words = this.words.filter((w) => { w.t += dt; const at = view.screen(w.x, w.y, w.up + w.t * 2); if (w.t > 1.3) { w.e.remove(); return false; } w.e.hidden = !at; if (at) { w.e.style.transform = `translate(${at.x.toFixed(1)}px, ${at.y.toFixed(1)}px) translate(-50%, -100%) scale(${Math.min(1, 0.4 + w.t * 6)})`; w.e.style.opacity = String(Math.min(1, (1.3 - w.t) * 3)); } return true; });
  }
  /** Seconds since you got it in practice. */
  private learned = 0;
  /** Seconds of driving in this shift. */
  private since = 0;

  /** What you carry, how it is doing, where it goes and what it is worth right now. */
  private plate(state: TruckState, content: Content, C: Country, self: Player | undefined, t: Trailer | undefined, me: string, pos: Pos, on: boolean, mode: Content["modes"][string]): void {
    const K = t && content.loads[t.kind];
    if (this.cargo.hidden !== !(on && K)) this.cargo.hidden = !(on && K);
    if (!self || !t || !K) { this.towed = ""; return; }
    if (this.towed !== self.trailer) { this.towed = self.trailer; this.left = t.left; this.taught.set(t.kind, (this.taught.get(t.kind) ?? 0) + 1); if (this.taught.get(t.kind)! <= 2) this.tell(K.says, 3.6); }
    if (this.cargo.hidden) return;
    const s = pos(me, self), way = C.guide(s.x, s.y, s.dir, t.to, 1).left, [, what, pay, , to] = this.cargo.children as unknown as HTMLElement[], bar = this.cargo.querySelector<HTMLElement>(".bar i")!, sleeps = K.trick === "sleeps", worth = t.pay * t.left * bonusOf(state.weather, mode);
    show(this.pic, loadPicture(K.looks, t.left, sleeps ? (t.awake > 0 ? 2 : t.mood) : 0));
    setText(what, K.name); setText(pay, money(worth)); setText(to.children[1], C.depots[t.to]?.name ?? ""); setText(to.children[2], C.ground(self.x, self.y).depot === t.to ? "here" : `${Math.max(1, Math.round(way / 10)) * 10} m`);
    this.cargo.style.setProperty("--c", yardColor(t.to)); this.cargo.classList.toggle("mood", sleeps); this.cargo.classList.toggle("awake", sleeps && t.awake > 0); this.cargo.classList.toggle("stir", sleeps && t.awake <= 0 && t.mood > 0.6); this.cargo.classList.toggle("poor", !sleeps && t.left < 0.5);
    // Full is good for every load. A giraffe that woke up fills it again while it calms down.
    const good = sleeps ? (t.awake > 0 ? 1 - t.awake / WAKE : 1 - t.mood) : t.left; bar.style.width = `${Math.round(good * 100)}%`;
    if (t.left < this.left - 0.012) {
      this.cargo.classList.remove("hurt"); void this.cargo.offsetWidth; this.cargo.classList.add("hurt");
      const lost = (this.left - t.left) * t.pay * bonusOf(state.weather, mode), e = el("s", {}, `-${money(lost)}`); if (lost >= 1) { this.cargo.querySelector("s")?.remove(); this.cargo.append(e); setTimeout(() => e.remove(), 1100); }
      this.left = t.left;
    }
    this.left = Math.max(this.left, t.left);
  }
  /** How good this parking is, and what that brings. */
  private parking(self: Player | undefined, t: Trailer | undefined, on: boolean, W: Content["world"][string], extra: number): void {
    const g = self?.grade ?? 0; this.gauge.hidden = !on || !g || !t;
    if (this.gauge.hidden || !t) return;
    const top = g >= W.perfectAt, fine = g >= W.goodAt, times = top ? W.perfect : fine ? W.good : W.sloppy;
    this.gauge.style.setProperty("--g", String(g)); this.gauge.style.setProperty("--good", String(W.goodAt)); this.gauge.style.setProperty("--top", String(W.perfectAt)); this.gauge.style.setProperty("--c", top ? "#ffd34d" : fine ? "#7dff8f" : "#ff8f5c"); this.gauge.classList.toggle("top", top);
    setText(this.gauge.querySelector("b")!, String(g)); setText(this.gauge.querySelector("span")!, top ? "Perfect! Keep it there" : fine ? "Good" : "Straighten up"); setText(this.gauge.querySelector("em")!, money(t.pay * t.left * times * extra));
  }
  /** Who is stealing from you, who is about to, how far you are yourself, and geese. */
  private warn(state: TruckState, content: Content, self: Player | undefined, t: Trailer | undefined, me: string, on: boolean, can: string, dt: number): void {
    let key = "", n = 0, bad = false, who: Player | undefined, text = "", picture = "";
    const T = this.tail; T.quiet = Math.max(0, T.quiet - dt);
    if (on && self) {
      if (self.thief) { who = state.players.get(self.thief); n = who?.tug ?? 0; text = "is stealing it! Boost!"; bad = true; }
      else if (self.tug > 0 && can !== "drop") { who = state.players.get(self.what); n = self.tug; text = "Stay close..."; }
      else if (self.goose > 0) { picture = goosePicture; text = "There is a goose in your cab"; n = self.goose / Math.max(0.1, content.world.main.gooseTime); }
      else if (t && self.safe <= 0) {
        // Somebody without a load who stays right behind you is up to something.
        let id = "", least = 21;
        for (const [k, q] of state.players) { if (k === me || !q.inGame || q.trailer || Math.cos(q.dir - self.dir) < 0.6) continue; const d = Math.hypot(q.x - self.x, q.y - self.y); if (d < least) { least = d; id = k; } }
        if (id && id === T.id) T.t += dt; else { T.id = id; T.t = 0; }
        if (T.t > 0.6 && T.t < 3 && T.quiet <= 0) { who = state.players.get(id); text = `wants your ${content.loads[t.kind]?.name.toLowerCase() ?? "load"}`; } else if (T.t >= 3) { T.quiet = 9; T.t = 0; }
      }
    }
    this.alert.hidden = !text;
    if (!text) return;
    key = `${text}${who?.name ?? ""}`;
    if (this.alert.dataset.key !== key) { this.alert.dataset.key = key; this.alert.replaceChildren(...(who ? [head({ color: colorOf(who), skin: skinOf(content, who) })] : picture ? [el("i", { className: "pic", innerHTML: picture })] : []), el("b", {}, who && text[0] === text[0].toLowerCase() ? `${who.name} ${text}` : text), el("i", { className: "full" })); }
    this.alert.classList.toggle("bad", bad); this.alert.style.setProperty("--n", `${Math.round(n * 100)}%`);
  }

  private teach(step: ReturnType<typeof stepOf>, C: Country, t: Trailer | undefined, touch: boolean): string {
    const yard = C.depots[t?.to ?? -1]?.name.replace(/^The /, "the ") ?? "the yard";
    return { hitch: touch ? "Tap HITCH to take the giraffe" : "Press SPACE to take the giraffe", near: "Stand in front of the giraffe", drive: `Drive to ${yard}: follow the arrows`, round: "Follow the arrows around", back: touch ? "Hold BACK. Steer where the tail goes" : "Hold S. Steer where the tail goes", straight: "The straighter, the more money", done: "Now they all drive. Steal one!" }[step];
  }
  private line(state: TruckState, self: Player | undefined, C: Country, back: boolean, touch: boolean): string {
    if (!self?.inGame) return "";
    if (state.goldIn > 0) return `Gold in ${Math.ceil(state.goldIn)}...`;
    const t = self.trailer ? state.trailers.get(self.trailer) : undefined;
    if (self.grade) return "";
    if (t && back) return touch ? "Now go BACK!" : "Now back up!  S";
    if (t && C.ground(self.x, self.y).depot === t.to) return "Follow the arrows around";
    if (this.t < this.news.until) return this.news.text;
    if (!t) return this.signs.row ? "" : self.can === "hitch" ? "" : "Get a load!";
    return "";
  }
  private board(state: TruckState, content: Content): void {
    let n = 0;
    const all = [...state.players].filter(([, p]) => p.inGame), over = state.phase === "results";
    this.titles = over ? this.titles ?? titlesOf(all) : null;
    for (const [id, p] of all) {
      const s = (this.people[n++] ??= { id: "", name: "", color: "", skin: skinOf(content, p) });
      s.id = id; s.name = p.name; s.color = colorOf(p); s.skin = skinOf(content, p); s.points = p.kos; s.text = money(p.kos); s.none = p.kos === 0;
      s.place = over ? 1 + all.filter(([, q]) => better(q, p) < 0).length : undefined;
      s.why = this.titles?.get(id)?.title;
    }
    this.people.length = n;
  }
}

import { hint } from "../../../core/client/pad.ts";
import { colorOf, skinOf } from "../../../core/client/character.ts";
import { el, setText } from "../../../core/client/dom.ts";
import { head } from "../../../core/client/game-bits.ts";
import { GameHud, type Action, type Card, type Someone } from "../../../core/client/game-hud.ts";
import { practising } from "../../../core/client/practice.ts";
import { mirror } from "../../../core/client/session.ts";
import { WAKE } from "../cargo.ts";
import { into } from "../approach.ts";
import { TRAILER, type Country } from "../country.ts";
import { boxAt, dockAt, tame } from "../drive.ts";
import { better, bonusOf, deliveryPay, NOSE, type Fx, type Player, type Trailer, type TruckState } from "../schema.ts";
import type { Content } from "../spec.ts";
import type { stepOf } from "../practice.ts";
import { titlesOf } from "../titles.ts";
import type { Act, Controls } from "./controls.ts";
import type { Sign } from "./dockhand.ts";
import { MiniMap } from "./map.ts";
import { loadPicture, show } from "./pictures.ts";
import { PitStop } from "./pitstop.ts";
import { Prey } from "./prey.ts";
import { Purse } from "./purse.ts";
import { theftWarning } from "./rules.ts";
import { Signs } from "./signs.ts";
import type { Pos, View } from "./view.ts";
import { yardColor } from "./world.ts";

export const money = (n: number) => `$${Math.round(n)}`;
const HOOK = '<path d="M9 1h6v7h-2v3.500a5.800 5.800 0 1 1-7.700 5.500H9a2.300 2.300 0 1 0 2.300-2.300H9.500V8H9z"/>', BACK = '<path d="M4 3h16v4H4zM12 23l-8-9h5V8h6v6h5z"/>', HORN = '<path d="M1 9h5l9-6v18l-9-6H1z"/><path d="M17 8q3 4 0 8M20 5q5 7 0 14" fill="none" stroke="currentColor" stroke-width="2.500"/>', FIRE = '<path d="M13 0c1 5 7 7 7 14a8 8 0 0 1-16 0c0-4 2-6 4-9 0 3 1 4 2 4 2-2 3-5 3-9z"/>', TRUCK = '<path d="M1 5h13v11H1zM15 8h4.500l3.500 4v4h-8z"/><circle cx="6" cy="18.500" r="2.800"/><circle cx="18" cy="18.500" r="2.800"/>';
/** What the button does now. */
const WORDS: Record<string, string> = { hitch: "Hitch", steal: "Steal", unhook: "Unhitch", dump: "Half pay", drop: "Leave" };
const weatherOf = (c: Content, mode: Content["modes"][string], shift: number): Record<string, [name: string, small: string, color: string]> => {
  // What is new in this shift matters more than the weather.
  const gold = mode.goldAt > 0 && shift >= mode.shifts, news = gold ? `Gold is coming. It pays $${c.world.main.goldTick} a second` : mode.orderAt > 0 && shift > 1 ? `Rush orders pay x${c.world.main.orderPay}` : "", last = gold && mode.shifts > 1 ? "Last shift" : "";
  return { dusk: [last || "First shift", news || "Pick a load and go", "#ffb02e"], night: [last || "Night", news || (c.world.main.nightSteal < 1 ? "Thieves are faster now" : "Follow your lights"), "#9db2ff"], storm: [last || "Storm", news || `Pay x${mode.stormPay}, except for gold`, "#8fd4e8"], rush: [last || "Rush hour", news || `Pay x${mode.rushPay}, except for gold`, "#ff7a5c"] };
};

/** Everything on top of the picture that is only about this game. The board, the clock, the names and the end come from the kit. */
export class Hud {
  readonly kit: GameHud;
  readonly map = new MiniMap();
  readonly stop = new PitStop();
  readonly signs = new Signs();
  readonly prey = new Prey();
  readonly purse = new Purse();
  /** Where something in the world is on the screen. */ private find: View["screen"] = () => null;
  /** What you have to do now during practice, where the kit has no line. Empty in a match. */
  step: ReturnType<typeof stepOf> | "" = "";
  private pic = el("i", { className: "pic" }); private hurry = el("u");
  private cargo = el("div", { className: "tk-cargo", hidden: true }, this.pic, el("b", { className: "what" }), el("em"), el("div", { className: "bar" }, el("i")), el("div", { className: "zs" }, ...Array.from({ length: 6 }, () => el("i", {}, "Z")), el("b")), el("div", { className: "to" }, el("i"), el("span"), el("small")), this.hurry);
  private gauge = el("div", { className: "tk-gauge", hidden: true }, el("div", { className: "dial" }, el("i"), el("b"), el("u")), el("span"), el("em"));
  private alert = el("div", { className: "tk-alert", hidden: true });
  private chip = el("div", { className: "tk-teach", hidden: true, role: "status" });
  private words: { e: HTMLElement; x: number; y: number; up: number; t: number }[] = [];
  private people: Someone[] = []; private heads = new Map<string, { x: number; y: number }>();
  /** What the one at the door should tell you. */ hand: Sign | null = null;
  private stage = ""; private left = 1; private worth = 0; private towed = ""; private card: Card | null = null; private t = 0; private titles: ReturnType<typeof titlesOf> | null = null;
  /** Something everybody should know, for a moment, and what a new load wants from you. */
  private news = { text: "", until: 0 }; private taught = new Map<string, number>();
  /** Who has been close behind you for how long, and until when we do not say it again. */
  private tail = { id: "", t: 0, quiet: 0 };
  /** Seconds in which the receipt has the middle of the screen for itself. */
  private quiet = 0;
  /** Only one big word at a time. How much the one that is up matters, until when it stays, and what waits for its turn. */
  private big = { level: 0, until: 0 }; private queue: { text: string; o: { small?: string; color?: string; seconds?: number }; level: number; from: number; till: number }[] = [];
  /** Who robbed you, for how long you still see where they are, how long you drive the wrong way, and whether you were in this match already. */
  private robber = { id: "", t: 0 }; private wrong = 0; private inside = false;

  constructor(onMenu: () => void) {
    this.kit = new GameHud({ menu: onMenu });
    // The kit has big words of its own ("You lead!"), and those wait for their turn too.
    const stamp = this.kit.call.bind(this.kit);
    this.stamp = stamp; this.kit.call = (text, o) => { if (!document.body.classList.contains("tk-backing")) this.shout(text, o, 1, true); };
    document.getElementById("hud")!.prepend(this.map.root, this.cargo, this.gauge, this.alert, this.chip, this.stop.root);
  }
  /** Nothing of the last match or of practice stays on the screen. */
  clear(): void { this.purse.clear(); this.foes.clear(); this.left = 1; for (const w of this.words) w.e.remove(); this.words = []; this.stage = ""; this.news.until = 0; this.step = ""; this.towed = ""; this.tail = { id: "", t: 0, quiet: 0 }; this.queue = []; this.big = { level: 0, until: 0 }; this.robber.t = this.quiet = this.wrong = 0; }
  private say(text: string, x: number, y: number, up: number, color: string, big = false): void {
    const e = el("div", { className: `tk-word${big ? " big" : ""}` }, text); e.style.setProperty("--c", color);
    document.getElementById("plates")!.append(e); this.words.push({ e, x, y, up, t: 0 });
  }
  private stamp: GameHud["call"];
  /** A big word in the middle. 3 is about your money, 2 is for everybody, 1 is nice to know. What matters less waits a moment, or stays away. */
  private shout(text: string, o: { small?: string; color?: string; seconds?: number } = {}, level = 1, waits = false, later = 0): void {
    if (later || (this.t < this.big.until && level < this.big.level)) { if (later || waits) this.queue.push({ text, o, level, from: this.t + later, till: this.t + later + 3 }); return; }
    this.stamp(text, o); this.big = { level, until: this.t + (o.seconds ?? 1.3) + 0.15 };
  }
  private tell(text: string, seconds = 3.2): void { this.news.text = text; this.news.until = this.t + seconds; }

  event(f: Fx, state: TruckState, content: Content, C: Country, me: string): void {
    const mine = f.id === me, by = "by" in f ? f.by : "", kit = this.kit, load = (id: string) => content.loads[state.trailers.get(state.players.get(id)?.trailer ?? "")?.kind ?? ""], kind = (id: string) => load(id)?.name.toLowerCase() ?? "load", W = content.world.main;
    if (f.k === "paid") {
      const sky = content.loads[f.load]?.trick === "gold" ? 1 : bonusOf(state.weather, content.modes[state.mode] ?? Object.values(content.modes)[0]), hurry = Math.round((f.extra / sky) * 100) / 100;
      // The whistle: everybody gets a part for how far they came.
      if (f.grade === -1 && (state.stage !== "shift" || state.clock < 0.3)) { if (mine) { this.purse.take(f.n, this.find(f.x, f.y, 3), 0.2); this.whistle(`Part pay for your ${kind(me)}: ${money(f.n)}`); } return; }
      const word = mine && this.roped && f.grade > 0 ? "Pulled in!" : f.grade === NOSE ? "Nose first" : f.grade < 0 ? "Dumped" : f.grade >= 99 ? "Flawless!" : f.grade >= W.perfectAt ? "Perfect!" : f.grade >= W.goodAt ? "Nice!" : "Crooked...", K = content.loads[f.load];
      // The receipt: why it is this much.
      const parts = [...(f.left < 0.985 ? [`${Math.round(f.left * 100)}% of it left`] : ["All in one piece"]), ...(f.grade < 0 ? [`${f.grade === NOSE ? "wrong way around" : "not parked"} x${Math.round((f.park ?? 0.5) * 100) / 100}`] : f.park !== 1 ? [`parking x${f.park}`] : []), ...(f.calm > 1 ? [`still asleep x${f.calm}`] : []), ...(hurry > 1 ? [`just in time x${hurry}`] : []), ...(sky !== 1 ? [`${state.weather === "storm" ? "storm" : "rush hour"} x${sky}`] : [])];
      const late = mine && practising() && !this.learned ? 2.1 : 0;
      if (mine) this.quiet = 1.6 + late;
      // A dock keeps the coins for a moment, because there is a load to look at.
      if (mine) this.purse.take(f.n, this.find(f.x, f.y, 3), f.grade > 0 ? 0.3 : 0.05);
      if (mine) this.shout(`${word} +${money(f.n)}`, { small: parts.join(", "), color: f.grade >= W.perfectAt ? "#ffd34d" : f.grade >= W.goodAt ? "#7dff8f" : "#fff", seconds: 1.45 }, 3, true, late);
      else { if (this.quiet <= 0) this.say(`+${money(f.n)}`, f.x, f.y, 5, "#ffd34d"); if (K?.trick === "gold") kit.tell(f.id, `brought ${K.name.replace(/^The /, "the ")}`); }
    } else if (f.k === "steal") {
      // The best ones are the ones that were almost there.
      const door = C.depots.some((d) => (state.want[d.n] ?? 0) > 0 && Math.hypot(d.x - f.x, d.y - f.y) < 80);
      if (by === me) this.shout(door ? "Right at the door!" : "Stolen!", { small: `Your ${kind(me)} now${this.loot ? `, +${money(this.loot)}` : ""}`, color: "#7dff8f", seconds: 1.4 }, 3);
      else if (mine) { this.robber = { id: by, t: 12 }; this.shout(door ? "At the door?!" : "Robbed!", { small: "Get it back!", color: "#ff5a4f", seconds: 1.6 }, 3); }
      if (by === me || mine) { const k = by === me ? f.id : by, q = this.foes.get(k) ?? { lost: 0, got: 0 }; if (mine) q.lost++; else q.got++; this.foes.set(k, q); }
      kit.tell(by, door ? "robbed at the door" : "robbed", f.id);
    } else if (f.k === "unhook") { if (mine) this.shout("Unhitched!", { small: "It is behind you", color: "#ff5a4f", seconds: 1.3 }, 3); else if (by === me) this.shout("Unhitched them!", { color: "#7dff8f", seconds: 1 }, 2); }
    else if (f.k === "wake") { if (!mine) this.say("AAAH!", f.x, f.y, 7, "#ffd34d", true); else this.shout("It is awake!", { small: "Drive smoothly, then it sleeps", color: "#ffb02e", seconds: 1.3 }); }
    else if (f.k === "shave" && mine) this.say(`Close! +${money(f.n)}`, f.x, f.y, 3, "#8fe0ff");
    else if (f.k === "bang") this.say("BANG!", f.x, f.y, 6, "#ff8f5c", true);
    else if (f.k === "gold") this.shout(`${content.loads[state.trailers.get(state.gold)?.kind ?? ""]?.name ?? "Gold"}!`, { small: `At ${this.near(C, f.x, f.y).replace(/^The /, "the ")}. Everybody wants it`, color: "#ffd34d", seconds: 2 }, 2, true);
    else if (f.k === "back" && mine && !f.n) this.shout("Back on the road", { seconds: 0.9 });
    else if (f.k === "splash" && mine) this.shout("Splash!", { color: "#8fe0ff", seconds: 0.9 });
    else if (f.k === "geese") this.say("HONK!", f.x, f.y, 3, "#ffffff", mine);
    else if (f.k === "goose") { if (mine) this.shout("Goose in your cab!", { small: "Shake the wheel to lose it", color: "#ffffff", seconds: 1.5 }); else kit.tell(f.id, "has a goose in the cab"); }
    else if (f.k === "guest" && mine) this.say("Hop in!", f.x, f.y, 5, "#7dff8f", true);
    else if (f.k === "tip" && mine) this.say(`Thanks! +${money(f.n)}`, f.x, f.y, 5, "#7dff8f", true);
    else if (f.k === "flash" && mine) this.say(`${Math.round(f.n)} km/h`, f.x, f.y, 5, "#ffffff", true);
    else if (f.k === "record") { if (mine) this.shout(`Fastest so far! +${money(f.n)}`, { color: "#8fe0ff", seconds: 1.3 }); else if (by === me) kit.tell(f.id, "was faster than you"); }
    else if (f.k === "cash" && mine) { this.loot = f.n; this.purse.take(f.n, this.find(f.x, f.y, 3), 0.35); }
    else if (f.k === "order") { const t = state.trailers.get(f.id), n = content.loads[t?.kind ?? ""]?.name, d = C.depots[t?.to ?? -1]?.name.replace(/^The /, "the "); if (n && d) { this.shout("Rush order!", { small: `${n} for ${d}. Pays x${W.orderPay}`, color: "#ff7a5c", seconds: 1.9 }, 2, true); this.tell(`Rush order: ${n.toLowerCase()} for ${d}`, 6); } }
    else if (f.k === "ordered") { if (by !== me) kit.tell(by, `brought the rush order: ${money(f.n)}`); }
    else if (f.k === "late") { if (state.players.get(me)?.trailer === f.id) this.shout("Too late!", { small: "Normal pay again", color: "#ff5a4f", seconds: 1.2 }, 2); }
    else if (f.k === "shine") { if (mine) this.say(`+${money(f.n)}`, f.x, f.y, 6, "#ffd34d"); }
    else if (f.k === "out") { const q = state.players.get(by)?.name; if (mine) this.shout("Goose out!", { small: q ? `Now ${q} has it` : "It walks home", color: "#7dff8f", seconds: 1.2 }); else if (by === me) this.shout("Goose in your cab!", { small: "Shake the wheel to lose it", color: "#ffffff", seconds: 1.5 }); }
    else if (f.k === "block" && mine) this.say(`Road block! +${money(f.n)}`, f.x, f.y, 5, "#ffd34d", true);
    else if (f.k === "burst") { if (mine) this.shout("It burst!", { small: `${money(f.n)} for the pieces. Get a new one`, color: "#ff5d8f", seconds: 1.6 }, 3); else this.say("SPLAT!", f.x, f.y, 6, "#ff5d8f", true); }
    else if (f.k === "fright") { if (mine) this.shout("Phew!", { small: `Your ${kind(me)} only just holds. Take it easy`, color: "#ffb02e", seconds: 1.5 }, 2); else this.say("EEK!", f.x, f.y, 6, "#ffd34d"); }
    else if (f.k === "rope") { if (mine) this.say("Give me that!", f.x, f.y, 5, "#ffd34d", true); }
    else if (f.k === "shake") { if (mine) this.shout("Shook them off!", { color: "#7dff8f", seconds: 1.1 }, 2); else if (by === me) this.shout("Shaken off!", { small: "Catch your breath", color: "#ff5a4f", seconds: 1.1 }, 2); }
    else if (f.k === "hungry") { const d = C.depots[Math.round(f.n)]; if (d) this.tell(`${d.name} is hungry: loads for it pay more`); }
  }
  /** What the last theft brought you at once. */ private loot = 0;
  /** Seconds since the whistle of this shift. */ private over = 0;
  private whistle(small = ""): void { this.over = 0; this.queue = []; this.big.until = 0; this.shout("Time!", { small: small || "Brakes on, everybody", color: "#ffd34d", seconds: 1.5 }, 4); }
  private near(C: Country, x: number, y: number): string { return C.depots.reduce((a, b) => (Math.hypot(b.x - x, b.y - y) < Math.hypot(a.x - x, a.y - y) ? b : a)).name; }

  update(state: TruckState, content: Content, C: Country, me: string, view: View, pos: Pos, controls: Controls, goal: number, dt: number): void {
    const self = state.players.get(me), live = state.phase === "playing", drive = live && state.stage === "shift", touch = controls.touching, W = content.world.main, mode = content.modes[state.mode] ?? Object.values(content.modes)[0], level = content.levels[state.level] ?? Object.values(content.levels)[0], sky = weatherOf(content, mode, state.shift + (state.stage === "rest" ? 1 : 0)), lesson = practising();
    /** Somebody has a rope on somebody: nothing else is said until that is over. */ const pulls = (self?.tug ?? 0) > 0;
    this.t += dt; this.find = (x, y, up) => view.screen(x, y, up);
    const now = `${state.phase}${state.stage}${state.shift}`;
    if (now !== this.stage) {
      this.stage = now;
      const w = sky[state.weather]; if (live && state.stage === "rest" && this.big.level < 4) this.whistle();
      // The first time everybody just read what to do, and the loads are what matters.
      if (drive && w && state.shift > 1) this.shout(w[0], { small: w[1], color: w[2], seconds: 1.8 }, 2);
      if (state.phase === "countdown") { this.taught.clear(); this.foes.clear(); }
      this.left = self?.trailer ? state.trailers.get(self.trailer)?.left ?? 1 : 1; this.since = 0;
    }
    if (drive) this.since += dt; if (state.stage === "rest") this.over += dt; else if (this.big.level === 4) this.big.level = 0;
    this.quiet = Math.max(0, this.quiet - dt); this.robber.t = Math.max(0, this.robber.t - dt);
    this.queue = this.queue.filter((q) => { if (this.t > q.till) return false; if (this.t < q.from || (this.t < this.big.until && q.level <= this.big.level)) return true; this.shout(q.text, q.o, q.level); return false; });
    // Somebody who comes in halfway starts with some money, and wants to know that.
    const inside = live && !!self?.inGame; if (inside && !this.inside && drive && !lesson && self!.kos > 0 && !self!.loads) this.shout("Welcome!", { small: `You start with ${money(self!.kos)}`, color: "#7dff8f", seconds: 2 }, 2); this.inside = inside;
    const back = drive && view.backing >= 0 && !!self?.trailer, busy = this.t < this.big.until;
    for (const [k, on] of [["tk-backing", back], ["tk-small", back || (touch && innerHeight < 520 && innerWidth > innerHeight && !this.cargo.hidden && this.cargo.classList.contains("here"))], ["tk-paid", this.quiet > 0], ["tk-robbing", drive && !!self?.thief]] as const) document.body.classList.toggle(k, on);
    this.board(state, content, me, dt);
    const can = self?.can ?? "";
    const actions: Action[] = [
      { label: state.phase === "countdown" ? "Hitch" : can === "dump" ? (back || self?.grade ? "" : "Hold: half pay") : can === "drop" ? "Hold: leave" : WORDS[can] ?? "", key: "Space", how: "Hitch, steal", down: controls.down("hook"), sign: HOOK as never },
      { label: "Boost", key: "Shift", how: "Boost", ready: self?.burn ? 1 : self?.tank ?? 1, down: controls.down("boost"), sign: FIRE as never },
      { label: "Hoot", key: "E", how: lesson ? "" : "Hoot", ready: 1 - (self?.honkCd ?? 0) / 0.7, down: controls.down("honk"), sign: HORN as never },
    ];
    // Everybody stands still, so there is nothing to press.
    if (state.stage === "rest") for (const a of actions) a.label = "";
    this.heads.clear();
    for (const [id, p] of state.players) if (p.inGame) { const s = pos(id, p), at = view.screen(s.x, s.y, 5.4); if (at && at.far < 150) this.heads.set(id, at); }
    this.card ??= { name: "Mind the Giraffe", icon: TRUCK, goal: "Haul it. Park it backwards!", tip: "Hitch a load and follow the arrows.", about: "", demo: "haul", colors: ["#e0703a", "#4a2450", "#ffd34d"] };
    this.card.about = `Hitch a load, bring it home in one piece, and back it into a bay. A perfect parking pays ${W.perfect} times as much. Most money wins.`;
    this.kit.update({
      phase: state.phase, timer: state.timer, me, touch, card: this.card, hold: state.phase === "results" && view.hailing, note: state.phase === "results" ? this.memory(state, self) : "", people: this.people, heads: this.heads, actions, clock: drive ? state.clock : null, line: drive && !lesson && !busy && !this.signs.row && !self?.thief && !pulls ? this.line(state, self, C, back, dt) : "",
      badge: (id) => { const p = state.players.get(id); return p?.trailer && p.trailer === state.gold ? "GOLD" : ""; },
    }, dt);
    controls.show(drive && !!self?.inGame);
    if (touch) {
      const dress: Record<Act, [string, string, number]> = { hook: [WORDS[can] ?? "Hitch", HOOK, can === "dump" || can === "drop" ? 1 - (self?.tug ?? 0) : can ? 1 : 0], back: ["Back", BACK, 1], boost: ["Boost", FIRE, self?.tank ?? 1], honk: ["Hoot", HORN, 1] };
      for (const [k, [word, pic, ready]] of Object.entries(dress) as [Act, [string, string, number]][]) { const b = controls.buttons[k]; setText(b.querySelector("span")!, word); this.kit.dress(b, word, pic as never); b.style.setProperty("--ready", `${Math.round(ready * 100)}%`); b.classList.toggle("idle", k === "hook" && !can); b.classList.toggle("hold", k === "hook" && (can === "dump" || can === "drop")); b.classList.toggle("away", k === "hook" && can === "dump" && (back || !!self?.grade)); b.classList.toggle("now", (k === "hook" && (can === "hitch" || can === "steal")) || (k === "back" && view.backing >= 0 && !!self && self.v > -0.5)); }
    }
    const t = self?.trailer ? state.trailers.get(self.trailer) : undefined;
    this.plate(state, content, C, self, t, me, pos, drive && !(this.since < 4 && !touch && state.shift === 1 && !lesson));
    this.parking(self, t, C, view.backing, drive, state, content, touch);
    this.warn(state, content, self, t, me, drive, can, busy, touch, dt);
    const after = this.step === "steal" || this.step === "grab" || this.step === "done"; this.learned = after ? this.learned + dt : 0; this.mean = this.step === "done" ? this.mean + dt : 0;
    // First enjoy the parking, then comes the other half of the game.
    const teach = this.step && lesson && (!after || (this.learned > 3 && this.mean < 5 && !(this.t < this.big.until && this.big.level > 2))) ? this.teach(this.step, C, t, touch) : "";
    this.chip.hidden = !teach; if (teach && this.chip.textContent !== teach) { this.chip.textContent = teach; this.chip.classList.remove("new"); void this.chip.offsetWidth; this.chip.classList.add("new"); }
    // The keys stand in that corner at the very start.
    this.map.root.hidden = !drive || (this.since < 4 && !touch && state.shift === 1 && !lesson);
    if (drive) this.map.update(C, state, me, pos, goal, t ? yardColor(t.to) : "", dt);
    this.signs.update(state, content, C, self, view, pos, me, drive && !pulls && this.quiet <= 0 && (!lesson || this.mean > 0) && (state.shift === 1 || this.since > 1.5), touch, dt);
    this.prey.update(state, content, C, self, view, pos, me, drive && !pulls && this.quiet <= 0 && (!lesson || (this.learned > 3 && !this.mean)) && !(this.big.level > 2 && this.t < this.big.until), this.signs.row, this.robber.t > 0 ? this.robber.id : "", touch);
    document.body.classList.toggle("tk-picking", this.signs.row);
    this.stop.update(state, content, self, live && state.stage === "rest" && this.over > 1.35, sky[state.next]);
    this.words = this.words.filter((w) => { w.t += dt; const at = view.screen(w.x, w.y, w.up + w.t * 2); if (w.t > 1.3) { w.e.remove(); return false; } w.e.hidden = !at || !drive || (this.signs.row && at.y < innerHeight * 0.36); if (at) { w.e.style.transform = `translate(${at.x.toFixed(1)}px, ${at.y.toFixed(1)}px) translate(-50%, -100%) scale(${Math.min(1, 0.4 + w.t * 6)})`; w.e.style.opacity = String(Math.min(1, (1.3 - w.t) * 3)); } return true; });
  }
  /** Seconds since you got it in practice, and since you robbed somebody there. */
  private learned = 0; private mean = 0;
  /** Seconds of driving in this shift. */
  private since = 0;

  /** What you carry, how it is doing, where it goes and what it is worth right now. */
  private plate(state: TruckState, content: Content, C: Country, self: Player | undefined, t: Trailer | undefined, me: string, pos: Pos, on: boolean): void {
    const K = t && content.loads[t.kind];
    if (this.cargo.hidden !== !(on && K)) this.cargo.hidden = !(on && K);
    if (!self || !t || !K) { this.towed = ""; return; }
    const worth = deliveryPay(t, state, content).pay;
    if (this.towed !== self.trailer) { this.towed = self.trailer; this.left = t.left; this.worth = worth; this.taught.set(t.kind, (this.taught.get(t.kind) ?? 0) + 1); if (this.taught.get(t.kind)! <= 2) this.tell(K.trick === "gold" ? `It pays you ${money(content.world.main.goldTick)} every second` : K.says, 3.6); }
    if (this.cargo.hidden) return;
    const s = pos(me, self), way = C.guide(s.x, s.y, s.dir, t.to, 1).left, here = C.ground(self.x, self.y).depot === t.to, [, what, pay, , zs, to] = this.cargo.children as unknown as HTMLElement[], bar = this.cargo.querySelector<HTMLElement>(".bar i")!, sleeps = K.trick === "sleeps";
    show(this.pic, loadPicture(K.looks, t.left, sleeps ? (t.awake > 0 ? 2 : t.mood) : 0));
    setText(what, K.name); setText(pay, money(worth)); setText(to.children[1], C.depots[t.to]?.name ?? ""); setText(to.children[2], here ? `perfect ${money(deliveryPay(t, state, content, content.world.main.perfectAt).pay)}` : `${Math.max(1, Math.round(way / 10)) * 10} m`);
    this.cargo.style.setProperty("--c", yardColor(t.to)); this.cargo.classList.toggle("mood", sleeps); this.cargo.classList.toggle("awake", sleeps && t.awake > 0); this.cargo.classList.toggle("stir", sleeps && t.awake <= 0 && t.mood > 0.6); this.cargo.classList.toggle("poor", !sleeps && t.left < 0.5);
    this.cargo.classList.toggle("here", here); this.cargo.classList.toggle("rush", t.rush > 0); if (t.rush) setText(this.hurry, `Pays x${content.world.main.orderPay} for ${t.rush} s`);
    // A giraffe has a row of Zs that go away one by one. When it is awake, a ring around its head runs out until it sleeps again.
    if (sleeps) {
      const awake = t.awake > 0, n = Math.ceil((1 - Math.min(1, t.mood)) * (zs.children.length - 1)); for (let i = 0; i < zs.children.length - 1; i++) zs.children[i].classList.toggle("off", i >= n);
      if (awake) { this.pic.style.setProperty("--ring", `${Math.round((t.awake / WAKE) * 100)}%`); setText(zs.lastElementChild as HTMLElement, `Awake! Sleeps in ${Math.ceil(t.awake)}`); }
    } else bar.style.width = `${Math.round(t.left * 100)}%`;
    if (t.left < this.left - 0.012) {
      this.cargo.classList.remove("hurt"); void this.cargo.offsetWidth; this.cargo.classList.add("hurt");
      const lost = this.worth - worth, e = el("s", {}, `-${money(lost)}`); if (lost >= 1) { this.cargo.querySelector("s")?.remove(); this.cargo.append(e); setTimeout(() => e.remove(), 1100); }
      this.left = t.left; this.worth = worth;
    }
    if (this.left < t.left) { this.left = t.left; this.worth = worth; }
  }
  /** How often everybody robbed you, and you them, for one line at the end. */ private foes = new Map<string, { lost: number; got: number }>();
  /** The dock has you on a rope. */ private roped = false;
  /** How good this parking is, and what that brings. */
  private parking(self: Player | undefined, t: Trailer | undefined, C: Country, bay: number, on: boolean, state: TruckState, content: Content, touch: boolean): void {
    const g = self?.grade ?? 0; this.gauge.hidden = !on || !self || !t || (!g && bay < 0); this.hand = null;
    if (this.gauge.hidden || !self || !t) return;
    this.roped = t.rope > 1;
    const W = content.world.main, top = g >= W.perfectAt, fine = g >= W.goodAt, way = top || this.roped || self.v > 1 ? 0 : this.wheel(self, C, t.to, bay);
    this.gauge.style.setProperty("--g", String(g)); this.gauge.style.setProperty("--good", String(W.goodAt)); this.gauge.style.setProperty("--top", String(W.perfectAt)); this.gauge.style.setProperty("--c", top ? "#ffd34d" : fine ? "#7dff8f" : g ? "#ff8f5c" : "#fff"); this.gauge.classList.toggle("top", top); this.gauge.classList.toggle("start", !g);
    const press = !g && self.v > -0.3; this.hand = { depot: t.to, bay: self.dock >= 0 ? self.dock : bay, what: top ? "top" : press ? "come" : way ? "steer" : "straight", way }; this.gauge.classList.toggle("press", press);
    this.gauge.dataset.way = way < 0 ? "left" : way > 0 ? "right" : "";
    setText(this.gauge.querySelector("b")!, g ? String(g) : ""); setText(this.gauge.querySelector("span")!, this.roped ? "Got you. Let go!" : top ? "Perfect! Keep it there" : press ? (touch ? "Hold BACK" : `Hold ${hint("S")}`) : way < 0 ? "To the left" : way > 0 ? "To the right" : fine ? "Good" : "Straight back"); setText(this.gauge.querySelector("em")!, money(deliveryPay(t, state, content, g || (this.roped ? W.goodAt : W.perfectAt)).pay));
  }
  /** Which way to steer now, to get the tail in the middle of the bay: -1 is left on the screen, and 0 is fine as it is. */
  private wheel(p: Player, C: Country, depot: number, bay: number): number {
    const k = dockAt(p, C); if (!k || k.depot !== depot) return 0;
    const look = into(p, C, depot, bay >= 0 ? bay : k.n)[2], rear = boxAt(p, -TRAILER.back), a = look ? tame(Math.atan2(look.y - rear.y, look.x - rear.x) - p.tail - Math.PI) : tame(k.turn), least = this.gauge.dataset.way ? 0.07 : 0.13;
    return Math.abs(a) < least ? 0 : -Math.sign(a) * mirror;
  }
  /** Who is stealing from you, who is about to, how far you are yourself, and geese. */
  private warn(state: TruckState, content: Content, self: Player | undefined, t: Trailer | undefined, me: string, on: boolean, can: string, busy: boolean, touch: boolean, dt: number): void {
    let key = "", n = 0, bad = false, who: Player | undefined, text = "";
    const T = this.tail; T.quiet = Math.max(0, T.quiet - dt);
    if (on && self) {
      if (self.thief) { who = state.players.get(self.thief); n = who?.tug ?? 0; text = theftWarning(content, self, who, touch); bad = true; }
      else if (self.tug > 0 && can !== "drop") { who = state.players.get(self.what); n = self.tug; text = "Stay close..."; }
      else if (t && self.safe <= 0) {
        // Somebody without a load who stays right behind you is up to something.
        let id = "", least = 21;
        for (const [k, q] of state.players) { if (k === me || !q.inGame || q.trailer || Math.cos(q.dir - self.dir) < 0.6) continue; const d = Math.hypot(q.x - self.x, q.y - self.y); if (d < least) { least = d; id = k; } }
        if (id && id === T.id) T.t += dt; else { T.id = id; T.t = 0; }
        if (T.t > 0.6 && T.t < 3 && T.quiet <= 0) { who = state.players.get(id); text = `wants your ${content.loads[t.kind]?.name.toLowerCase() ?? "load"}`; } else if (T.t >= 3) { T.quiet = 9; T.t = 0; }
      }
    }
    // A big word is up: only a thief is more important.
    if (busy && !bad) text = "";
    this.alert.hidden = !text;
    if (!text) return;
    key = `${text}${who?.name ?? ""}`;
    if (this.alert.dataset.key !== key) { this.alert.dataset.key = key; this.alert.replaceChildren(...(who ? [head({ color: colorOf(who), skin: skinOf(content, who) })] : []), el("b", {}, who && text[0] === text[0].toLowerCase() ? `${who.name} ${text}` : text), el("i", { className: "full" })); }
    this.alert.classList.toggle("bad", bad); this.alert.style.setProperty("--n", `${Math.round(n * 100)}%`);
  }

  private teach(step: ReturnType<typeof stepOf>, C: Country, t: Trailer | undefined, touch: boolean): string {
    const yard = C.depots[t?.to ?? -1]?.name.replace(/^The /, "the ") ?? "the yard", key = hint("Space").toUpperCase();
    return { hitch: touch ? "Tap HITCH to take the giraffe" : `Press ${key} to take the giraffe`, first: touch ? "The giraffe first! Tap HITCH" : `The giraffe first! Press ${key}`, near: "Stand in front of the giraffe", drive: `Drive to ${yard}: follow the arrows`, round: "Follow the arrows around", back: touch ? "Hold BACK. Steer where the tail goes" : `Hold ${hint("S")}. Steer where the tail goes`, straight: "The straighter, the more money", steal: "Somebody has jelly. Drive next to it!", grab: touch ? "Tap STEAL!" : `Press ${key}!`, done: "That was mean. Do it again!" }[step];
  }
  private line(state: TruckState, self: Player | undefined, C: Country, back: boolean, dt: number): string {
    if (!self?.inGame) return "";
    if (state.goldIn > 0) return `Gold in ${Math.ceil(state.goldIn)}...`;
    const t = self.trailer ? state.trailers.get(self.trailer) : undefined;
    if (self.grade) return "";
    if (t && back) return "";
    if (t && C.ground(self.x, self.y).depot === t.to) return self.loads < 3 ? "Follow the arrows around" : "";
    // The arrows are behind you, so nobody sees them.
    if (t || self.v < 2) { const q = t ? C.guide(self.x, self.y, self.dir, t.to, 16) : null; this.wrong = q && self.v > 1 && Math.abs(tame(Math.atan2(q.y - self.y, q.x - self.x) - self.dir)) > 2.1 ? this.wrong + dt : 0; } else this.wrong = 0;
    if (this.wrong > 0.7 && state.clock > 8) return "Turn around!";
    if (this.t < this.news.until) return this.news.text;
    // The end is about one thing.
    const keeper = state.players.get(state.trailers.get(state.gold)?.by ?? ""); if (keeper && keeper !== self) return `${keeper.name} has the gold. Steal it!`;
    // Right after a robbery the sign above the thief says what to do.
    if (!t) return this.signs.row || this.robber.t > 0 ? "" : self.can === "hitch" ? "" : "Get a load!";
    return "";
  }
  /** What you will tell the others about: one line under who won. */
  private memory(state: TruckState, self: Player | undefined): string {
    if (!self?.inGame) return ""; const all = [...this.foes].map(([id, n]) => ({ ...n, name: state.players.get(id)?.name })).filter((q) => q.name), lost = all.reduce((n, q) => n + q.lost, 0), got = all.reduce((n, q) => n + q.got, 0), worst = [...all].sort((a, b) => b.lost - a.lost)[0], best = [...all].sort((a, b) => b.got - a.got)[0];
    if (worst?.lost > 1) return lost > worst.lost ? `You were robbed ${lost} times, ${worst.lost} times by ${worst.name}` : `${worst.name} robbed you ${worst.lost} times. Remember that`;
    if (best?.got > 1) return `You robbed ${best.name} ${best.got} times. Say sorry`;
    if (self.perfects > 2) return `You parked ${self.perfects} loads perfectly`;
    if (got && lost) return `You stole ${got} and lost ${lost}`;
    return self.best > 0 ? `Your best load brought ${money(self.best)}` : "";
  }
  private board(state: TruckState, content: Content, me: string, dt: number): void {
    let n = 0;
    const all = [...state.players].filter(([, p]) => p.inGame), over = state.phase === "results";
    this.titles = over ? this.titles ?? titlesOf(all) : null;
    for (const [id, p] of all) {
      const s = (this.people[n++] ??= { id: "", name: "", color: "", skin: skinOf(content, p) });
      s.id = id; s.name = p.name; s.color = colorOf(p); s.skin = skinOf(content, p); const has = id === me && !over ? this.purse.step(p.kos, dt) : p.kos; s.points = has; s.text = money(has); s.none = has === 0;
      s.place = over ? 1 + all.filter(([, q]) => better(q, p) < 0).length : undefined;
      s.why = this.titles?.get(id)?.title;
    }
    this.people.length = n;
  }
}

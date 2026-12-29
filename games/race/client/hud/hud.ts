import { colorOf, skinOf } from "../../../../core/client/character.ts";
import { el, setText } from "../../../../core/client/dom.ts";
import { again, nth } from "../../../../core/client/game-bits.ts";
import { GameHud, type Card, type Someone } from "../../../../core/client/game-hud.ts";
import type { HelpPart } from "../../../../core/client/help.ts";
import { sounds } from "../../../../core/client/game-sounds.ts";
import { stageOf } from "../../drive.ts";
import { ITEM_LIST, ITEMS, type Item } from "../../items.ts";
import type { PracticeSim } from "../../practice.ts";
import type { Fx, Player, RaceState } from "../../schema.ts";
import type { Content } from "../../spec.ts";
import { SPARKS } from "../cars/index.ts";
import type { Seen } from "../seen.ts";
import type { View } from "../view.ts";
import { Behind } from "./behind.ts";
import type { Key } from "./controls.ts";
import { ICONS, icon } from "./icons.ts";
import { MiniMap } from "./map.ts";
import { Photo } from "./photo.ts";
import { Table } from "./table.ts";
import { clockOf, secondsOf } from "./times.ts";
import { Tower } from "./tower.ts";

/** What the speed on the screen is, for one metre per second. A little more than real, because that is more fun. */
const SHOWN = 6.4;
/** A finish this close, in seconds, gets a photo. */
const CLOSE = 0.12;
/** After the last race: seconds for its own order, before the winner of everything comes in. A round of another game has less time. */
const OWN = 4.2, SHORT = 2.4;
/** Seconds that the slot stays large after you got something. After that it is on the button. */
const FRESH = 2.6;
const STAR = "star", TIP = "Drift to fill your battery. Boost to spend it.";

export function rulesText(content: Content, state: RaceState, touch: boolean): HelpPart[] {
  const m = content.modes[state.mode], items = m?.items && content.items.main.on;
  const rules: HelpPart = ["How to play", [
    `${state.races > 1 ? `${state.races} races, with points for every place. Most points wins.` : `${state.laps > 1 ? `${state.laps} laps` : "One lap"}. First over the line wins.`} The gas goes by itself.`,
    "Hold <b>Drift</b> while you steer into a corner. The longer and tighter you drift, the better the sparks: blue, orange, pink. Let go for a push and for battery.",
    "Your <b>battery</b> also fills when you brake late, and when you drive right behind somebody. <b>Boost</b> spends it.",
    "Close behind somebody on a straight with green lines? Your <b>wing</b> opens and you are faster.",
    "Drive over the pink arrows next to the road for <b>Surge</b>: you lose a moment, but your boost is stronger and cheaper for a while.",
    "Press Boost the moment the lights go out. Too early costs you.",
  ]];
  const boxes: HelpPart[] = items ? [["Items, in the yellow boxes", [...ITEM_LIST.map((i) => `<b>${ITEMS[i].name}</b>: ${ITEMS[i].help}`), "Whoever is behind gets the strong ones more often.", ...(m.double ? ["In this mode every item counts <b>twice</b>."] : [])]]] : [];
  return touch ? [["Controls", ["Left thumb: steer. Pull it down to brake.", "Buttons on the right: drift, boost and item."]], rules, ...boxes]
    : [rules, ["Controls", ["<kbd>A</kbd> <kbd>D</kbd> or arrows: steer. <kbd>S</kbd> brake.", "<kbd>Space</kbd> drift. <kbd>Shift</kbd> boost. <kbd>E</kbd> or click: item.", "<kbd>H</kbd> this window, <kbd>Esc</kbd> menu."]], ...boxes];
}

export interface Shown { state: RaceState; content: Content; me: string; view: View; list: readonly Seen[]; own: Pick<Player, "power" | "spark" | "boosting" | "surge" | "drift">; touch: boolean; down: (k: Key) => boolean; dt: number; /** Your own practice, in the small window. */ practice?: PracticeSim }

export class Hud {
  readonly kit: GameHud;
  readonly photo = new Photo(); readonly behind = new Behind();
  private place = el("b"); private of = el("span"); private rank = el("div", { className: "race-place" }, this.place, this.of);
  private lapNo = el("b"); private lapTime = el("span"); private lap = el("div", { className: "race-lap" }, this.lapNo, this.lapTime);
  private speed = el("b"); private bar = el("i"); private bank = el("u"); private battery = el("div", { className: "race-battery" }, this.bar, this.bank, el("span"));
  private front = el("div", { className: "gap front" }, el("b"), el("em")); private back = el("div", { className: "gap back" }, el("b"), el("em")); private tag = el("div", { className: "race-tag" });
  private item = el("div", { className: "race-slot" }); private lamps = el("div", { className: "race-lights" }, el("div", {}, ...[0, 1, 2, 3, 4].map(() => el("i"))), el("p")); private note = el("div", { className: "race-note" }); private title = el("div", { className: "race-title" }, el("small"), el("b"), el("span"));
  private lesson = el("div", { className: "race-lesson" }); private step = ""; private stepped = 0; private map = new MiniMap(); private tower = new Tower(); private table = new Table();
  private root = el("div", { className: "race-hud" }, this.rank, this.lap, this.map.root, this.tower.root, this.item,
    el("div", { className: "race-dash" }, el("div", { className: "over" }, this.front, this.tag, this.back), el("div", { className: "race-speed" }, this.speed, el("span", {}, "km/h")), this.battery), this.behind.root, this.lamps, this.title, this.lesson, this.note, this.table.root, this.photo.root);
  private slot = ""; private fresh = 0; private people: Someone[] = []; private heads = new Map<string, { x: number; y: number }>(); private flash = 0; private words = ""; private spin = 0; private was = 0; private ended = 0; private long = 0; private last: { id: string; n: number; t: number } | null = null; private reacted = false; private touch = false;
  private buttons: Record<"drift" | "boost" | "item", HTMLElement>;
  private card: Card = { name: "Whoosh", icon: '<path d="M1 14l6-2 4-5h6l3 5 3 2v4H1z"/><circle cx="6.500" cy="18.500" r="3.200"/><circle cx="17.500" cy="18.500" r="3.200"/>', goal: "Get there first!", tip: TIP, about: "", demo: "race", colors: ["#7a3df0", "#2a1a66", "#4dffc3"] };

  constructor(onMenu: () => void, buttons: Record<"drift" | "boost" | "item", HTMLElement>) {
    this.buttons = buttons;
    this.kit = new GameHud({ menu: onMenu }); this.kit.root.prepend(this.root);
    this.kit.dress(buttons.drift, "Drift", "turn"); this.kit.dress(buttons.boost, "Boost", "launch"); this.kit.dress(buttons.item, "Item", STAR);
  }
  /** A line below the lap. `kind` colours it. */
  say(text: string, seconds = 1.6, kind = ""): void { this.words = text; this.flash = seconds; this.note.dataset.kind = kind; }
  /** Nothing from before is left, when a race or a practice begins. */
  clear(): void { this.flash = 0; this.photo.clear(); this.table.clear(); this.last = null; this.slot = ""; this.fresh = 0; }

  update(o: Shown): void {
    const { state: s, content, me, view, list, own, dt } = o, self = s.players.get(me)!, playing = s.phase === "playing", waiting = playing && (s.stage === "intro" || s.stage === "lights"), racing = playing && !waiting && s.stage !== "table", small = o.touch || Math.min(innerWidth, innerHeight) < 530;
    this.touch = o.touch; this.people.length = 0; this.heads.clear();
    // The last race has its own order first, and the winner of everything after that.
    if (s.phase === "results") { this.long = Math.max(this.long, s.timer); this.ended += dt; } else this.long = this.ended = 0;
    const own2 = this.long > 11 ? OWN : SHORT, hold = s.phase === "results" && (this.ended < own2 || this.photo.on > 0) && s.timer > 5, tabled = this.photo.on <= 0 && ((playing && s.stage === "table") || hold);
    for (const [id, p] of s.players) if (p.inGame) this.people.push({ id, name: p.name, color: colorOf(p), skin: skinOf(content, p), points: s.races > 1 ? p.kos : undefined, text: s.races > 1 ? undefined : p.time ? clockOf(p.time) : "Too late", place: s.phase === "results" ? p.place : undefined });
    for (const q of list) { const at = view.toScreen(q.x, q.y, q.z + 1.9); if (!at.behind && (!racing || (at.x > 0 && at.x < innerWidth)) && (q.mine || Math.hypot(q.x - view.camera.position.x, q.y - view.camera.position.z) < 75)) this.heads.set(q.id, at); }
    // On the grid you look for yourself, so a name in the same place has to go.
    const you = this.heads.get(me); if (!waiting && racing) this.heads.delete(me); else if (you && !racing) for (const [id, at] of this.heads) if (id !== me && Math.abs(at.x - you.x) < 70 && Math.abs(at.y - you.y) < 60) this.heads.delete(id);
    const held = self.item && !self.roll ? (self.item as Item) : "";
    // The numbers of the kit would run at the same time as the lights, so it stops at the number that takes the card away.
    const first = waiting && s.race === 0 && content.modes[s.mode]?.countdown > 0;
    this.card.name = (!o.practice && content.levels[s.level]?.name) || "Whoosh"; this.card.about = content.modes[s.mode]?.about ?? ""; this.card.tip = content.modes[s.mode]?.double ? "Every item counts twice!" : TIP; this.card.goal = s.races > 1 ? `${s.races} races, most points wins!` : "Get there first!";
    this.kit.update({
      phase: first ? "countdown" : s.phase, timer: first ? 3 : Math.max(s.timer, s.phase === "countdown" ? 3 : 0), me, touch: o.touch, card: this.card, people: this.people, heads: this.heads, own: true, clock: null, hold,
      actions: [{ label: "Boost", key: "Shift", how: "Boost", sign: "launch", ready: own.power / 100, down: o.down("boost") }, { label: "Drift", key: "Space", how: "Drift", sign: "turn", down: o.down("drift") }, { label: held ? ITEMS[held].short : "Item", key: "E", how: "Use item", sign: (held ? ICONS[held] : STAR) as never, ready: held ? 1 : 0, down: o.down("item") }],
      winner: s.winner.split(" wins")[0], verb: s.races > 1 ? "the Grand Prix" : "the race",
    }, dt);
    if (o.touch) { this.kit.dress(this.buttons.item, "Item", (held ? ICONS[held] : STAR) as never); const word = this.buttons.item.querySelector("span"); if (word) setText(word, held ? ITEMS[held].short : "Item"); this.buttons.item.dataset.item = held; }

    this.root.classList.toggle("on", playing || hold || (s.phase === "countdown" && s.lights > 0)); this.root.classList.toggle("racing", racing); this.root.classList.toggle("tabled", tabled); this.root.classList.toggle("there", self.time > 0); this.root.classList.toggle("small", small);
    if (racing || waiting) {
      const count = this.people.length, place = self.place || count;
      if (place !== this.was) { if (this.was && racing) { this.rank.classList.toggle("worse", place > this.was); again(this.rank, "moved"); } this.was = place; }
      setText(this.place, String(place)); setText(this.of, `${nth(place).replace(/\d+/, "")} / ${count}`);
      const final = self.lap >= s.laps && s.laps > 1 && !self.time; this.lap.classList.toggle("final", final);
      setText(this.lapNo, self.time ? "Finished" : final ? "Last lap" : s.laps > 1 ? `Lap ${self.lap}/${s.laps}` : "Race"); setText(this.lapTime, waiting ? "" : self.time ? clockOf(self.time) : `${Math.floor(self.lapTime / 60)}:${(self.lapTime % 60).toFixed(1).padStart(4, "0")}`);
      setText(this.speed, String(Math.round((list.find((q) => q.mine)?.speed ?? 0) * SHOWN)));
      this.map.draw(view.track, list); this.tower.update(s, this.people, me, small); this.near(s, me, self);
    }
    this.behind.update(s, list, { power: own.power, item: held, bag: self.bag }, racing && !self.time, o.touch);
    this.energy(content, own, self, s);
    this.holding(self, held, dt);
    this.signals(s, content, self, waiting, playing, o); this.teach(o.practice, own, o.touch, dt);
    this.flash -= dt; const line = this.flash > 0 ? this.words : racing && s.stage === "flag" ? (self.time ? "" : `${Math.ceil(s.left)} seconds left`) : "";
    if (this.flash <= 0) this.note.dataset.kind = "";
    setText(this.note, line); this.note.classList.toggle("on", !!line);
    if (playing && s.stage === "table") this.photo.hurry();
    this.photo.update(dt); if (this.photo.on > 0 && !(racing || s.phase === "results" || tabled)) this.photo.clear();
    // Nobody is at the wheel now, so nobody has to find their own car.
    this.root.classList.toggle("alone", tabled || (playing && s.stage === "intro"));
    if (tabled) this.table.update(s, content, this.people, me, dt);
  }

  /** The battery, and what the drift you are in will pay. */
  private energy(content: Content, own: Shown["own"], self: Player, s: RaceState): void {
    const R = content.drive.main, stage = stageOf(R, own.spark), pays = own.drift && stage ? [0, R.charge1, R.charge2, R.charge3][stage] * (content.classes[self.cls]?.charge ?? 1) : 0, b = this.battery;
    this.bar.style.width = `${own.power.toFixed(1)}%`; this.bank.style.left = `${own.power.toFixed(1)}%`; this.bank.style.width = `${Math.min(100 - own.power, pays).toFixed(1)}%`;
    b.style.setProperty("--spark", pays ? SPARKS[stage] : "transparent"); b.classList.toggle("boosting", own.boosting); b.classList.toggle("surge", own.surge > 0); b.classList.toggle("low", own.power < 8);
    // One word about what helps you now, and what does not.
    const [text, kind] = self.time ? ["", ""] : self.slow < 0.93 ? ["Safety Car: charging", "wait"] : own.surge > 0 ? [`Surge ${Math.ceil(own.surge)}`, "surge"] : self.bag > 0 ? [`Airbag ${Math.ceil(self.bag)}`, "bag"] : self.wing ? ["Wing open", "wing"] : self.draft > 0.45 ? ["Slipstream", "draft"] : ["", ""];
    if (text) setText(this.tag, text); this.tag.classList.toggle("on", !!text && s.stage !== "table"); if (kind) this.tag.dataset.kind = kind;
  }
  /** The names and seconds of whoever is right in front of you and right behind you. */
  private near(s: RaceState, me: string, self: Player): void {
    const at = (n: number) => this.people.find((p) => s.players.get(p.id)!.place === n), a = self.time ? undefined : at(self.place - 1), b = self.time ? undefined : at(self.place + 1);
    for (const [e, p, gap] of [[this.front, a, self.ahead], [this.back, b, b ? s.players.get(b.id)!.ahead : 0]] as const) {
      e.classList.toggle("on", !!p && s.stage === "race" && s.clock > 4); if (!p) continue;
      setText(e.children[0], p.name); setText(e.children[1], secondsOf(gap)); e.style.setProperty("--c", p.color); e.classList.toggle("close", gap < 0.6);
    }
  }
  /** What is in your hands: first a roll, then large with what it does, and after that only on its button. */
  private holding(self: Player, held: string, dt: number): void {
    this.spin += dt; const rolling = self.roll > 0, show = rolling ? ITEM_LIST[Math.floor(this.spin * 13) % ITEM_LIST.length] : held;
    if (show !== this.slot || (!rolling && this.item.classList.contains("rolling"))) {
      this.slot = show; this.item.dataset.item = show;
      if (show) this.item.replaceChildren(icon(show), ...(rolling ? [] : [el("div", {}, el("b", {}, ITEMS[show as Item].name), el("span", {}, ITEMS[show as Item].about))]));
      if (show && !rolling) { this.fresh = FRESH; again(this.item, "in"); }
    }
    this.fresh -= dt; this.item.classList.toggle("rolling", rolling); this.item.classList.toggle("on", rolling || (!!held && this.fresh > 0));
  }
  /** In practice there is one line that says what to do now. */
  private teach(p: PracticeSim | undefined, own: Shown["own"], touch: boolean, dt: number): void {
    this.root.classList.toggle("learning", !!p); this.stepped += dt; if (!p) return;
    const key = (k: string, name: string) => (touch ? `<kbd>${name}</kbd>` : `<kbd>${k}</kbd>`), side = p.corner.dir < 0 ? "left" : "right", arrow = side === "left" ? "&#9664;" : "&#9654;";
    const text = p.step === 1 ? (own.drift ? (p.sparks ? "Sparks! Let go after the corner" : "Yes! Hold it until you see sparks") : `Corner: hold ${key("Space", "Drift")}, steer ${side} ${arrow}`)
      : p.step === 2 ? `Your battery is full. Hold ${key("Shift", "Boost")} and overtake!` : "Drift, boost, overtake. That is all of it!";
    if (text !== this.step) { const next = this.step.slice(0, 6) !== text.slice(0, 6); this.step = text; this.lesson.innerHTML = text; this.stepped = 0; if (next) again(this.lesson, "in"); }
    this.lesson.dataset.step = p.step === 1 && own.drift ? "good" : String(p.step); this.lesson.classList.toggle("on", p.step < 3 || this.stepped < 4);
  }
  /** The lamps above the road, and the name of the next track. */
  private signals(s: RaceState, content: Content, self: Player, waiting: boolean, playing: boolean, o: Shown): void {
    const on = s.phase === "countdown" || waiting ? s.lights : 0, green = s.stage === "race" && s.clock < 1 && playing && content.modes[s.mode]?.winBy !== "none" && !o.practice;
    this.lamps.classList.toggle("on", !o.practice && (on > 0 || green || (waiting && s.stage === "lights"))); this.lamps.classList.toggle("go", green);
    [...this.lamps.children[0].children].forEach((l, i) => l.classList.toggle("lit", on > i));
    setText(this.lamps.children[1], green ? (this.reacted ? "" : "Boost!") : s.stage === "race" ? "" : `${o.touch ? "Tap Boost" : "Press Shift"} when they go out`);
    const intro = playing && s.stage === "intro"; this.title.classList.toggle("on", intro && !o.practice);
    if (intro) { const [a, b, c] = this.title.children; setText(a, `Race ${s.race + 1} of ${s.races}`); setText(b, content.levels[s.track]?.name ?? ""); setText(c, s.laps > 1 ? `${s.laps} laps` : "One lap"); }
  }

  event(f: Fx, s: RaceState, me: string): void {
    const name = (id: string) => s.players.get(id)?.name ?? "", self = s.players.get(me);
    if (f.k === "go") { this.clear(); this.reacted = false; if (s.race > 0) this.kit.call("Go!", { seconds: 0.8, color: "#35ff6e" }); }
    if (f.k === "points" || !("id" in f)) return;
    const mine = f.id === me;
    if (f.k === "start" && mine) this.reacted = true;
    if (f.k === "start" && mine) this.kit.call(f.t < 0 ? "Too early!" : f.t < 0.22 ? "Perfect start!" : "Good start!", { small: f.t > 0 ? `${f.t.toFixed(2)} seconds` : "Your motor stutters", color: f.t < 0 ? "#ff5a4f" : "#4dffc3", seconds: 1.1 });
    if (f.k === "surge" && mine) this.kit.call("Surge!", { small: "Stronger boost", color: "#ff5cf0", seconds: 1 });
    if (f.k === "lap" && f.n < s.laps) {
      if (f.best === 2 && f.n > 1) this.say(`Fastest lap: ${mine ? "you" : name(f.id)}, ${clockOf(f.t)}`, 2.6, "record");
      else if (mine) this.say(`${clockOf(f.t)}${f.best ? ", your best" : ""}`, 2.4, f.best ? "best" : "");
    }
    if (f.k === "last") { const p = self; if (f.id === me || !p || !p.time) this.kit.call("Last lap!", { small: f.id === me ? "You lead" : `${name(f.id)} leads`, seconds: 1.2, color: "#ffd23d" }); }
    if (f.k === "finish") {
      if (mine) this.kit.call(f.n === 1 ? "You win!" : `${nth(f.n)}!`, { small: clockOf(f.t), seconds: 1.6, color: "#ffd23d" });
      const a = this.last && this.people.find((p) => p.id === this.last!.id), b = this.people.find((p) => p.id === f.id);
      if (a && b && this.last!.n === f.n - 1 && f.t - this.last!.t < CLOSE && (f.n === 2 || mine || this.last!.id === me)) { this.photo.show(a, b, f.t - this.last!.t, s.players.get(f.id) ? Math.hypot(s.players.get(f.id)!.vx, s.players.get(f.id)!.vy) : 50, f.n - 1); this.photo.root.classList.toggle("aside", !self?.time && !mine); sounds.stamp(); }
      this.last = { id: f.id, n: f.n, t: f.t };
    }
    if (f.k === "hit") { if (mine) this.say(f.by === me ? "Your own cone!" : `${name(f.by) || "Something"} got you`, 1.3, "bad"); else if (f.by === me) this.kit.tell(me, "got", f.id); }
    if (f.k === "stopped" && mine) this.say("The cone stopped it", 1.2, "best");
    if (f.k === "saved") { if (mine) this.say("Your Airbag took it", 1.2, "best"); else if (f.by === me) this.say(`${name(f.id)} had an Airbag`, 1.2); }
    if (f.k === "safety") { if (mine) this.kit.call("Safety Car!", { small: `Sent by ${name(f.by)}`, color: "#ffb020", seconds: 1.5 }); else this.kit.tell(f.by, "sent the Safety Car to", f.id); }
  }
}

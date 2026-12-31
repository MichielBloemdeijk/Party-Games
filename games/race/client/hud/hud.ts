import { colorOf, skinOf } from "../../../../core/client/character.ts";
import { el, setText } from "../../../../core/client/dom.ts";
import { again, nth } from "../../../../core/client/game-bits.ts";
import { GameHud, type Card, type Someone } from "../../../../core/client/game-hud.ts";
import type { HelpPart } from "../../../../core/client/help.ts";
import { sounds } from "../../../../core/client/game-sounds.ts";
import { hint, padOn, walkHint } from "../../../../core/client/pad.ts";
import { WARN, stageOf } from "../../drive.ts";
import { ITEM_LIST, ITEMS, type Item } from "../../items.ts";
import { cupOf } from "../../cups.ts";
import type { PracticeSim } from "../../practice.ts";
import type { Fx, Player, RaceState } from "../../schema.ts";
import type { Content } from "../../spec.ts";
import { SPARKS } from "../cars/index.ts";
import type { Seen } from "../seen.ts";
import type { View } from "../view.ts";
import { Behind } from "./behind.ts";
import type { Key } from "./controls.ts";
import { film } from "./film.ts";
import { BOLT, CAR, DRIFT, ICONS, icon, picture } from "./icons.ts";
import { MiniMap } from "./map.ts";
import { Photo } from "./photo.ts";
import { Ring } from "./ring.ts";
import { RANK, Say } from "./say.ts";
import { Table } from "./table.ts";
import { clockOf, lapsOf, showLap } from "./times.ts";
import { Tower } from "./tower.ts";

/** What the speed on the screen is, for one metre per second. A little more than real, because that is more fun. */
const SHOWN = 6.4;
/** A finish this close, in seconds, gets a photo. */
const CLOSE = 0.15;
/** After the last race: seconds for its own order, before the winner of everything comes in. A round of another game has less time. */
const OWN = 4.2, SHORT = 2.4;
/** Seconds that the slot stays large after you got something. After that it is on the button. */
const FRESH = 2.6;
/** The tower and the map do not have to be new in every picture. */
const OFTEN = 1 / 12;
/** Names closer than this to your own car would hang in front of it. */
const NEAR = 8;
/** After this many seconds of holding a key that does nothing, the screen says why. */
const HELD = 1.2;
/** Seconds that a flag waves. */
const WAVE = 1.7;
/** A new order counts when it stays for this long, so that two cars side by side do not make the numbers flicker, and never waits longer than MOST. */
const STAYS = 0.2, MOST = 0.4;
/** Seconds between two hints, and how long the battery is empty before somebody says how to fill it. */
const HINTS = 12, EMPTY = 3;
/** Seconds between two lines about who went past whom, and that everybody is in the tower at the start. */
const CHAT = 3, ALL = 4;
const STAR = "star", TIP = "Drift to fill your battery. Boost to spend it.";

export function rulesText(content: Content, state: RaceState, touch: boolean): HelpPart[] {
  const m = content.modes[state.mode], items = m?.items && content.items.main.on;
  const endless = !lapsOf(state, content);
  const rules: HelpPart = ["How to play", [
    `${endless ? "Keep driving and try to beat your best lap." : state.races > 1 ? `${state.races} races${cupOf(state.level) ? ` on the tracks of the ${cupOf(state.level)!.name}` : ""}, with points for every place. Most points wins.` : `${state.laps > 1 ? `${state.laps} laps` : "One lap"}. First over the line wins.`} The gas goes by itself.`,
    "Hold <b>Drift</b> while you steer into a corner. The longer and tighter you drift, the better the sparks: blue, orange, pink. Let go for a push and for battery, and press <b>Boost</b> right after it for a free kick.",
    "Your <b>battery</b> also fills when you brake late, and when you drive right behind somebody. <b>Boost</b> spends it.",
    "Small green batteries lie on the straights: every one is a sip. All alone? Golden ones fall in front of you. Boost into the side of somebody and you <b>shove</b> them away and take some of theirs.",
    "Close behind somebody on a straight with green lines? Your <b>wing</b> opens and you are faster.",
    "Drive over the pink arrows next to the road for <b>Surge</b>: you lose a moment, but your boost is stronger and cheaper for a while.",
    ...(endless ? [] : [items ? "On the <b>last lap</b> boosting costs less and boxes refill faster." : "On the <b>last lap</b> boosting costs less. Save some battery for it."]),
    ...(endless ? [] : ["Press Boost the moment the lights go out. Too early costs you."]),
  ]];
  const boxes: HelpPart[] = items ? [["Items, in the yellow boxes", [...ITEM_LIST.map((i) => `<b>${ITEMS[i].name}</b>: ${ITEMS[i].help}`), "Whoever is behind gets the strong ones more often.", ...(m.double ? ["In <b>Double Trouble</b> you carry one item at a time. One press sends out two Toy Cars or drops two cones. Drop them during a warning to block both toys."] : [])]]] : [];
  if (touch) return [["Controls", ["Steer with your left thumb or turn on Gyro steering in the menu. Pull your thumb down to brake.", items ? "Use your right thumb to drift, boost and use items." : "Use your right thumb to drift and boost."]], rules, ...boxes];
  const use = items ? ` Press <kbd>${hint("E")}</kbd>${padOn() ? "" : " or click"} to use an item.` : "";
  return [rules, ["Controls", [`<kbd>${walkHint("AD")}</kbd>${padOn() ? "" : " or arrows"}: steer. <kbd>${hint("S")}</kbd> brake.`, `<kbd>${hint("Space")}</kbd> drift. <kbd>${hint("Shift")}</kbd> boost.${use}`, `${padOn() ? "" : "<kbd>H</kbd> this window, "}<kbd>${hint("Esc")}</kbd> menu.`]], ...boxes];
}

export interface Shown { state: RaceState; content: Content; me: string; view: View; list: readonly Seen[]; own: Pick<Player, "power" | "spark" | "boosting" | "surge" | "drift" | "lost" | "aim" | "path" | "s">; touch: boolean; down: (k: Key) => boolean; dt: number; /** Your own practice, in the small window. */ practice?: PracticeSim }

export class Hud {
  readonly kit: GameHud;
  readonly photo = new Photo(); readonly behind = new Behind(); readonly say = new Say(); private ring = new Ring(); private chat = 0; private order: string[] = []; private orderKey = ""; private newKey = ""; private stays = 0; private waits = 0;
  private place = el("b"); private of = el("span"); private rank = el("div", { className: "race-place" }, this.place, this.of);
  private lapNo = el("b"); private lapTime = el("span"); private lap = el("div", { className: "race-lap" }, this.lapNo, this.lapTime);
  private speed = el("b");
  private tag = el("div", { className: "race-tag" });
  private item = el("div", { className: "race-slot" }); private lamps = el("div", { className: "race-lights" }, el("div", {}, ...[0, 1, 2, 3, 4].map(() => el("i"))), el("p"), el("div", { className: "word" }, el("strong"), el("span"))); private back2 = el("div", { className: "race-turn" }, picture('<path d="M5 22V9.500a7 7 0 0 1 14 0V13h4.500L16.500 23 9.500 13H14V9.500a2.200 2.200 0 0 0-4.500 0V22z"/>'), el("b", {}, "Turn around!"));
  private cloth = el("div", { className: "race-flag" }, el("i"), el("div", {}, el("b"), el("span")), el("i")); private waved = 0; private rolls = false; private soon: { text: string; small: string; t: number } | null = null; private late = 0; private stage = ""; private ticked = 99; private often = 0; private worded = 0; private title = el("div", { className: "race-title" }, el("small"), el("b"), el("span"));
  private lesson = el("div", { className: "race-lesson" }); private step = ""; private stepped = 0; private went = 9; private map = new MiniMap(); private tower = new Tower(); private table = new Table();
  private root = el("div", { className: "race-hud" }, this.rank, this.lap, this.map.root, this.tower.root, this.item,
    el("div", { className: "race-dash" }, el("div", { className: "over" }, this.tag), el("div", { className: "race-speed" }, this.speed, el("span", {}, "km/h"))), this.ring.root, this.say.pop, this.behind.root, this.say.big, this.back2, this.lamps, this.title, this.lesson, this.say.note, this.cloth, this.table.root, this.photo.root);
  private slot = ""; private fresh = 0; private people: Someone[] = []; private heads = new Map<string, { x: number; y: number }>(); private spin = 0; private was = 0; private ended = 0; private long = 0; private last: { id: string; n: number; t: number } | null = null; private rest = 0; private touch = false; private pressed = 0; private dry = 0; private low = 0; private hinted = 0; private slid = 9; private speedy = 0; private sliding = false; private hints = { gas: 0, dry: 0, wall: 0, low: 0, long: 0 };
  private buttons: Record<"drift" | "boost" | "item", HTMLElement>;
  private card: Card = { name: "Whoosh", icon: CAR, goal: "Get there first!", tip: TIP, about: "", demo: "race", colors: ["#7a3df0", "#2a1a66", "#4dffc3"] };

  constructor(onMenu: () => void, buttons: Record<"drift" | "boost" | "item", HTMLElement>) {
    this.buttons = buttons;
    this.kit = new GameHud({ menu: onMenu }); this.kit.root.prepend(this.root);
    this.kit.dress(buttons.drift, "Drift", DRIFT as never); this.kit.dress(buttons.boost, "Boost", BOLT as never); this.kit.dress(buttons.item, "Item", STAR);
  }
  /** A hint: only when there is nothing else to read, only as long as it is true, and not too many. */
  private tip(key: keyof Hud["hints"], most: number, text: string, still: () => boolean, kind = "", seconds = 2.6): void { if (this.hinted > 0 || this.hints[key] >= most || !this.say.quiet) return; this.hints[key]++; this.hinted = HINTS; this.say.tell({ rank: RANK.hint, text, kind, seconds, still }); }
  /** Nothing from before is left, when a race or a practice begins. */
  clear(): void { for (const f of this.flies.splice(0)) f.e.remove(); this.say.clear(); this.chat = 0; this.orderKey = this.newKey = ""; this.low = this.pressed = this.dry = 0; this.slid = 9; this.photo.clear(); this.table.clear(); this.last = null; this.slot = ""; this.fresh = 0; this.waved = this.worded = 0; this.soon = null; this.cloth.classList.remove("on"); }
  /** The chequered flag, with who is there. */
  private flag(text: string, small: string, kind = ""): void { this.waved = WAVE; setText(this.cloth.children[1].children[0], text); setText(this.cloth.children[1].children[1], small); this.cloth.dataset.kind = kind; again(this.cloth, "in"); }
  /** One word in the place of the lamps. */
  private word(text: string, small: string, color: string, seconds: number): void { const w = this.lamps.children[2] as HTMLElement; setText(w.children[0], text); setText(w.children[1], small); w.style.setProperty("--c", color); this.worded = seconds; again(w, "in"); }

  update(o: Shown): void {
    const { state: s, content, me, view, list, own, dt } = o, self = s.players.get(me)!, playing = s.phase === "playing", waiting = playing && (s.stage === "intro" || s.stage === "lights"), racing = playing && !waiting && s.stage !== "table", small = o.touch || Math.min(innerWidth, innerHeight) < 530;
    this.touch = o.touch; this.view = view; this.people.length = 0; this.heads.clear();
    // The last race has its own order first, and the winner of everything after that.
    if (s.phase === "results") { this.long = Math.max(this.long, s.timer); this.ended += dt; } else this.long = this.ended = 0;
    this.rest = Math.round(content.world.main.finishTime);
    // Whoever was still driving sees the flag first, and then the table.
    if (s.stage !== this.stage) { if (this.stage === "flag" && self.came < 0 && this.waved < 0.4) { this.flag("Time is up!", `${nth(-self.came)} place`); this.late = WAVE; } this.stage = s.stage; this.ticked = 99; }
    this.late -= dt; if (this.late > 0 && s.phase === "results") this.ended = 0;
    const own2 = this.long > 11 ? OWN : SHORT, hold = s.phase === "results" && (this.ended < own2 || this.photo.on > 0) && s.timer > 5, tabled = this.photo.on <= 0 && this.late <= 0 && ((playing && s.stage === "table") || hold);
    // After the flag only those awarded a place appear, even if somebody joins or opens the menu.
    for (const [id, p] of s.players) if (s.stage === "table" ? p.came !== 0 : p.inGame) this.people.push({ id, name: p.name, color: colorOf(p), skin: skinOf(content, p), points: s.races > 1 ? p.kos : undefined, text: s.races > 1 ? undefined : p.came < 0 ? `about ${clockOf(Math.round(p.time)).slice(0, -3)}` : p.time ? clockOf(p.time) : "", place: s.phase === "results" ? p.place : undefined });
    const at0 = list.find((q) => q.mine);
    for (const q of list) { if (racing && at0 && !q.mine && Math.abs(q.x - at0.x) < NEAR && Math.hypot(q.x - at0.x, q.y - at0.y) < NEAR) continue; const at = view.toScreen(q.x, q.y, q.z + 1.9); if (!at.behind && (!racing || (at.x > 0 && at.x < innerWidth)) && (q.mine || Math.hypot(q.x - view.camera.position.x, q.y - view.camera.position.z) < 75)) this.heads.set(q.id, at); }
    // On the grid you look for yourself, so a name in the same place has to go.
    const you = this.heads.get(me); if (!waiting && racing) this.heads.delete(me); else if (you && !racing) for (const [id, at] of this.heads) if (id !== me && Math.abs(at.x - you.x) < 70 && Math.abs(at.y - you.y) < 60) this.heads.delete(id);
    const held = self.item && !self.roll ? (self.item as Item) : "";
    // The numbers of the kit would run at the same time as the lights, so it stops at the number that takes the card away.
    const laps = lapsOf(s, content), cup = cupOf(s.level);
    const mode = content.modes[s.mode], first = waiting && s.race === 0 && mode?.countdown > 0;
    this.card.about = mode?.about ?? "";
    this.card.tip = mode?.double && mode.items && content.items.main.on ? "Toy Cars coming? Drop both cones!" : TIP;
    this.card.goal = o.practice ? "First over the line wins!" : !laps ? "Beat your best lap!" : s.races > 1 ? `${cup ? `${cup.name}: ` : ""}${s.races} races, most points wins!` : `${content.levels[s.level]?.name ?? "Race"}, ${s.laps > 1 ? `${s.laps} laps` : "one lap"}`;
    if (s.phase === "countdown") { const was = this.kit.root.querySelector(".gh-card .gh-film:not(.race-film)"); if (was) was.replaceWith(film(this.people.find((p) => p.id === me)?.color ?? "#4dffc3")); }
    this.kit.update({
      phase: first ? "countdown" : s.phase, timer: first ? 3 : Math.max(s.timer, s.phase === "countdown" ? 3 : 0), me, touch: o.touch, card: this.card, people: this.people, heads: this.heads, own: true, clock: null, hold,
      actions: [{ label: "Drift", key: "Space", how: "Drift", sign: DRIFT as never, down: o.down("drift") }, { label: "Boost", key: "Shift", how: "Boost", sign: BOLT as never, ready: own.power > content.drive.main.boostFrom || own.boosting ? 1 : 0, down: o.down("boost") }, { label: held ? ITEMS[held].short : "Item", key: "E", how: "Use item", sign: (held ? ICONS[held] : STAR) as never, ready: held ? 1 : 0, down: o.down("item") }],
      winner: s.winner.split(" wins")[0], verb: s.races > 1 ? `the ${cup?.name ?? "Grand Prix"}` : "the race",
    }, dt);
    if (o.touch) { this.kit.dress(this.buttons.item, "Item", (held ? ICONS[held] : STAR) as never); const word = this.buttons.item.querySelector("span"); if (word) setText(word, held ? ITEMS[held].short : "Item"); this.buttons.item.dataset.item = held; }

    this.root.classList.toggle("on", playing || hold || (s.phase === "countdown" && s.lights > 0)); this.root.classList.toggle("racing", racing); this.root.classList.toggle("tabled", tabled); this.root.classList.toggle("there", self.time > 0); this.root.classList.toggle("small", small);
    if (racing || waiting) {
      const count = this.people.length; this.sorted(s, dt); const place = this.order.indexOf(me) + 1 || count;
      if (place !== this.was) { if (this.was && racing) { this.rank.classList.toggle("worse", place > this.was); again(this.rank, "moved"); } this.was = place; }
      setText(this.place, String(place)); setText(this.of, `${nth(place).replace(/\d+/, "")} / ${count}`);
      const final = laps > 1 && self.lap >= laps && !self.time; this.lap.classList.toggle("final", final);
      setText(this.lapNo, self.time ? "Finished" : !laps ? `Lap ${self.lap}` : final ? "Last lap" : laps > 1 ? `Lap ${self.lap}/${laps}` : "Race");
      setText(this.lapTime, waiting ? "" : self.time ? clockOf(self.time) : clockOf(self.lapTime, true));
      setText(this.speed, String(Math.round((at0?.speed ?? 0) * SHOWN)));
      if ((this.often -= dt) <= 0) { this.often = OFTEN; this.map.draw(view.track, list); this.tower.update(s, this.people, this.order, me, !small && (self.time > 0 || waiting || (s.stage === "race" && s.clock < ALL))); }
    }
    const p0 = view.track.paths[own.path] ?? view.track.paths[0], wrong = racing && !self.time && own.lost > WARN && Math.cos(own.aim - p0.a[Math.min(p0.n - 1, Math.max(0, Math.round(own.s / p0.step)))]) < 0;
    this.back2.classList.toggle("on", wrong);
    if (this.soon && (this.soon.t -= dt) <= 0) { this.flag(this.soon.text, this.soon.small, "mine"); this.soon = null; }
    // A hop over a kerb is too short to roll.
    if (this.rolls && !(self.air > 0)) this.rolls = false; else if (this.rolls && self.air > 0.18) { this.rolls = false; this.say.word("Barrel roll!", "#ffe27a", 0.8); }
    this.waved -= dt; this.cloth.classList.toggle("on", this.waved > 0 && !tabled && this.photo.on <= 0);
    // The last seconds of whoever is not there yet.
    if (racing && s.stage === "flag" && !self.time) { const n = Math.ceil(s.left); if (n !== this.ticked && n > 0 && n <= 5) sounds.tick(n); this.ticked = n; }
    this.behind.update(s, content, list, { power: own.power, item: held, bag: self.bag }, racing && !self.time, o.touch); this.root.classList.toggle("alarmed", this.behind.danger > 0);
    // The card before the start says this from the style file.
    const brake = JSON.stringify(hint("S")); if (brake !== this.brake) document.documentElement.style.setProperty("--brake", this.brake = brake);
    this.root.classList.toggle("known", !o.touch && !o.practice && (self.lap > 1 || s.race > 0 || !laps)); this.root.classList.toggle("holds", !!held); this.chat -= dt;
    this.energy(content, own, self, s);
    if (at0 && racing) { const at = view.toScreen(at0.x, at0.y, at0.z + 0.35), tall = innerWidth < innerHeight, size = tall ? innerWidth * 0.46 : innerHeight * 0.35; this.ring.update(at.x, at.y, size, own.power, this.paying, this.freeSide(at0, list, s, view), dt); this.say.at(at.x, !tall && innerHeight < 530 ? at.y + size * 0.55 : at.y - size * 0.42); this.flying(dt, size); }
    this.holding(self, held, dt); this.hint(racing && !self.time && !o.practice, own, o, dt);
    this.signals(s, content, self, waiting, playing, o); this.teach(o.practice, own, o.touch, dt);
    const full = wrong || waiting || tabled || this.worded > 0 || this.waved > 0 || (this.photo.on > 0 && self.time > 0);
    this.say.update(dt, full, racing && s.stage === "flag" && !self.time ? `${Math.ceil(s.left)} seconds left` : "");
    if (playing && s.stage === "table") this.photo.hurry();
    view.pictured = this.photo.on > 0 && self.time > 0; this.photo.update(dt); if (this.photo.on > 0 && !(racing || s.phase === "results" || tabled)) this.photo.clear();
    // Nobody is at the wheel now, so nobody has to find their own car.
    this.root.classList.toggle("alone", tabled || (playing && s.stage === "intro"));
    if (tabled) this.table.update(s, content, this.people, me, dt);
  }

  private paying = 0;
  /** The battery, and what the drift you are in will pay. */
  private energy(content: Content, own: Shown["own"], self: Player, s: RaceState): void {
    const R = content.drive.main, stage = stageOf(R, own.spark), pays = own.drift && stage ? [0, R.charge1, R.charge2, R.charge3][stage] * (content.classes[self.cls]?.charge ?? 1) : 0, R0 = R.boostFrom;
    this.paying = pays; const g = this.ring.root; g.style.setProperty("--spark", pays ? SPARKS[stage] : "transparent"); for (const [name, on] of [["boosting", own.boosting], ["surge", own.surge > 0], ["low", own.power < R0 + 3 && !own.boosting], ["best", stage === 3]] as const) g.classList.toggle(name, on);
    // One word about what helps you now, and what does not.
    const [text, kind] = self.time ? ["", ""] : self.tow > 0 ? ["Tow Drone", "tow"] : self.slow < 0.93 ? ["Safety Car: charging", "wait"] : own.surge > 0 ? [`Surge ${Math.ceil(own.surge)}`, "surge"] : self.bag > 0 ? [`Airbag ${Math.ceil(self.bag)}`, "bag"] : self.wing ? ["Wing open", "wing"] : self.draft > 0.45 ? ["Slipstream", "draft"] : ["", ""];
    if (text) setText(this.tag, text); this.tag.classList.toggle("on", !!text && s.stage !== "table"); if (kind) this.tag.dataset.kind = kind;
  }
  /** The order that everything on the screen shows: the large number and the list are never about two different moments. */
  private sorted(s: RaceState, dt: number): void {
    const ids = [...this.people].map((p) => p.id).sort((a, b) => s.players.get(a)!.place - s.players.get(b)!.place), key = ids.join();
    if (key === this.orderKey) { this.stays = this.waits = 0; this.newKey = key; return; }
    this.waits += dt; this.stays = key === this.newKey ? this.stays + dt : 0; this.newKey = key;
    if (!this.orderKey || ids.length !== this.order.length || this.stays >= STAYS || this.waits >= MOST) { this.order = ids; this.orderKey = key; this.stays = this.waits = 0; }
  }
  /** On which side of your car there is room for the battery: -1 is the left one, and 0 when it does not matter. */
  private freeSide(o: Seen, list: readonly Seen[], s: RaceState, view: View): number {
    const c = Math.cos(o.aim), n = Math.sin(o.aim); let left = 0, right = 0;
    const add = (x: number, y: number, k: number) => { const a = (x - o.x) * c + (y - o.y) * n, d = (y - o.y) * c - (x - o.x) * n; if (a < -4 || a > 16 || Math.abs(d) < 0.6 || Math.abs(d) > 7) return; const w = (k * (1 - Math.abs(a) / 18)) / (1 + Math.abs(d) * 0.3); if (d < 0) left += w; else right += w; };
    for (const q of list) if (!q.mine) add(q.x, q.y, 2);
    view.track.cells.forEach((q, i) => { if (s.cells[i] !== "1") add(q.x, q.y, 1); });
    return Math.abs(left - right) < 0.25 ? 0 : left > right ? 1 : -1;
  }
  /** What people do wrong in their first race: they hold W for gas, they never let go of Boost, or they never drift. */
  private hint(on: boolean, own: Shown["own"], o: Shown, dt: number): void {
    const R = o.content.drive.main, touch = o.touch; this.hinted -= dt; this.sliding = !!own.drift; this.slid = own.drift ? 0 : this.slid + dt; this.speedy = o.list.find((q) => q.mine)?.speed ?? 0;
    this.pressed = on && o.down("gas") ? this.pressed + dt : 0; this.dry = on && o.down("boost") && !own.boosting && own.power < R.boostFrom ? this.dry + dt : 0; this.low = on && own.power < 6 && !own.boosting ? this.low + dt : own.power < 8 ? this.low : 0;
    if (!on) return;
    if (this.dry > HELD) this.tip("dry", 3, "Battery empty: let go and drift", () => this.dry > 0, "bad");
    else if (this.low > EMPTY) this.tip("low", 4, "Battery empty, drift to fill it", () => this.low > 0 && !this.sliding, "bad");
    else if (this.pressed > HELD && !touch) this.tip("gas", 2, `The gas goes by itself. ${hint("Shift")} is boost`, () => this.pressed > 0);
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
  private brake = "";
  /** In practice there is one line that says what to do now. */
  private teach(p: PracticeSim | undefined, own: Shown["own"], touch: boolean, dt: number): void {
    this.root.classList.toggle("learning", !!p); this.stepped += dt; this.went = own.boosting ? 0 : this.went + dt; if (!p) return;
    const key = (k: string, name: string) => (touch ? `<kbd>${name}</kbd>` : `<kbd>${hint(k)}</kbd>`), side = p.corner.dir < 0 ? "left" : "right", arrow = side === "left" ? "&#9664;" : "&#9654;";
    const text = p.step === 1 ? (own.drift ? (p.sparks ? "Sparks! Let go after the corner" : "Yes! Hold it until you see sparks") : `${p.since < p.wait + 1.5 ? "<small>The gas goes by itself</small>" : ""}Corner: hold ${key("Space", "Drift")}, steer ${side} ${arrow}`)
      : p.step === 2 ? own.power > 55 ? `Your battery is full. Hold ${key("Shift", "Boost")} and overtake!` : this.went < 1.5 ? "Yes! Go past somebody" : `Hold ${key("Shift", "Boost")} and overtake!` : "Drift, boost, overtake. That is all of it!";
    if (text !== this.step) { const next = this.step.replace(/^<small>.*?<.small>/, "").slice(0, 6) !== text.replace(/^<small>.*?<.small>/, "").slice(0, 6); this.step = text; this.lesson.innerHTML = text; this.stepped = 0; if (next) again(this.lesson, "in"); }
    this.lesson.dataset.step = p.step === 1 && own.drift ? "good" : String(p.step); this.lesson.classList.toggle("on", p.step < 3 || this.stepped < 4);
  }
  /** The lamps above the road, and the name of the next track. */
  private signals(s: RaceState, content: Content, self: Player, waiting: boolean, playing: boolean, o: Shown): void {
    const on = s.phase === "countdown" || waiting ? s.lights : 0, lamps = !o.practice && (on > 0 || (waiting && s.stage === "lights")); this.worded -= o.dt;
    this.lamps.classList.toggle("on", lamps || (this.worded > 0 && playing && !o.practice)); this.lamps.classList.toggle("go", !lamps);
    [...this.lamps.children[0].children].forEach((l, i) => l.classList.toggle("lit", on > i));
    setText(this.lamps.children[1], `${o.touch ? "Tap Boost" : `Press ${hint("Shift")}`} when they go out`);
    const intro = playing && s.stage === "intro"; this.title.classList.toggle("on", intro && !o.practice);
    if (intro) { const [a, b, c] = this.title.children; const cup = cupOf(s.track); setText(a, s.races > 1 ? `${cup ? `${cup.name}, race` : "Race"} ${s.race + 1} of ${s.races}` : cup?.name ?? "Race"); this.title.style.setProperty("--cup", cup?.color ?? "#ffd23d"); setText(b, content.levels[s.track]?.name ?? ""); setText(c, s.laps > 1 ? `${s.laps} laps` : "One lap"); }
  }

  private view: View | null = null; private flies: { e: HTMLElement; x: number; y: number; t: number }[] = [];
  /** A small battery jumps off the road and into the bar around your car. */
  private fly(i: number): void {
    const c = this.view?.track.cells[i]; if (!c || this.flies.length > 5) return this.ring.hit(); const at = this.view!.toScreen(c.x, c.y, c.z + 0.8), e = picture(BOLT, "race-fly"); this.root.append(e);
    this.flies.push({ e, x: at.behind ? innerWidth / 2 : Math.max(0, Math.min(innerWidth, at.x)), y: at.behind ? innerHeight : Math.max(0, Math.min(innerHeight * 0.95, at.y)), t: 0 });
  }
  private flying(dt: number, size: number): void {
    const to = this.ring.end(size); for (const f of this.flies) {
      f.t += dt / 0.2; const u = Math.min(1, f.t), k = u * u, x = f.x + (to.x - f.x) * k, y = f.y + (to.y - f.y) * k - Math.sin(u * Math.PI) * size * 0.3, a = Math.atan2(to.y - f.y, to.x - f.x);
      f.e.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -50%) scale(${(1.35 - u * 0.75).toFixed(3)})`; f.e.style.setProperty("--a", `${a.toFixed(2)}rad`); if (u >= 1) { f.e.remove(); this.ring.hit(); }
    }
    this.flies = this.flies.filter((f) => f.t < 1);
  }
  event(f: Fx, s: RaceState, me: string, content: Content): void {
    const name = (id: string) => s.players.get(id)?.name ?? "", who = (id: string) => this.people.find((p) => p.id === id), self = s.players.get(me);
    if (f.k === "go") { this.clear(); this.word("Boost!", "", "#35ff6e", 1); if (s.race > 0) sounds.go(); }
    if (f.k === "points" || !("id" in f)) return;
    const mine = f.id === me;
    if (f.k === "start" && mine) { this.word(f.t < 0 ? "Too early!" : f.t < 0.22 ? "Perfect start!" : "Good start!", f.t > 0 ? `${f.t.toFixed(2)} seconds` : "Your motor stutters", f.t < 0 ? "#ff5a4f" : "#4dffc3", 1.3); }
    if (f.k === "drift" && mine && !f.n) this.tip("long", 2, "Hold it longer, until you see sparks", () => !this.sliding && this.slid < 2.4, "", 1.8);
    if (f.k === "drift" && mine && f.n) this.say.word(["", "Nice!", "Super!", "PINK!"][f.n], SPARKS[f.n]);
    if (f.k === "snap" && mine) this.say.word(["", "Free boost!", "Free boost!", "MEGA BOOST!"][f.n], SPARKS[f.n], 0.75);
    if (f.k === "gold" && mine) { this.say.word("Catch up!", "#ffd23d", 0.7); this.ring.hit(); }
    if (f.k === "cell" && mine) this.fly(f.i);
    if (f.k === "trick" && mine) this.rolls = true;
    // The gas never stops, so somebody has to say that there is a brake.
    if (f.k === "wall" && mine && f.p > 0.45 && !s.practice && this.slid > 1 && self && self.boosting) this.tip("wall", 3, "Don't boost into a corner", () => this.slid > 0, "bad", 2.2); else if (f.k === "wall" && mine && f.p > 0.45 && !s.practice && this.slid > 1) this.tip("wall", 3, this.touch ? "Too fast! Pull your thumb down to brake" : `Too fast! Press ${hint("S")} to brake`, () => this.speedy > 12 && !this.sliding, "bad", 2.2);
    if (f.k === "surge" && mine) this.say.word("Surge!", "#ff5cf0", 1);
    if (f.k === "lap" && showLap(s, content, f.n)) {
      if (f.best === 2 && f.n > 1) this.say.tell({ rank: 2, text: `Fastest lap: ${mine ? "you" : name(f.id)}, ${clockOf(f.t)}`, seconds: 2.6, kind: "record" });
      else if (mine) this.say.tell({ rank: 1, text: `${clockOf(f.t)}${f.best ? ", your best" : ""}`, seconds: 2.2, kind: f.best ? "best" : "" });
    }
    if (f.k === "last") { const p = self; if (!p?.time) this.say.show({ rank: RANK.last, text: s.laps > 1 ? "Last lap!" : "Final sprint!", small: "Boost is cheap now!", seconds: 1.5, color: "#ffd23d" }); }
    if (f.k === "finish") {
      // It waits as long as a photo can still come, because the photo says it too.
      if (mine) this.soon = { text: f.n === 1 ? "You win!" : `${nth(f.n)}!`, small: clockOf(f.t), t: CLOSE + 0.02 }; else if (f.n === 1 && self?.inGame && !self.time) this.flag(`${name(f.id)} wins!`, `${this.rest} seconds left`, "small");
      const a = this.last && this.people.find((p) => p.id === this.last!.id), b = this.people.find((p) => p.id === f.id);
      if (a && b && this.last!.n === f.n - 1 && f.t - this.last!.t < CLOSE && (f.n === 2 || mine || this.last!.id === me)) { this.photo.show(a, b, f.t - this.last!.t, s.players.get(f.id) ? Math.hypot(s.players.get(f.id)!.vx, s.players.get(f.id)!.vy) : 50, f.n - 1, f.id === me ? "So close!" : this.last!.id !== me ? "" : f.n === 2 ? "You win!" : `${nth(f.n - 1)}!`); if (mine || this.last!.id === me) this.soon = null; this.photo.root.classList.toggle("aside", !self?.time && !mine); sounds.stamp(); }
      this.last = { id: f.id, n: f.n, t: f.t };
    }
    // Between you and somebody else. What belongs together is one thing: shove somebody and go past, and you read both at once.
    const card = (id: string, text: string, mood: "good" | "bad" | "ouch", rank: number, seconds: number) => { const w = who(id); if (w) this.say.show({ rank, text, mood, who: w, seconds, about: id }); };
    if (f.k === "hit") { if (mine) { if (f.by === me) this.say.tell({ rank: 2, text: "Your own cone!", seconds: 1.3, kind: "bad" }); else card(f.by, `${name(f.by)} got you!`, "bad", RANK.hit, 1.4); } else if (f.by === me) card(f.id, `You got ${name(f.id)}!`, "ouch", RANK.hit, 1.4); }
    if (f.k === "shove") { if (mine) card(f.by, `${name(f.by)} shoved you!`, "bad", RANK.shove, 1.2); else if (f.by === me) { if (this.say.about(f.id)?.text === "1st!") this.say.show({ rank: RANK.hit, text: "1st!", small: `Shoved ${name(f.id)}!`, color: "#ffd23d", seconds: 1.1, about: f.id }); else card(f.id, `You shoved ${name(f.id)}!`, "ouch", RANK.shove, 1.2); } }
    if (f.k === "pass" && (mine || f.of === me) && !self?.time && !s.practice) {
      const was = mine ? this.say.about(f.of) : null, did = was?.text.startsWith("You shoved") ? `Shoved ${name(f.of)}!` : was?.text.startsWith("You got") ? `Got ${name(f.of)}!` : "";
      if (mine && f.n === 1) { this.say.show({ rank: did ? RANK.hit : RANK.first, text: "1st!", small: did || `Bye, ${name(f.of)}!`, color: "#ffd23d", seconds: 1.1, about: f.of }); this.chat = CHAT; }
      else if (did) { card(f.of, `${did} ${nth(f.n)}!`, "ouch", was!.rank, 1.2); this.chat = CHAT; }
      else if (this.chat <= 0) { this.chat = CHAT; if (mine) card(f.of, `Bye, ${name(f.of)}!`, "good", RANK.pass, 0.95); else card(f.id, `${name(f.id)} got past!`, "bad", RANK.pass, 0.95); }
    }
    if (f.k === "stopped" && mine) this.say.tell({ rank: 2, text: "The cone stopped it", seconds: 1.2, kind: "best" });
    if (f.k === "saved") { if (mine) this.say.tell({ rank: 2, text: "Your Airbag took it", seconds: 1.2, kind: "best" }); else if (f.by === me) this.say.tell({ rank: 2, text: `${name(f.id)} had an Airbag`, seconds: 1.2 }); }
    if (f.k === "safety") { if (mine) this.say.show({ rank: RANK.safety, text: "Safety Car!", small: `Sent by ${name(f.by)}`, color: "#ffb020", seconds: 1.4 }); else this.kit.tell(f.by, "sent the Safety Car to", f.id); }
  }
}

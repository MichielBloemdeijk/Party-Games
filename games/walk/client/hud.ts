import { colorOf, skinOf } from "../../../core/client/character.ts";
import { $, el, setText } from "../../../core/client/dom.ts";
import { GameHud, type Action, type Card, type Someone } from "../../../core/client/game-hud.ts";
import type { Sign } from "../../../core/client/game-signs.ts";
import { GAMES } from "../../../core/client/games.ts";
import { save, saved } from "../../../core/client/session.ts";
import { heartsOf, offer, LABEL, type Offer } from "../acts.ts";
import { SPLIT, inSplit, sideOf, TITLE, choices, finish, spot, within } from "../road.ts";
import { CAR, FAN, type Fx, type Player, type WalkState } from "../schema.ts";
import type { Content } from "../spec.ts";
import { tone } from "./sounds.ts";
import type { View } from "./view.ts";

const FOOT = '<path d="M8.500 23c-3 0-4.500-2-4.500-4.800 0-3 1.500-4.200 1.500-7C5.500 8.500 7.500 7 10.500 7c4 0 6 2.600 6 6.500 0 5-3.500 9.500-8 9.500z"/><circle cx="6.500" cy="4.500" r="2.900"/><circle cx="11.700" cy="3" r="2.100"/><circle cx="15.600" cy="4.300" r="1.800"/><circle cx="18.300" cy="7" r="1.600"/>';
const PLASTER = '<g transform="rotate(-32 11 14)"><rect x="4" y="11.300" width="14" height="5.600" rx="2.800" fill="#ffd9b0" stroke="#0b1030" stroke-width="1.200"/><rect x="8.600" y="11.300" width="4.800" height="5.600" fill="#ffb98a"/></g>';
const ARMS = '<circle cx="6" cy="5" r="4"/><circle cx="18" cy="5" r="4"/><path d="M1 23V14.500A4.500 4.500 0 0 1 5.500 10h1c2.500 0 4 1.500 5.500 3.500 1.500-2 3-3.500 5.500-3.500h1a4.500 4.500 0 0 1 4.500 4.500V23h-7v-5.500L12 20.500l-4-3V23z"/>';
const DROP = '<path d="M9 0h6v4l3 5v12.500a2.500 2.500 0 0 1-2.500 2.500h-7A2.500 2.500 0 0 1 6 21.500V9l3-5z" fill="#6fd0ff"/>', BUN = '<path d="M1.500 11C1.500 5 6 3 12 3s10.500 2 10.500 8zM1.500 13h21v3h-21zM2.500 17.500h19v1a3.500 3.500 0 0 1-3.500 3.500H6a3.500 3.500 0 0 1-3.500-3.500z" fill="#f6b45c"/>';
const SNAKE = '<path d="M21 5c0 2.500-2 4-4.500 4H9.500a1.500 1.500 0 0 0 0 3H15a5.500 5.500 0 0 1 0 11H3v-4h12a1.500 1.500 0 0 0 0-3H9.500a5.500 5.500 0 0 1 0-11H14c0-2 1.500-4 3.500-4S21 3 21 5z" fill="#7fe05a"/>';
const BIKE = '<path fill-rule="evenodd" d="M5.500 11a5.500 5.500 0 1 0 0 11 5.500 5.500 0 0 0 0-11zm0 3a2.500 2.500 0 1 1 0 5 2.500 2.500 0 0 1 0-5zM18.500 11a5.500 5.500 0 1 0 0 11 5.500 5.500 0 0 0 0-11zm0 3a2.500 2.500 0 1 1 0 5 2.500 2.500 0 0 1 0-5z"/><path d="M8 6h7l3.500 10-2.500.9L13.500 9H9.500l-3 8-2.500-1zM5.500 4h5v2.500h-5zM13 3h5v2.500h-5z"/>';
const BROLLY = '<path d="M12 1c6.500 0 11 4.500 11.500 10.500C21 9.500 18.500 9.500 16 11.500c-2.500-2-5.500-2-8 0-2.500-2-5-2-7.500 0C1 5.500 5.500 1 12 1z"/><path d="M10.800 10h2.700v9.500a3.700 3.700 0 0 1-7.400 0h2.600a1.100 1.100 0 0 0 2.100 0z"/>';

const man = (x: number, c: string, bent = 0) => `<g transform="translate(${x} 0) rotate(${bent} 0 52)"><circle cy="19" r="11" fill="${c}" stroke="#0b1030" stroke-width="3"/><path d="M-8 32h16l2 17H-10z" fill="${c}" stroke="#0b1030" stroke-width="3" stroke-linejoin="round"/><path d="M-4 49l-7 14M4 49l6 14" stroke="#0b1030" stroke-width="5" stroke-linecap="round" fill="none"/><path d="M4 16h5M4 21h4" stroke="#0b1030" stroke-width="3"/></g>`;
const draw = (inside: string, words: string) => `<figure><svg viewBox="0 0 150 76"><rect width="150" height="76" rx="9" fill="#5b4a86"/><rect y="62" width="150" height="14" fill="#2b2440"/><path d="M6 69h22M44 69h22M82 69h22M120 69h22" stroke="#efe6d2" stroke-width="2.500"/>${inside}</svg><figcaption>${words}</figcaption></figure>`;
const BUS = '<g stroke="#0b1030" stroke-width="3"><rect x="4" y="14" width="50" height="46" rx="7" fill="#e0402c"/><rect x="10" y="20" width="38" height="17" rx="3" fill="#ffe2a0"/><circle cx="16" cy="48" r="5" fill="#fff6c8"/><circle cx="42" cy="48" r="5" fill="#fff6c8"/></g><path d="M56 48l40-12v30l-40-12z" fill="#ffe9a8" opacity=".35"/>';
/** Four pictures say most of it. The rest is for whoever wants to know. */
export const HELP = (touch: boolean): [string, string[]][] => [
  ["In four pictures", [`<div class="cards">${draw(BUS + man(112, "#5fd0ff", 8), "<b>Stay ahead of the bus</b>")}${draw(`<path d="M150 30h-34M150 42h-30M150 54h-34" stroke="#cfe4ff" stroke-width="3" stroke-linecap="round"/>${man(96, "#ffd34d", 6)}${man(62, "#5fd0ff")}${man(30, "#ff8fb0")}`, "<b>Walk behind others</b>")}${draw(`<ellipse cx="75" cy="64" rx="24" ry="7" fill="none" stroke="#9dffb0" stroke-width="4"/><ellipse cx="75" cy="64" rx="44" ry="11" fill="none" stroke="#ffd34d" stroke-width="3" stroke-dasharray="7 5"/>${man(75, "#5fd0ff")}`, "<b>Step on the ring</b>")}${draw(`${man(52, "#ff8fb0", 10)}${man(78, "#5fd0ff", -4)}<path d="M45 40q16-9 32 0" stroke="#0b1030" stroke-width="7" stroke-linecap="round" fill="none"/>${man(122, "#8fe06a", 62)}`, "<b>Help, or trip them</b>")}</div>`, `<details><summary>More</summary>${more(touch).map(([t, all]) => `<h3>${t}</h3><ul>${all.map((x) => `<li>${x}</li>`).join("")}</ul>`).join("")}</details>`]],
];
const more = (touch: boolean): [string, string[]][] => [
  ["Winning", ["The bus honks, and then it comes for the last one. Does it get you? That costs a <b>heart</b>. No hearts left? Then you have to get on.", "The last walker or the first to the snack bar wins. On the last street, run forward and hit two beats in a row for a burst of speed."]],
  ["Buttons", [touch ? "<b>Left thumb</b>: up is faster, down is slower, left and right is steering." : "<b>WASD or arrows</b>: up is faster, down is slower.", `<b>${touch ? "Step" : "Space or click"}</b> on the ring, <b>${touch ? "Push" : "Shift or right click"}</b> to push, <b>${touch ? "Arm" : "E or middle click"}</b> to hold on to each other.`, "Do you lean over? Step to the side of the arrow."]],
  ["On the bus", ["You come back as a crow, a car or a fan. Help your friends, or not.", "At a bus stop, whoever did the most may get off again."]],
];

/** The symbols that the kit does not have. */
const SIGN: Record<string, string> = { Step: FOOT, "Arm in arm": ARMS, "Let go": ARMS, "Hop on": BIKE, Umbrella: BROLLY, Carry: "pull", "Help up": "five", "Shake!": "turn", "Shoo!": "boo", Trip: "kick", Honk: '<path d="M1 8h6L17 2v20L7 16H1z"/><path d="M19 7.500a6 6 0 0 1 0 9zM19 2.500a10 10 0 0 1 0 19v-3a7 7 0 0 0 0-13z"/>', Bottle: DROP.replace(' fill="#6fd0ff"', ""), Change: "swap", "Take lamp": "star", "Jump off": "jump", "Put down": "wait", Peel: "sausage", Hose: "spray" };
const pic = (inside: string, cls = "") => el("i", { className: `walk-pic ${cls}`, innerHTML: `<svg viewBox="0 0 24 24" aria-hidden="true">${inside}</svg>` });

/** What the walk says on the screen of core/client/game-hud.ts, with your legs and the bus behind you added to it. */
export class Hud {
  readonly kit: GameHud;
  labels: [string, string, string] = ["", "", ""];
  offer: Offer | null = null;
  private keys: Record<string, string> = {};
  /** How long a big word is still on the screen: until then nothing else asks for your eyes, except the bus. */
  private quiet = 0; private alarm: [string, number] = ["", 0]; private danger = false; /** How long the same red line is there, how long you are out, and the metres that were called last. */ private nag = 0; private nagged = ""; private out = 0; private metres = 0; private count = el("b", { id: "metres", hidden: true });
  /** What you have already found out, one thing at a time: to walk behind somebody, the beat, and somebody's arm. */
  private learned = Number(saved("walk-lessons") || 0); private lesson = 0; private taught = 0; private dt = 0; private walked = 0;
  private touch = false; private goal = 1e9;
  /** The very first lesson, with an arrow on the road. */
  get up(): boolean { return this.learned === 0 && !$("tip").hidden; }
  private fork = el("div", { id: "fork", hidden: true }); private forkKey = "";
  private talk = new Map<string, { e: HTMLElement; t: number }>();
  private people: Someone[] = [];
  private card: Card = { name: "Should've Taken the Bus", icon: GAMES.walk.rounds!.dash!.icon ?? "", goal: "Don't end up on the bus!", about: "It drives right behind you and never gets tired. Stay together to save your legs. Be the last one who still walks.", colors: ["#e8622c", "#8c2350", "#ffd34d"] };
  private legs = { box: el("div", { id: "legs", hidden: true }), fill: el("i"), word: el("span"), foot: pic(FOOT + PLASTER, "foot"), beat: el("div", { className: "beat" }), bag: el("div", { className: "bag" }), was: 100, rate: 0 };
  private dots = new Map<string, HTMLElement>();

  constructor(onMenu: () => void) {
    this.kit = new GameHud({ menu: onMenu });
    const L = this.legs;
    L.box.append(L.beat, el("div", { className: "row" }, L.foot, el("div", { className: "bar" }, L.fill, el("em"), el("em"), el("em")), L.bag), L.word);
    $("hud").append(L.box, this.fork, this.count);
  }

  private once(id: string, key: string, build: () => (Node | string)[]): void {
    if (this.keys[id] === key) return;
    this.keys[id] = key;
    $(id).replaceChildren(...build());
  }

  event(f: Fx, state: WalkState, me: string): void {
    if (f.k === "news" && !(this.danger && f.good)) { this.quiet = 2.2; this.kit.call(f.text, { small: f.sub, color: f.good ? "#ffd34d" : "#ff6b4a", seconds: 2 }); }
    if (f.k === "say") { const old = this.talk.get(f.id); old?.e.remove(); const e = el("div", { className: "talk" }, f.text); $("plates").append(e); this.talk.set(f.id, { e, t: 2.4 }); }
    if (f.k === "card") {
      // The number comes with the event, because the score may still be on its way.
      const left = f.n; if (f.id === me) this.quiet = 1.6;
      if (f.id === me) this.kit.call("Too slow!", { small: left > 1 ? `${left} hearts left` : "One heart left", color: "#ff5a4f", seconds: 1.5 });
    }
    if (f.k === "spared" && f.id === me) { this.quiet = 1.5; this.kit.call("Lucky!", { small: "Next time it costs a heart", color: "#ff8fb0", seconds: 1.4 }); }
    if (f.k === "back") { if (f.id === me) { this.quiet = 2; this.kit.call("Back on your feet!", { small: "Your friends owe you one", color: "#7fe05a", seconds: 1.8 }); } else this.kit.tell(f.id, "walks again!"); }
    if (f.k === "betray") { this.kit.by(f.to, f.id); if (f.to === me) this.kit.call("Betrayed!", { small: `by ${state.players.get(f.id)?.name ?? "a friend"}`, color: "#7fe05a", seconds: 1.5 }); else this.kit.tell(f.id, "betrayed", f.to); }
    const p = state.players.get(me);
    if (f.k === "do" && f.what === "up" && f.id !== f.to && f.to === me) this.kit.tell(f.id, "helped", f.to);
    if (f.k === "do" && (f.what === "fly" || f.what === "blind") && f.id !== me) this.kit.tell(f.id, f.what === "fly" ? "carries" : "blinds the driver", f.what === "fly" ? f.to : "");
    // From the bus every good deed counts, and you see how many are left.
    if (f.k === "do" && f.id === me && p && !p.alive && (f.what === "fly" || f.what === "blind" || f.what === "five")) this.kit.call(f.what === "fly" ? "Carried!" : f.what === "blind" ? "He sees nothing!" : "High five!", { small: this.deeds(p), color: "#7fe05a", seconds: 1.4 });
    if (f.k === "do" && f.what === "drop" && f.id === me) this.dropped = true;
  }

  private dropped = false; private most = 3; private wasGood = 0;
  private deeds(p: Player): string { const left = this.most - p.good; return left > 0 && this.most ? `${left} more and you walk again` : ""; }
  /** One line for what matters most at this moment. */
  private line(state: WalkState, content: Content, self: Player, gap: number, me: string): [string, boolean] {
    const W = content.world.main, here = spot(state.route, W, self.x), p = self;
    if (!p.alive) return [this.out > 7 ? "" : p.form === CAR ? "You are a car. Honk behind somebody!" : p.form === FAN ? "High five them, or get the hose" : this.out < 3.5 || !this.most ? "You are a crow. Fly above a friend" : `Help ${this.most} times and you walk again`, false];
    if (state.things.has(p.by)) return ["Enjoy the ride!", false];
    if (p.by) return [`${state.players.get(p.by)?.name} carries you`, false];
    // First the bus.
    if (state.hunt > 0 && state.prey === me && gap < 16 && p.down <= 0) return [this.touch ? "Run! Push the stick up!" : "Run! Hold W or ↑", true];
    if (p.x > this.goal - 62) return ["", false];
    if (gap < 4.5 && p.safe <= 0) return ["The bus is right behind you!", true];
    if (p.down > 0) return ["", false];
    // Then what you can do right here, but never something that no button or place offers.
    const train = [...state.things.values()].find((t) => t.kind === "train" && t.n && t.x > p.x - 1 && t.x - p.x < 45);
    if (train) return [train.n === 1 ? "Get across before it closes!" : "Wait for the train...", train.n === 1];
    if (inSplit(here, W) && state.side) return state.side === sideOf(p.y) ? ["The bus is on your side!", true] : ["This side is free. Get ahead!", false];
    if (within(here, "fork", W)) return ["", false];
    if (p.eat > 0) return ["Kebab! Do not let them grab it", false];
    if (state.gust) return [state.gust < 0 ? "Wind from the right!" : "Wind from the left!", true];
    if (here.kind === "piano" && [...state.things.values()].some((t) => t.kind === "piano" && t.n > 0 && t.n < 3)) return ["The piano needs more people", false];
    if (within(here, "station", W) && p.y < 3) return ["Free coffee on the right", false];
    if (within(here, "kebab", W) && [...state.things.values()].some((t) => t.kind === "van" && t.n)) return ["Kebab! Stand still at the window", false];
    if (p.legs < 14) return [this.labels[2] === "Arm in arm" ? "Your legs are gone. Take an arm!" : p.near < 2 ? "Your legs are gone. Walk behind somebody" : "", false];
    if (within(here, "stop", W) && gap > 9) return ["Bus stop: stand still to rest", false];
    return [this.teach(p), false];
  }

  /** The first evening: one thing at a time, and the next one when you have done it. */
  private teach(p: Player): string {
    const n = this.learned - 1; if (n >= 3 || !p.alive) return "";
    if (n === -1 && p.v > 3.4) this.lesson += this.dt * 1.4; if (n === 0 && p.near > 1) this.lesson += this.dt; if (n === 1 && p.groove >= 2) this.lesson = 9; if (n === 2 && p.arm) this.lesson = 9;
    this.taught += this.dt; if (this.taught > 14 || this.lesson > 2.5 || (n === 2 && this.walked > 75)) { this.learned++; this.lesson = this.taught = 0; save("walk-lessons", String(this.learned)); }
    if (n === -1) return this.touch ? "Push the stick up to walk faster" : "Hold W to walk faster";
    if (n === 0) return "Stay close to save your legs";
    if (n === 1) return this.labels[0] !== "Step" ? "" : this.touch ? "Tap Step when the rings meet" : "Press Space when the rings meet";
    return this.labels[2] === "Arm in arm" ? "Tired? Take somebody's arm" : "";
  }
  /** Two ways: an arrow and a name on each side, and who walks there. */
  private drawFork(state: WalkState, content: Content, self: Player | undefined): void {
    const W = content.world.main, here = self ? spot(state.route, W, self.x) : null, on = !!here && !!self?.alive && state.phase === "playing" && here.kind === "fork" && here.u > 2 && here.u < SPLIT[0] * W.part; if (this.fork.hidden !== !on) this.fork.hidden = !on; if (!on) { this.forkKey = ""; return; }
    const names = choices(content.levels[state.level] ?? Object.values(content.levels)[0], state.seed, here!.part), sides = [0, 1].map((s) => [...state.players.values()].filter((q) => q.inGame && q.alive && (q.y < 0 ? 0 : 1) === s).map((q) => colorOf(q)));
    const key = JSON.stringify([names, sides, self!.y < 0]); if (key === this.forkKey) return; this.forkKey = key;
    this.fork.replaceChildren(...[0, 1].map((s) => el("div", { className: `way ${s ? "right" : "left"} ${(self!.y < 0 ? 0 : 1) === s ? "mine" : ""}` }, pic('<path d="M22 8.500H12V2L1 12l11 10v-6.500h10z"/>', "arrow"), el("b", {}, TITLE[names[s]][0]), el("span", { className: "heads" }, ...sides[s].map((c) => { const d = el("i"); d.style.background = c; return d; })))));
  }

  update(state: WalkState, content: Content, me: string, view: View, touch: boolean, own: { legs: number; groove: number } | null, down: (k: "a" | "b" | "c") => boolean, ready: [number, number, number], dt: number): void {
    const self = state.players.get(me), W = content.world.main, mode = content.modes[state.mode] ?? Object.values(content.modes)[0], live = state.phase === "playing", walking = !!self?.inGame && self.alive;
    const o = (this.offer = self?.inGame ? offer(state, me, self, W) : null);
    this.labels = o && live ? [LABEL[o.a] ?? "", LABEL[o.b] ?? "", LABEL[o.c] ?? ""] : ["", "", ""];

    this.touch = touch; this.goal = finish(state.route, W, mode); this.most = content.bus.main.deeds; this.out = live && self?.inGame && !self.alive ? this.out + dt : 0;
    if (self && !self.alive && this.dropped && self.good > this.wasGood) { this.dropped = false; this.kit.call("Thanks!", { small: this.deeds(self), color: "#7fe05a", seconds: 1.3 }); } this.wasGood = self?.good ?? 0;
    // GO! has the screen for itself.
    if (state.phase === "countdown") this.quiet = 1.3;
    let i = 0;
    for (const [id, p] of state.players) {
      if (!p.inGame) continue;
      const s = (this.people[i++] ??= { id: "", name: "", color: "", skin: skinOf(content, p) });
      s.id = id; s.name = p.name; s.color = colorOf(p); s.skin = skinOf(content, p); s.out = !p.alive; s.place = p.place; s.hearts = heartsOf(p, mode.warnings); s.text = `${p.kos} m`;
    }
    this.people.length = i;
    const how = ["Step", "Push", "Arm in arm"], tips = ["Step on the beat", "Push", "Arm in arm"], actions: Action[] = (["a", "b", "c"] as const).map((k, n) => {
      const word = live ? this.labels[n] : how[n];
      return { label: word, key: ["Space", "Shift", "E"][n], how: live ? undefined : tips[n], ready: ready[n], down: down(k), sign: SIGN[word] as Sign | undefined };
    });
    this.kit.update({
      phase: state.phase, timer: state.timer, me, touch, card: this.card, people: this.people, actions, heads: view.spots, own: true, hold: view.busy, winner: undefined,
      badge: (id) => { const p = state.players.get(id); return !p?.alive || id === me ? "" : p.down > 0 ? "Help!" : p.snake > 0 ? "Snake" : state.prey === id ? "Run!" : ""; },
    }, dt);
    if (touch) document.querySelectorAll<HTMLElement>("#touch .act").forEach((b, n) => { if (this.labels[n]) this.kit.dress(b, this.labels[n], SIGN[this.labels[n]] as Sign | undefined); });

    // ---- below the mirror: the bus, everybody in front of it, and how far it still is
    $("road").hidden = !live;
    if (live) this.drawRoad(state, content, me);
    const gap = self ? self.x - state.bus : 99; let [text, bad] = live && self?.inGame ? this.line(state, content, self, gap, me) : ["", false];
    if (!live || (state.hunt > 0 && state.prey !== me)) this.alarm[1] = 0;
    this.dt = dt; if (bad) this.alarm = [text, 1.4]; else if ((this.alarm[1] -= dt) > 0 && self?.alive && self.down <= 0) [text, bad] = [this.alarm[0], true];
    // The same red line only for a moment: after that you know.
    if (bad && text === this.nagged) { if ((this.nag += dt) > 2.6) [text, bad] = ["", false]; } else if (bad) { this.nagged = text; this.nag = 0; } else if (gap > 8 && state.hunt <= 0) this.nagged = "";
    this.meters(live && walking ? this.goal - self!.x : 99);
    this.quiet -= dt; this.walked = self ? self.x : 0; this.danger = bad && gap < 12; this.drawFork(state, content, self);
    $("tip").hidden = !text || this.quiet > 0; $("tip").classList.toggle("bad", bad);
    this.once("tip", text, () => { const e = $("tip"); e.classList.remove("new"); void e.offsetWidth; e.classList.add("new"); return [el("span", {}, text)]; });
    document.body.classList.toggle("chased", live && walking && gap < 6 && self!.safe <= 0);
    document.body.classList.toggle("final", live && !!self?.alive && self.x > this.goal - 52); document.body.classList.toggle("homing", view.homing);
    document.body.classList.toggle("step-now", view.stepNow);

    this.drawLegs(self, live && walking && !!own, own, dt);

    for (const [id, t] of this.talk) {
      const at = view.spots.get(id); t.t -= dt;
      const speaker = state.players.get(id);
      t.e.style.display = at && this.quiet <= 0 && this.count.hidden && !state.hunt && speaker?.alive && !speaker.down && !speaker.snake ? "" : "none";
      if (at) t.e.style.transform = `translate(${at.x.toFixed(1)}px, ${(at.y - 24).toFixed(1)}px) translate(-50%, -100%)`;
      if (t.t <= 0 || !state.players.has(id)) { t.e.remove(); this.talk.delete(id); }
    }
  }

  /** The last metres, one big number at a time, with a drum. */
  private meters(left: number): void {
    const n = left > 50 || left <= 0 ? 0 : left > 10 ? Math.ceil(left / 10) * 10 : left > 5 ? 10 : 5;
    // The title or a duel can hide this for a moment. Never bring an old distance back.
    if (n) setText(this.count, `${Math.ceil(left)} m`);
    if (n === this.metres) return;
    this.metres = n; this.count.hidden = !n; if (!n) return;
    this.count.classList.remove("new"); void this.count.offsetWidth; this.count.classList.add("new"); tone("low", 1); tone("thud", 0.4 + (50 - n) / 80);
  }
  /** Your legs, what they cost right now and why. */
  private drawLegs(self: Player | undefined, on: boolean, own: { legs: number; groove: number } | null, dt: number): void {
    const L = this.legs; if (L.box.hidden !== !on) L.box.hidden = !on;
    if (!on || !own || !self) { L.was = own?.legs ?? 100; L.rate = 0; return; }
    const change = (own.legs - L.was) / Math.max(dt, 0.004); L.was = own.legs;
    L.rate += (Math.max(-9, Math.min(9, change)) - L.rate) * Math.min(1, dt * 2.5);
    const legs = Math.ceil(own.legs), alone = self.lead > 8, easy = self.near > 1, state = L.rate > 0.35 ? "up" : alone ? "hard" : easy ? "easy" : "";
    const key = [legs, own.groove, state, self.bag, self.snake > 0, Math.round(L.rate)].join();
    if (this.keys.legs === key) return;
    this.keys.legs = key;
    L.fill.style.width = `${legs}%`;
    L.box.className = `${legs < 25 ? "low" : legs < 50 ? "mid" : ""} ${state}`;
    L.box.style.setProperty("--fast", `${Math.max(0.35, 1.5 - Math.abs(L.rate) * 0.35).toFixed(2)}s`);
    setText(L.word, state === "up" ? "New legs!" : alone ? "Too much wind!" : "");
    const pips = String(own.groove); if (L.beat.dataset.n !== pips) { L.beat.dataset.n = pips; L.beat.replaceChildren(...Array.from({ length: 5 }, (_, n) => { const e = pic(FOOT, n < own.groove ? "on" : ""); if (n % 2) e.classList.add("other"); return e; })); }
    const bag = self.bag + (self.snake > 0 ? "s" : ""); if (L.bag.dataset.n !== bag) { L.bag.dataset.n = bag; L.bag.replaceChildren(...[...bag].map((b) => pic(b === "w" ? DROP : b === "f" ? BUN : SNAKE))); }
  }

  private drawRoad(state: WalkState, content: Content, me: string): void {
    const box = $("road"), W = content.world.main, mode = content.modes[state.mode];
    if (!box.firstChild) box.append(el("div", { className: "track" }, el("b", { className: "bus" })), el("div", { className: "far" }, pic('<path d="M3 1h3v22.500H3z"/><path d="M7.500 2c5-2 8 3 14.500.5v11C15.500 16 12.500 11 7.500 13z"/>'), el("span")));
    const track = box.firstElementChild!; let front = state.bus + 26;
    for (const p of state.players.values()) if (p.inGame && p.alive) front = Math.max(front, p.x);
    for (const [id, d] of this.dots) { const p = state.players.get(id); if (!p?.inGame || !p.alive) { d.remove(); this.dots.delete(id); } }
    for (const [id, p] of state.players) {
      if (!p.inGame || !p.alive) continue;
      let d = this.dots.get(id);
      if (!d) { this.dots.set(id, (d = el("i"))); track.append(d); }
      const c = colorOf(p); if (d.dataset.c !== c) { d.dataset.c = c; d.style.background = c; }
      const cls = id === me ? "me" : ""; if (d.className !== cls) d.className = cls;
      const left = `${(11 + ((p.x - state.bus) / (front - state.bus)) * 85).toFixed(1)}%`; if (d.style.left !== left) d.style.left = left;
    }
    const self = state.players.get(me);
    const remaining = Math.max(0, finish(state.route, W, mode) - (self?.alive ? self.x : front));
    setText(box.lastElementChild!.lastElementChild!, `${remaining > 50 ? Math.round(remaining / 5) * 5 : Math.ceil(remaining)} m`);
  }
}

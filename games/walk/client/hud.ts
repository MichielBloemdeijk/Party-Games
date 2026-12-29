import { colorOf, skinOf } from "../../../core/client/character.ts";
import { $, el, setText } from "../../../core/client/dom.ts";
import { GameHud, type Action, type Card, type Someone } from "../../../core/client/game-hud.ts";
import { GAMES } from "../../../core/client/games.ts";
import { hint, orMouse, padOn, walkHint } from "../../../core/client/pad.ts";
import { face } from "../../../core/client/portraits.ts";
import { practising } from "../../../core/client/practice.ts";
import { buttonAt, polesOf, seatAt } from "../move.ts";
import { HANDLE, LIT, REST, STOP, type BusState, type Fx } from "../schema.ts";
import { isFinal, rideLength, ridesIn, worthOf } from "../sim.ts";
import type { Content } from "../spec.ts";
import { tone } from "./sounds.ts";
import type { View } from "./view.ts";

const HOW: Record<string, [string, string]> = { a: ["Space", "Hold a pole or STOP"], b: ["Shift", "Shove"] };
/** What is different this time: three words, and what that means for you. */
export const TWIST: Record<string, [string, string]> = {
  ice: ["Icy floor!", "You slide on for a while"], wheels: ["Two wheels!", "One more seat, at the back"], poles: ["Hardly any poles!", "Be there before the others"], open: ["No side walls!", "A good swing throws people out"],
};
export const HELP = (touch: boolean): [string, string[]][] => [
  ["Who pressed STOP?!", [
    "<b>Grab the wheel.</b> Every moment there gives points. Steer left or right to throw everybody through the bus: whoever hits the side can't pull you out. Drive straight for a moment first, that makes the next swing harder.",
    "<b>A red button lights up?</b> Press STOP and the bus slams its brakes. Whoever does not hold a pole flies out, and the driver always does. You get a point for each of them.",
    "<b>Hold a yellow pole</b> when the bell rings. One person fits on a pole, and your hand gets sweaty, so grab it when it matters.",
    "<b>Keep your hand on STOP and it gives more, twice as fast.</b> It rings when you let go. A shove, a suitcase or a hard swing takes your hand off, and then it is for somebody else.",
    "The crown gives extra points to whoever throws it out, an empty bus gives three on top, and in the last ride a stop counts double.",
    "<b>Suitcases</b> knock people over. Pick one up and throw it at the driver. In the last ride whoever is last gets a golden one: it pays for everybody who is ahead of you.",
    "Out? You are back in two seconds. Come down on somebody and they fall over.",
  ]],
  ["Buttons", [touch ? "<b>Left thumb</b>: walk. At the wheel: swing the bus." : `<b>${walkHint()}${padOn() ? "" : " or arrows"}</b>: walk. At the wheel: swing the bus.`, `<b>${touch ? "Hold" : orMouse("Space", "click")}</b>: keep it down to hold on. At the red button it presses STOP, and at a suitcase it picks it up and throws it.`, `<b>${touch ? "Shove" : orMouse("Shift", "right click")}</b>: shove. If you miss, you stumble yourself.`]],
];
const HORN = '<path d="M2 9h5L19 3v18L7 15H2z"/><path d="M21 8.500h2.500v7H21z" opacity=".6"/>' as never;
const BAG = '<path d="M8.500 3h7a2 2 0 0 1 2 2v2H15V5.500H9V7H6.500V5a2 2 0 0 1 2-2z"/><path d="M3 7.500h18a2 2 0 0 1 2 2V19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V9.500a2 2 0 0 1 2-2zM6 8v12.500M18 8v12.500" stroke="#0008" stroke-width="1.400"/>' as never;
const YELLS = ["WHO PRESSED STOP?!", "WHO WAS THAT?!", "AGAIN?!", "MY POOR BRAKES!", "WHO PRESSED STOP?!", "I SAW THAT!", "THAT IS NOT A TOY!"];

/** Seconds of a ride in which "You" stands above your own head. */
const FIND = 10;
const near = (v: number) => Math.max(0, Math.min(1, v));
/** What somebody did in this ride. Only for the board between two rides. */
interface Tale { best: number; thrown: number; flew: number; cases: number; got: number }
/** The one ticket that is handed out after a ride: what for, what it says, and how much of it is special. */
const AWARDS: [keyof Tale, string, (n: number) => string, number][] = [
  ["thrown", "Menace to the public", (n) => `threw out ${n} people`, 5], ["flew", "Frequent flyer", (n) => (n === 1 ? "flew out once" : `flew out ${n} times`), 4], ["best", "Nearly a bus driver", (n) => `drove ${n.toFixed(1)} s without a break`, 7], ["cases", "Baggage handler", (n) => (n === 1 ? "hit somebody with a suitcase" : `hit ${n} people with a suitcase`), 2.5],
];
/** Seconds after a ride in which there is only the pile of people on the road. */
const PILE = 1.9;

/** What the bus says on the screen: who pressed, what you can do now, and what everybody got. */
export class Hud {
  readonly kit: GameHud; labels: [string, string] = ["", ""];
  private people: Someone[] = []; private shoutFor = 0; private worth = [0, 1].map(() => el("b", { className: "worth", hidden: true }, el("span"), el("small", {}, "x2"))); private was = [0, 0];
  private yell = el("div", { id: "yell", hidden: true }); private yelling = 0; private lines = 0;
  private grip = el("div", { id: "grip", hidden: true }, el("i")); private tip = ""; private learned = { drive: 0, press: 0, hold: 0, drop: 0, lift: 0, hurl: 0, wait: 0 }; private told = new Map<string, number>(); private sweat = 0; private swung = false;
  private earned = 0; private tales = new Map<string, Tale>(); private board = el("div", { id: "ride", hidden: true }); private photo = el("i", { id: "photo", hidden: true }); private snapped = false; private you = el("b", { id: "you", hidden: true }, "You"); private shown = "";
  private card: Card = { name: "Who Pressed STOP?!", icon: GAMES.walk?.rounds?.ride?.icon ?? "", goal: "Grab the wheel!", tip: "Somebody pressed STOP? Hold on to a pole!", about: "Points for every moment at the wheel, and for everybody you throw out with STOP.", colors: ["#e23b2e", "#5b2a63", "#ffd34d"] };
  /** What the crown gives to whoever throws it out. */
  private bounty = el("b", { className: "bounty", hidden: true });
  constructor(onMenu: () => void) { this.kit = new GameHud({ menu: onMenu }); $("hud").append(this.bounty, ...this.worth, this.grip, this.you, this.yell, this.board, this.photo); }

  private pop(at: { x: number; y: number }, text: string, color: string, big = false): void {
    // Never over the words at the top.
    const low = innerHeight > innerWidth && !$("shout").hidden ? $("shout").getBoundingClientRect().bottom + 18 : 0;
    const e = el("b", { className: big ? "pop big" : "pop" }, text); e.style.left = `${at.x.toFixed(0)}px`; e.style.top = `${Math.max(low, at.y).toFixed(0)}px`; e.style.color = color; $("pops").append(e); setTimeout(() => e.remove(), 900);
  }
  /** One stop is one line: who, and then a number that keeps growing, with everybody who flew out under it. */
  private say(id: string, name: string, color: string, text: string, small: string, seconds: number): void {
    const e = $("shout"), pic = id ? this.portrait(id) : null; e.hidden = false; e.style.setProperty("--who", color); this.count.hidden = true; this.count.textContent = ""; this.heads.replaceChildren(); this.rolled = 0;
    this.words.textContent = text; e.replaceChildren(...(pic ? [el("i", { className: "pic" }, pic)] : []), el("b", {}, name), this.words, this.count, this.heads, ...(small ? [el("small", {}, small)] : [])); e.classList.toggle("bare", !pic); e.classList.remove("new"); void e.offsetWidth; e.classList.add("new"); this.shoutFor = seconds;
  }
  private content: Content | null = null; private paid = 0; private words = el("span"); private count = el("em", { hidden: true }); private heads = el("div", { className: "heads" }); private rolled = 0; private by = "";
  private portrait(id: string): HTMLElement | null { const p = this.people.find((q) => q.id === id); return p ? (face(p.color, p.skin) as HTMLElement) : null; }
  /** What the list shows. It waits until the camera is back, so that you see it happen. */
  private shown2 = new Map<string, number>(); private away = false; private threw = new Map<string, number>();
  private tale(id: string): Tale { let t = this.tales.get(id); if (!t) this.tales.set(id, (t = { best: 0, thrown: 0, flew: 0, cases: 0, got: 0 })); return t; }

  event(f: Fx, state: BusState, me: string, view: View): void {
    const name = (id: string) => (id === me ? "You" : state.players.get(id)?.name ?? ""), color = (id: string) => { const p = state.players.get(id); return p ? colorOf(p) : "#fff"; };
    if (f.k === "ding") {
      this.earned = 0;
      this.by = f.id;
      if (!f.id) this.say("", "LAST STOP!", "#ffd34d", "", "", 1.6);
      else {
        const late = f.late ? `${f.ago.toFixed(1)} s after ${f.late === me ? "you" : name(f.late)} let go` : "";
        this.say(f.id, name(f.id), color(f.id), "pressed STOP!", late, 1.9);
        this.yell.textContent = YELLS[this.lines++ % YELLS.length]; this.yell.hidden = false; this.yelling = 1.35; this.yell.classList.remove("new"); void this.yell.offsetWidth; this.yell.classList.add("new");
      }
      if (f.id === me) this.learned.press++;
    }
    if (f.k === "out") {
      const at = view.onScreen(Math.min(f.x, state.long / 2), f.y, 1.6); this.tale(f.id).flew++;
      // STOP can throw more people out than it pays for.
      if (f.by && f.n) this.tale(f.by).thrown++;
      if (f.by && f.points) { if (f.by === this.by) setTimeout(() => { this.earned += f.points; }, 260); if (f.by !== this.by) this.pop(at, `+${f.points}`, f.by === me ? "#ffd34d" : color(f.by), f.by === me); }
      if (f.by) this.kit.by(f.id, f.by);
      if (f.by && f.by === this.by && f.n) {
        this.words.textContent = `threw out ${f.n}`; this.shoutFor = Math.max(this.shoutFor, 1.7); $("shout").querySelector("small")?.remove();
        const pic = this.portrait(f.id); if (pic && this.heads.childElementCount < 9) { const i = el("i", { className: f.crown ? "pic king" : "pic" }, pic); i.style.setProperty("--who", color(f.id)); if (f.points) { i.append(el("b", {}, `+${f.points}`)); if (f.crown && f.by === me) tone("king", 0.8); } else i.classList.add("free"); this.heads.append(i); }
      }
    }
    if (f.k === "stop" && f.sweep) { const n = (this.content?.bell.main.sweep ?? 3) * (isFinal(state, ridesIn(this.content!.modes[state.mode])) ? this.content!.bell.main.final : 1); this.earned += n; $("shout").querySelector(".empty")?.remove(); $("shout").append(el("small", { className: "low empty" }, `EMPTY BUS! +${n}`)); this.shoutFor = 2; tone("king", 0.9, 1.15); }
    if (f.k === "stop" && f.id && !f.n) { this.words.textContent = "threw out nobody"; this.shoutFor = 1.1; }
    // Many people and few points: the price was still low.
    if (f.k === "stop" && f.id === me && f.n >= 3 && !f.sweep && f.points < f.n - 1) { $("shout").append(el("small", { className: "low" }, "Keep your hand on it and STOP pays more")); this.shoutFor = 1.9; }
    // Only what somebody threw. A suitcase that slides around in a swing hits half the bus.
    if (f.k === "throw") this.threw.set(f.id, performance.now());
    const aimed = f.k === "bump" && performance.now() - (this.threw.get(f.id) ?? -1e9) < 900; if (aimed) this.tale(f.id).cases++;
    if (f.k === "points") {
      const at = view.onScreen(f.x, f.y, 1.9), mine = f.id === me;
      if (f.why === "stay") { if (mine) this.learned.hold++; }
      else if (f.why === "wheel") this.pop(at, `+${f.n}`, mine ? "#ffd34d" : color(f.id), mine);
      else { this.pop(at, `+${f.n}`, mine ? "#ffd34d" : color(f.id), mine); if (mine || f.to === me) this.kit.tell(f.id, f.why === "swing" ? "swung out" : f.why === "gold" ? "went for gold with" : "shoved out", f.to); }
    }
    if (f.k === "seat") { if (f.id === me) { this.learned.drive++; this.swung = false; } if (f.from === me) this.kit.tell(f.id, "took your wheel!", me); }
    if (f.k === "lift" && f.id === me) this.learned.lift++;
    if (f.k === "throw" && f.id === me) this.learned.hurl++;
    if (f.k === "bump" && aimed && f.id !== f.to && (f.id === me || f.to === me || (f.seat && !view.mobile))) this.kit.tell(f.id, f.seat ? "threw a suitcase at" : "suitcase hit", f.to);
    if (f.k === "swing" && f.id === me) this.swung = true;
    if (f.k === "off" && (f.id === me || f.by === me)) this.pop(view.onScreen(f.x, f.y, 2), f.id === me ? "Hands off!" : "Got them off!", f.id === me ? "#ff6a5a" : "#ffd34d", true);
    if (f.k === "gold" && f.id === me) this.kit.call("Golden suitcase!", { small: "Hit somebody who is ahead of you", color: "#ffd34d", seconds: 1.8 });
    if (f.k === "stage" && f.n && state.twist !== "open") { this.say("", "The sides are gone!", "#ff8a5a", "", state.lit2 < 0 && state.wheels.length < 2 ? "And two buttons at once" : "", 1.8); }
    if (f.k === "land" && f.id === me) this.learned.drop++;
    if (f.k === "ride") { this.tales.clear(); this.shown2.clear(); this.kit.call("GO!", { seconds: 0.8, color: "#ffd34d" }); }
  }

  update(state: BusState, content: Content, me: string, view: View, touch: boolean, own: { x: number; y: number; held: number; grip: number } | null, within: number, down: (k: "a" | "b") => boolean, ready: [number, number], dt: number): void {
    this.content = content; const self = state.players.get(me), live = state.phase === "playing", riding = live && state.pause <= 0, B = content.bell.main, mode = content.modes[state.mode] ?? Object.values(content.modes)[0], W = content.world.main, rehearsing = practising();
    const start = mode.pause, pile = riding ? false : live && state.time > 0 && state.pause > start - PILE; this.away = live && !rehearsing && (view.shot > 0.25 || pile || (state.what === STOP && riding && state.time > state.since + B.warn));
    if (!pile) this.snapped = false; else if (!this.snapped && state.pause < start - PILE + 0.75) { this.snapped = true; this.photo.hidden = false; this.photo.classList.remove("new"); void this.photo.offsetWidth; this.photo.classList.add("new"); tone("photo", 0.8); setTimeout(() => { this.photo.hidden = true; }, 420); }
    document.body.classList.toggle("flying", this.away); const tally = live && !riding && !rehearsing && !pile && state.time > 0;
    // As large as fits, for however many people there are.
    if (tally && !document.body.classList.contains("tally")) { const low = Math.max(1, ...[...document.querySelectorAll("#gh .gh-row")].map((e) => e.getBoundingClientRect().bottom)); document.body.style.setProperty("--tally", Math.max(1, Math.min(1.75, (innerHeight * 0.97) / low)).toFixed(2)); }
    document.body.classList.toggle("tally", tally);
    if (this.count.isConnected && this.by && !$("shout").classList.contains("bare") && this.rolled !== this.earned && (this.paid -= dt) < 0) { this.paid = this.earned - this.rolled > 6 ? 0.04 : 0.08; this.rolled = Math.min(this.earned, this.rolled + 1); if (this.by === me) tone("step", 0.5, 0.9 + this.rolled * 0.05); this.count.hidden = false; this.count.textContent = `+${this.rolled}`; this.count.classList.remove("new"); void this.count.offsetWidth; this.count.classList.add("new"); }
    let i = 0;
    for (const [id, p] of state.players) {
      if (!p.inGame) continue;
      const s = (this.people[i++] ??= { id: "", name: "", color: "", skin: skinOf(content, p) }); s.id = id; s.name = p.name; s.color = colorOf(p); s.skin = skinOf(content, p); if (!this.away || !this.shown2.has(id) || p.kos < this.shown2.get(id)!) this.shown2.set(id, p.kos); s.points = this.shown2.get(id)!; s.text = String(s.points); s.out = false; s.place = p.place; s.why = p.title || undefined;
    }
    this.people.length = i;
    // The first ride starts after practice or a previous match.
    if (!live && this.tales.size) this.tales.clear();
    for (const w of state.wheels) if (w.driver && riding) { const t = this.tale(w.driver); t.best = Math.max(t.best, state.time - w.sat); }
    const seat = !!self?.seat;
    this.labels = !riding || !self?.inGame ? ["", ""] : !self.alive ? [self.up < W.hang - 0.15 && self.up > W.dive ? "Drop" : "", ""] : seat ? ["Honk", ""] : [own && own.held > HANDLE && state.what === LIT ? "Let go!" : within >= HANDLE && state.what === LIT ? "STOP!" : self.bag && state.what !== STOP ? "Throw" : view.bag >= 0 && state.what !== STOP ? "Grab" : "Hold", "Shove"];
    const words = riding ? this.labels : ["Hold", "Shove"], actions: Action[] = (["a", "b"] as const).map((k, n) => ({ label: words[n], key: HOW[k][0], how: live && !rehearsing ? undefined : HOW[k][1], ready: ready[n], down: down(k), sign: words[n] === "STOP!" || words[n] === "Let go!" ? "hit" : words[n] === "Hold" ? "five" : words[n] === "Drop" ? "jump" : words[n] === "Honk" ? HORN : words[n] === "Throw" || words[n] === "Grab" ? BAG : "push" }));
    const rides = ridesIn(mode), left = riding ? Math.max(0, rideLength(mode) - state.time) : null;
    this.kit.update({ phase: state.phase, timer: state.timer, me, touch, card: this.card, people: this.people, actions, heads: view.spots, clock: rehearsing ? null : left, hold: view.busy }, dt);
    if (touch) document.querySelectorAll<HTMLElement>("#touch .act").forEach((b, n) => { if (this.labels[n]) this.kit.dress(b, this.labels[n], actions[n].sign); });
    document.body.classList.toggle("can-stop", this.labels[0] === "STOP!" || this.labels[0] === "Let go!"); document.body.classList.toggle("must-hold", riding && state.what === STOP && !own?.held && this.labels[0] === "Hold");

    // What the button gives right now, and that it still grows.
    const { now, later } = worthOf(state, B, me, rides), final = isFinal(state, rides);
    [state.lit, state.lit2].forEach((d, n) => {
      const e = this.worth[n], on = riding && state.what === LIT && d >= 0 && !(rehearsing && view.part < 3); if (e.hidden !== !on) e.hidden = !on; if (!on) { this.was[n] = 0; return; }
      const [x, y] = buttonAt(d, state.long, state.wide, state.wheels.length), hand = [...state.players].find(([, q]) => q.held === HANDLE + d + 1), hot = near(state.grown / Math.max(1, B.most - B.first)), s = view.onScreen(x, y, 1.5), r = e.offsetWidth / 2, shout = $("shout"), under = shout.hidden ? 0 : shout.getBoundingClientRect().bottom + 6;
      // Next to the button, on the side where there is room, and never on the big words.
      const right = s.x < innerWidth * (view.mobile ? 0.72 : 0.78); e.style.translate = `${Math.max(4, Math.min(innerWidth - r * 2 - 4, right ? s.x + r : s.x - r * 3)).toFixed(1)}px ${Math.max(under, s.y - r).toFixed(1)}px`; setText(e.firstElementChild!, String(now)); (e.lastElementChild as HTMLElement).hidden = !final; e.classList.toggle("more", later > now); e.classList.toggle("held", !!hand); e.style.setProperty("--who", hand ? colorOf(hand[1]) : "#fff"); e.style.setProperty("--hot", hot.toFixed(2));
      if (now !== this.was[n]) { e.classList.remove("new"); void e.offsetWidth; if (now > this.was[n]) { e.classList.add("new"); if (this.was[n]) tone("step", hand ? 0.75 : 0.3, 0.85 + hot * 0.9); } this.was[n] = now; }
    });
    // The crown is worth something to everybody else.
    const rich = riding && state.hat !== me && state.what !== STOP && B.crown > 0 && (final || state.what === LIT) ? view.top : null; if (this.bounty.hidden !== !rich) this.bounty.hidden = !rich;
    if (rich) { setText(this.bounty, String(B.crown)); this.bounty.style.transform = `translate(${rich.x.toFixed(1)}px, ${rich.y.toFixed(1)}px) translate(-50%, -190%)`; }
    // Your hand, above your own head and only while it matters
    const show = riding && !!self?.alive && !seat && !!own && own.grip < 0.98; if (this.grip.hidden !== !show) this.grip.hidden = !show;
    if (own && show) { const s = view.spots.get(me); if (s) this.grip.style.transform = `translate(${s.x.toFixed(1)}px, ${(s.y + 10).toFixed(1)}px) translate(-50%, 0)`; (this.grip.firstElementChild as HTMLElement).style.width = `${Math.round(own.grip * 100)}%`; this.grip.classList.toggle("low", own.grip < 0.35); if (own.held && own.grip < 0.4 && (this.sweat -= dt) < 0) { this.sweat = 0.16; tone("sweat", 0.6); } }
    // The first seconds of a ride everybody runs at the wheel at once.
    let here = riding && !rehearsing && state.time < FIND ? view.spots.get(me) : undefined; if (here && here.y < innerHeight * (view.upright ? 0.2 : 0.17) && Math.abs(here.x - innerWidth / 2) < 130) here = undefined; if (this.you.hidden !== !here) this.you.hidden = !here;
    if (here) this.you.style.transform = `translate(${here.x.toFixed(1)}px, ${here.y.toFixed(1)}px) translate(-50%, calc(-100% - 20 * var(--u)))`;
    if ((this.shoutFor -= dt) < 0 || !live) $("shout").hidden = true;
    if ((this.yelling -= dt) < 0 || !live) this.yell.hidden = true;
    else { const s = view.onScreen(state.long / 2 + 0.6, state.wide * -0.32, 1.75), half = this.yell.offsetWidth / 2, under = $("shout").hidden ? 0 : $("shout").getBoundingClientRect().bottom + this.yell.offsetHeight + 4; this.yell.style.translate = `calc(${Math.max(half + 6, Math.min(innerWidth * (view.mobile ? 1 : 0.86) - half - 6, s.x)).toFixed(1)}px - 50%) calc(${Math.max(under, s.y).toFixed(1)}px - 100%)`; }
    this.between(state, rides, live, rehearsing, me, pile, touch); const free = riding && !!self?.alive && !seat && !self.held, part = rehearsing ? view.part : 0, bell = part === 2 && state.what !== REST;
    view.guide = !free ? null : bell ? polesOf(state.poles).sort((a, b) => Math.hypot(a[0] - self.x, a[1] - self.y) - Math.hypot(b[0] - self.x, b[1] - self.y))[0] ?? null : part === 3 ? (state.what === LIT ? buttonAt(state.lit, state.long, state.wide, state.wheels.length) : null) : part !== 2 && this.learned.drive < 1 && state.what !== STOP && !state.wheels[0]?.driver ? seatAt(0, state.long) : null;

    // Only what you have not done yet
    let text = "", bad = false; const key = (k: string) => (touch ? "" : ` (${hint(k)})`);
    if (riding && self?.inGame && own) {
      const alarm = state.what === STOP && state.time < state.since + B.warn + B.grace;
      const stop = state.what === STOP;
      // Step two and three of practice.
      if (part === 2 && self.alive && !seat && state.what !== REST) { bad = true; text = own.held && own.held <= HANDLE ? "Good! Don't let go!" : `${stop ? "BELL! " : ""}Hold on to a pole!${key("Space")}`; }
      else if (part === 3 && self.alive && !seat && (state.what === LIT || stop)) { bad = true; text = stop ? "" : own.held > HANDLE ? "More and more points. Let go to STOP!" : within >= HANDLE ? `Hand on STOP!${key("Space")}` : "Your turn! Run to STOP!"; }
      else if (!self.alive) { if (this.learned.drop < 2 && self.up < W.hang) text = touch ? "Pick somebody, tap DROP" : `Pick somebody. ${hint("Space")} drops you on them`; }
      else if (seat) { if (!this.swung && this.learned.drive < 3) text = touch ? "Push LEFT or RIGHT: swing the bus!" : "Left or right: swing the bus!"; }
      else if (alarm && !own.held) { if (this.learned.hold < 3) { text = `HOLD ON!${key("Space")}`; bad = true; } }
      else if (state.what === LIT && within >= HANDLE) { if (this.learned.press < 3) { text = own.held > HANDLE ? "It gives more and more. Let go to STOP!" : `Hand on STOP!${key("Space")}`; bad = true; } }
      else if (own.held && own.held <= HANDLE && own.grip < 0.35 && !alarm) { text = "Your hand slips!"; bad = true; }
      else if (self.bag && this.learned.hurl < 2) text = touch ? "THROW it at the driver!" : `Throw it at the driver!${key("Space")}`;
      else if (state.what === LIT && within < 0 && later > now + 1 && this.learned.wait < 1 && this.learned.press > 0) text = "Keep your hand on STOP and it gives more";
      else if (this.learned.drive < 1) text = "Run to the wheel, and stay close";
      else if (state.what === LIT && this.learned.press < 1) text = "STOP lights up. Be first!";
    }
    // The card with the buttons lies here for a moment after the start.
    if (!bad && !rehearsing && state.ride === 0 && state.time < 1.8) text = "";
    // While you practise the card above the picture says it, and upright there is no room for both.
    if (!bad && rehearsing && view.upright) text = "";
    // Nobody reads the same line for long.
    if (text && !bad) { const n = (this.told.get(text) ?? 0) + dt; this.told.set(text, n); if (n > 7) text = ""; }
    document.body.classList.toggle("shouting", !$("shout").hidden);
    if (text !== this.tip) { this.tip = text; const e = $("tip"); e.hidden = !text; e.classList.toggle("bad", bad); if (text) { e.replaceChildren(el("span", {}, text)); e.classList.remove("new"); void e.offsetWidth; e.classList.add("new"); } }
  }

  /** Between two rides. First nothing but the pile of people on the road, then the list grows and counts, with one ticket for whoever earned it. At the end a sign says what is different now. */
  private between(state: BusState, rides: number, live: boolean, rehearsing: boolean, me: string, pile: boolean, touch: boolean): void {
    const on = live && state.pause > 0 && !rehearsing && !pile, ready = on && state.time === 0, n = Math.ceil(state.pause), key = !on ? "" : ready ? `go ${state.ride}` : `over ${state.ride}`;
    if (this.board.hidden !== !on) this.board.hidden = !on; document.body.classList.toggle("between", live && state.pause > 0 && !rehearsing);
    if (key !== this.shown) {
      this.shown = key; if (!key) return;
      const last = state.ride + 1 >= rides, twist = TWIST[ready ? state.twist : state.next]; this.board.className = ready ? "sign" : "ticket"; const d = state.wheels[0]?.driver, first = !ready || !d ? "" : d === me ? "You are" : `${state.players.get(d)?.name} is`;
      if (ready) this.board.replaceChildren(el("small", {}, last ? "Last ride" : `Ride ${state.ride + 1} of ${rides}`), el("strong", {}, twist?.[0] ?? "One more!"), ...(first ? [el("em", {}, `${first} first at the wheel`)] : []), el("span", {}, last ? "Every STOP counts double. Get the crown!" : twist?.[1] ?? "Hold on to something"), el("i"));
      else {
        let best: { id: string; title: string; text: string } | null = null, most = 0;
        for (const [id, t] of this.tales) if (state.players.get(id)?.inGame) for (const [k, title, text, usual] of AWARDS) if (t[k] / usual > most) { most = t[k] / usual; best = { id, title, text: text(t[k]) }; }
        // A phone has no room for the whole list, so the ticket says where everybody stands.
        const list = [...state.players].filter(([, p]) => p.inGame).sort((a, b) => b[1].kos - a[1].kos), mine = list.findIndex(([id]) => id === me), rows = !touch ? [] : list.filter((_, i) => i < 3 || i === mine).flatMap(([id, p]) => { const b = el("b", {}, id === me ? "You" : p.name); b.style.color = colorOf(p); return [el("em", {}, `${1 + list.filter(([, q]) => q.kos > p.kos).length}.`), b, el("b", {}, String(p.kos))]; });
        const pic = best && this.portrait(best.id), p = best && state.players.get(best.id), who = el("b", {}, best?.id === me ? "You" : p?.name ?? ""); if (p) this.board.style.setProperty("--who", colorOf(p));
        this.board.replaceChildren(...(rows.length ? [el("div", { className: "stand" }, ...rows)] : []), ...(best && pic ? [el("div", { className: "award" }, el("i", { className: "pic" }, pic), el("div", {}, el("strong", {}, best.title), el("p", {}, who, ` ${best.text}`)))] : [])); if (best) tone("hat", 0.5);
      }
      this.board.classList.remove("new"); void this.board.offsetWidth; this.board.classList.add("new");
    }
    if (ready) { const c = this.board.querySelector("i"); if (c && c.textContent !== String(n)) { c.textContent = String(n); tone("lit", 0.7); } }
  }
}

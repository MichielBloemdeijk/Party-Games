import { colorOf, skinOf } from "../../../core/client/character.ts";
import { $, el, setText } from "../../../core/client/dom.ts";
import { GameHud, type Action, type Card, type Someone } from "../../../core/client/game-hud.ts";
import { GAMES } from "../../../core/client/games.ts";
import { practising } from "../../../core/client/practice.ts";
import { buttonAt } from "../move.ts";
import { HANDLE, LIT, STOP, type BusState, type Fx } from "../schema.ts";
import { isFinal, rideLength, ridesIn, worthOf } from "../sim.ts";
import type { Content } from "../spec.ts";
import { tone } from "./sounds.ts";
import type { View } from "./view.ts";

const HOW: Record<string, [string, string]> = { a: ["Space", "Hold a pole, press STOP"], b: ["Shift", "Shove"] };
/** What is different this time: three words, and what that means for you. */
export const TWIST: Record<string, [string, string]> = {
  ice: ["Icy floor!", "You slide on for a while"], wheels: ["Two wheels!", "One more seat, at the back"], poles: ["Hardly any poles!", "Be there before the others"], open: ["No side walls!", "A good swing throws people out"],
};
export const HELP = (touch: boolean): [string, string[]][] => [
  ["Who pressed STOP?!", [
    "<b>Grab the wheel.</b> Every moment there gives points. Steer left or right to throw everybody through the bus: whoever hits the side can't pull you out. Drive straight for a moment first, that makes the next swing harder.",
    "<b>A red button lights up?</b> Press STOP and the bus slams its brakes. Whoever does not hold a pole flies out, and the driver always does. You get a point for each of them.",
    "<b>Hold a yellow pole</b> when the bell rings. One person fits on a pole, and your hand gets sweaty, so grab it when it matters.",
    "<b>Wait with STOP and it gives more.</b> But somebody else may press it first. Whoever wears the crown gives extra points, and in the last ride a stop counts double.",
    "<b>Suitcases</b> slide with the bus and knock people over. Pick one up and throw it at the driver.",
    "Out? You are back in two seconds. Come down on somebody and they fall over.",
  ]],
  ["Buttons", [touch ? "<b>Left thumb</b>: walk. At the wheel: swing the bus." : "<b>WASD or arrows</b>: walk. At the wheel: swing the bus.", `<b>${touch ? "Hold" : "Space or click"}</b>: keep it down to hold on. At the red button it presses STOP, and at a suitcase it picks it up and throws it.`, `<b>${touch ? "Shove" : "Shift or right click"}</b>: shove. If you miss, you stumble yourself.`]],
];
const HORN = '<path d="M2 9h5L19 3v18L7 15H2z"/><path d="M21 8.500h2.500v7H21z" opacity=".6"/>' as never;
const BAG = '<path d="M8.500 3h7a2 2 0 0 1 2 2v2H15V5.500H9V7H6.500V5a2 2 0 0 1 2-2z"/><path d="M3 7.500h18a2 2 0 0 1 2 2V19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V9.500a2 2 0 0 1 2-2zM6 8v12.500M18 8v12.500" stroke="#0008" stroke-width="1.400"/>' as never;
const YELLS = ["WHO PRESSED STOP?!", "WHO WAS THAT?!", "AGAIN?!", "MY POOR BRAKES!", "WHO PRESSED STOP?!", "I SAW THAT!", "THAT IS NOT A TOY!"];

/** Seconds of a ride in which "You" stands above your own head. */
const FIND = 10;
/** What somebody did in this ride. Only for the board between two rides. */
interface Tale { best: number; thrown: number; flew: number }

/** What the bus says on the screen: who pressed, what you can do now, and what everybody got. */
export class Hud {
  readonly kit: GameHud; labels: [string, string] = ["", ""];
  private people: Someone[] = []; private shoutFor = 0; private worth = [0, 1].map(() => el("b", { className: "worth", hidden: true }, el("small", {}, "STOP"), el("span"))); private was = [0, 0];
  private yell = el("div", { id: "yell", hidden: true }); private yelling = 0; private lines = 0;
  private grip = el("div", { id: "grip", hidden: true }, el("i")); private tip = ""; private learned = { drive: 0, press: 0, hold: 0, drop: 0, lift: 0, hurl: 0, wait: 0 }; private told = new Map<string, number>(); private sweat = 0; private swung = false;
  private earned = 0; private tales = new Map<string, Tale>(); private board = el("div", { id: "ride", hidden: true }); private you = el("b", { id: "you", hidden: true }, "You"); private shown = "";
  private card: Card = { name: "Who Pressed STOP?!", icon: GAMES.walk?.rounds?.ride?.icon ?? "", goal: "Grab the wheel!", tip: "Somebody pressed STOP? Hold on to a pole!", about: "Points for every moment at the wheel, and for everybody you throw out with STOP.", colors: ["#e23b2e", "#5b2a63", "#ffd34d"] };
  constructor(onMenu: () => void) { this.kit = new GameHud({ menu: onMenu }); $("hud").append(...this.worth, this.grip, this.you, this.yell, this.board); }

  private pop(at: { x: number; y: number }, text: string, color: string, big = false): void {
    // Never over the words at the top.
    const low = innerHeight > innerWidth && !$("shout").hidden ? $("shout").getBoundingClientRect().bottom + 18 : 0;
    const e = el("b", { className: big ? "pop big" : "pop" }, text); e.style.left = `${at.x.toFixed(0)}px`; e.style.top = `${Math.max(low, at.y).toFixed(0)}px`; e.style.color = color; $("pops").append(e); setTimeout(() => e.remove(), 900);
  }
  private say(name: string, color: string, text: string, small: string, seconds: number): void {
    const e = $("shout"); e.hidden = false; e.style.setProperty("--who", color); e.replaceChildren(el("b", {}, name), el("span", {}, text), ...(small ? [el("small", {}, small)] : [])); e.classList.remove("new"); void e.offsetWidth; e.classList.add("new"); this.shoutFor = seconds;
  }
  private tale(id: string): Tale { let t = this.tales.get(id); if (!t) this.tales.set(id, (t = { best: 0, thrown: 0, flew: 0 })); return t; }

  event(f: Fx, state: BusState, me: string, view: View): void {
    const name = (id: string) => (id === me ? "You" : state.players.get(id)?.name ?? ""), color = (id: string) => { const p = state.players.get(id); return p ? colorOf(p) : "#fff"; };
    if (f.k === "ding") {
      this.earned = 0;
      if (!f.id) this.say("LAST STOP!", "#ffd34d", "", "", 1.6);
      else {
        const late = f.late ? `${f.ago.toFixed(1)} s after ${f.late === me ? "you" : name(f.late)} let go` : "";
        this.say(name(f.id), color(f.id), "pressed STOP!", late, 1.7);
        this.yell.textContent = YELLS[this.lines++ % YELLS.length]; this.yell.hidden = false; this.yelling = 1.35; this.yell.classList.remove("new"); void this.yell.offsetWidth; this.yell.classList.add("new");
      }
      if (f.id === me) this.learned.press++;
    }
    if (f.k === "out") {
      const at = view.onScreen(Math.min(f.x, state.long / 2), f.y, 1.6); this.tale(f.id).flew++;
      // STOP can throw more people out than it pays for.
      if (f.by && f.n) this.tale(f.by).thrown++;
      if (f.by && f.points) { this.earned += f.points; this.pop(at, `+${f.points}`, f.by === me ? "#ffd34d" : color(f.by), f.by === me); }
      if (f.by) this.kit.by(f.id, f.by);
      if (f.n >= 2 && f.by) this.say(name(f.by), color(f.by), `threw out ${f.n}!`, "", 1.3);
    }
    if (f.k === "stop" && f.id && !f.n) this.say(name(f.id), color(f.id), "threw out nobody", "", 1);
    if (f.k === "points") {
      const at = view.onScreen(f.x, f.y, 1.9), mine = f.id === me;
      if (f.why === "stay") { if (mine) { this.pop(at, `+${f.n}`, "#9dffb0"); this.learned.hold++; } }
      else if (f.why === "wheel") this.pop(at, `+${f.n}`, mine ? "#ffd34d" : color(f.id), mine);
      else { this.pop(at, `+${f.n}`, mine ? "#ffd34d" : color(f.id), mine); if (mine || f.to === me) this.kit.tell(f.id, f.why === "swing" ? "swung out" : "shoved out", f.to); }
    }
    if (f.k === "seat") { if (f.id === me) { this.learned.drive++; this.swung = false; } if (f.from === me) this.kit.tell(f.id, "took your wheel!", me); }
    if (f.k === "lift" && f.id === me) this.learned.lift++;
    if (f.k === "throw" && f.id === me) this.learned.hurl++;
    if (f.k === "bump" && f.id && f.id !== f.to && (f.id === me || f.to === me || f.seat)) this.kit.tell(f.id, f.seat ? "threw a suitcase at" : "suitcase hit", f.to);
    if (f.k === "swing" && f.id === me) this.swung = true;
    if (f.k === "stage" && f.n && state.twist !== "open") { this.say("The sides are gone!", "#ff8a5a", "", state.lit2 < 0 && state.wheels.length < 2 ? "And two buttons at once" : "", 1.8); }
    if (f.k === "land" && f.id === me) this.learned.drop++;
    if (f.k === "ride") { this.tales.clear(); this.kit.call("GO!", { seconds: 0.8, color: "#ffd34d" }); }
  }

  update(state: BusState, content: Content, me: string, view: View, touch: boolean, own: { x: number; y: number; held: number; grip: number } | null, within: number, down: (k: "a" | "b") => boolean, ready: [number, number], dt: number): void {
    const self = state.players.get(me), live = state.phase === "playing", riding = live && state.pause <= 0, B = content.bell.main, mode = content.modes[state.mode] ?? Object.values(content.modes)[0], W = content.world.main, rehearsing = practising();
    let i = 0;
    for (const [id, p] of state.players) {
      if (!p.inGame) continue;
      const s = (this.people[i++] ??= { id: "", name: "", color: "", skin: skinOf(content, p) }); s.id = id; s.name = p.name; s.color = colorOf(p); s.skin = skinOf(content, p); s.points = p.kos; s.text = String(p.kos); s.out = false; s.place = p.place; s.why = p.title || undefined;
    }
    this.people.length = i;
    // The first ride starts after practice or a previous match.
    if (!live && this.tales.size) this.tales.clear();
    for (const w of state.wheels) if (w.driver && riding) { const t = this.tale(w.driver); t.best = Math.max(t.best, state.time - w.sat); }
    const seat = !!self?.seat;
    this.labels = !riding || !self?.inGame ? ["", ""] : !self.alive ? ["Drop", ""] : seat ? ["Honk", ""] : [within >= HANDLE && state.what === LIT ? "STOP!" : self.bag && state.what !== STOP ? "Throw" : view.bag >= 0 && state.what !== STOP ? "Grab" : "Hold", "Shove"];
    const words = riding ? this.labels : ["Hold", "Shove"], actions: Action[] = (["a", "b"] as const).map((k, n) => ({ label: words[n], key: HOW[k][0], how: live && !rehearsing ? undefined : HOW[k][1], ready: ready[n], down: down(k), sign: words[n] === "STOP!" ? "hit" : words[n] === "Hold" ? "five" : words[n] === "Drop" ? "jump" : words[n] === "Honk" ? HORN : words[n] === "Throw" || words[n] === "Grab" ? BAG : "push" }));
    const rides = ridesIn(mode), left = riding ? Math.max(0, rideLength(mode) - state.time) : null;
    this.kit.update({ phase: state.phase, timer: state.timer, me, touch, card: this.card, people: this.people, actions, heads: view.spots, clock: rehearsing ? null : left, hold: view.busy }, dt);
    if (touch) document.querySelectorAll<HTMLElement>("#touch .act").forEach((b, n) => { if (this.labels[n]) this.kit.dress(b, this.labels[n], actions[n].sign); });
    document.body.classList.toggle("can-stop", this.labels[0] === "STOP!"); document.body.classList.toggle("must-hold", riding && state.what === STOP && !own?.held && this.labels[0] === "Hold");

    // What the button gives right now, and that it still grows.
    const { now, later } = worthOf(state, B, me, rides), final = isFinal(state, rides);
    [state.lit, state.lit2].forEach((d, n) => {
      const e = this.worth[n], on = riding && state.what === LIT && d >= 0; if (e.hidden !== !on) e.hidden = !on; if (!on) { this.was[n] = 0; return; }
      const [x, y] = buttonAt(d, state.long, state.wide, state.wheels.length), s = view.onScreen(x, y, 2.35); e.style.translate = `calc(${Math.max(34, Math.min(innerWidth - 34, s.x)).toFixed(1)}px - 50%) calc(${Math.max(e.offsetHeight + 4, s.y).toFixed(1)}px - 100%)`; setText(e.lastElementChild!, `+${now}`); setText(e.firstElementChild!, final ? "STOP x2" : "STOP"); e.classList.toggle("more", later > now); e.classList.toggle("full", now >= 6);
      if (now !== this.was[n]) { e.classList.remove("new"); void e.offsetWidth; if (now > this.was[n]) e.classList.add("new"); this.was[n] = now; }
    });
    // Your hand, above your own head and only while it matters
    const show = riding && !!self?.alive && !seat && !!own && own.grip < 0.98; if (this.grip.hidden !== !show) this.grip.hidden = !show;
    if (own && show) { const s = view.spots.get(me); if (s) this.grip.style.transform = `translate(${s.x.toFixed(1)}px, ${(s.y + 10).toFixed(1)}px) translate(-50%, 0)`; (this.grip.firstElementChild as HTMLElement).style.width = `${Math.round(own.grip * 100)}%`; this.grip.classList.toggle("low", own.grip < 0.35); if (own.held && own.grip < 0.4 && (this.sweat -= dt) < 0) { this.sweat = 0.16; tone("sweat", 0.6); } }
    // The first seconds of a ride everybody runs at the wheel at once.
    const here = riding && !rehearsing && state.time < FIND ? view.spots.get(me) : undefined; if (this.you.hidden !== !here) this.you.hidden = !here;
    if (here) this.you.style.transform = `translate(${here.x.toFixed(1)}px, ${here.y.toFixed(1)}px) translate(-50%, calc(-100% - 20 * var(--u)))`;
    if ((this.shoutFor -= dt) < 0 || !live) $("shout").hidden = true;
    if ((this.yelling -= dt) < 0 || !live) this.yell.hidden = true;
    else { const s = view.onScreen(state.long / 2 + 0.6, state.wide * -0.32, 1.75), half = this.yell.offsetWidth / 2, under = view.upright ? $("shout").getBoundingClientRect().bottom + this.yell.offsetHeight + 4 : 0; this.yell.style.translate = `calc(${Math.max(half + 6, Math.min(innerWidth * (view.mobile ? 1 : 0.86) - half - 6, s.x)).toFixed(1)}px - 50%) calc(${Math.max(under, s.y).toFixed(1)}px - 100%)`; }
    this.between(state, rides, live, rehearsing, me);

    // Only what you have not done yet
    let text = "", bad = false; const key = (k: string) => (touch ? "" : ` (${k})`);
    if (riding && self?.inGame && own) {
      const alarm = state.what === STOP && state.time < state.since + B.warn + B.grace;
      if (!self.alive) { if (this.learned.drop < 2 && self.up < W.hang) text = touch ? "Pick somebody, tap DROP" : "Pick somebody. Space drops you on them"; }
      else if (seat) { if (!this.swung && this.learned.drive < 3) text = touch ? "Push LEFT or RIGHT: swing the bus!" : "Left or right: swing the bus!"; }
      else if (alarm && !own.held) { if (this.learned.hold < 3) { text = `HOLD ON!${key("Space")}`; bad = true; } }
      else if (state.what === LIT && within >= HANDLE) { if (this.learned.press < 2) { text = `Press STOP!${key("Space")}`; bad = true; } }
      else if (own.held && own.held <= HANDLE && own.grip < 0.35 && !alarm) { text = "Your hand slips!"; bad = true; }
      else if (self.bag && this.learned.hurl < 2) text = touch ? "THROW it at the driver!" : `Throw it at the driver!${key("Space")}`;
      else if (state.what === LIT && within < 0 && later > now + 1 && this.learned.wait < 1 && this.learned.press > 0) text = "STOP gives more every second";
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

  /** The board between two rides: who did what, and what is different next. */
  private between(state: BusState, rides: number, live: boolean, rehearsing: boolean, me: string): void {
    const on = live && state.pause > 0 && !rehearsing, ready = on && state.time === 0, n = Math.ceil(state.pause), key = !on ? "" : ready ? `go ${state.ride}` : `over ${state.ride}`;
    if (this.board.hidden !== !on) this.board.hidden = !on; document.body.classList.toggle("between", on);
    if (key !== this.shown) {
      this.shown = key; if (!key) return;
      const who = (id: string) => { const p = state.players.get(id), b = el("b", {}, id === me ? "You" : p?.name ?? "?"); b.style.color = p ? colorOf(p) : "#fff"; return b; }, twist = TWIST[ready ? state.twist : state.next];
      if (ready) this.board.replaceChildren(el("small", {}, `Ride ${state.ride + 1} of ${rides}`), el("strong", {}, twist?.[0] ?? "One more!"), el("span", {}, twist?.[1] ?? "Hold on to something"), el("i"));
      else {
        const all = [...this.tales].filter(([id]) => state.players.get(id)?.inGame), top = (k: keyof Tale) => all.reduce<[string, number]>((m, [id, t]) => (t[k] > m[1] ? [id, t[k]] : m), ["", 0]), rows: HTMLElement[] = [], drive = top("best"), threw = top("thrown"), flew = top("flew");
        if (drive[0]) rows.push(el("p", {}, who(drive[0]), ` drove ${drive[1].toFixed(1)} s without a break`)); if (threw[0]) rows.push(el("p", {}, who(threw[0]), ` threw out ${threw[1]}`)); if (flew[0]) rows.push(el("p", {}, who(flew[0]), flew[1] === 1 ? " flew out once" : ` flew out ${flew[1]} times`));
        // First where everybody stands, and then what was special about this ride.
        const list = [...state.players].filter(([, p]) => p.inGame).sort((a, b) => b[1].kos - a[1].kos), mine = list.findIndex(([id]) => id === me), shown = list.filter((_, i) => i < 3 || i === mine);
        const table = el("div", { className: "stand" }, ...shown.flatMap(([id, p]) => [el("em", {}, `${1 + list.filter(([, q]) => q.kos > p.kos).length}.`), who(id), el("b", {}, String(p.kos))])), left = rides - state.ride - 1;
        this.board.replaceChildren(el("small", {}, `After ride ${state.ride + 1} of ${rides}`), table, ...rows, el("span", {}, left === 1 ? "One more ride. All points count" : `${left} more rides. All points count`));
      }
      this.board.classList.remove("new"); void this.board.offsetWidth; this.board.classList.add("new");
    }
    if (ready) { const c = this.board.querySelector("i"); if (c && c.textContent !== String(n)) { c.textContent = String(n); tone("lit", 0.7); } }
  }
}

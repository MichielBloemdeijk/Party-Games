import { hint, walkHint } from "../../../core/client/pad.ts";
import { TEAM_COLORS, colorOf, skinOf } from "../../../core/client/character.ts";
import { el, setText } from "../../../core/client/dom.ts";
import { GameHud, type Action, type Card, type Someone } from "../../../core/client/game-hud.ts";
import { sign, type Sign } from "../../../core/client/game-signs.ts";
import { GAMES } from "../../../core/client/games.ts";
import { face } from "../../../core/client/portraits.ts";
import { practising } from "../../../core/client/practice.ts";
import type { Ground } from "../ground.ts";
import { doorAt } from "../ground.ts";
import { DOOR } from "../place.ts";
import type { Next } from "../practice.ts";
import { better, FLY, type Fx, type HeistState, type Player } from "../schema.ts";
import type { Content } from "../spec.ts";
import { RouteMap } from "./route.ts";
import { Guide } from "./guide.ts";
import { three } from "./pictures.ts";
import type { Three } from "./controls.ts";
import type { View } from "./view.ts";

export const money = (n: number) => `$${Math.round(n)}k`;
const CREWS = ["", "Red", "Blue", "Green", "Yellow"];
const DOES: Record<string, string> = { grab: "Grab", drop: "Let go", give: "Give", free: "Free", sit: "Get in", pull: "Pull out", out: "Get out", steal: "Steal", open: "Pick lock", unlock: "Unlock", phone: "Call", fuse: "Lights out", wriggle: "Wriggle", cling: "Hold on", cone: "Throw", hold: "Hold tight", junk: "Throw" };
/** Symbols of this game, in the style of core/client/game-signs.ts. */
const DRAWN = {
  key: '<path fill-rule="evenodd" d="M16 1a7 7 0 0 0-6.7 9L1 18.3V23h5v-3h3v-3h3l2.4-2.2A7 7 0 1 0 16 1zm1 3a2.6 2.6 0 1 1 0 5.2A2.6 2.6 0 1 1 17 4z"/>',
  car: '<path d="M1 15.500 2.700 10.200A2.200 2.200 0 0 1 4.800 8.700H11L14.500 13H21a2 2 0 0 1 2 2V18.500H1z"/><circle cx="6.500" cy="18.500" r="3.200"/><circle cx="18" cy="18.500" r="3.200"/>',
  seat: '<path d="M4 1.500h7.500a2 2 0 0 1 2 1.700L15 12h4.500a2 2 0 0 1 2 2v3.500h-14a2 2 0 0 1-2-1.700L3 3.500a2 2 0 0 1 1-2z"/><path d="M7 19h13v3.500H7z" opacity=".65"/>',
  bell: '<path d="M12 1.500a7 7 0 0 1 7 7c0 5 1.300 7 3 8.500H2c1.700-1.500 3-3.500 3-8.500a7 7 0 0 1 7-7zM9 18.500h6a3 3 0 0 1-6 0z"/>',
  star: '<path d="m12 1 3.300 7 7.700 1-5.600 5.300 1.400 7.700-6.800-3.700L5.200 22l1.400-7.700L1 9l7.700-1z"/>',
  man: '<circle cx="12" cy="6.500" r="5"/><path d="M3 23c0-6 3.500-9.500 9-9.500s9 3.500 9 9.500z"/>',
  phone: '<path d="M1 9.500C1 5 6 3 12 3s11 2 11 6.500V12h-6V9.500H7V12H1z"/><path d="M7.500 11.500h9L20 21H4z"/>',
  fuse: '<path d="M13.500 0 3 14h7l-1.500 10L20 9h-7.500z"/>',
  vault: '<path fill-rule="evenodd" d="M12 1a11 11 0 1 1 0 22 11 11 0 0 1 0-22zm0 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14z"/><path d="M11 3h2v18h-2zM3 11h18v2H3zM8.500 12a3.500 3.500 0 1 0 7 0 3.500 3.500 0 1 0-7 0z"/>',
  lock: '<path fill-rule="evenodd" d="M4 10h2V7.500a6 6 0 0 1 12 0V10h2v13H4zm5 0h6V7.500a3 3 0 0 0-6 0z"/>',
  whistle: '<path fill-rule="evenodd" d="M2 7h20v4.500h-6.500A7 7 0 1 1 2.500 12zM9 12.500a2.500 2.500 0 1 0 0 5 2.500 2.500 0 0 0 0-5z"/><path d="M17 1l-1.500 4M21.500 1.500 19 5M12.500 1v4" stroke="currentColor" stroke-width="2" opacity=".6"/>',
  toss: '<circle cx="18" cy="17.500" r="5"/><path d="M2 21C2 11 7 5 14 5" fill="none" stroke="currentColor" stroke-width="3.600" stroke-linecap="round"/><path d="M12 .500 20.500 6 13 11.500z"/>',
  hand: '<path d="M5 11V5a1.700 1.700 0 0 1 3.400 0v4V2.500a1.700 1.700 0 0 1 3.400 0V9 3.500a1.700 1.700 0 0 1 3.400 0V10 6a1.700 1.700 0 0 1 3.400 0v9.500a7.500 7.500 0 0 1-14 3.700L2 13.500c-1-1.900 1.600-3.300 3-2.500z"/>',
};
type Drawn = keyof typeof DRAWN;
const draw = (d: Drawn, how = "") => sign(DRAWN[d], how);
const SIGN: Record<string, Sign | Drawn> = { "Pull out": "pull", Kick: "kick", Dash: "dash", Throw: "toss", Heave: "toss", "Get in": "seat", "Get out": "pull", "Pick lock": "lock", Unlock: "key", Call: "phone", "Lights out": "fuse", Grab: "hand", "Let go": "hand", Steal: "hand", Give: "hand", Shortcut: "dash", Whistle: "whistle", Honk: "whistle", "Hold on": "hand", "Hold tight": "hand" };

/** What the buttons do for this person right now. An empty text hides the button. */
export function labelsOf(p: Player, state: HeistState, content: Content): Three<string> {
  if (state.phase !== "playing" || state.stage === "tally" || state.stage === "plan" || state.stage === "door") return ["", "", ""];
  if (p.cuffs > 0) return ["Wriggle", "", ""];
  if (state.stage === "chase") {
    if (state.cars[(p.seat || p.bumper) - 1]?.escaped) return ["", "", ""];
    if (p.left) return [DOES[p.can] ?? "", "Dash", p.shortcut ? "Shortcut" : ""];
  }
  const big = (content.loot[state.loot.get(p.hold)?.kind ?? ""]?.people ?? 1) > 1;
  // On the road there is only something to kick when somebody hangs on.
  const kick = state.stage !== "chase" || [...state.players.values()].some((q) => q.bumper === p.seat);
  return [DOES[p.can] ?? "", p.bumper ? "" : p.seat ? (kick ? "Kick" : "") : p.hold ? (big ? "Heave" : "Throw") : "Dash", p.bumper ? "" : p.seat ? "Honk" : "Whistle"];
}
type Way = "price" | "coin" | "pin" | "word" | "prize";
interface Row { root: HTMLElement; seats: HTMLElement; value: HTMLElement; key: string; was: number; shown: number }
interface Tag { root: HTMLElement; mark: HTMLElement; text: HTMLElement; more: HTMLElement; key: string }

/** What the screen says on top of the kit in core/client/game-hud.ts: the cars with their seats, how loud it is, prices, and who was left behind. */
export class Hud {
  readonly kit: GameHud;
  readonly map = new RouteMap();
  labels: Three<string> = ["", "", ""];
  private cars = el("div", { className: "hs-cars" });
  private noise = el("div", { className: "hs-noise" }, draw("bell"), el("div", {}, ...Array.from({ length: 12 }, () => el("i"))));
  private left = el("div", { className: "hs-left", hidden: true });
  private tally = el("div", { className: "hs-tally", hidden: true });
  private arrow = el("div", { className: "hs-arrow", hidden: true }, el("i"), draw("car"));
  private way = el("div", { className: "hs-arrow star", hidden: true }, el("i"), draw("star"));
  /** What you carry, and for how long. */
  private held = ""; private heldFor = 0; private content: Content | null = null;
  private rows: Row[] = [];
  private over: { root: HTMLElement; key: string; up: number }[] = [];
  private tags: Tag[] = [];
  private texts: { e: HTMLElement; x: number; y: number; t: number; n: number }[] = [];
  private helps = new Map<string, { e: HTMLElement; t: number }>();
  private people: Someone[] = [];
  private heads = new Map<string, { x: number; y: number }>();
  private card: Card | null = null; private guide = new Guide();
  private since = 0; private stage = ""; private bars = -1; private leftKey = ""; private tallyKey = "";
  private me = ""; private crews = 0;
  private counts: { e: HTMLElement; to: number }[] = [];

  constructor(onMenu: () => void) {
    this.kit = new GameHud({ menu: onMenu });
    document.getElementById("hud")!.prepend(this.cars, this.noise, this.arrow, this.way, this.tally, this.left);
  }

  /** Another game starts on this screen: practice, or the match after it. */
  reset(): void { for (const x of this.texts) x.e.remove(); this.texts = []; for (const h of this.helps.values()) h.e.remove(); this.helps.clear(); this.stage = this.held = ""; this.rows.forEach((r) => { r.was = -1; r.shown = 0; }); this.lead(null, null, false); }
  /** In practice: a balloon at the next thing to do, and what to do it with lights up. */
  private lead(todo: Next | null, view: View | null, touch: boolean, what = ""): void {
    const now = !todo ? "" : todo.what === "carry" || !todo.near ? "walk" : "act";
    if (document.body.dataset.step !== now) document.body.dataset.step = now;
    if (!todo || !view) { this.guide.show(null, 0, "", "", "", ""); return; }
    const [icon, word, color, up, lift] = ({ grab: ["hand", what ? `Grab the ${what}` : "Grab it", "#ffd34d", 1.7, 10], carry: ["car", "To your car!", "#7dff8f", 1.5, 20], seat: ["seat", "Alarm! Get in!", "#ff7a6a", 1.5, 26], pull: ["hand", "Pull one out!", "#ff6a5a", 1.5, 26] } as const)[todo.what];
    const walk = touch ? "Push the left stick" : `Walk: ${walkHint()}`, how = todo.what === "carry" ? walk : todo.what === "seat" && !todo.near ? `${todo.seats + 1} people, ${todo.seats} seat${todo.seats > 1 ? "s" : ""}` : !todo.near ? (touch ? "Walk: left stick" : `Walk: ${walkHint()}`) : todo.what === "pull" ? (touch ? "Tap fast" : `Press ${hint("Space")}, fast`) : touch ? "Tap the button" : `Press ${hint("Space")}`;
    this.guide.show(view.toScreen(todo.x, todo.y, up), lift, DRAWN[icon], word, how, color, view.spots.get(this.me), touch);
  }

  /** Somebody ran through the big thing in the middle of a room. */
  shout(name: string): void { this.kit.call(name, { small: "Everybody heard that", color: "#ffd34d", seconds: 1.5 }); }
  event(f: Fx, state: HeistState, me: string): void {
    const self = state.players.get(me), who = state.players.get(f.id), kit = this.kit;
    if (f.k === "say") {
      const e = el("div", { className: `say ${f.good ? "good" : "bad"}${f.id === me ? " mine" : ""}` }, f.text);
      document.getElementById("plates")!.append(e);
      // Texts at the same spot go on top of each other.
      this.texts.push({ e, x: f.x, y: f.y, t: 0, n: this.texts.filter((t) => t.t < 0.7 && Math.hypot(t.x - f.x, t.y - f.y) < 1.5).length });
      return;
    }
    if (f.k === "whistle" && f.n === 2 && who && self && who.team === self.team && f.id !== me) {
      this.helps.get(f.id)?.e.remove();
      const e = el("div", { className: "hs-help" }, "Help!"); document.getElementById("plates")!.append(e); this.helps.set(f.id, { e, t: 0 });
    }
    if (f.k === "master" && self?.team === f.n && !practising()) kit.call("Master key!", { small: "Your crew can unlock every door", color: "#ffd34d", seconds: 1.4 });
    if (f.k === "alarm" && !practising()) kit.call("Alarm!", { small: "Get to a car!", color: "#ff5a4f", seconds: 1.5 });
    // The words wait until the door swings.
    if (f.k === "open" && f.n === DOOR.VAULT) setTimeout(() => kit.call("Vault open!", { color: "#ffd34d", seconds: 1.3 }), 1500);
    if (f.k === "caught" && who) { if (f.id === me) kit.call("Caught!", { small: "Wriggle out!", color: "#ff5a4f", seconds: 1.2 }); else kit.tell(f.id, "is caught"); }
    if (f.k === "phone" && who) kit.tell(f.id, f.n ? `sends guards to ${CREWS[f.n]}` : "calls the guards");
    if (f.k === "dark" && who) kit.tell(f.id, "turned the lights off");
    if (f.k === "steal" && self && f.id === String(self.team)) {
      if (!f.n) kit.call("Thief at your car!", { color: "#ffad40", seconds: 1 });
      else kit.call("Robbed!", { small: "Catch the thief!", color: "#ff5a4f", seconds: 1 });
    }
    if (f.k === "pull" && who) { if (f.id === me) kit.call("Pulled out!", { color: "#ff5a4f", seconds: 1 }); else kit.tell(f.id, "lost a seat"); }
    if (f.k === "sit" && f.id === me && !practising()) kit.call("You're in!", { small: "For now...", color: "#7dff8f", seconds: 1 });
    if (f.k === "belt" && f.id === me) kit.call("Tight belt!", { small: "Harder to pull you out", color: "#7dff8f", seconds: 1.2 });
    if (f.k === "full" && !self?.seat) kit.call("All full!", { small: "Pull somebody out!", color: "#ffd34d", seconds: 1.6 });
    if (f.k === "prize") {
      const crew = f.a, ours = crew === self?.team, name = this.prize(state).replace(/^The /, "the "), color = TEAM_COLORS[crew] ?? "#ffd34d";
      kit.call(f.n ? `${CREWS[crew]} has it!` : ours ? "You found it!" : `${CREWS[crew]} takes it!`, { small: f.n ? `${name} is in the car` : ours ? `Drag ${name} to your car` : `Grab ${name}!`, color, seconds: 1.8 });
    }
    if (f.k === "hit" && f.n === 4 && self && (self.seat || self.bumper) === Number(f.id)) kit.call("Rammed!", { small: "Throw things at them!", color: "#ff5a4f", seconds: 1 });
    if (f.k === "fall" && who) { if (f.id === me) kit.call("You fell off!", { small: "Throw cones at them!", color: "#ff5a4f" }); else kit.tell(f.id, "fell off the car"); }
  }

  /** The name of what everybody wants in this building. */
  private prize(state: HeistState): string { const c = this.content, kind = c?.levels[state.building]?.prize ?? ""; return c?.loot[kind]?.name ?? ""; }
  private line(state: HeistState, self: Player | undefined, content: Content, ground: Ground, touch: boolean): string {
    if (!self?.inGame) return "";
    const s = state.stage, car = state.cars[self.team - 1], big = (content.loot[state.loot.get(self.hold)?.kind ?? ""]?.people ?? 1) > 1;
    if (s === "plan") return "Look around...";
    if (s === "quiet" && self.can === "steal") {
      const i = state.cars.findIndex((c, i) => i + 1 !== self.team && c.haul > 0 && ground.gap(i, self.x, self.y) < 1.3);
      if (i >= 0) {
        const time = content.world.main.stealTime;
        return `Steal ${money(state.cars[i].haul)} · ${time}s · Loud!`;
      }
    }
    if (self.can === "give") return `Give for a ${money((state.loot.get(self.hold)?.value ?? 0) * content.world.main.tip)} tip`;
    if (self.cuffs > 0) return "Tap quickly to wriggle free!";
    if (self.can === "unlock") return touch ? "Tap Unlock once" : `${hint("Space")} · Unlock with the key`;
    if (self.can === "open") return self.busy ? "Stand still to pick the lock" : "Pick it here or find the gold key";
    if (s === "quiet") {
      if (self.hold) return big ? "Drag it to the car to load" : "Walk to your car to load";
      if (state.clock < 10) return "Alarm soon · Head back!";
      if (self.can === "grab") return "Grab loot, then walk it to the car";
      if (car && car.keyX >= 0 && !car.hasKey && state.locks.some(n => n > 0)) return "Walk over the key · Opens all locks";
      return this.since < 9 ? "Grab loot and load your car!" : "";
    }
    const a = (name: string) => touch ? name : hint("Space");
    if (s === "alarm") {
      if (self.seat) { const c = state.cars[self.seat - 1]; return c?.who === this.me ? "Hold tight! Press fast!" : c?.who ? "Kick them away!" : "Somebody will pull you out..."; }
      if (self.pulls) return "Pull! Press fast!";
      if (self.hold) return "Last loot: it gives you a tight belt!";
      const free = car ? car.seats - [...state.players.values()].filter((p) => p.seat === self.team).length : 0;
      return free > 0 ? `Get in! ${free === 1 ? "1 seat" : `${free} seats`} left` : "Full! Pull somebody out!";
    }
    if (s === "chase" && state.cars[(self.seat || self.bumper) - 1]?.escaped) return "You got away!";
    if (s === "chase" && self.shortcut) return "Shortcut to the richest car!";
    if (s === "chase") return self.seat ? [...state.players.values()].some((q) => q.bumper === self.seat) ? "Kick them off the back!" : (car && (state.cars[self.seat - 1]?.gap ?? 9) < 4 ? "Throw things at the police!" : "Steer around the bins!") : self.bumper ? "Lean away from the bins!" : this.since < 9 ? (ground.inside(self.x, self.y) ? "Run outside! Stop them!" : "Throw cones at them!") : "";
    return "";
  }

  update(state: HeistState, content: Content, ground: Ground, me: string, view: View, touch: boolean, dt: number, wide: boolean, down: (k: "a" | "b" | "c") => boolean, ready: Three<number>, todo: Next | null = null): void {
    const self = state.players.get(me), live = state.phase === "playing", mode = content.modes[state.mode] ?? Object.values(content.modes)[0], late = live && (state.stage === "alarm" || state.stage === "door"), level = content.levels[state.building];
    this.content = content; this.me = me;
    if (state.phase + state.stage !== this.stage) {
      this.stage = state.phase + state.stage; this.since = 0;
      if (live && state.stage === "chase" && self?.inGame && !practising()) { if (self.seat) this.kit.call("Go go go!", { color: "#7dff8f", seconds: 1 }); else if (self.bumper) this.kit.call("Hanging on!", { small: "Lean left and right", color: "#ffd34d", seconds: 1.4 }); else this.kit.call("Left behind!", { small: "Throw cones at them!", color: "#ff5a4f", seconds: 1.6 }); }
    }
    this.since += dt; if (self?.hold !== this.held) { this.held = self?.hold ?? ""; this.heldFor = 0; } this.heldFor += dt;
    const labels = this.labels = self?.inGame ? labelsOf(self, state, content) : ["", "", ""], before = state.phase === "countdown", lesson = practising();
    // In the small window that button is in the way, and practice does not need it.
    if (touch && lesson) labels[2] = "";
    if (touch && live && !labels[0] && (state.stage === "quiet" || state.stage === "alarm")) {
      labels[0] = state.stage === "alarm" ? "Get in" : "Grab";
      ready[0] = 0;
    }
    this.card ??= { name: "Two Seats", icon: GAMES.heist.rounds?.job?.icon ?? DRAWN.car, goal: "Rob it. Then get a seat!", about: "", colors: ["#3d4fd6", "#1d2470", "#ffc02e"] };
    this.card.about = `${level?.name ?? ""}. Fill the car of your crew. When the alarm rings, get in. There is one seat too few.`;
    this.card.tip = lesson ? "Careful: one seat too few." : undefined;

    let n = 0;
    for (const [id, p] of state.players) {
      if (!p.inGame) continue;
      const s = (this.people[n++] ??= { id: "", name: "", color: "", skin: skinOf(content, p) });
      s.id = id; s.name = p.name; s.color = colorOf(p); s.skin = skinOf(content, p); s.points = Math.round(p.kos); s.text = money(p.kos); s.place = undefined;
    }
    this.people.length = n;
    // The richest thief wins, and as rich is as good.
    if (state.phase === "results") for (const p of this.people) { const a = state.players.get(p.id)!; p.place = 1; for (const b of state.players.values()) if (b.inGame && better(b, a) < 0) p.place++; }
    const how: Three<string> = ["Grab, get in", "Dash, throw", "Whistle"], keys = ["Space", "Shift", "Q"], acts = ["a", "b", "c"] as const;
    const actions: Action[] = labels.map((label, i) => ({ label, key: keys[i], how: (before || lesson) && i < (touch ? 2 : 3) ? how[i] : undefined, ready: ready[i], down: down(acts[i]), sign: "star" as Sign }));
    for (const a of actions) { const s = SIGN[before || !a.label ? (a.key === "Space" ? "Grab" : a.key === "Shift" ? "Dash" : "Whistle") : a.label] ?? "star"; a.sign = (s in DRAWN ? DRAWN[s as Drawn] : s) as Sign; }
    // Names only of those you see.
    this.heads.clear(); for (const [id, at] of view.spots) if (at.x > 8 && at.x < innerWidth - 8 && at.y > 8 && at.y < innerHeight - 4) this.heads.set(id, at);
    const escaped = live && state.stage === "chase" && !!state.cars[(self?.seat || self?.bumper || 0) - 1]?.escaped;
    this.kit.root.classList.toggle("escaped", escaped);
    this.kit.update({
      phase: state.phase, timer: state.timer, me, touch, card: this.card, people: this.people, actions, heads: this.heads,
      music: (state.stage === "alarm" || state.stage === "chase") && { theme: "chase" },
      clock: live && !escaped && (state.stage === "quiet" || state.stage === "alarm" || state.stage === "chase") ? state.clock : null, line: live && !lesson ? this.line(state, self, content, ground, touch) : "",
      badge: (id) => { const p = state.players.get(id); return p && p.cuffs > 0 ? String(Math.ceil(p.cuffs)) : ""; },
    }, dt);
    if (touch) document.querySelectorAll<HTMLElement>("#touch .act").forEach((b, i) => { if (labels[i]) this.kit.dress(b, labels[i], actions[i].sign); });

    // Three pictures say it quicker than a sentence.
    if (before) { const a = document.querySelector<HTMLElement>(".gh-card .about"); if (a && !a.querySelector(".hs-three")) a.replaceChildren(three()); }
    // How loud it is
    const loud = live && state.stage === "quiet", bars = loud ? Math.round(Math.min(1, state.heat) * 12) : 0;
    this.noise.hidden = !loud;
    if (bars !== this.bars) { if (bars > this.bars && bars > 1) { this.noise.classList.remove("ring"); void this.noise.offsetWidth; this.noise.classList.add("ring"); } this.bars = bars; this.noise.classList.toggle("hot", bars > 7); [...this.noise.lastElementChild!.children].forEach((e, i) => e.classList.toggle("on", i < bars)); }

    if (this.crews !== state.cars.length) { this.crews = state.cars.length; this.kit.root.style.setProperty("--crews", String(this.crews)); }
    this.board(state, content, self, live, late, dt);
    const visible = live && !!self?.inGame && !wide && !lesson && !!document.getElementById("menu")?.hidden && !!document.getElementById("help")?.hidden;
    this.map.update(state, ground, me, visible && !self?.seat && !self?.pulls && (state.stage === "quiet" || state.stage === "alarm"));

    this.behind(state, content, me, live);
    this.loot(state, content, me, live && state.stage === "tally", mode.heists > 1, dt);
    this.busy(state, view, live);
    if (lesson) this.lead(todo, view, touch, content.loot[state.loot.get(self?.hold || todo?.id || "")?.kind ?? ""]?.name.toLowerCase());
    this.things(state, content, ground, self, view, live, wide, touch);
    this.seats(state, content, view, late && !wide && state.stage === "alarm", self);

    this.texts = this.texts.filter((x) => {
      x.t += dt;
      if (x.t > 1.4) { x.e.remove(); return false; }
      const s = view.toScreen(x.x, x.y, 1.9 + x.t * 1.3 + x.n * 0.7);
      x.e.style.transform = `translate(${s.x.toFixed(1)}px, ${s.y.toFixed(1)}px) translate(-50%, -100%) scale(${Math.min(1, 0.5 + x.t * 5)})`; x.e.style.opacity = String(Math.min(1, (1.4 - x.t) * 3));
      return true;
    });
    for (const [id, h] of this.helps) { h.t += dt; const at = view.spots.get(id); if (h.t > 2.2 || !live) { h.e.remove(); this.helps.delete(id); } else if (at) h.e.style.transform = `translate(${at.x.toFixed(1)}px, ${(at.y - 14).toFixed(1)}px) translate(-50%, -100%) scale(${(1 + Math.sin(h.t * 16) * 0.06).toFixed(3)})`; }
  }

  /** The cars, with what is in them and who sits where. */
  private board(state: HeistState, content: Content, self: Player | undefined, live: boolean, late: boolean, dt: number): void {
    this.cars.hidden = !live || state.stage === "tally" || state.stage === "door";
    if (this.cars.hidden) return;
    while (this.rows.length > state.cars.length) this.rows.pop()!.root.remove();
    state.cars.forEach((c, i) => {
      let r = this.rows[i];
      if (!r) { const seats = el("span", { className: "seats" }), value = el("b"), root = el("div", { className: "hs-car" }, draw("car"), el("div", {}, value, seats)); root.style.setProperty("--c", TEAM_COLORS[i + 1]); this.cars.append(root); this.rows.push((r = { root, seats, value, key: "", was: -1, shown: 0 })); }
      const mine = i + 1 === self?.team; r.root.classList.toggle("me", mine); r.root.style.order = mine ? "0" : "1"; r.root.classList.toggle("late", late);
      if (c.total !== r.was) { if (c.total > r.was && r.was >= 0) { r.root.classList.remove("up"); void r.root.offsetWidth; r.root.classList.add("up"); } r.was = c.total; }
      r.shown += (c.total - r.shown) * Math.min(1, dt * 9); setText(r.value, money(Math.abs(c.total - r.shown) < 0.6 ? c.total : r.shown));
      this.chairs(r, state, content, i, c.seats);
    });
  }
  private chairs(r: { key: string; seats?: HTMLElement; root: HTMLElement }, state: HeistState, content: Content, car: number, many: number): void {
    const sit = [...state.players].filter(([, p]) => p.seat === car + 1), key = sit.map(([id]) => id).join() + many;
    if (key === r.key) return;
    r.key = key;
    (r.seats ?? r.root).replaceChildren(...Array.from({ length: many }, (_, n) => { const p = sit[n]?.[1], e = el("i", { className: p ? "taken" : "" }, p ? face(colorOf(p), skinOf(content, p)) : draw("seat")); if (p) e.style.setProperty("--p", colorOf(p)); return e; }));
  }
  /** Above every car while the alarm rings: who sits there, and how tight is the belt? */
  private seats(state: HeistState, content: Content, view: View, on: boolean, self?: Player): void {
    state.cars.forEach((c, i) => {
      let o = this.over[i];
      if (!o) { const root = el("div", { className: "hs-over" }); root.style.setProperty("--c", TEAM_COLORS[i + 1]); document.getElementById("plates")!.append(root); this.over.push((o = { root, key: "", up: 3 })); }
      const at = view.carAt(i);
      // Whoever stands behind the car stays in sight: then the seats hang higher.
      const hides = !!self && !self.seat && self.y < at.y - 0.3 && self.y > at.y - 3 && Math.abs(self.x - at.x) < 2.2; o.up += ((hides ? 4.9 : 3) - o.up) * 0.15;
      const s = on ? view.toScreen(at.x, at.y, o.up) : null, seen = !!s && s.x > -40 && s.x < innerWidth + 40 && s.y > 0 && s.y < innerHeight + 60;
      if (o.root.hidden === seen) o.root.hidden = !seen;
      if (!seen || !s) return;
      this.chairs(o, state, content, i, c.seats);
      let n = 0; for (const p of state.players.values()) if (p.seat === i + 1) { const e = o.root.children[n++] as HTMLElement | undefined; if (e) { e.style.setProperty("--b", `${Math.round(Math.min(1, 0.12 + p.belt) * 100)}%`); e.style.setProperty("--t", p.belt > 0.55 ? "#5dff8a" : p.belt > 0.2 ? "#ffd34d" : "#ff5a4f"); } }
      o.root.style.transform = `translate(${s.x.toFixed(1)}px, ${s.y.toFixed(1)}px) translate(-50%, -100%)`;
    });
    for (let i = state.cars.length; i < this.over.length; i++) this.over[i].root.hidden = true;
  }

  /** The doors are shut, and somebody is still outside. */
  private behind(state: HeistState, content: Content, me: string, live: boolean): void {
    const on = live && state.stage === "door";
    if (this.left.hidden === on) this.left.hidden = !on;
    if (!on) { this.leftKey = ""; return; }
    const self = state.players.get(me), car = self?.seat || self?.team || 1, out = [...state.players].filter(([, p]) => p.inGame && !p.seat && p.team === car).sort((a, b) => Number(b[0] === me) - Number(a[0] === me)), key = `${String(out.map(([id]) => id))}.`;
    if (key === this.leftKey) return;
    this.leftKey = key; const mine = out[0]?.[0] === me, spare = [...state.players.values()].filter((p) => p.inGame && p.seat === car).length < (state.cars[car - 1]?.seats ?? 0);
    this.left.classList.toggle("mine", mine); this.left.style.setProperty("--n", String(Math.min(5, out.length)));
    this.left.replaceChildren(el("div", { className: "bar top" }), el("div", { className: "bar low" }),
      el("h2", {}, el("span", {}, !out.length ? "All in!" : spare ? "Too late" : "No seat"), " ", el("span", { className: "to" }, out.length ? `for ${mine ? "you" : out.map(([, p]) => p.name).slice(0, 2).join(" and ")}!` : "")));
  }

  /** Who got what: a card for each car. */
  private loot(state: HeistState, content: Content, me: string, on: boolean, sum: boolean, dt: number): void {
    if (this.tally.hidden === on) this.tally.hidden = !on;
    if (!on) { this.tallyKey = ""; return; }
    for (const c of this.counts) { const now = Number(c.e.dataset.n), k = now + (c.to - now) * Math.min(1, dt * 5); c.e.dataset.n = String(k); setText(c.e, money(Math.abs(c.to - k) < 0.6 ? c.to : k)); }
    const key = [...state.players].map(([id, p]) => id + p.take + p.end).join() + state.heist;
    if (key === this.tallyKey) return;
    this.tallyKey = key; this.counts = [];
    const count = (n: number) => { const e = el("b", {}, "$0k"); e.dataset.n = "0"; this.counts.push({ e, to: n }); return e; };
    this.tally.replaceChildren(...[...state.cars].map((c, i) => {
      const crew = [...state.players].filter(([, p]) => p.inGame && p.team === i + 1).sort((a, b) => b[1].take - a[1].take), e = el("div", { className: `hs-crew${c.gone ? "" : " stayed"}` }, el("div", { className: "head" }, draw("car"), el("span", {}, "Loot"), c.gone ? count(c.total) : el("b", {}, "Left here")),
        ...crew.map(([id, p]) => { const r = el("div", { className: `hs-one${id === me ? " me" : ""}${p.end === "left" ? " out" : ""}` }, el("i", { className: "pic" }, face(colorOf(p), skinOf(content, p))), el("span", {}, id === me ? "You" : p.name, el("small", {}, p.end === "seat" ? "had a seat" : p.end === "bumper" ? "on the back" : "left behind")), el("div", {}, count(p.take), ...(sum ? [el("small", {}, `${money(p.kos)} now`)] : []))); r.style.setProperty("--p", colorOf(p)); return r; }));
      e.style.setProperty("--c", TEAM_COLORS[i + 1]); e.style.setProperty("--i", String(i)); return e;
    }));
    this.tally.style.setProperty("--n", String(state.cars.length));
  }

  private rings = new Map<string, HTMLElement>();
  /** A ring above somebody who is busy with a lock, a phone or a seat. */
  private busy(state: HeistState, view: View, live: boolean): void {
    for (const [id, p] of state.players) {
      const on = live && p.busy > 0 && view.spots.has(id); let e = this.rings.get(id);
      if (!on) { if (e && !e.hidden) e.hidden = true; continue; }
      if (!e) { this.rings.set(id, (e = el("div", { className: "hs-ring" }))); document.getElementById("plates")!.append(e); }
      const at = view.spots.get(id)!; e.hidden = false; e.classList.toggle("fight", p.can === "pull"); e.style.setProperty("--k", `${Math.round(p.busy * 100)}%`); e.style.transform = `translate(${at.x.toFixed(1)}px, ${(at.y - 20).toFixed(1)}px) translate(-50%, -100%)`;
    }
    for (const [id, e] of this.rings) if (!state.players.has(id)) { e.remove(); this.rings.delete(id); }
  }

  /** What the first button is about, what that is worth, and where your car is. */
  private things(state: HeistState, content: Content, ground: Ground, self: Player | undefined, view: View, live: boolean, wide: boolean, touch: boolean): void {
    let n = 0;
    const tag = (x: number, y: number, up: number, how: Way, mark: Drawn | "", text: string, need = 0, have = 0, color = "", dx = 0, dy = -100) => {
      let e = this.tags[n++];
      if (!e) { const m = el("i"), t = el("b"), more = el("span"), root = el("div", { className: "hs-tag" }, m, t, more); this.tags.push((e = { root, mark: m, text: t, more, key: "" })); document.getElementById("plates")!.append(root); }
      const s = view.toScreen(x, y, up), key = [how, mark, need, have, color].join();
      e.root.hidden = false; setText(e.text, text);
      if (key !== e.key) { e.key = key; e.root.className = `hs-tag ${how}`; e.mark.replaceChildren(...(mark ? [draw(mark)] : [])); e.more.replaceChildren(...Array.from({ length: need > 1 ? need : 0 }, (_, i) => draw("man", i < have ? "here" : ""))); e.root.style.setProperty("--c", color || "#ffd34d"); }
      // Never below the clock and what you have to do.
      const under = touch ? (innerWidth < innerHeight ? 230 : 150) : 205, y_ = live && !wide && Math.abs(s.x + dx - innerWidth / 2) < 210 && s.y > 0 && s.y < under ? under : s.y;
      e.root.style.transform = `translate(${(s.x + dx).toFixed(1)}px, ${y_.toFixed(1)}px) translate(${dx ? 0 : -50}%, ${dy}%)`;
    };
    /** An arrow at the edge of the screen, for what you do not see. */
    const edge = (e: HTMLElement, at: { x: number; y: number }, color: string, hurry: boolean): boolean => {
      const s = view.toScreen(at.x, at.y, 0.5), W = innerWidth, H = innerHeight, side = touch ? 34 : 52, top = H * (W < H ? 0.36 : 0.29), low = touch ? 40 : 60;
      if (s.x >= 10 && s.x <= W - 10 && s.y >= 50 && s.y <= H - 10) return false;
      let x = Math.max(side, Math.min(W - side, s.x)); const y = Math.max(top, Math.min(H - low, s.y));
      // Not below your own thumbs.
      if (y > H - 250 && x > W - 230) x = W - 250;
      if (touch && y > H - 190 && x > W - 210) x = W - 230;
      e.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -50%)`; e.style.setProperty("--c", color); e.classList.toggle("hurry", hurry);
      (e.firstElementChild as HTMLElement).style.rotate = `${Math.atan2(s.y - y, s.x - x)}rad`; return true;
    };
    const place = ground.place, arrow = this.arrow;
    // In practice the balloon says it.
    if (practising()) live = false;
    let point: { x: number; y: number; r: number; up?: number } | null = null, away = false, there = false;
    // What everybody wants, for everybody to see.
    let best_ = ""; for (const [id, l] of state.loot) if (l.prize) best_ = id;
    const star = state.loot.get(best_), worth = star && content.loot[star.kind];
    if (star && worth && live && (state.stage === "plan" || state.stage === "quiet" || state.stage === "alarm") && self?.inGame) {
      const by = [...state.players.values()].find((p) => p.hold === best_), color = by ? TEAM_COLORS[by.team] : "#ffd34d", at = view.lootAt(best_) ?? star;
      if (wide) tag(at.x, at.y, 1.8, "prize", "star", `${worth.name} ${money(star.value)}`);
      else if (self.hold !== best_ && !self.seat) { if (Math.hypot(at.x - self.x, at.y - self.y) > 3.2) tag(at.x, at.y, 2.1, "prize", "star", by ? `${CREWS[by.team]} has it!` : money(star.value), 0, 0, color); there = state.stage === "quiet" && edge(this.way, at, color, !!by); }
    }
    const teamCar = state.cars[(self?.team ?? 0) - 1];
    if (live && self?.inGame && teamCar && teamCar.keyX >= 0 && !teamCar.hasKey && !self.seat && !self.hold && state.locks.some(n => n > 0)
      && (state.stage === "plan" || (state.stage === "quiet" && Math.hypot(teamCar.keyX - self.x, teamCar.keyY - self.y) < 6)))
      tag(teamCar.keyX, teamCar.keyY, 1.85, "pin", "key", "Master key");
    if (wide && live && state.stage === "plan") {
      const v = place.rooms.find((r) => r.vault);
      if (self?.inGame && place.cars[self.team - 1]) tag(place.cars[self.team - 1].x, place.cars[self.team - 1].y, 1.4, "pin", "car", "Your car", 0, 0, TEAM_COLORS[self.team]);
      if (v && !(star && star.x > v.x && star.x < v.x + v.w && star.y > v.y && star.y < v.y + v.h)) tag(v.x + v.w / 2, v.y + v.h / 2 + 0.6, 0.6, "pin", "vault", "Vault");
      tag(place.phone.x, place.phone.y, 1.1, "pin", "phone", "", 0, 0, "#ff6a5a"); tag(place.fuse.x, place.fuse.y, 1.1, "pin", "fuse", "", 0, 0, "#54d6ff");
    } else if (live && self?.inGame && !wide && !self.seat && !self.bumper && self.cuffs <= 0 && state.stage !== "tally" && state.stage !== "door") {
      const held = self.hold ? state.loot.get(self.hold) : undefined, dist = (x: number, y: number) => Math.hypot(x - self.x, y - self.y);
      if (held) {
        const d = content.loot[held.kind], at = view.lootAt(self.hold), hands = [...state.players.values()].filter((p) => p.hold === self.hold).length;
        // Never in front of your own face: next to you, or on the other side of what you drag.
        if (d && at && d.people > 1) { const low = self.y < at.y - 0.4; tag(at.x, at.y, low ? 0 : 1.9, this.heldFor < 1 || hands < d.people ? "price" : "coin", "", money(held.value), hands < d.people ? d.people : 0, hands, "", 0, low ? 20 : -100); }
        else if (d) tag(self.x, self.y, 0.7, this.heldFor < 1 ? "price" : "coin", "", money(held.value), 0, 0, "", Math.max(26, innerHeight / view.shot.zoom * 0.62), -50);
      } else if (self.can === "grab") {
        let best = "", near = 9;
        for (const [id, l] of state.loot) { const d = content.loot[l.kind]; if (!d || l.state === FLY) continue; const c = Math.cos(l.a), s = Math.sin(l.a), dx = self.x - l.x, dy = self.y - l.y, r = Math.hypot(Math.max(0, Math.abs(dx * c + dy * s) - d.long / 2), Math.max(0, Math.abs(dy * c - dx * s) - d.wide / 2)); if (r < near) { near = r; best = id; } }
        const l = state.loot.get(best), d = l && content.loot[l.kind];
        if (l && d) { const up = d.people > 1 ? 1.7 : 1.1; tag(l.x, l.y, up + 0.4, "price", "", money(l.value), d.people, [...state.players.values()].filter((p) => p.hold === best).length); point = { x: l.x, y: l.y, r: Math.max(d.long, d.wide) / 2 + 0.25, up }; }
      } else if (self.can === "open" || self.can === "unlock") {
        const i = place.doors.map((d, n) => ({ n, r: state.locks[n] > 0 ? dist(doorAt(d).x, doorAt(d).y) : 99 })).sort((a, b) => a.r - b.r)[0], d = place.doors[i?.n];
        if (d) { tag(doorAt(d).x, doorAt(d).y, 2.4, "pin", d.kind === DOOR.VAULT ? "vault" : "lock", d.kind === DOOR.VAULT ? "Vault" : ""); point = { ...doorAt(d), r: 1.15, up: 2 }; }
      } else if (self.can === "phone") { tag(place.phone.x, place.phone.y, 1.9, "word", "phone", "Send guards to them", 0, 0, "#ff6a5a"); point = { x: place.phone.x, y: place.phone.y, r: 0.6 }; }
      else if (self.can === "fuse") { tag(place.fuse.x, place.fuse.y, 2.2, "word", "fuse", "No cameras, no lasers", 0, 0, "#54d6ff"); point = { x: place.fuse.x, y: place.fuse.y, r: 0.6 }; }
      // Which way the car is, when it is off the screen
      if ((state.stage === "quiet" || state.stage === "alarm") && place.cars[self.team - 1]) {
        away = edge(arrow, view.carAt(self.team - 1), TEAM_COLORS[self.team], !!held || state.stage === "alarm");
      }
    }
    if (arrow.hidden === away) arrow.hidden = !away;
    if (this.way.hidden === there) this.way.hidden = !there;
    view.point(point);
    for (let i = n; i < this.tags.length; i++) if (!this.tags[i].root.hidden) this.tags[i].root.hidden = true;
  }
}

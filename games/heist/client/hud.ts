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
import { Guide } from "./guide.ts";
import { lookout } from "../seats.ts";
import { amount, CREWS, RideHelp, Trunk } from "./ride.ts";
import { RouteMap } from "./route.ts";
import { three } from "./pictures.ts";
import type { Three } from "./controls.ts";
import type { View } from "./view.ts";

export const money = (n: number) => `$${Math.round(n)}k`;
const DOES: Record<string, string> = { grab: "Grab", drop: "Let go", give: "Give", free: "Free", sit: "Get in", zip: "Zip in", pull: "Pull", steal: "Steal", open: "Pick lock", unlock: "Unlock", phone: "Call", fuse: "Lights out", wriggle: "Wriggle", cling: "Hold on", climb: "Climb in", cone: "Cone" };
/** Symbols of this game, in the style of core/client/game-signs.ts. */
const DRAWN = {
  key: '<path fill-rule="evenodd" d="M16 1a7 7 0 0 0-6.7 9L1 18.3V23h5v-3h3v-3h3l2.4-2.2A7 7 0 1 0 16 1zm1 3a2.6 2.6 0 1 1 0 5.2A2.6 2.6 0 1 1 17 4z"/>',
  shield: '<path d="M12 1 22 5v6c0 5-4 9-10 12C6 20 2 16 2 11V5zM5 7v4c0 3 2 6 7 9V4z" fill-rule="evenodd"/>',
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
const SIGN: Record<string, Sign | Drawn> = { Switch: "dash", Open: "key", Cover: "shield", Pull: "pull", Brace: "shield", Guard: "shield", Unlock: "key", Kick: "kick", Dash: "dash", Cone: "toss", Throw: "toss", Heave: "toss", "Get in": "seat", "Zip in": "seat", "Get out": "pull", "Pick lock": "lock", Call: "phone", "Lights out": "fuse", Grab: "hand", "Let go": "hand", Steal: "hand", Give: "hand", Shortcut: "dash", Whistle: "whistle", "Hold on": "hand", "Climb in": "seat" };

/** What the buttons do for this person right now. An empty text hides the button. */
export function labelsOf(p: Player, state: HeistState, content: Content, me: string): Three<string> {
  if (state.phase !== "playing" || state.stage === "tally" || state.stage === "plan" || state.stage === "door") return ["", "", ""];
  if (p.cuffs > 0) return ["Wriggle", "", ""];
  const car = state.cars[(p.seat || p.bumper) - 1];
  if (car?.gone || state.stage === "chase") {
    if (car?.escaped) return ["", "", ""];
    if (p.bumper) return ["Brace", "", ""];
    if (p.left) return [DOES[p.can] ?? "", "Dash", p.shortcut ? "Shortcut" : ""];
    if (p.seat && car) {
      const kick = [...state.players.values()].some(q => q.bumper === p.seat);
      const driver = car.duo && car.driver === me && [...state.players.values()].some(q => q !== p && q.seat === p.seat);
      return [driver ? "Switch" : "Throw", lookout(car, me) ? "Guard" : kick ? "Kick" : "", driver ? "" : "Open"];
    }
  }
  if (p.seat) return car?.duo ? ["Cover", "", "Get out"] : ["Brace", "Kick", "Get out"];
  const big = (content.loot[state.loot.get(p.hold)?.kind ?? ""]?.people ?? 1) > 1;
  return [DOES[p.can] ?? "", p.hold ? (big ? "Heave" : "Throw") : "Dash", "Whistle"];
}
type Way = "price" | "coin" | "pin" | "word" | "prize";
interface Row { root: HTMLElement; seats: HTMLElement; value: HTMLElement; hint: HTMLElement; key: string; was: number; shown: number }
interface Tag { root: HTMLElement; mark: HTMLElement; text: HTMLElement; more: HTMLElement; key: string }

/** What the screen says on top of the kit in core/client/game-hud.ts: the cars with their seats, how loud it is, prices, and who was left behind. */
export class Hud {
  readonly kit: GameHud;
  readonly map = new RouteMap();
  private trunk = new Trunk();
  private ride = new RideHelp();
  private mine = 0; private loaded = 0;
  toggleCargo(): void { this.trunk.toggle(this.mine); }
  labels: Three<string> = ["", "", ""];
  private cars = el("div", { className: "hs-cars" });
  private noise = el("div", { className: "hs-noise" }, draw("bell"), el("div", {}, ...Array.from({ length: 12 }, () => el("i"))));
  private left = el("div", { className: "hs-left", hidden: true });
  private tally = el("div", { className: "hs-tally", hidden: true });
  private arrow = el("div", { className: "hs-arrow", hidden: true }, el("i"), draw("car"));
  private way = el("div", { className: "hs-arrow star", hidden: true }, el("i"), draw("star"));
  private keyArrow = el("div", { className: "hs-arrow key", hidden: true }, el("i"), draw("key"));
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
    document.getElementById("hud")!.prepend(this.cars, this.noise, this.arrow, this.way, this.keyArrow, this.tally, this.left);
  }

  /** Another game starts on this screen: practice, or the match after it. */
  reset(): void { for (const x of this.texts) x.e.remove(); this.texts = []; for (const h of this.helps.values()) h.e.remove(); this.helps.clear(); this.stage = this.held = ""; this.loaded = 0; this.rows.forEach((r) => { r.was = -1; r.shown = 0; }); this.lead(null, null, false); }
  /** In practice: a balloon at the next thing to do, and what to do it with lights up. */
  private lead(todo: Next | null, view: View | null, touch: boolean, what = ""): void {
    const now = !todo ? "" : todo.what === "carry" || !todo.near ? "walk" : "act";
    if (document.body.dataset.step !== now) document.body.dataset.step = now;
    if (!todo || !view) { this.guide.show(null, 0, "", "", "", ""); return; }
    const walk = touch ? "Left stick" : walkHint(), a = hint("Space"), b = hint("Shift");
    const [icon, word, how, color] = ({
      grab: ["hand", what ? `Grab the ${what}` : "Grab it", !todo.near ? `${walk} to move` : touch ? "Tap Grab" : `Press ${a}`, "#ffd34d"],
      carry: ["car", "Load the car", `${walk} · Walk up to it`, "#7dff8f"],
      seat: ["seat", todo.duo ? "Two seats. Get in!" : "Alarm! Get in!", todo.near ? (touch ? "Tap Get in" : `Press ${a}`) : todo.duo ? "Your partner can come too" : `${todo.seats + 1} people, ${todo.seats} seats`, "#ff7a6a"],
      pull: ["hand", "Take a seat!", todo.near ? (touch ? "Hold Pull" : `Hold ${a} to pull`) : "Run to the car", "#ff6a5a"],
      defend: ["shield", "Keep your seat", touch ? "Hold Brace · Tap Kick" : `Hold ${a} · ${b} to kick`, "#ffd34d"],
      drive: ["car", "Driver", todo.duo ? (touch ? "Switch to gold" : `${a} to switch lanes`) : `${walk} · Steer to gold`, "#7dff8f"],
      lookout: ["shield", "Lookout", touch ? "Open when lined up" : `${hint("Q")} to open the gate`, "#7dff8f"],
    } as const)[todo.what];
    this.guide.show(view.toScreen(todo.x, todo.y, 1.6), todo.what === "grab" ? 10 : 24, DRAWN[icon], word, how, color, view.spots.get(this.me), touch);
  }

  /** Somebody ran through the big thing in the middle of a room. */
  shout(name: string): void { this.kit.call(name, { small: "Everybody heard that", color: "#ffd34d", seconds: 1.5 }); }
  event(f: Fx, state: HeistState, me: string): void {
    const self = state.players.get(me), who = state.players.get(f.id), kit = this.kit;
    if (f.k === "cover" && f.id === me) kit.call("You're covered!", { small: "Run to the car", color: "#7dff8f", seconds: 1.2 });
    if ((f.k === "clear" || f.k === "crash" || f.k === "closed") && self?.seat === Number(f.id)) this.ride.result(f.k, f.n);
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
    if (f.k === "whistle" && f.n === 1 && who?.team === self?.team && f.id !== me && self && !self.seat && state.stage === "alarm")
      kit.tell(f.id, "is waiting at the car");
    if (f.k === "load" && f.id === String(self?.team)) this.loaded = 2.4;
    if (f.k === "master" && self?.team === f.n && !practising()) kit.call("Master key!", { small: "Your crew can unlock every door", color: "#ffd34d", seconds: 1.4 });
    if (f.k === "saved" && (self?.seat === f.n || (f.id === me && self?.bumper))) this.ride.saved();
    if (f.k === "alarm" && !practising()) kit.call("Alarm!", { small: state.cars[(self?.team ?? 0) - 1]?.duo ? "Two seats. Get back together!" : "Get to a car!", color: "#ff5a4f", seconds: 1.5 });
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
    if (f.k === "belt" && f.id === me && !state.cars[(self?.team ?? 0) - 1]?.duo) kit.call("Tight belt!", { small: "Harder to pull you out", color: "#7dff8f", seconds: 1.2 });
    if (f.k === "prize") {
      const crew = f.a, ours = crew === self?.team, name = this.prize(state).replace(/^The /, "the "), color = TEAM_COLORS[crew] ?? "#ffd34d";
      kit.call(f.n ? `${CREWS[crew]} has it!` : ours ? "You found it!" : `${CREWS[crew]} takes it!`, { small: f.n ? `${name} is in the car` : ours ? `Drag ${name} to your car` : `Grab ${name}!`, color, seconds: 1.8 });
    }

    if (f.k === "fall" && who) { if (f.id === me) kit.call("You fell off!", { small: "Catch the car from behind", color: "#ff5a4f" }); else kit.tell(f.id, "fell off the car"); }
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
      if (this.loaded > 0) return touch ? "Loaded! Tap the car total" : `Loaded! ${hint("I")} to check cargo`;
      if (self.can === "grab") return "Grab loot, then walk it to the car";
      if (car && car.keyX >= 0 && !car.hasKey && state.locks.some(n => n > 0)) return "Walk over the key · Opens all locks";
      return this.since < 9 ? "Grab loot and load your car!" : "";
    }
    const a = (name: string) => touch ? name : hint("Space");
    if (s === "alarm") {
      if (self.seat || self.pulls) return "";
      if (car?.gone && car.duo) {
        if (self.can === "zip") return `${a("Zip in")} · Join your driver!`;
        return self.hold ? "Load at the pickup bay, then zip in" : "Zip in at your parking spot";
      }
      if (self.hold) return car?.duo ? "Load it, then get in" : "Load it for a tighter belt";
      if (self.can === "pull") return `Hold ${a("Pull")} to take a seat`;
      if (car?.duo) return self.can === "sit" ? `${a("Get in")} · Your seat is safe` : "Back to your car · Two seats";
      if (self.can === "sit") return `${a("Get in")} · Take the seat!`;
      const free = car ? car.seats - [...state.players.values()].filter(p => p.seat === self.team).length : 0;
      return free > 0 ? `Get in! ${free === 1 ? "1 seat" : `${free} seats`} left` : `Hold ${a("Pull")} at the car door`;
    }
    if (s === "chase" && state.cars[(self.seat || self.bumper) - 1]?.escaped) return "You got away!";
    if (s === "chase" && self.left) {
      if (self.can === "climb") {
        const reach = self.shortcut ? (touch ? "Tap Shortcut" : `${hint("Q")} to cut ahead`) : "At the back";
        return `${reach} · Hold ${a("Climb in")} to board`;
      }
      if (self.can === "cling") return `${a("Hold on")} · Grab the bumper`;
      if (self.shortcut) return `${touch ? "Shortcut" : hint("Q")} · Cut ahead, then grab the back`;
      return car?.duo ? "Catch your car from behind" : "Throw cones or grab a bumper";
    }
    return "";
  }

  update(state: HeistState, content: Content, ground: Ground, me: string, view: View, touch: boolean, dt: number, wide: boolean, down: (k: "a" | "b" | "c") => boolean, ready: Three<number>, todo: Next | null = null): void {
    const self = state.players.get(me), live = state.phase === "playing", mode = content.modes[state.mode] ?? Object.values(content.modes)[0], late = live && (state.stage === "alarm" || state.stage === "door"), level = content.levels[state.building];
    const moving = !!state.cars[(self?.seat || self?.bumper || 0) - 1]?.gone;
    this.content = content; this.me = me;
    if (state.phase + state.stage !== this.stage) {
      this.stage = state.phase + state.stage; this.since = 0;
      if (live && state.stage === "chase" && self?.inGame && !practising() && !self.seat) { if (self.bumper) this.kit.call("Hanging on!", { small: "Lean left and right", color: "#ffd34d", seconds: 1.4 }); else this.kit.call("Left behind!", { small: "Catch the car from behind", color: "#ff5a4f", seconds: 1.6 }); }
    }
    this.loaded = Math.max(0, this.loaded - dt);
    this.since += dt; if (self?.hold !== this.held) { this.held = self?.hold ?? ""; this.heldFor = 0; } this.heldFor += dt;
    const labels = this.labels = self?.inGame ? labelsOf(self, state, content, me) : ["", "", ""], before = state.phase === "countdown", lesson = practising();
    // In the small window that button is in the way, and practice does not need it.
    if (touch && lesson && !moving) labels[2] = "";
    if (self?.inGame && live && !labels[0] && (state.stage === "quiet" || state.stage === "alarm")) {
      const car = state.cars[self.team - 1];
      const full = state.stage === "alarm" && car && !car.duo && [...state.players.values()].filter(p => p.seat === self.team).length >= car.seats;
      labels[0] = state.stage === "alarm" ? (full ? "Pull" : car?.gone && car.duo ? "Zip in" : "Get in") : "Grab";
      ready[0] = 0;
    }
    const duo = !!state.cars[(self?.team ?? 1) - 1]?.duo;
    this.card ??= { name: "Two Seats", icon: GAMES.heist.rounds?.job?.icon ?? DRAWN.car, goal: "", about: "", colors: ["#3d4fd6", "#1d2470", "#ffc02e"] };
    this.card.goal = duo ? "Load up. Escape together!" : "Load up. Fight for a seat!";
    this.card.about = `${level?.name ?? ""}. Bring loot to your car. ${duo ? "First in drives. Second opens gates." : "One seat short. Hold Pull or Brace when the alarm rings."}`;
    const watching = moving && labels[1] === "Guard";
    this.card.still = watching;
    this.card.tip = lesson ? (duo ? "First in drives. Second opens gates." : "One seat short. Defend yours!") : undefined;
    if (lesson && moving) {
      this.card.goal = watching ? "Open the gate!" : "Follow the gold arrows!";
      this.card.tip = watching ? "Wait for the driver to line up." : labels[0] === "Switch" ? "Stay in lane while your partner opens." : "Open the gate when lined up.";
    }

    let n = 0;
    for (const [id, p] of state.players) {
      if (!p.inGame) continue;
      const s = (this.people[n++] ??= { id: "", name: "", color: "", skin: skinOf(content, p) });
      s.id = id; s.name = p.name; s.color = colorOf(p); s.skin = skinOf(content, p); s.points = Math.round(p.kos); s.text = money(p.kos); s.place = undefined;
    }
    this.people.length = n;
    // The richest thief wins, and as rich is as good.
    if (state.phase === "results") for (const p of this.people) { const a = state.players.get(p.id)!; p.place = 1; for (const b of state.players.values()) if (b.inGame && better(b, a) < 0) p.place++; }
    const how: Three<string> = ["Grab, get in", "Dash, throw", "Call, get out"], keys = ["Space", "Shift", "Q"], acts = ["a", "b", "c"] as const;
    const actions: Action[] = labels.map((label, i) => ({ label, key: keys[i], how: (before || (lesson && !moving)) && i < (touch ? 2 : 3) ? how[i] : undefined, ready: ready[i], down: down(acts[i]), sign: "star" as Sign }));
    for (const a of actions) { const s = SIGN[before || !a.label ? (a.key === "Space" ? "Grab" : a.key === "Shift" ? "Dash" : "Whistle") : a.label] ?? "star"; a.sign = (s in DRAWN ? DRAWN[s as Drawn] : s) as Sign; }
    // Names only of those you see.
    this.heads.clear(); for (const [id, at] of view.spots) if (at.x > 8 && at.x < innerWidth - 8 && at.y > 8 && at.y < innerHeight - 4) this.heads.set(id, at);
    const escaped = live && state.stage === "chase" && !!state.cars[(self?.seat || self?.bumper || 0) - 1]?.escaped;
    this.kit.root.classList.toggle("escaped", escaped);
    this.kit.update({
      phase: state.phase, timer: state.timer, me, touch, card: this.card, people: this.people, actions, heads: this.heads,
      music: (state.stage === "alarm" || state.stage === "chase") && { theme: "chase" },
      clock: live && !escaped && moving && state.stage === "alarm" ? state.clock + mode.chase : live && !escaped && (state.stage === "quiet" || state.stage === "alarm" || state.stage === "chase") ? state.clock : null, line: live && !lesson ? this.line(state, self, content, ground, touch) : "",
      badge: (id) => { const p = state.players.get(id); return p && p.cuffs > 0 ? String(Math.ceil(p.cuffs)) : ""; },
    }, dt);
    if (touch) document.querySelectorAll<HTMLElement>("#touch .act").forEach((b, i) => { if (labels[i]) this.kit.dress(b, labels[i], actions[i].sign); });

    // Three pictures say it quicker than a sentence.
    if (before) { const a = document.querySelector<HTMLElement>(".gh-card .about"); if (a && !a.querySelector(".hs-three")) a.replaceChildren(three(duo)); }
    // How loud it is
    const loud = live && state.stage === "quiet", bars = loud ? Math.round(Math.min(1, state.heat) * 12) : 0;
    this.noise.hidden = !loud;
    if (bars !== this.bars) { if (bars > this.bars && bars > 1) { this.noise.classList.remove("ring"); void this.noise.offsetWidth; this.noise.classList.add("ring"); } this.bars = bars; this.noise.classList.toggle("hot", bars > 7); [...this.noise.lastElementChild!.children].forEach((e, i) => e.classList.toggle("on", i < bars)); }

    if (this.crews !== state.cars.length) { this.crews = state.cars.length; this.kit.root.style.setProperty("--crews", String(this.crews)); }
    const visible = live && !!self?.inGame && !wide && !lesson && !!document.getElementById("menu")?.hidden && !!document.getElementById("help")?.hidden;
    this.mine = self?.seat || self?.bumper || self?.team || 0;
    this.board(state, content, live, late, touch, dt);
    this.trunk.update(state, content, visible && !this.cars.hidden);
    this.map.update(state, ground, me, visible && !this.trunk.car && !self?.seat && !self?.pulls && (state.stage === "quiet" || state.stage === "alarm"));
    this.ride.update(state, ground, content, me, visible || (lesson && moving), touch, down("a"));
    this.behind(state, content, me, live);
    this.loot(state, content, me, live && state.stage === "tally", mode.heists > 1, dt);
    this.busy(state, view, live);
    if (lesson) this.lead(moving ? null : todo, view, touch, content.loot[state.loot.get(self?.hold || todo?.id || "")?.kind ?? ""]?.name.toLowerCase());
    this.things(state, content, ground, self, view, live, wide, touch);
    this.seats(state, content, view, late && !wide && !moving && state.stage === "alarm", self);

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
  private board(state: HeistState, content: Content, live: boolean, late: boolean, touch: boolean, dt: number): void {
    this.cars.hidden = !live || state.stage === "tally" || state.stage === "door";
    if (this.cars.hidden) return;
    while (this.rows.length > state.cars.length) this.rows.pop()!.root.remove();
    state.cars.forEach((c, i) => {
      let r = this.rows[i];
      if (!r) {
        const seats = el("span", { className: "seats" }), value = el("b"), key = el("kbd");
        const root = el("button", { className: "hs-car", type: "button", ariaLabel: `Inspect ${CREWS[i + 1]} car` }, draw("car"), el("div", {}, value, seats), key);
        root.onpointerdown = e => e.stopPropagation();
        root.onkeydown = e => { if (e.code === "Space") e.stopPropagation(); };
        root.onclick = e => { e.stopPropagation(); this.trunk.toggle(i + 1); if (e.detail) root.blur(); };
        root.style.setProperty("--c", TEAM_COLORS[i + 1]);
        this.cars.append(root);
        this.rows.push((r = { root, seats, value, hint: key, key: "", was: -1, shown: 0 }));
      }
      const mine = i + 1 === this.mine;
      r.root.classList.toggle("me", mine); r.root.style.order = mine ? "0" : "1"; r.root.classList.toggle("late", late);
      const expanded = String(this.trunk.car === i + 1);
      if (r.root.ariaExpanded !== expanded) r.root.ariaExpanded = expanded;
      setText(r.hint, mine && !touch ? hint("I") : "›");
      if (c.total !== r.was) { if (c.total > r.was && r.was >= 0) { r.root.classList.remove("up"); void r.root.offsetWidth; r.root.classList.add("up"); } r.was = c.total; }
      r.shown += (c.total - r.shown) * Math.min(1, dt * 9);
      setText(r.value, Math.abs(c.total - r.shown) < 0.6 ? amount(c.total) : money(r.shown));
      this.chairs(r, state, content, i, c.seats);
    });
  }
  private chairs(r: { key: string; seats?: HTMLElement; root: HTMLElement }, state: HeistState, content: Content, car: number, many: number): void {
    const driver = state.cars[car].driver;
    const sit = [...state.players].filter(([, p]) => p.seat === car + 1);
    if (driver) sit.sort(([a], [b]) => Number(b === driver) - Number(a === driver));
    const key = sit.map(([id]) => id).join() + many;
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
      const s = on && !c.gone ? view.toScreen(at.x, at.y, o.up) : null, seen = !!s && s.x > -40 && s.x < innerWidth + 40 && s.y > 0 && s.y < innerHeight + 60;
      if (o.root.hidden === seen) o.root.hidden = !seen;
      if (!seen || !s) return;
      this.chairs(o, state, content, i, c.seats);
      o.root.classList.toggle("duo", c.duo);
      let n = 0; for (const p of state.players.values()) if (!c.duo && p.seat === i + 1) { const e = o.root.children[n++] as HTMLElement | undefined; if (e) { e.style.setProperty("--b", `${Math.round(Math.min(1, 0.12 + p.belt) * 100)}%`); e.style.setProperty("--t", p.belt > 0.55 ? "#5dff8a" : p.belt > 0.2 ? "#ffd34d" : "#ff5a4f"); } }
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
    const ride = state.cars[car - 1];
    this.left.classList.toggle("duo", !!ride?.duo);
    if (ride?.duo && self?.inGame) {
      const stranded = !self.seat && out.length >= ride.seats;
      const job = stranded ? "No driver" : !self.seat ? "Catch up!" : lookout(ride, me) ? "Lookout" : "Driver";
      const tip = stranded ? "Empty cars stay behind" : !self.seat ? "Hold on as your car passes" : lookout(ride, me) ? "Throw at police · Guard loot" : "Steer around bins";
      this.left.replaceChildren(el("div", { className: "bar top" }), el("div", { className: "bar low" }),
        el("h2", {}, el("span", {}, job), el("span", { className: "to" }, tip)));
      return;
    }
    this.left.replaceChildren(el("div", { className: "bar top" }), el("div", { className: "bar low" }),
      el("h2", {}, el("span", {}, !out.length ? "All in!" : spare ? "Too late" : "No seat"), " ", el("span", { className: "to" }, out.length ? `for ${mine ? "you" : out.map(([, p]) => p.name).slice(0, 2).join(" and ")}!` : "")));
  }

  /** Who got what: a card for each car. */
  private loot(state: HeistState, content: Content, me: string, on: boolean, sum: boolean, dt: number): void {
    if (this.tally.hidden === on) this.tally.hidden = !on;
    if (!on) { this.tallyKey = ""; return; }
    for (const c of this.counts) { const now = Number(c.e.dataset.n), k = now + (c.to - now) * Math.min(1, dt * 5); c.e.dataset.n = String(k); setText(c.e, Math.abs(c.to - k) < 0.6 ? amount(c.to) : money(k)); }
    const key = [...state.players].map(([id, p]) => id + p.take + p.end).join() + state.heist;
    if (key === this.tallyKey) return;
    this.tallyKey = key; this.counts = [];
    const count = (n: number) => { const e = el("b", {}, "$0k"); e.dataset.n = "0"; this.counts.push({ e, to: n }); return e; };
    this.tally.replaceChildren(...[...state.cars].map((c, i) => {
      const crew = [...state.players].filter(([, p]) => p.inGame && (p.seat || p.bumper || p.team) === i + 1).sort((a, b) => b[1].take - a[1].take);
      const together = c.duo && crew.filter(([, p]) => p.seat === i + 1).length === 2;
      const e = el("div", { className: `hs-crew${c.gone ? "" : " stayed"}` },
        el("div", { className: "head" }, draw("car"), el("span", {}, together ? "Both safe" : "Loot"), c.gone ? count(c.total) : el("b", {}, "Left here")));
      for (const [id, p] of crew) {
        const job = c.duo ? (lookout(c, id) ? "Lookout" : "Driver") : "Seated";
        const role = p.end === "seat" ? job : p.end === "bumper" ? "Bumper" : "Left behind";
        const r = el("div", { className: `hs-one${id === me ? " me" : ""}${p.end === "left" ? " out" : ""}` },
          el("i", { className: "pic" }, face(colorOf(p), skinOf(content, p))),
          el("span", {}, id === me ? "You" : p.name, el("small", {}, role)),
          el("div", {}, count(p.take), ...(sum ? [el("small", {}, `${money(p.kos)} now`)] : [])));
        r.style.setProperty("--p", colorOf(p));
        e.append(r);
      }
      e.style.setProperty("--c", TEAM_COLORS[i + 1]); e.style.setProperty("--i", String(i)); return e;
    }));
    const p = state.players.get(me);
    if (p?.inGame) {
      const extra = p.take - p.cut - p.bonus;
      const parts = [`${amount(p.cut)} share`, `${amount(p.bonus)} carry`];
      if (extra >= 0.05) parts.push(`${amount(extra)} extra`);
      const slip = el("div", { className: "hs-slip" }, el("b", {}, "You"), parts.join(" + "));
      const ride = state.cars[(p.seat || p.bumper || p.team) - 1];
      if (ride?.passed) slip.append(el("small", {}, `Crew · ${ride.cleared}/${ride.passed} gates · ${amount(ride.gateCash)} earned`));
      this.tally.append(slip);
    }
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
      let x = Math.max(side, Math.min(W - side, s.x)), y = Math.max(top, Math.min(H - low, s.y));
      // Keep the pointer above the thumbs, on the same side as the target.
      if (touch && (x < 160 || x > W - 205)) y = Math.min(y, Math.max(H * 0.46, H - 205));
      if (touch && W > H && x < 145) y = Math.max(y, Math.min(175, H * 0.51));
      if (!touch && y > H - 250 && x > W - 230) x = Math.max(side, W - 250);
      e.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -50%)`; e.style.setProperty("--c", color); e.classList.toggle("hurry", hurry);
      (e.firstElementChild as HTMLElement).style.rotate = `${Math.atan2(s.y - y, s.x - x)}rad`; return true;
    };
    const place = ground.place, arrow = this.arrow;
    // In practice the balloon says it.
    if (practising()) live = false;
    let point: { x: number; y: number; r: number; up?: number } | null = null, away = false, there = false;
    // Point at the same objective as the map. A star in the opposite direction is a false lead.
    const teamCar = state.cars[(self?.team ?? 0) - 1];
    const needsKey = live && self?.inGame && teamCar && teamCar.keyX >= 0 && !teamCar.hasKey &&
      !self.seat && !self.hold && state.locks.some(n => n > 0);
    const keyAway = !!(needsKey && !wide && state.stage === "quiet" &&
      edge(this.keyArrow, { x: teamCar.keyX, y: teamCar.keyY }, "#ffd34d", false));
    if (this.keyArrow.hidden === keyAway) this.keyArrow.hidden = !keyAway;
    if (needsKey && !keyAway && (state.stage === "plan" || state.stage === "quiet") &&
      (wide || Math.hypot(teamCar.keyX - self.x, teamCar.keyY - self.y) < 6))
      tag(teamCar.keyX, teamCar.keyY, 1.85, "pin", "key", "Master key");
    // What everybody wants, for everybody to see.
    let best_ = ""; for (const [id, l] of state.loot) if (l.prize) best_ = id;
    const star = state.loot.get(best_), worth = star && content.loot[star.kind];
    if (star && worth && live && (state.stage === "plan" || state.stage === "quiet" || state.stage === "alarm") && self?.inGame) {
      const by = [...state.players.values()].find((p) => p.hold === best_), color = by ? TEAM_COLORS[by.team] : "#ffd34d", at = view.lootAt(best_) ?? star;
      if (wide) tag(at.x, at.y, 1.8, "prize", "star", `${worth.name} ${money(star.value)}`);
      else if (self.hold !== best_ && !self.seat) { if (Math.hypot(at.x - self.x, at.y - self.y) > 3.2) tag(at.x, at.y, 2.1, "prize", "star", by ? `${CREWS[by.team]} has it!` : money(star.value), 0, 0, color); there = state.stage === "quiet" && !self.hold && !needsKey && edge(this.way, at, color, !!by); }
    }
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
      if ((state.stage === "alarm" || (state.stage === "quiet" && held)) && place.cars[self.team - 1]) {
        const home = state.cars[self.team - 1], pickup = home.duo && home.gone;
        const to = pickup ? place.cars[self.team - 1] : view.carAt(self.team - 1);
        if (pickup) tag(to.x, to.y, 1.65, "pin", "car", "Pickup bay", 0, 0, TEAM_COLORS[self.team]);
        away = edge(arrow, to, TEAM_COLORS[self.team], !!held || state.stage === "alarm");
      }
    }
    if (arrow.hidden === away) arrow.hidden = !away;
    if (this.way.hidden === there) this.way.hidden = !there;
    view.point(point);
    for (let i = n; i < this.tags.length; i++) if (!this.tags[i].root.hidden) this.tags[i].root.hidden = true;
  }
}

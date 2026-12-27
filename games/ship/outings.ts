import { ART, FOUND_ART } from "./art.ts";
import { C, PARTS, SMALL, THINGS, isPart, type ThingKind } from "./parts.ts";
import { FIRST_PLACE, PLACES, type PlaceDef } from "./places.ts";
import { GATE, PLINTHS, ROUND, vanAt } from "./outposts.ts";
import { Lost, Statue, type Command, type Fx, type Player, type Ship, type ShipState } from "./schema.ts";
import type { Motion } from "./flight.ts";
import type { Loan } from "./thief.ts";

// What happens in the six places of outposts.ts. Every one of them is about the others who are there.

/** The numbers of the places, as `Player.on` and `Ship.at` have them. */
export const [LOST, MUSEUM, VAN, TOLL, WASH, CAMP] = [0, 1, 2, 3, 4, 5].map((i) => FIRST_PLACE + i);
/** What is kept: the statues, and what the toll gate and lost property counted. */
export interface Fair { statues: { id: string; name: string; color: number; laws: string[]; hat: string }[]; lost: { part: string; name: string }[]; around: number; paid: number; number: number }
export const newFair = (): Fair => ({ statues: [], lost: [], around: 0, paid: 0, number: 4711 });
const SPEED = 4.2, FOAM = 45, WAIT = 45, SHELVES = 9;
/** Until rooms are knocked off, there is this. */
const OLD = [["sheep", "nobody. It says it is not lost"], ["toilet", "somebody who is still looking"], ["bathtub", "a captain who sank"], ["anchor", "a balloon"], ["fan", "a windmill"], ["plank", "a beginner"], ["trampoline", "somebody who went very high"], ["disco", "a quiet neighbour"], ["shed", "an uncle"]] as const;
const STORIES = [
  (a: string, b: string) => `Once upon a time ${a} built a ship without a floor. ${b} was the first visitor.`,
  (a: string, b: string) => `There was a sheep that looked exactly like ${a}. Only ${b} saw the difference.`,
  (a: string, b: string) => `${a} once pressed the big button. ${b} still has not come down.`,
  (a: string, b: string) => `They say that ${a} still owes ${b} an engine. On quiet nights you can hear it.`,
  (a: string, b: string) => `And then the door opened, slowly, and there stood ${a}. With the toilet of ${b}.`,
  (a: string, b: string) => `${b} asked for directions. ${a} knew a shortcut. That was a year ago.`,
  (a: string, b: string) => `In the end it was all a dream. Except for the debt of ${a} to ${b}.`,
  (a: string, b: string) => `The ghost had no head, no hands and no socks. "${a}?" asked ${b}.`,
];
const SONG = ["We flew away without a map,", "the sheep is at the wheel,", "the engine is a garden fan,", "and lunch is orange peel!"];
const ROAST = ["Perfect. Golden, soft and warm.", "It is on fire. You blow. Now two are on fire.", "Raw. It bites back.", "Black outside, cold inside. Like space.", "That was not a marshmallow. That was a sock.", "It fell in. It had a good life."];

export interface OutingHost {
  readonly state: ShipState; readonly rng: () => number;
  say(id: string, text: string): void; emit(fx: Fx): void; save(): void;
  /** Gives somebody a sticker, and says whether it was new. */
  made(id: string, art: number): boolean;
  nameOf(id: string): string;
  motion(ship: string): Motion | undefined;
  /** Sticks something on the outside of a ship, by nobody in particular. */
  advert(ship: string): boolean;
  /** The stolen rooms, and how one goes home. */
  loans(): readonly Loan[]; home(loan: Loan, how: string): void;
}

export class Outings {
  kept: Fair = newFair();
  private host: OutingHost;
  /** How often everything was used, by everybody together: a song goes on when somebody else sings the next line. */
  readonly used = new Map<string, number>();
  private s = 0;
  private open = 0;
  private told = 0;
  private second = 0;
  private stamps = new Map<string, number>();
  /** Who has which number at lost property. */
  private queue: string[] = [];
  private was = new Map<string, [number, number]>();
  private quiet = new Map<string, number>();
  constructor(host: OutingHost) { this.host = host; this.drive(0); }

  /** Puts what was kept in the state. */
  sync(): void {
    const o = this.host.state.out, K = this.kept;
    o.around = K.around; o.paid = K.paid;
    o.statues.splice(0, o.statues.length, ...K.statues.slice(0, PLINTHS.length).map((q) => Object.assign(new Statue(), { id: q.id, name: q.name, color: q.color, law: q.laws[q.laws.length - 1] ?? "", laws: q.laws.length, hat: q.hat })));
    const list = [...K.lost.filter((q) => isPart(q.part)), ...OLD.map(([part, name]) => ({ part, name }))].slice(0, SHELVES);
    o.lost.splice(0, o.lost.length, ...list.map((q) => Object.assign(new Lost(), q)));
  }
  private keep(): void { this.sync(); this.host.save(); }

  /** The war says who wrote which law. Whoever wrote one gets a statue, and keeps it. */
  laws(list: unknown): void {
    if (!Array.isArray(list)) return;
    let news = false;
    for (const q of list.slice(0, 60)) {
      if (typeof q !== "object" || q === null) continue;
      const { by, name, title, color } = q as Record<string, unknown>;
      if (typeof by !== "string" || !by || by.length > 80 || typeof title !== "string") continue;
      const law = title.slice(0, 60) || "A law without a name", known = this.kept.statues.find((k) => k.id === by), called = (typeof name === "string" && name ? name : this.host.nameOf(by) || "Somebody").slice(0, 20), paint = Number.isInteger(color) ? (color as number) & 255 : this.host.state.players.get(by)?.color ?? 0;
      if (known?.laws.includes(law)) continue;
      news = true;
      if (known) { known.laws = [...known.laws, law].slice(-8); known.name = called; continue; }
      this.kept.statues.push({ id: by, name: called, color: paint, laws: [law], hat: "" });
      this.host.say(by, "The museum has a statue of you now. Go and look before somebody puts something on its head.");
      // The oldest ones make room.
      if (this.kept.statues.length > PLINTHS.length) this.kept.statues.shift();
    }
    if (news) this.keep();
  }
  /** A room came off a ship. A copy of the paperwork stays at lost property. */
  lost(part: string, name: string): void { this.kept.lost = [{ part, name }, ...this.kept.lost].slice(0, SHELVES); this.keep(); }

  private there(on: number): [string, Player][] { return [...this.host.state.players].filter(([, p]) => p.alive && p.on === on); }
  private throwUp(p: Player, vz: number, slide = 0): void {
    if (p.held) return;
    p.vz = vz; p.ground = false;
    if (slide) { const a = this.host.rng() * 6.283; p.vx = Math.cos(a) * slide; p.vy = Math.sin(a) * slide; }
  }
  /** Somebody uses something. Returns what everybody there hears, or "" for what the thing always says. */
  use(id: string, p: Player, u: PlaceDef["uses"][number], v: number): string {
    const H = this.host, any = <T>(l: readonly T[]) => l[Math.floor(H.rng() * l.length)], here = this.there(p.on), others = here.filter(([k]) => k !== id), n = u.n ?? 0, O = H.state.out;
    switch (u.does) {
      case "number": {
        if (!this.queue.includes(id)) this.queue.push(id);
        this.kept.number++; H.save();
        return `${p.name} has number ${this.kept.number}. It is now number 3.`;
      }
      case "ring": {
        // Whoever waits longest is up, and of course they were not paying attention.
        const next = this.queue.find((k) => k !== id && H.state.players.get(k)?.on === p.on) ?? (this.queue.includes(id) ? id : "");
        this.queue = this.queue.filter((k) => k !== next && H.state.players.has(k));
        const q = H.state.players.get(next);
        if (!q) return any(["DING. Nobody comes. Take a number first.", "DING. \"One moment,\" says a voice, far away.", "DING. The sheep behind the desk looks up, and down again."]);
        this.throwUp(q, 6);
        return `DING! ${q.name}, it is your turn! Too late. Take a new number.`;
      }
      case "shelf": { const list = [...O.lost], q = list[(v * 3 + n) % Math.max(1, list.length)]; return q ? `One ${PARTS[q.part as keyof typeof PARTS]?.name.toLowerCase() ?? "thing"}. Lost by ${q.name}.` : ""; }
      case "form": {
        // The only desk in space that works, after three stamps.
        const loan = H.loans().find((l) => l.owner === id && l.thief), stamps = (this.stamps.get(id) ?? 0) + 1;
        if (!loan) return any(["\"Did you lose a room? No? Then please don't stand here.\"", "\"Without a lost room I can't help you. Lose one first.\""]);
        this.stamps.set(id, stamps);
        if (stamps < 3) return stamps === 1 ? `"Your ${PARTS[loan.box.part as keyof typeof PARTS]?.name.toLowerCase() ?? "room"}? Fill in form 27b, please."` : "\"This is form 27a. Again, please.\"";
        this.stamps.delete(id);
        H.home(loan, "came back through lost property");
        return "STAMP. \"It is on its way home. Next!\"";
      }
      case "statue": { const q = O.statues[n]; return q ? `${q.name}. Wrote "${q.law}". ${q.laws > 1 ? `And ${q.laws - 1} more. We remember every one.` : any(["We all remember.", "It seemed like a good idea.", "Nobody asked for it."])}` : "Reserved for you. Write a law in the war first."; }
      case "hat": {
        const q = this.kept.statues[n];
        if (!q) return "There is no head here yet.";
        const list: string[] = [...SMALL, ""];
        q.hat = list[(Math.max(-1, list.indexOf(q.hat)) + 1) % list.length];
        this.keep();
        if (q.id !== id) H.say(q.id, q.hat ? `${p.name} put a ${THINGS[q.hat as ThingKind].name} on your statue.` : `${p.name} cleaned your statue. For now.`);
        return q.hat ? `${q.name} has a ${THINGS[q.hat as ThingKind].name} on their head now. Much better.` : `The head of ${q.name} is empty again. Like always.`;
      }
      case "wheel": O.vanBack = !O.vanBack; for (const [, q] of here) this.throwUp(q, 2.5, 5); return "";
      case "horn": for (const [, q] of others) this.throwUp(q, 4); return "";
      case "carton": if (n === 1) for (const [, q] of here) this.throwUp(q, 3.5); return "";
      case "pay": {
        this.kept.paid++; this.keep();
        this.open = 6;
        return any([`${p.name} paid. The booth is empty, so ${p.name} also gave the change.`, `Thank you, ${p.name}! You are number ${this.kept.paid}. The others flew around it.`, `${p.name} paid with a button. The gate can't tell.`]);
      }
      case "gate":
        O.shut = !O.shut; O.keeper = p.name;
        // The short end of the boom comes up under whoever stands there.
        for (const [, q] of others) this.throwUp(q, 8);
        return O.shut ? `${p.name} shuts the gate. Now nobody can pass, except everybody.` : `${p.name} opens the gate. Space is free again.`;
      case "list": return `Paid: ${this.kept.paid}. Flew around it: ${this.kept.around}. ${this.kept.paid ? "Thank you, whoever you were." : "We are open since the big bang."}`;
      case "wash": {
        const ships = [...H.state.ships].filter(([, s]) => s.at === p.on);
        if (!ships.length) return "There is no ship here. You are clean now.";
        const fresh = ships.filter(([, s]) => s.foam === 0);
        if (!fresh.length) return "It is still foaming. Let it soak.";
        let advert = false;
        for (const [k, s] of fresh) { s.foam = FOAM; advert = H.advert(k) || advert; }
        for (const [, q] of here) this.throwUp(q, 4, 2);
        return advert ? "Clean! There is also an advert on it now. That is why it is free." : "Clean! The advert from last time is still on it.";
      }
      case "wax": for (const [, q] of here) this.throwUp(q, 1.5, 11); return "";
      case "wood": for (const [, q] of here) this.throwUp(q, 5, 3); return "";
      case "marshmallow": return `${p.name}: ${any(ROAST)}`;
      case "story": {
        const near = here.map(([, q]) => q.name), all = [...new Set([...near, ...[...H.state.players.values()].filter((q) => !q.bot).map((q) => q.name), ...[...H.state.players.values()].map((q) => q.name)])], a = near.length > 1 ? any(near) : any(all), rest = (near.length > 1 ? near : all).filter((x) => x !== a);
        return STORIES[this.told++ % STORIES.length](a, rest.length ? any(rest) : "the sheep");
      }
      case "sing": return `${p.name}: ${SONG[v % SONG.length]}`;
      case "find": { const art = FOUND_ART[n]; return H.made(id, art) ? `${p.name} found a sticker: ${ART[art]}!` : any(["You have this one already.", "Nothing new. You looked here before."]); }
    }
    return "";
  }

  /** Moves the van by so many metres, with the ships that stand at it. */
  private drive(by: number): void {
    const o = this.host.state.out, place = PLACES[VAN - 1], [x, y] = vanAt((this.s = (((this.s + by) % ROUND) + ROUND) % ROUND)), dx = x - o.vanX, dy = y - o.vanY;
    for (const s of this.host.state.ships.values()) if (by && s.at === VAN) { s.x += dx; s.y += dy; }
    place.x = x; place.y = y;
    o.vanX = x; o.vanY = y;
  }
  tick(dt: number): void {
    const { state } = this.host, o = state.out;
    // The driver is friendly, and waits for whoever wants to come aboard.
    const waits = [...state.ships.values()].some((s) => s.goes === VAN && Math.hypot(s.x - o.vanX, s.y - o.vanY) < WAIT);
    this.drive(waits ? 0 : (o.vanBack ? -1 : 1) * SPEED * dt);
    this.toll(dt);
    if ((this.second += dt) < 1) return;
    this.second = 0;
    for (const s of state.ships.values()) if (s.foam > 0) s.foam--;
  }
  /** Looks who passes the line of the toll gate, and where. */
  private toll(dt: number): void {
    const { state } = this.host, o = state.out, gate = PLACES[TOLL - 1];
    let near = false;
    this.open = Math.max(0, this.open - dt);
    for (const [id, s] of state.ships) {
      const old = this.was.get(id), x = s.x - gate.x, y = s.y - gate.y;
      this.was.set(id, [x, y]);
      const calm = Math.max(0, (this.quiet.get(id) ?? 0) - dt), through = x > GATE[0] && x < GATE[1];
      this.quiet.set(id, calm);
      if (through && Math.abs(y) < 26 && Math.abs(y) > 0.5) near = true;
      if (!old || Math.abs(x) > 75 || Math.abs(old[1] - y) > 4 || Math.abs(y) > 20 || Math.sign(old[1]) === Math.sign(y) || y === old[1]) continue;
      const crew = [...state.players].filter(([, p]) => p.alive && p.ship === id && !p.on && !p.bot).map(([k]) => k);
      if (through && o.shut && this.open <= 0 && !s.goes) {
        // Shut is shut.
        const m = this.host.motion(id);
        s.y = gate.y + old[1]; this.was.set(id, old);
        if (m) { m.vy = -Math.sign(y - old[1]) * Math.max(6, Math.abs(m.vy) * 0.8); m.vx *= 0.5; }
        this.host.emit({ k: "bump", ship: id });
        if (!calm) for (const k of crew) this.host.say(k, `BONK. ${o.keeper || "Somebody"} keeps the gate shut. You could fly around it.`);
        this.quiet.set(id, 4);
        continue;
      }
      if (calm || !crew.length) continue;
      this.quiet.set(id, 12);
      if (through) { for (const k of crew) this.host.say(k, "The gate opens by itself. You could have paid."); continue; }
      this.kept.around++; this.keep();
      for (const k of crew) this.host.say(k, this.kept.around % 3 ? "You flew around the toll gate. Everybody does." : `You flew around the toll gate. That makes ${this.kept.around}.`);
    }
    for (const id of this.was.keys()) if (!state.ships.has(id)) { this.was.delete(id); this.quiet.delete(id); }
    const up = !o.shut && near || this.open > 0;
    if (o.up !== up) o.up = up;
  }
}
/** Bots walk from one thing to the next, as long as somebody real is there. Returns false when they want to go home. */
export function stroll(state: ShipState, p: Player, b: { cmd: Command; goal: number; wait: number }, dt: number, rng: () => number, touch: (n: number) => void): boolean {
  const place = PLACES[p.on - 1], c = b.cmd;
  if (!place || ![...state.players.values()].some((q) => q.alive && !q.bot && q.on === p.on)) return false;
  if ((b.wait -= dt) > 0) return true;
  const u = place.uses[b.goal];
  if (!u) { b.goal = Math.floor(rng() * place.uses.length); return true; }
  const l = Math.hypot(p.x, p.y, p.z) || 1, up = [p.x / l, p.y / l, p.z / l], k = up[0] * u.at[0] + up[1] * u.at[1] + up[2] * u.at[2], far = Math.acos(Math.max(-1, Math.min(1, k))) * place.r;
  // Close enough: use it, most of the time, and look around for a while.
  if (far < 1.9 || (b.wait < -9)) { if (far < 1.9 && rng() < 0.7) touch(b.goal); b.goal = -1; b.wait = 1.5 + rng() * 4; return true; }
  const to = [u.at[0] - up[0] * k, u.at[1] - up[1] * k, u.at[2] - up[2] * k], n = Math.hypot(to[0], to[1], to[2]) || 1, f = [p.fx, p.fy, p.fz], r = [up[1] * f[2] - up[2] * f[1], up[2] * f[0] - up[0] * f[2], up[0] * f[1] - up[1] * f[0]];
  c.mx = ((to[0] * f[0] + to[1] * f[1] + to[2] * f[2]) / n) * 0.6; c.my = ((to[0] * r[0] + to[1] * r[1] + to[2] * r[2]) / n) * 0.6;
  c.aim = Math.atan2(c.my, c.mx);
  return true;
}
/** A place on the outside of a ship for an advert: in the middle of a wall that nothing is against. */
export function wallFor(ship: Ship, rng: () => number): { room: number; dx: number; dy: number } | null {
  const rooms = [...ship.rooms], at = new Set(rooms.map(([, r]) => `${r.x},${r.y}`)), list = rooms.flatMap(([id, r]) => ([[0, 1], [1, 0], [0, -1], [-1, 0]] as const).filter(([dx, dy]) => !at.has(`${r.x + dx},${r.y + dy}`) && ![...ship.pieces.values()].some((p) => p.out && Math.hypot(p.x / 1000 - (r.x + dx * 0.55) * C, p.y / 1000 - (r.y + dy * 0.55) * C) < 1)).map(([dx, dy]) => ({ room: Number(id), dx, dy })));
  return list[Math.floor(rng() * list.length)] ?? null;
}

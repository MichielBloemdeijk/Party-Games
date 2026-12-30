import type { TVCue } from "../../core/shared/game.ts";
import { Match, type MatchMeta, type Profile } from "../../core/shared/match.ts";
import { Slot } from "../../core/shared/schema.ts";
import { BAG_ART, FACES, FOUND_ART, FREE_ART, START_ART, photoOf, printOf } from "./art.ts";
import { botThink, newBrain, type Brain } from "./bots.ts";
import { FIRST_SHIP, adrift, connected, ensureBridge, entry, looseOf, furnish, isInside, newRoom, plainPiece, planOf, readPiece, readPlan, refit, shake, trimOf, weightOf, whyNot, enginesOf, type Plan, type Square, type Trim } from "./build.ts";
import type { LootAsk, Opened, Played } from "../../core/shared/loot.ts";
import { Loot, newLedger, newPerson, type Ledger, type LootHost, type Person } from "./crates.ts";
import { GAP, SIDES, deckOf, foyer, isFree, roomAt, spots, type Deck } from "./deck.ts";
import { Crane, Glove, wayOut } from "./glove.ts";
import { Derby } from "./derby.ts";
import { Homes, homeAt, placeAt } from "./home.ts";
import { Thief, newStolen, type Stolen } from "./thief.ts";
import { STILL, fly, nearest, type Motion } from "./flight.ts";
import { defaultContent } from "./library.ts";
import { land, stepPlayer, type MoveWorld } from "./move.ts";
import { bridgeOf, turnOfBow } from "./bridge.ts";
import { C, PART_IDS, THEMES, THINGS, isPart, partOf, type PartId, type ThingKind } from "./parts.ts";
import { LOST, Outings, newFair, wallFor, type Fair } from "./outings.ts";
import { MATERIALS, PAINT, UNIT, isFixed, isSeat, partNeeded, pieceOf, placed, roams, rotate, sitsIn, spun, turnOf } from "./pieces.ts";
import { fromAlbum, fromBadges, type Progress } from "./showcase.ts";
import type { Badge, MatchResult } from "../../core/shared/result.ts";
import { about, type About } from "./perks.ts";
import { PLACES } from "./places.ts";
import type { Keep } from "./saves.ts";
import { Eve, Out, PERKS, Piece, Player, Room, Ship, ShipState, Thing, Worn, type Command, type Fx, type Placing } from "./schema.ts";
import type { Content } from "./spec.ts";
import { clean, plain, readSticker, stick, type StickerData } from "./stickers.ts";
import { roll, rollOf, wake, type Roll } from "./things.ts";
import { Evening } from "./evening.ts";
import { Moments } from "./moments.ts";
import { Toys } from "./toys.ts";

interface PlayerMeta extends MatchMeta {
  brain: Brain | null;
  badges?: Progress;
  albumReady?: boolean;
  /** What this person stuck last: ship and sticker. */
  stuck: [string, string][];
  /** Rooms of others they have seen in this match, and pads they jumped on. */
  seen: Set<string>; walked: boolean; pads: Set<number>;
  /** How many orders they may still give now. */
  orders: number;
  /** In the pilot's seat. */
  go: boolean; lean: number;
  /** The phone that rings for them: whose ship, which phone box and how long still. */
  call: { by: string; ship: string; box: number; left: number } | null;
  /** Seconds until the colour from the washing machine is gone. */
  washed: number;
}
/** What a ship needs next to what everybody can see. */
interface Hold { deck: Deck | null; trim: Trim | null; motion: Motion; rolls: Map<string, Roll>; used: Map<string, number>; bot: boolean; before: Snap[]; designs: (Snap | null)[] }
/** A ship with everything on it, but without its owner. */
interface Snap { plan: Plan; stickers: (StickerData & { who: string })[] }
interface SavedShip extends Snap { v: 1; name: string; hull: number[]; names: Record<string, string>; person: Person; designs: (Snap | null)[]; /** For other games, also while the owner is not here. */ about?: About }

/** Loose things on one ship at most. */
const THINGS_MAX = 26, REACH = 2.4, UNDO = 10, ORDERS = 12, BACK = 20, DESIGNS = 4, WORN = 8;
const cm = (v: number) => Math.round(v * 100) / 100;
const isObject = (o: unknown): o is Record<string, unknown> => typeof o === "object" && o !== null && !Array.isArray(o);

/** What somebody has, out of the file of their ship. */
const personOf = (o: unknown): Person => ({ ...newPerson(), ...(isObject(o) && isObject(o.person) ? (o.person as Partial<Person>) : {}) });

/** The rules of the ships. There is no networking or drawing here, so tests can run it directly. */
export class ShipSim extends Match<Player, Content, PlayerMeta> implements LootHost {
  readonly state = new ShipState();
  content: Content;
  time = 0;
  readonly rng: () => number;
  readonly emit: (fx: Fx) => void;
  readonly loot: Loot;
  readonly glove: Glove;
  readonly crane: Crane;
  readonly outings: Outings;
  readonly thief: Thief;
  readonly toys: Toys; readonly moments: Moments; readonly evening: Evening;
  /** The race and the scrapyard. */
  readonly derby: Derby;
  readonly homes: Homes;
  private tell: (id: string, type: string, data: unknown) => void;
  private store: Keep | undefined;
  private holds = new Map<string, Hold>();
  private people = new Map<string, Person>();
  private uid = 1;
  private beat = 0;
  /** Cap for this tour, including while waiting for a second ship. */
  private tourLimit = 0;
  /** Has a ship already, but is not in the game yet. */
  private coming = "";

  constructor(opts: { content?: Content; rng?: () => number; emit?: (fx: Fx) => void; tell?: (id: string, type: string, data: unknown) => void; keep?: Keep } = {}) {
    super();
    this.content = opts.content ?? defaultContent();
    this.rng = opts.rng ?? Math.random;
    this.emit = opts.emit ?? (() => {});
    this.tell = opts.tell ?? (() => {});
    const keep = opts.keep;
    // A round of the war only looks at the ships, and changes nothing about them.
    this.store = keep && { read: keep.read, write: (id, make) => { if (!this.single) keep.write(id, make); } };
    this.state.out = new Out(); this.state.eve = new Eve();
    this.loot = new Loot(this);
    const sim = this;
    this.glove = new Glove({
      state: this.state, get rules() { return sim.content.glove.main; }, deck: (id) => this.deck(id), ship: (id) => this.state.ships.get(id), say: (id, text) => this.say(id, text), emit: this.emit,
      take: (id, p, t) => this.hold(id, p, t), drop: (p, speed) => this.drop(p, p.ship, speed),
      settle: (p, d) => { const [x, y] = this.spot(p, d, p.x - d.ox, p.y, true); Object.assign(p, { x: Math.fround(x + d.ox), y: Math.fround(y), z: 0, vx: 0, vy: 0, vz: 0 }); },
    });
    this.thief = new Thief({
      state: this.state, rng: this.rng, get rules() { return sim.rules; }, get steal() { return sim.content.steal.main; }, uid: () => String(this.uid++), say: (id, text) => this.say(id, text), emit: this.emit, deck: (id) => this.deck(id),
      change: (id, change) => { const ok = this.change(id, change, true); if (ok) this.holds.get(id)!.before = []; return ok; }, forget: (id) => { this.holds.get(id)!.before = []; }, save: () => this.store?.write("stolen", () => this.thief.ledger), lost: (part, name) => this.outings.lost(part, name),
    });
    this.outings = new Outings({
      state: this.state, rng: this.rng, say: (id, text) => { if (this.state.players.has(id)) this.say(id, text); }, emit: this.emit, save: () => this.store?.write("places", () => this.outings.kept), made: (id, art) => this.made(id, art), nameOf: (id) => this.toys.nameOf(id), motion: (id) => this.holds.get(id)?.motion, advert: (id) => this.advert(id), loans: () => this.thief.ledger.loans, home: (l, how) => this.thief.home(l, how),
    });
    this.crane = new Crane({
      state: this.state, deck: (id) => this.deck(id), say: (id, text) => this.say(id, text), emit: this.emit, change: (id, change, dry) => this.change(id, change, false, dry), things: (id) => this.holds.get(id)?.rolls.values() ?? [],
    });
    this.toys = new Toys({
      state: this.state, rng: this.rng, deck: (id) => this.deck(id), say: (id, text) => this.say(id, text), emit: this.emit, give: (id, p, kind) => this.give(id, p, kind), rolls: (id) => this.holds.get(id)?.rolls.values() ?? [], here: () => this.here(),
      dye: (id, color, seconds) => { this.state.players.get(id)!.paint = color + 1; this.meta.get(id)!.washed = seconds; },
      known: () => [...new Set([...Object.keys(this.loot.ledger.people), ...Object.keys(this.loot.ledger.names ?? {})])],
      nameOf: (id) => this.state.players.get(id)?.name || this.state.names.get(id) || this.loot.ledger.names?.[id] || (this.store?.read(id) as { name?: string } | null)?.name || "",
    });
    this.evening = new Evening({
      state: this.state, get rules() { return sim.rules; }, emit: this.emit, say: (id, text) => this.say(id, text), photo: () => this.moments.camera(), here: () => this.here(),
      gift: () => { const part = this.loot.gift(); if (part) this.saveCrates(); return part; }, save: (n) => { this.loot.ledger.eve = n; this.saveCrates(); },
      sticker: (id) => { const p = this.person(id), left = BAG_ART.filter((a) => !p.album.includes(a)), art = left[Math.floor(this.rng() * left.length)]; if (art) this.made(id, art); },
    });
    this.moments = new Moments({
      star: () => this.evening.star(), get party() { return sim.evening.party; },
      state: this.state, rng: this.rng, get rules() { return sim.rules; }, deck: (id) => this.deck(id), say: (id, text) => this.say(id, text), emit: this.emit,
      has: (id, art) => this.person(id).album.includes(art), made: (id, art) => this.made(id, art),
      hang: (id, art, room, dx, dy, side) => {
        const by = "the-camera", out = (C / 2 - 0.06) * 1000, s = this.state.ships.get(id)!; this.state.names.set(by, "The camera");
        // Its last six stay, so that it never pushes out what a friend made.
        const old = [...s.stickers].filter(([, q]) => s.authors[q.by] === by).map(([k]) => k).sort((a, b) => Number(a) - Number(b)); for (const k of old.slice(0, Math.max(0, old.length - 5))) s.stickers.delete(k);
        const got = stick(s, id, by, { to: room, art, size: 40, turn: (Math.floor(this.rng() * 13) + 250) & 255, x: Math.round(dx * out + dy * side * 1000), y: Math.round(dy * out + dx * side * 1000), z: 2230, nx: -dx * 127, ny: -dy * 127, nz: 0 }, String(this.uid++), this.rules);
        if (got) { this.save(id); this.emit({ k: "stick", ship: id, id: by, s: got }); }
      },
    });
    this.homes = new Homes({
      state: this.state, rng: this.rng, store: this.store, get rules() { return sim.rules; }, get time() { return sim.time; }, say: (id, text) => this.say(id, text), emit: this.emit, owns: (id, art) => this.owns(id, art),
      album: (id) => this.album(id),
      mayUse: (id, part) => isPart(part) && this.loot.mayUse(id, part), person: (id) => this.state.players.get(id)?.bot === false, cuckoo: () => this.toys.cuckoo(),
      loosen: (id, p) => { this.glove.free(id); if (p.holds) this.drop(p, p.ship); },
    });
    const stolen = this.store?.read("stolen");
    if (isObject(stolen)) this.thief.ledger = { ...newStolen(), ...(stolen as Partial<Stolen>) };
    const saved = this.store?.read("crates");
    if (isObject(saved)) this.loot.ledger = { ...newLedger(), ...(saved as Partial<Ledger>) };
    this.toys.last(this.loot.ledger.last); this.evening.load(this.loot.ledger.eve);
    const fair = this.store?.read("places");
    if (isObject(fair)) this.outings.kept = { ...newFair(), ...(fair as Partial<Fair>) };
    this.outings.sync();
    this.loot.settle(); this.loot.sync();
    this.derby = new Derby({
      state: this.state, rng: this.rng, emit: this.emit, get content() { return sim.content; }, get kind() { return sim.mode.derby; }, get frozen() { return sim.frozen; }, get limit() { return sim.mode.timeLimit || Infinity; }, get single() { return sim.single; },
      again: () => this.startMatch(), quit: () => this.setMode(this.hangout),
    });
    this.contentChanged();
    this.startMatch();
  }
  private get hangout(): string { return Object.entries(this.content.modes).find(([, m]) => !m.derby)?.[0] ?? this.state.mode; }
  // Give Match the reachable goal without changing the saved rules or the next round.
  override get mode() {
    const mode = super.mode;
    const goal = this.state.tourGoal;
    return mode.winBy === "kos" && goal && goal !== mode.koTarget ? { ...mode, koTarget: goal } : mode;
  }
  protected override forced(): string | undefined {
    if (this.derby.on) return this.derby.verdict();
    return this.mode.winBy === "kos" && !this.state.tourGoal ? "" : undefined;
  }
  protected override result(): MatchResult { return this.derby.places(super.result()); }

  tvCue(): TVCue | undefined {
    // Leave visits and changes aboard a ship out of the guide.
    if (!this.state.derby) return "quiet";
    if (this.state.derby === "race") {
      for (const p of this.state.pilots.values()) if (p.done && p.place === 1 && p.done + this.content.race.main.late - this.state.timer <= 15) return "finish";
    }
  }

  get rules() { return this.content.world.main; }
  get frozen(): boolean { return this.state.phase === "countdown" || this.state.phase === "lobby"; }
  active(p: Player): boolean { return p.alive; }
  deck(ship: string): Deck | null {
    const h = this.holds.get(ship), s = this.state.ships.get(ship);
    return h && s ? (h.deck ??= deckOf(s)) : null;
  }
  say(id: string, text: string): void { this.tell(id, "toast", text); }

  // ---------------------------------------------------------------- people

  protected newPlayer(): Player { const p = new Player(); p.a = new Slot(); p.b = new Slot(); return p; }
  protected newMeta(cls: string, bot: boolean): PlayerMeta {
    return { respawnIn: 0, nextClass: cls, brain: bot ? { ...newBrain(), visit: 20 + this.rng() * 60 } : null, stuck: [], seen: new Set(), walked: false, pads: new Set(), orders: ORDERS, go: false, lean: 0, call: null, washed: 0 };
  }
  person(id: string): Person {
    let p = this.people.get(id);
    if (!p) this.people.set(id, (p = newPerson()));
    return p;
  }
  /** Seconds since the gnomes had a chance. */
  private creep = 0;
  here(): string[] { return [...this.state.players].filter(([, p]) => !p.bot).map(([id]) => id); }

  override addPlayer(id: string, name: string, bot = false): Player {
    if (!this.state.ships.has(id)) this.launch(id, bot);
    this.coming = id;
    const p = super.addPlayer(id, name, bot), ship = this.state.ships.get(id)!;
    this.coming = "";
    ship.color = p.color;
    p.perks = this.person(id).perks;
    return p;
  }
  override removePlayer(id: string): void {
    const p = this.state.players.get(id);
    this.derby.leave(id);
    this.glove.forget(id);
    if (p?.holds) this.drop(p, p.ship);
    // Whoever is still on this ship can read whose it was.
    if (p?.name && [...this.state.players].some(([k, q]) => k !== id && q.ship === id)) this.state.names.set(id, p.name);
    super.removePlayer(id);
    this.sweep();
  }
  override setProfile(id: string, c: Profile): void {
    super.setProfile(id, c);
    for (const [k, p] of this.state.players) { const s = this.state.ships.get(k); if (s) s.color = p.color; }
    if (this.state.names.has(id)) this.state.names.set(id, this.state.players.get(id)?.name ?? "");
  }
  override leaveMatch(id: string): void {
    const p = this.state.players.get(id);
    this.derby.leave(id);
    this.glove.free(id);
    if (p?.holds) this.drop(p, p.ship);
    super.leaveMatch(id);
    this.sweep();
  }
  /** Removes ships of people who left, once nobody is on them any more. */
  private sweep(): void {
    for (const id of [...this.state.ships.keys()]) {
      if (id === this.coming || this.state.players.has(id) || [...this.state.players.values()].some((p) => p.alive && p.ship === id)) continue;
      this.flush(id);
      this.state.ships.delete(id);
      this.holds.delete(id);
      this.people.delete(id);
    }
  }

  spawn(id: string): void {
    const p = this.state.players.get(id)!;
    Object.assign(p, { alive: true, seat: 0, on: 0, dance: false });
    this.board(id, this.mode.winBy === "none" && !p.bot ? this.fullest(id) : id);
    this.derby.join(id);
  }
  /** Where you find everybody: the ship with the most people, unless it is full. */
  fullest(id: string): string {
    const count = new Map<string, number>();
    for (const [k, p] of this.state.players) if (k !== id && p.alive && !p.bot) count.set(p.ship, (count.get(p.ship) ?? 0) + 1);
    return [...count].filter(([k, n]) => n < this.rules.crowd && this.state.ships.has(k)).sort((a, b) => b[1] - a[1])[0]?.[0] ?? id;
  }
  /** Puts somebody on a ship, next to the seat and not inside anybody. */
  board(id: string, ship: string): void {
    const p = this.state.players.get(id)!, d = this.deck(ship);
    if (!d) return;
    this.glove.free(id);
    if (p.holds) this.drop(p, p.ship);
    const at = entry(this.state.ships.get(ship)!), people = [...this.state.players.values()].filter((q) => q !== p && q.alive && !q.on && Math.abs(q.x - d.ox) < GAP / 2).map((q) => [q.x - d.ox, q.y] as const), hall = p.bot ? null : foyer(d, ...at, people), [x, y] = this.spot(p, d, ...(hall ? [hall[0], hall[1]] as const : at));
    const rooms = [...d.rooms.values()].map(([, q]) => q), cx = (rooms.reduce((n, q) => n + q.x, 0) / rooms.length) * C - x, cy = (rooms.reduce((n, q) => n + q.y, 0) / rooms.length) * C - y;
    Object.assign(p, { ship, on: 0, seat: 0, x: Math.fround(x + d.ox), y: Math.fround(y), z: 0, vx: 0, vy: 0, vz: 0, ground: true, aim: hall && x === hall[0] && y === hall[1] ? hall[2] : Math.atan2(cy, cx), pitch: 0, dance: false, tumble: false });
    const m = this.meta.get(id);
    if (m) m.go = false, m.lean = 0, m.walked = false;
  }
  /** The free place closest to a point, a step away from everybody. */
  private spot(p: Player, d: Deck, x: number, y: number, open = false): [number, number] {
    const others = [...this.state.players.values()].filter((q) => q !== p && q.alive && !q.on && Math.abs(q.x - d.ox) < GAP / 2), all = [...spots(d), ...spots(d, 0.33)];
    const far = ([a, b]: [number, number]) => Math.hypot(a - x, b - y) + (others.some((q) => Math.hypot(q.x - d.ox - a, q.y - b) < 1.2) ? 100 : 0);
    // After a throw also a place that you can walk away from.
    if (open) { const s = all.sort((a, b) => far(a) - far(b)).find(([a, b]) => wayOut(d, { x: a + d.ox, y: b, z: 0 })); if (s) return s; }
    return all.reduce((best, s) => (far(s) < far(best) ? s : best), all[0] ?? [x, y]);
  }

  // ---------------------------------------------------------------- ships

  loadLevel(): void {
    for (const [id, s] of this.state.ships) { this.park(s); this.holds.get(id)!.motion = STILL(); }
    this.state.tourGoal = 0;
    this.tourLimit = super.mode.koTarget;
    for (const m of this.meta.values()) m.seen.clear();
    if (super.mode.winBy === "kos") this.setTourGoal();
    this.derby.begin();
  }
  /** Every ship has its own place, in rows. */
  private park(s: Ship): void { Object.assign(s, { x: ((s.slot % 4) - 1.5) * 26, y: -Math.floor(s.slot / 4) * 26, a: 0, burn: false, goes: 0, at: 0 }); }

  private launch(id: string, bot: boolean): void {
    const s = new Ship(), slots = new Set([...this.state.ships.values()].map((q) => q.slot));
    while (slots.has(s.slot)) s.slot++;
    s.hull.push(0, 0);
    this.park(s);
    this.holds.set(id, { deck: null, trim: null, motion: STILL(), rolls: new Map(), used: new Map(), bot, before: [], designs: Array(DESIGNS).fill(null) });
    this.state.ships.set(id, s);
    const saved = bot ? null : this.read(this.store?.read(id));
    if (saved) {
      this.people.set(id, saved.person);
      this.holds.get(id)!.designs = saved.designs;
      saved.hull.forEach((a, i) => { s.hull[i] = a; });
      for (const [k, name] of Object.entries(saved.names)) if (!this.state.names.has(k)) this.state.names.set(k, name);
      this.lay(id, saved, true);
      this.thief.arrived(id);
    } else {
      // They opened bags before they ever came here.
      if (!bot) this.people.set(id, personOf(this.store?.read(id)));
      for (const q of bot ? shake(this.rng, PART_IDS.filter((p) => !partOf(p).rare), this.rules) : FIRST_SHIP) this.place(id, q);
    }
    // Ships from before there were bridges get one now.
    ensureBridge(s, () => String(this.uid++));
    this.shine(id);
    refit(s);
    if (bot) this.decorate(id, s);
    for (const kind of this.person(id).small) this.thing(id, kind);
  }
  /** Adds a whole room. */
  private place(id: string, q: Square): void {
    const s = this.state.ships.get(id)!;
    s.rooms.set(String(this.uid++), newRoom(q));
    for (const p of furnish(q)) s.pieces.set(String(this.uid++), p);
    this.scatter(id, q.part, q.x, q.y);
  }
  private scatter(id: string, part: string, x: number, y: number): void {
    for (const [kind, a, b, z] of partOf(part).things ?? []) this.toss(id, kind, x * C + a, y * C + b, z);
  }
  /** Puts down a whole ship in place of what is there. With `fresh` everything gets a new number, for ships that were kept in a file. */
  private lay(id: string, snap: Snap, fresh: boolean): void {
    const s = this.state.ships.get(id)!, ids = new Map<number, number>(), of = (k: number) => { if (fresh) ids.set(k, this.uid++); return String(fresh ? ids.get(k) : k); };
    const air = new Map(fresh ? [] : [...s.pieces].map(([k, q]) => [k, q.air])), was = new Set([...s.rooms.keys(), ...s.pieces.keys()]), kept = new Set(fresh ? [] : was);
    s.rooms.clear();
    s.pieces.clear();
    for (const [k, part, x, y, color, look, loan, theme] of snap.plan.rooms) { const r = newRoom({ part, x, y }); r.color = color ?? 0; r.look = look ?? 0; r.theme = theme ?? 0; r.loan = loan ?? 0; r.owner = (loan && this.thief.loanOf(loan)?.owner) || ""; s.rooms.set(of(k), r); }
    for (const { id: k, ...q } of snap.plan.pieces) s.pieces.set(of(k), Object.assign(new Piece(), q, { air: air.get(String(k)) ?? 100 }));
    // What was stuck since then stays, as long as there is something under it.
    for (const [k, q] of [...s.stickers]) if (!s.rooms.has(String(q.to)) && !s.pieces.has(String(q.to))) s.stickers.delete(k);
    for (const q of snap.stickers) {
      const to = fresh ? ids.get(q.to) : q.to;
      if (to !== undefined && !kept.has(String(to))) stick(s, id, q.who, { ...q, to }, String(this.uid++), this.rules);
    }
  }
  /** Bots like stickers too. */
  private decorate(id: string, s: Ship): void {
    const at = new Set([...s.rooms.values()].map((p) => `${p.x},${p.y}`));
    for (const [uid, p] of s.rooms) for (const [dx, dy] of SIDES) {
      if (at.has(`${p.x + dx},${p.y + dy}`) || this.rng() < 0.6) continue;
      const along = (this.rng() - 0.5) * 1.6, wall = (C / 2 - 0.06) * 1000, all = [...START_ART, ...BAG_ART];
      stick(s, id, id, { to: Number(uid), art: all[Math.floor(this.rng() * all.length)], size: 45 + Math.floor(this.rng() * 50), turn: Math.floor(this.rng() * 24 + 244) % 256, x: Math.round(dx * wall + dy * along * 1000), y: Math.round(dy * wall + dx * along * 1000), z: Math.round(700 + this.rng() * 1300), nx: -dx * 127, ny: -dy * 127, nz: 0 }, String(this.uid++), this.rules);
    }
  }
  /** Which parts of somebody shine: painted ones, and the ones they found. */
  private shine(id: string): void {
    const s = this.state.ships.get(id);
    if (!s) return;
    s.gold.splice(0, s.gold.length, ...new Set([...this.person(id).gold, ...Object.entries(this.loot.ledger.found).filter(([, f]) => f.by === id).map(([k]) => k)]));
  }
  onAchievements(id: string, badges: Badge[]): void {
    const m = this.meta.get(id);
    if (!m || m.brain || this.single) return;
    m.badges = fromBadges(badges);
    if (m.albumReady) this.album(id);
  }
  private album(id: string): void {
    const person = this.person(id), found = this.loot.hasOpened(id);
    const progress = this.homes.awards(id, { ...fromAlbum(person.album, person.gold, found), ...this.meta.get(id)?.badges });
    this.tell(id, "album", { ...person, progress });
  }
  changed(id: string): void {
    // They are not aboard. pile() writes down what they got.
    if (!this.state.ships.has(id)) return;
    this.shine(id);
    this.album(id);
    this.save(id);
    this.saveCrates();
  }
  /** After building: nobody stands inside of anything, and nothing lies outside. */
  private rebuilt(id: string): void {
    const s = this.state.ships.get(id)!, h = this.holds.get(id)!;
    h.deck = h.trim = null;
    const d = this.deck(id)!;
    for (const [k, q] of [...s.stickers]) if (!s.rooms.has(String(q.to)) && !s.pieces.has(String(q.to))) s.stickers.delete(k);
    for (const k of h.used.keys()) if (!s.pieces.has(k.split(":")[0]) && !k.startsWith("place")) h.used.delete(k);
    for (const [k, r] of h.rolls) if (!roomAt(d, r.x, r.y)) { if (!s.things.get(k)?.by) this.lose(id, k); } else r.awake = 1;
    for (const p of this.state.players.values()) {
      if (p.ship !== id || p.on || !p.alive) continue;
      const seat = s.pieces.get(String(p.seat));
      if (seat && sitsIn(seat.what) && !seat.out) { this.sit(p, seat, d); continue; }
      p.seat = 0;
      if (isFree(d, p.x - d.ox, p.y, 0.3)) continue;
      const [x, y] = this.spot(p, d, p.x - d.ox, p.y);
      Object.assign(p, { x: Math.fround(x + d.ox), y: Math.fround(y), z: 0, vx: 0, vy: 0, vz: 0 });
    }
    this.save(id);
  }
  private sit(p: Player, seat: Piece, d: Deck): void {
    const [x, y, z] = placed(seat, [0, -0.1, 0]);
    Object.assign(p, { x: Math.fround(x + d.ox), y: Math.fround(y), z: Math.fround(Math.max(0, Math.min(1.2, z))), vx: 0, vy: 0, vz: 0 });
  }
  /**
   * Changes a ship, and takes it back when the result breaks a rule. `change` says what is wrong, "" is fine and null fails without a word.
   * Everything about building goes through here.
   */
  private change(id: string, change: (s: Ship) => string | null, quiet = false, dry = false): boolean {
    this.crane.finish(id);
    const s = this.state.ships.get(id)!, h = this.holds.get(id)!, before = this.snap(id), R = this.rules, was = bridgeOf(s), old = was && { x: was.x, y: was.y, color: was.color, look: was.look, theme: was.theme };
    let why = change(s);
    if (why === "") {
      const bridge = ensureBridge(s, () => String(this.uid++), old);
      const off = adrift(s);
      for (const k of off) s.pieces.delete(k);
      if (!bridge) why = "The bridge needs one free side, for its window.";
      else if (enginesOf(s).length > R.engines) why = `${R.engines} engines at most.`;
      else if (looseOf(s) > R.pieces) why = `A ship has ${R.pieces} pieces at most.`;
      else if (weightOf(s) > R.weight) why = `Too heavy. A ship weighs ${R.weight} kilos at most.`;
      else if (!refit(s)) why = "Then nobody can walk to every room any more.";
      else if (off.length && !quiet && !dry) this.say(id, off.length === 1 ? "Something fell off. Nothing held it any more." : `${off.length} pieces fell off. Nothing held them any more.`);
    }
    if (why !== "" || dry) {
      this.lay(id, before, false);
      h.deck = null;
      if (why && !quiet) this.say(id, why);
      return why === "";
    }
    h.before.push(before);
    if (h.before.length > BACK) h.before.shift();
    this.rebuilt(id);
    return true;
  }

  // ---------------------------------------------------------------- keeping

  private save(id: string): void {
    if (this.holds.get(id)?.bot === false) this.store?.write(id, () => this.pack(id));
  }
  /** A player can rejoin with a new, empty ship before this write runs. */
  private flush(id: string): void {
    if (!this.store || this.holds.get(id)?.bot !== false) return;
    const departing = this.pack(id);
    this.store.write(id, () => departing);
  }
  private saveCrates(): void { this.store?.write("crates", () => this.loot.ledger); }
  private snap(id: string): Snap {
    const s = this.state.ships.get(id)!, who = [...s.authors];
    return { plan: planOf(s), stickers: [...s.stickers].sort((a, b) => Number(a[0]) - Number(b[0])).map(([, q]) => ({ ...plain(q), who: who[q.by] })) };
  }
  private pack(id: string): SavedShip {
    const s = this.state.ships.get(id)!, snap = this.snap(id), designs = this.holds.get(id)!.designs, names: Record<string, string> = {};
    for (const q of [snap, ...designs].flatMap((d) => d?.stickers ?? [])) names[q.who] = this.state.names.get(q.who) ?? "";
    return { v: 1, name: this.state.players.get(id)?.name ?? "", ...snap, hull: [...s.hull], names, person: this.person(id), designs, about: about(s) };
  }
  private readSnap(o: unknown): Snap | null {
    const plan = isObject(o) ? readPlan(o.plan) : null;
    if (!plan) return null;
    const list = (o as { stickers?: unknown }).stickers;
    return { plan, stickers: (Array.isArray(list) ? list : []).slice(0, 500).flatMap((q) => { const s = isObject(q) && typeof q.who === "string" ? readSticker(q) : null; return s ? [{ ...s, who: (q as { who: string }).who }] : []; }) };
  }
  /** Checks a saved ship. Whatever is wrong with it is left out. */
  private read(o: unknown): SavedShip | null {
    const snap = this.readSnap(o);
    if (!snap || !isObject(o)) return null;
    const hull = Array.isArray(o.hull) ? o.hull.slice(0, 2).map((a) => (Number.isInteger(a) && a >= 0 && a < 65536 ? (a as number) : 0)) : [];
    const person = personOf(o), designs = Array.isArray(o.designs) ? o.designs : [];
    return { v: 1, name: "", ...snap, hull, names: isObject(o.names) ? (o.names as Record<string, string>) : {}, person, designs: Array.from({ length: DESIGNS }, (_, i) => this.readSnap(designs[i])) };
  }

  // ---------------------------------------------------------------- loose things

  /** Adds a loose thing. The oldest bottle, plunger or egg makes room for it. */
  private toss(ship: string, kind: ThingKind, x: number, y: number, z: number, v?: [number, number, number]): string {
    const s = this.state.ships.get(ship)!, t = new Thing(), id = String(this.uid++);
    if (s.things.size >= THINGS_MAX) {
      const old = [...s.things].filter(([, q]) => !q.by && ["bottle", "plunger", "egg", "cake"].includes(q.kind))[0] ?? [...s.things].find(([, q]) => !q.by);
      if (old) this.lose(ship, old[0]);
    }
    Object.assign(t, { kind, x: cm(x), y: cm(y), z: cm(z), by: "" });
    s.things.set(id, t);
    this.holds.get(ship)!.rolls.set(id, rollOf(x, y, z, v));
    return id;
  }
  private lose(ship: string, id: string): void { this.state.ships.get(ship)?.things.delete(id); this.holds.get(ship)?.rolls.delete(id); }
  thing(id: string, kind: string): void {
    if (!this.state.ships.has(id) || !Object.hasOwn(THINGS, kind)) return;
    const all = spots(this.deck(id)!), [x, y] = all[Math.floor(this.rng() * all.length)] ?? [0, 0];
    this.toss(id, kind as ThingKind, x, y, 1);
  }
  private give(id: string, p: Player, kind: ThingKind): void {
    if (p.holds || p.grip) return this.say(id, "Your hands are full. Throw it first.");
    const d = this.deck(p.ship)!;
    this.hold(id, p, this.toss(p.ship, kind, p.x - d.ox, p.y, p.z + 1));
  }
  private hold(id: string, p: Player, thing: string): void { p.glove = false; this.state.ships.get(p.ship)!.things.get(thing)!.by = id; p.holds = thing; }
  private drop(p: Player, ship: string, speed = 0): void {
    const d = this.deck(ship), t = this.state.ships.get(ship)?.things.get(p.holds), r = this.holds.get(ship)?.rolls.get(p.holds), c = Math.cos(p.pitch);
    p.holds = "";
    if (!t || !r || !d) return;
    const side = [Math.cos(p.aim), Math.sin(p.aim)];
    t.by = "";
    Object.assign(r, rollOf(p.x - d.ox + side[0] * 0.5, p.y + side[1] * 0.5, p.z + 1.25, [side[0] * c * speed + p.vx, side[1] * c * speed + p.vy, Math.sin(p.pitch) * speed + speed * 0.12]));
    // Never through a wall.
    if (!roomAt(d, r.x, r.y)) { r.x = p.x - d.ox; r.y = p.y; }
  }

  // ---------------------------------------------------------------- orders

  order(id: string, o: unknown): boolean {
    const p = this.state.players.get(id), m = this.meta.get(id);
    if (!p || !m || !isObject(o) || typeof o.k !== "string" || m.orders < 1) return false;
    m.orders--;
    if (o.k === "again" || o.k === "ships") return this.derby.order(id, o.k);
    if (!this.derby.may(o.k) || (o.k === "display" && (this.single || this.mode.derby))) return false;
    const home = this.homes.order(id, p, o);
    if (home !== null) return home;
    // Building, crates and the hull also work from the menu.
    const own = this.state.ships.get(id)!, no = (text: string) => { if (text) this.say(id, text); return false; };
    if (["add", "remove", "shake", "put", "set", "drop", "paint", "keep", "load"].includes(o.k)) this.crane.finish(id);
    switch (o.k) {
      case "mine":
        m.albumReady = true;
        this.album(id);
        this.tellDesigns(id);
        this.toys.came(id);
        return true;
      // Somebody who comes for a visit from another game, and does not have to find their way through the menu.
      case "board":
        if (o.prizes && (this.mode.derby || this.derby.on)) return false;
        if (this.state.phase === "lobby" && this.derby.on) this.setMode(this.hangout);
        if (this.state.phase === "lobby") this.startMatch();
        if (!p.inGame) this.enter(id);
        if (o.home && this.derby.on) this.say(id, "Everybody races now. The planets are open again after this.");
        else if (typeof o.home === "string" && o.home) { this.homes.wake(id); if (this.homes.visit(id, o.home)) return true; }
        if (p.ship !== id || p.on) this.board(id, id);
        return true;
      case "add": return isPart(o.part) && Number.isInteger(o.x) && Number.isInteger(o.y) && this.addPart(id, own, o.part, o.x as number, o.y as number);
      case "remove": return this.removePart(id, own, o.x, o.y);
      case "move": { const ok = this.crane.start(id, o); this.holds.get(id)!.deck = null; return ok; }
      case "shake":
        if (!this.change(id, (s) => {
          s.rooms.clear();
          s.pieces.clear();
          for (const q of shake(this.rng, PART_IDS.filter((p) => this.loot.mayUse(id, p)), this.rules)) this.place(id, q);
          return "";
        })) return false;
        this.emit({ k: "shaken", ship: id });
        return true;
      case "put": case "set": return this.putPiece(id, own, o);
      case "drop": {
        const p = own.pieces.get(String(o.id));
        if (!p) return false;
        if (isFixed(p.what)) return no("That belongs to the bridge. Every ship needs it.");
        if (isSeat(p.what) && !p.out) return no("Your seat stays. Pick another seat to swap it.");
        return this.change(id, (s) => { s.pieces.delete(String(o.id)); return ""; });
      }
      case "paint": {
        const r = own.rooms.get(String(o.id));
        if (!r || !PAINT[o.color as number]?.concat("x") || !MATERIALS[o.look as number] || !THEMES[(o.theme ?? 0) as number]) return false;
        return this.change(id, () => { r.color = o.color as number; r.look = o.look as number; if (o.theme !== undefined) r.theme = o.theme as number; return ""; });
      }
      case "back": {
        if (this.crane.stop(id)) { this.holds.get(id)!.deck = null; return true; }
        const h = this.holds.get(id)!, last = h.before.pop();
        if (!last) return no("Nothing to undo.");
        this.lay(id, last, false);
        this.rebuilt(id);
        this.emit({ k: "shaken", ship: id });
        return true;
      }
      case "keep": case "load": {
        const h = this.holds.get(id)!, n = o.n as number;
        if (!Number.isInteger(n) || n < 0 || n >= DESIGNS) return false;
        if (o.k === "keep") {
          // A design is yours, so a stolen room in it is only a room like that.
          if ([...own.rooms.values()].some((r) => r.loan && !this.loot.mayUse(id, r.part as PartId))) return no("There is a stolen part in it that you don't have. Give it back first.");
          const d = this.snap(id);
          h.designs[n] = { ...d, plan: { ...d.plan, rooms: d.plan.rooms.map((r) => (r[7] ? [...r.slice(0, 6), 0, r[7]] : r.slice(0, 6)) as typeof r) } };
          this.save(id); this.tellDesigns(id); this.say(id, `Kept as design ${n + 1}.`); return true; }
        const d = h.designs[n];
        if (!d) return no("There is no design here yet.");
        if (!this.change(id, () => { this.lay(id, d, true); return ""; })) return false;
        this.emit({ k: "shaken", ship: id });
        return true;
      }
      case "hull": {
        if ((o.side !== 0 && o.side !== 1) || !this.owns(id, o.art, true)) return false;
        own.hull[o.side] = o.art as number;
        this.save(id);
        return true;
      }
      case "clean": {
        const n = clean(own, id);
        this.save(id);
        this.emit({ k: "clean", ship: id, id });
        this.say(id, n ? `${n} ${n === 1 ? "sticker is" : "stickers are"} gone.` : "There are no stickers from guests.");
        return true;
      }
      case "undo": {
        const last = m.stuck.pop();
        if (!last) return no("Nothing to take off.");
        this.state.ships.get(last[0])?.stickers.delete(last[1]);
        this.save(last[0]);
        this.emit({ k: "undo", ship: last[0], id });
        return true;
      }
      case "wipe": p.worn.splice(0, p.worn.length); return true;
    }
    if (o.k === "calm") { p.calm = o.on === true; if (p.calm) this.glove.free(id); return true; }
    if (!p.alive || (p.held && o.k !== "visit" && o.k !== "home" && o.k !== "answer")) return false;
    const ship = this.state.ships.get(p.ship)!, d = this.deck(p.ship)!, h = this.holds.get(p.ship)!, near = (x: number, y: number, r = REACH) => Math.hypot(p.x - d.ox - x, p.y - y) < r;
    switch (o.k) {
      case "stick": {
        const s = readSticker(o), on = s && this.onto(ship, s);
        if (!s || !on || p.on || !this.owns(id, s.art) || !near(on[0], on[1], 9)) return false;
        const got = stick(ship, p.ship, id, s, String(this.uid++), this.rules);
        if (!got) return no("There are only stickers of the owner here. You can't push those out.");
        this.state.names.set(id, p.name);
        m.stuck.push([p.ship, got]);
        if (m.stuck.length > UNDO) m.stuck.shift();
        this.save(p.ship);
        this.emit({ k: "stick", ship: p.ship, id, s: got });
        return true;
      }
      case "peel": {
        const s = typeof o.id === "string" && !p.on ? ship.stickers.get(o.id) : undefined;
        if (!s) return false;
        if (p.ship !== id && ship.authors[s.by] !== id) return no("Only whoever stuck it, or the owner of the ship, can take that off.");
        ship.stickers.delete(o.id as string);
        this.save(p.ship);
        this.emit({ k: "peel", ship: p.ship, id, s: o.id as string, art: s.art, size: s.size });
        return true;
      }
      case "wear": return this.wear(id, p, o);
      case "pilot": {
        const [uid, seat] = [...ship.pieces].find(([, q]) => isSeat(q.what) && !q.out) ?? [], at = this.deck(p.ship);
        if (!seat || !at || p.on || this.steers(p)) return false;
        const from = { x: p.x, y: p.y }, [x, y] = placed(seat, [0, 0, 0]);
        Object.assign(p, { x: Math.fround(x + at.ox), y: Math.fround(y) });
        if (this.use(id, p, ship, h, Number(uid), (pieceOf(seat.what).uses ?? []).findIndex((u) => u.does === "sit"))) return true;
        Object.assign(p, from);
        return false;
      }
      case "bridge": {
        if (p.ship !== id || p.on) this.board(id, id);
        const own = this.state.ships.get(id)!, r = bridgeOf(own), at = this.deck(id)!;
        if (!r) return false;
        // In the doorway when there is one, so that you see the table, the window and the screen at once.
        const all = [...own.rooms.values()], b = turnOfBow(r, all) * Math.PI * 2, dx = Math.round(Math.sin(b)), dy = -Math.round(Math.cos(b)), far = all.some((q) => q.x === r.x + dx && q.y === r.y + dy) ? 1.46 : 1.36, [x, y] = this.spot(p, at, r.x * C + dx * far, r.y * C + dy * far);
        Object.assign(p, { seat: 0, x: Math.fround(x + at.ox), y: Math.fround(y), z: 0, vx: 0, vy: 0, vz: 0, ground: true, aim: b + Math.PI / 2, pitch: 0.16, tumble: false, dance: false });
        return true;
      }
      case "visit": {
        if (typeof o.id !== "string" || !this.state.ships.has(o.id)) return no("That ship is not here.");
        this.board(id, o.id);
        this.emit({ k: "came", id, ship: o.id });
        this.sweep();
        return true;
      }
      case "home": return this.order(id, { k: "visit", id });
      case "use": return !p.on && Number.isInteger(o.id) && Number.isInteger(o.n) && this.use(id, p, ship, h, o.id as number, o.n as number);
      case "answer": return this.answer(id, p);
      case "stand": return this.stand(id, p, d);
      case "grab": {
        const t = typeof o.id === "string" ? ship.things.get(o.id) : undefined, r = h.rolls.get(o.id as string);
        if (!t || !r || t.by || p.holds || p.grip || p.on || !near(r.x, r.y, REACH + 0.6)) return false;
        this.hold(id, p, o.id as string);
        return true;
      }
      case "throw":
        if (p.glove) return this.glove.throw(id);
        if (!p.holds) return false;
        this.drop(p, p.ship, this.rules.throwSpeed);
        this.emit({ k: "throw", id });
        return true;
      case "claim": return this.thief.claim(id, p);
      case "glove": return this.glove.use(id, o.id);
      case "go": case "land": {
        const to = o.k === "land" ? nearest(ship, this.content.flight.main.near, this.homes.berths) : Number(o.to);
        if (!this.steers(p) && p.ship !== id) return no("Only the pilot and the owner can do that.");
        if (!placeAt(this.state, to)) return no("There is nothing to land on here.");
        if (!enginesOf(ship).length) return no("This ship has no engine on the outside. Add one first.");
        if (ship.at !== to) { ship.goes = to; ship.at = 0; }
        return true;
      }
      case "out": {
        if (!ship.at || p.on) return no("Land first.");
        const place = PLACES[ship.at - 1];
        if (!place) { this.homes.arrive(id, p, ship.at); return true; }
        this.glove.free(id);
        p.tumble = false;
        if (p.holds) this.drop(p, p.ship);
        land(p, place, this.rng() * 0.8 - 0.4);
        Object.assign(p, { on: ship.at, dance: false });
        for (const f of ["x", "y", "z", "fx", "fy", "fz"] as const) p[f] = Math.fround(p[f]);
        this.say(id, place.hello);
        return true;
      }
      case "in":
        if (!p.on) return false;
        this.board(id, p.ship);
        this.emit({ k: "came", id, ship: p.ship });
        return true;
      case "touch": return p.on > 0 && Number.isInteger(o.n) && this.touch(id, p, o.n as number);
    }
    return false;
  }
  /** Sticks something on somebody. Whoever wants to be left alone is, except by themselves. */
  private wear(id: string, p: Player, o: Record<string, unknown>): boolean {
    const q = typeof o.id === "string" ? this.state.players.get(o.id) : undefined, whole = (v: unknown, m: number) => typeof v === "number" && Math.abs(v) <= m;
    if (!q?.alive || !this.owns(id, o.art) || (o.art as number) > 65535 || (q !== p && (q.ship !== p.ship || q.on !== p.on || Math.hypot(q.x - p.x, q.y - p.y, q.z - p.z) > 4))) return false;
    if (q !== p && q.calm) { this.say(id, `${q.name} wants to be left alone.`); return false; }
    if (![o.x, o.y, o.z].every((v) => whole(v, 2500)) || ![o.nx, o.ny, o.nz].every((v) => whole(v, 127)) || (o.on !== 0 && o.on !== 1) || !whole(o.turn, 255) || !whole(o.size, 60) || (o.size as number) < 8) return false;
    const w = new Worn();
    for (const f of ["art", "size", "turn", "x", "y", "z", "nx", "ny", "nz", "on"] as const) w[f] = Math.round(o[f] as number);
    w.by = p.name;
    if (q.worn.length >= WORN) q.worn.shift();
    q.worn.push(w);
    this.emit({ k: "wear", id: o.id as string, by: id });
    if (q !== p && !q.bot) this.say(o.id as string, `${p.name} stuck something on you.`);
    return true;
  }
  /** Has somebody this sticker? */
  private owns(id: string, art: unknown, none = false): boolean { return (none && art === 0) || (Number.isInteger(art) && (this.person(id).album.includes(art as number) || FREE_ART.includes(art as number) || !!this.meta.get(id)?.brain)); }

  /** Another game has something to say. See "What other games can ask" in the README. */
  onSay(from: string, id: string, what: unknown): unknown {
    if (isObject(what) && what.k === "news") return this.homes.hear(what);
    if (isObject(what) && what.k === "loot") return typeof what.id === "string" ? this.pile(what.id, { open: what.open === true, pick: Number.isInteger(what.pick) ? (what.pick as number) : undefined }) : null;
    if (isObject(what) && what.k === "played") return this.matched(id, what as unknown as Played);
    if (!isObject(what) || what.k !== "chapter" || !Array.isArray(what.ranking)) return null;
    const ranking = [...new Set(what.ranking.filter((p): p is string => typeof p === "string" && p !== "" && p.length < 80))].slice(0, 32);
    if (this.loot.chapter(`${from}:${id}`, ranking)) {
      const names = isObject(what.names) ? what.names : {};
      this.known(Object.fromEntries(ranking.map((p) => [p, typeof names[p] === "string" ? (names[p] as string).slice(0, 20) : this.toys.nameOf(p)])));
      this.outings.laws(what.laws);
      this.came(ranking);
      this.saveCrates();
    }
    return { ships: Object.fromEntries(ranking.map((p) => [p, this.about(p)])) };
  }
  /** Keeps what people are called who may never have been here. */
  private known(names: Record<string, string>): void { this.loot.ledger.names = { ...this.loot.ledger.names, ...names }; }
  /** The front door says that a match of some game is over, best first. */
  private matched(id: string, { game, seconds, players }: Played): boolean {
    if (!this.loot.match(id, game, seconds, players)) return false;
    this.known(Object.fromEntries(players.map((p) => [p.id, p.name.slice(0, 20)])));
    this.came(players.map((p) => p.id));
    this.saveCrates();
    for (const p of players) if (this.state.players.has(p.id)) this.tell(p.id, "loot", this.loot.pile(p.id));
    return true;
  }
  /** What somebody's ship is like. Whoever never came here has the ship that everybody starts with. */
  private about(id: string): About {
    const s = this.state.ships.get(id), saved = s ? null : (this.store?.read(id) as SavedShip | null);
    if (s) return about(s);
    if (isObject(saved?.about) && isObject(saved.about.perks)) return saved.about;
    const first = new Ship();
    for (const q of FIRST_SHIP) { first.rooms.set(String(first.rooms.size), newRoom(q)); for (const p of furnish(q)) first.pieces.set(String(first.pieces.size), p); }
    ensureBridge(first, () => String(first.rooms.size + first.pieces.size + 1));
    return about(first);
  }

  /**
   * Somebody looks at their pile, opens it, or picks a part. They don't have to be aboard for that: the page of any game can ask, through the front door.
   */
  private pile(id: string, { open, pick }: LootAsk): Opened {
    const away = !this.state.ships.has(id), saved = away ? this.store?.read(id) : null;
    if (away) this.people.set(id, personOf(saved));
    const got = [...(open ? this.loot.open(id) : []), ...(pick === undefined ? [] : this.loot.pick(id, pick))];
    if (away) {
      const person = this.person(id);
      this.people.delete(id);
      if (got.length) this.store?.write(id, () => ({ ...(isObject(saved) ? saved : {}), person }));
    }
    if (got.length || open) this.saveCrates();
    return { ...this.loot.pile(id), got, offer: this.loot.offered(id) };
  }
  /** Somebody got a part out of a box. The others aboard may know. */
  found(id: string, part: PartId): void {
    const name = this.state.players.get(id)?.name || this.toys.nameOf(id);
    for (const k of this.here()) if (k !== id && name) this.say(k, `${name} got the ${partOf(part).name.toLowerCase()} out of a loot box!`);
  }

  /** Remembers who came last. On your own there is no last place. */
  private came(ranking: string[]): void { if (ranking.length > 1) this.toys.last((this.loot.ledger.last = ranking[ranking.length - 1])); }

  /** Where a sticker is on a ship, or null when there is nothing under it. */
  private onto(ship: Ship, s: StickerData): [number, number] | null {
    const r = ship.rooms.get(String(s.to)), p = ship.pieces.get(String(s.to)), at = [s.x / 1000, s.y / 1000, s.z / 1000] as [number, number, number];
    if (r) return Math.abs(at[0]) < 1.7 && Math.abs(at[1]) < 1.7 && at[2] > -0.1 ? [r.x * C + at[0], r.y * C + at[1]] : null;
    return p ? (placed(p, at).slice(0, 2) as [number, number]) : null;
  }
  private addPart(id: string, own: Ship, part: PartId, x: number, y: number): boolean {
    const why = this.loot.mayUse(id, part) ? whyNot(own, part, x, y, this.rules) : "You don't have this part yet. It comes out of a crate.";
    if (why) { this.say(id, why); return false; }
    if (partOf(part).kind !== "seat") {
      if (!this.change(id, () => { this.place(id, { part, x, y }); return ""; })) return false;
      this.emit({ k: "built", ship: id, x, y });
      return true;
    }
    const seat = [...own.pieces.values()].find((p) => !p.out && isSeat(p.what))!, [rx, ry] = [Math.round(seat.x / 1000 / C), Math.round(seat.y / 1000 / C)];
    if (!this.change(id, (s) => {
      const room = [...s.rooms.values()].find((r) => r.x === rx && r.y === ry);
      seat.what = part;
      if (room && partOf(room.part).kind === "seat") room.part = part;
      return "";
    })) return false;
    this.scatter(id, part, rx, ry);
    this.emit({ k: "built", ship: id, x: rx, y: ry });
    return true;
  }
  private removePart(id: string, own: Ship, x: unknown, y: unknown): boolean {
    const hit = [...own.rooms].find(([, p]) => p.x === x && p.y === y);
    if (!hit) return false;
    if (hit[1].part === "bridge") { this.say(id, "Every ship needs its bridge. You can move it, though."); return false; }
    const seat = [...own.pieces.values()].find((p) => !p.out && isSeat(p.what))!, home = [...own.rooms.values()].find((r) => r.x === Math.round(seat.x / 1000 / C) && r.y === Math.round(seat.y / 1000 / C));
    if (hit[1] === home) { this.say(id, "Your seat stays. Pick another seat to swap it."); return false; }
    let gone = 0;
    if (!this.change(id, (s) => {
      const still = new Set(connected([...s.rooms.values()].filter((r) => r !== hit[1]), home)), fold = new Set<string>();
      for (const [k, r] of [...s.rooms]) if (!still.has(r)) { s.rooms.delete(k); fold.add(`${r.x},${r.y}`); }
      gone = fold.size;
      // Furniture goes with its room, and so does what stands on its roof.
      for (const [k, p] of [...s.pieces]) if (fold.has(`${Math.round(p.x / 1000 / C)},${Math.round(p.y / 1000 / C)}`)) s.pieces.delete(k);
      return "";
    })) return false;
    this.emit({ k: "folded", ship: id, x: hit[1].x, y: hit[1].y });
    if (gone > 1) this.say(id, `${gone} rooms are gone. Nothing held them any more.`);
    return true;
  }
  /** Puts down a piece, or changes one. */
  private putPiece(id: string, own: Ship, o: Record<string, unknown>): boolean {
    const now = o.k === "set" ? own.pieces.get(String(o.id)) : undefined, want: Placing | null = o.k === "set" && !now ? null : readPiece(o, now && plainPiece(now));
    if (!want) return false;
    const need = partNeeded(want.what), no = (text: string) => { this.say(id, text); return false; };
    if (now && isFixed(now.what)) return no("That belongs to the bridge. It stays there.");
    if (need && (!now || now.what !== want.what) && !this.loot.mayUse(id, need)) return no("You don't have this part yet. It comes out of a crate.");
    const [, , mid] = rotate(turnOf(want), [0, 0, 0.1]), z = want.z / 1000 + mid, room = isInside(own, want.x / 1000, want.y / 1000, z);
    if (!want.out && !room) return no("That is not in a room.");
    if (want.out && z > 0.1 && z < 2.6 && isInside(own, want.x / 1000, want.y / 1000, z, 0.3)) return no("That is inside a room.");
    let key = now ? String(o.id) : "";
    const ok = this.change(id, (s) => {
      if (isSeat(want.what) && !want.out) for (const [k, p] of [...s.pieces]) if (p !== now && isSeat(p.what) && !p.out) { if (now) return "One seat is enough."; key = k; }
      if (now && isSeat(now.what) && !now.out && (want.out || !isSeat(want.what))) return "Your seat stays inside.";
      const p = s.pieces.get(key) ?? new Piece(), moved = !now || (["x", "y", "z", "qx", "qy", "qz", "qw", "size", "flip", "out"] as const).some((f) => now[f] !== want[f]);
      Object.assign(p, want);
      if (moved) p.auto = 0;
      key ||= String(this.uid++);
      s.pieces.set(key, p);
      if (want.out && adrift(s).includes(key)) return "It has to touch your ship.";
      return "";
    });
    if (ok && o.k === "put") this.emit({ k: "put", ship: id, id: Number(key) });
    return ok;
  }
  private tellDesigns(id: string): void { this.tell(id, "designs", this.holds.get(id)!.designs.map((d) => (d ? { rooms: d.plan.rooms.length, pieces: d.plan.pieces.length, stickers: d.stickers.length, squares: d.plan.rooms.map((r) => [r[2], r[3], r[1]]) } : null))); }

  // ---------------------------------------------------------------- using things

  private use(id: string, p: Player, ship: Ship, h: Hold, uid: number, n: number): boolean {
    const piece = ship.pieces.get(String(uid)), use = piece && !piece.out ? pieceOf(piece.what).uses?.[n] : undefined, d = this.deck(p.ship)!;
    if (!piece || !use) return false;
    const k = piece.size / 100, [x, y] = placed(piece, [use.x, use.y, use.z]), away = [p.x - d.ox - x, p.y - y], l = Math.hypot(...away) || 1;
    if (l > REACH + k * 0.3) return false;
    const key = `${uid}:${n}`, times = h.used.get(key) ?? 0, aboard = [...this.state.players.values()].filter((q) => q.alive && q.ship === p.ship && !q.on);
    let v = times, say: string | undefined;
    switch (use.does) {
      // These open something on your own screen.
      case "map": case "mirror": case "trophies": break;
      case "sit": case "helm": {
        const other = [...this.state.players].find(([k2, q]) => k2 !== id && q.alive && q.ship === p.ship && q.seat === uid);
        if (other) {
          if (p.ship !== id) { this.say(id, use.does === "sit" ? `${other[1].name} is flying already.` : `${other[1].name} sits there already.`); return false; }
          this.stand(other[0], other[1], d);
          this.say(other[0], use.does === "sit" ? "The owner wants to fly." : "The captain wants to sit there.");
        }
        const [fx, fy] = rotate(turnOf(piece), [0, 1, 0]);
        this.glove.free(id);
        p.tumble = false;
        this.sit(p, piece, d);
        Object.assign(p, { seat: uid, aim: Math.abs(fx) + Math.abs(fy) > 0.1 ? Math.atan2(fy, fx) : Math.PI / 2, pitch: 0, ground: true, dance: false });
        break;
      }
      case "boost": h.motion.boost = this.content.flight.main.boost; break;
      case "foam": if (times % 4 === 3) h.motion.boost = this.content.flight.main.boost * 1.5; break;
      case "brake": Object.assign(h.motion, STILL()); ship.goes = 0; break;
      case "toggle": piece.on = !piece.on; v = piece.on ? 0 : 1; this.save(p.ship); break;
      case "dance": for (const q of aboard) if (!q.seat) q.dance = true; break;
      case "pet":
        // A sheep with a bell doesn't kick.
        if (times % 4 === 3 && !(this.person(p.ship).perks & PERKS.bell)) Object.assign(p, { vx: Math.fround((away[0] / l) * 7), vy: Math.fround((away[1] / l) * 7), vz: 3.5, ground: false });
        else if (times % 4 === 3) v = times + 1;
        break;
      case "blow":
        for (const r of h.rolls.values()) { const dx = r.x - x, dy = r.y - y, q = Math.hypot(dx, dy) || 1, f = 14 / (1 + q * 0.4); wake(r, (dx / q) * f + (this.rng() - 0.5) * 3, (dy / q) * f + (this.rng() - 0.5) * 3, 2 + this.rng() * 3); }
        for (const q of aboard) { const dx = q.x - d.ox - x, dy = q.y - y, far = Math.hypot(dx, dy) || 1; if (far < 3 && !q.seat) Object.assign(q, { vx: Math.fround(q.vx + (dx / far) * 5), vy: Math.fround(q.vy + (dy / far) * 5) }); }
        break;
      case "bottle": this.give(id, p, "bottle"); break;
      case "egg": this.give(id, p, "egg"); break;
      case "photo": { const art = photoOf(p.paint ? p.paint - 1 : p.color, Math.floor(this.rng() * FACES)); for (const [k2, q] of this.state.players) if (aboard.includes(q)) this.made(k2, art); break; }
      case "copy": this.made(id, printOf(p.paint ? p.paint - 1 : p.color)); break;
      case "wash": {
        const all = [...this.state.players.values()].map((q) => q.color).filter((c) => c !== p.color && c !== p.paint - 1), m = this.meta.get(id)!;
        if (!all.length) { this.say(id, "There is nobody to swap with. You are only clean now."); break; }
        p.paint = all[Math.floor(this.rng() * all.length)] + 1;
        m.washed = this.rules.washed;
        this.say(id, `You are ${[...this.state.players.values()].find((q) => q.color === p.paint - 1)!.name} now, more or less.`);
        break;
      }
      case "call": this.ring(id, p, uid); break;
      case "launch": {
        const ships = [...this.state.ships.keys()].filter((s) => s !== p.ship && this.state.players.has(s)), full = ships.filter((s) => [...this.state.players.values()].some((q) => q.alive && q.ship === s && !q.on)), from = full.length ? full : ships;
        if (!from.length) { this.say(id, "There is no other ship to land in."); return false; }
        const to = from[Math.floor(this.rng() * from.length)], who = this.toys.aimed(piece, p.ship, id), q = this.state.players.get(who)!, name = this.state.players.get(to)!.name;
        h.used.set(key, times + 1);
        this.emit({ k: "use", ship: p.ship, piece: uid, n, id, v });
        this.board(who, to);
        // Low enough for the ceiling.
        const a = this.rng() * Math.PI * 2;
        Object.assign(q, { z: 0.5, vx: Math.fround(Math.cos(a) * 4), vy: Math.fround(Math.sin(a) * 4), vz: 1, ground: false });
        this.emit({ k: "came", id: who, ship: to });
        this.say(who, who === id ? `You land in the ship of ${name}.` : `${p.name} fires you into the ship of ${name}.`);
        if (who !== id) this.say(id, `Goodbye, ${q.name}.`);
        this.sweep();
        return true;
      }
      case "plunge": {
        const at = placed(piece, [0, 0.8, 1.05]), v3 = rotate(turnOf(piece), [(this.rng() - 0.5) * 2, 17, 1.5]);
        this.toss(p.ship, "plunger", at[0], at[1], at[2], v3);
        break;
      }
      default: say = this.toys.use(use.does, { id, p, piece, aboard, times });
    }
    h.used.set(key, times + 1);
    this.emit({ k: "use", ship: p.ship, piece: uid, n, id, v, ...(say ? { say } : {}) });
    return true;
  }
  /** Puts a sticker that was made in the game in an album. */
  private made(id: string, art: number): boolean {
    const album = this.person(id).album;
    if (this.meta.get(id)?.brain || album.includes(art)) return false;
    album.push(art);
    this.album(id);
    this.save(id);
    return true;
  }
  /** The car wash is free, so it sticks something on the outside. One per ship. */
  private advert(id: string): boolean {
    const s = this.state.ships.get(id)!, art = FOUND_ART[4], by = "the-car-wash", w = wallFor(s, this.rng);
    if (!w || [...s.stickers.values()].some((q) => q.art === art && s.authors[q.by] === by)) return false;
    this.state.names.set(by, "The car wash");
    const out = (C / 2 + 0.12) * 1000, side = 850; // next to the window
    const ok = stick(s, id, by, { to: w.room, art, size: 92, turn: 0, x: Math.round(w.dx * out + w.dy * side), y: Math.round(w.dy * out + w.dx * side), z: 660, nx: w.dx * 127, ny: w.dy * 127, nz: 0 }, String(this.uid++), this.rules);
    this.save(id);
    return ok !== "";
  }
  /** Calls somebody on another ship. People go before bots. Nobody comes without wanting to. */
  private ring(id: string, p: Player, box: number): void {
    const free = [...this.state.players].filter(([k, q]) => k !== id && q.alive && !q.on && !q.seat && q.ship !== p.ship && !q.call), people = free.filter(([, q]) => !q.bot), list = people.length ? people : free;
    if (!list.length) { this.say(id, "Nobody picks up."); return; }
    const [k, q] = list[Math.floor(this.rng() * list.length)];
    this.meta.get(k)!.call = { by: id, ship: p.ship, box, left: this.meta.get(k)!.brain ? 2 : this.rules.ring };
    q.call = id;
    this.say(id, `You call ${q.name}.`);
  }
  private answer(id: string, p: Player): boolean {
    const m = this.meta.get(id)!, c = m.call, box = c && this.state.ships.get(c.ship)?.pieces.get(String(c.box));
    m.call = null; p.call = "";
    if (!c || !box) return false;
    this.board(id, c.ship);
    const d = this.deck(c.ship)!, [x, y] = this.spot(p, d, ...(placed(box, [0, 1, 0]).slice(0, 2) as [number, number]));
    Object.assign(p, { x: Math.fround(x + d.ox), y: Math.fround(y) });
    this.emit({ k: "came", id, ship: c.ship });
    this.say(c.by, `${p.name} steps out of the phone box.`);
    this.sweep();
    return true;
  }
  /** Phones stop ringing, and colours wash out. */
  private wait(dt: number): void {
    for (const [id, m] of this.meta) {
      const p = this.state.players.get(id)!;
      if (m.washed > 0 && (m.washed -= dt) <= 0) { m.washed = 0; p.paint = 0; }
      if (!m.call || (m.call.left -= dt) > 0) continue;
      if (m.brain && p.alive && !p.on && !p.seat && this.answer(id, p)) continue;
      if (m.call) this.say(m.call.by, `${p.name} does not pick up.`);
      m.call = null; p.call = "";
    }
  }
  /** A gnome only moves when somebody is aboard, and nobody looks at where it is or where it goes. */
  private gnomes(): void {
    for (const [id, s] of this.state.ships) for (const g of s.pieces.values()) {
      if (!roams(g.what) || g.out || this.rng() < 0.5) continue;
      const d = this.deck(id)!, crew = [...this.state.players.values()].filter((p) => p.alive && p.ship === id && !p.on), x = g.x / 1000, y = g.y / 1000;
      const sees = (p: Player, a: number, b: number) => { const dx = a - (p.x - d.ox), dy = b - p.y, l = Math.hypot(dx, dy) || 1; return (dx * Math.cos(p.aim) + dy * Math.sin(p.aim)) / l > 0.4; };
      const watched = (a: number, b: number) => crew.some((p) => sees(p, a, b) || Math.hypot(a - (p.x - d.ox), b - p.y) < 0.8);
      if (!crew.length || crew.some((p) => sees(p, x, y))) continue;
      const list = spots(d, 0.3).filter(([a, b]) => Math.hypot(a - x, b - y) < 2.6 && Math.hypot(a - x, b - y) > 0.3 && !watched(a, b));
      if (!list.length) continue;
      const [a, b] = list[Math.floor(this.rng() * list.length)], near = crew.reduce((m, p) => (Math.hypot(p.x - d.ox - a, p.y - b) < Math.hypot(m.x - d.ox - a, m.y - b) ? p : m));
      const turn = spun(Math.atan2(near.y - b, near.x - d.ox - a) - Math.PI / 2).map((v) => Math.round(v * UNIT));
      Object.assign(g, { x: Math.round(a * 1000), y: Math.round(b * 1000), z: 0, qx: turn[0], qy: turn[1], qz: turn[2], qw: turn[3] });
    }
  }
  private stand(id: string, p: Player, d: Deck): boolean {
    if (!p.seat) return false;
    const ship = this.state.ships.get(p.ship)!, seat = ship.pieces.get(String(p.seat)), [x, y] = this.spot(p, d, ...(seat && !isSeat(seat.what) ? (placed(seat, [-0.7, -0.2, 0]).slice(0, 2) as [number, number]) : entry(ship))), m = this.meta.get(id)!;
    Object.assign(p, { seat: 0, x: Math.fround(x + d.ox), y: Math.fround(y), z: 0 });
    m.go = false; m.lean = 0;
    return true;
  }
  /** Something on a planet. */
  private touch(id: string, p: Player, n: number): boolean {
    const place = PLACES[p.on - 1], u = place.uses[n], l = Math.hypot(p.x, p.y, p.z) || 1, me = this.person(id), used = p.on >= LOST ? this.outings.used : this.holds.get(p.ship)!.used;
    if (!u || Math.acos(Math.min(1, (p.x * u.at[0] + p.y * u.at[1] + p.z * u.at[2]) / l)) * place.r > REACH + 0.6) return false;
    const key = `place${p.on}:${n}`, v = used.get(key) ?? 0;
    used.set(key, v + 1);
    if (u.does === "bell") this.perk(id, p, PERKS.bell);
    if (u.does === "button") for (const q of this.state.players.values()) if (q.on === p.on) { q.vz = 6; q.ground = false; }
    if (u.does === "box" && me.box <= this.state.session) {
      me.box = this.state.session + 1;
      this.loot.bags(id, 1); this.saveCrates();
      this.tell(id, "loot", this.loot.pile(id));
      this.say(id, "A bag! Open it whenever you like.");
      return true;
    }
    const say = p.on >= LOST ? this.outings.use(id, p, u, v) : "";
    this.emit({ k: "touch", on: p.on, n, id, v, ...(say ? { say } : {}) });
    return true;
  }
  private perk(id: string, p: Player, perk: number): void { this.person(id).perks |= perk; p.perks = this.person(id).perks; this.save(id); }

  // ---------------------------------------------------------------- every step

  apply(id: string, cmd: Command, dt: number): void {
    const p = this.state.players.get(id), m = this.meta.get(id);
    if (!p || !m || !p.alive) return;
    if (this.derby.on) return this.derby.steer(id, cmd);
    if (this.steers(p) && !this.frozen) { m.go = cmd.my > 0.3; m.lean = cmd.mx; }
    if (p.dance && (Math.hypot(cmd.mx, cmd.my) > 0.3 || cmd.jump)) p.dance = false;
    const on = p.on, up = p.vz, world: MoveWorld = { rules: this.rules, frozen: this.frozen, deck: this.deck(p.ship), perks: p.perks, held: p.held !== "", home: homeAt(this.state, p.on) }, flew = p.tumble;
    if (p.held) this.glove.jump(id, cmd.jump);
    // Only a doorway crossed by this walk counts. Boarding, a glove or a room moving under you cannot score.
    const deck = this.state.tourGoal && this.state.phase === "playing" && !on && !p.seat && !p.held && !flew &&
      p.ship !== id && this.state.players.get(p.ship)?.inGame ? world.deck : null;
    // The last step can carry you through after you let go of the stick.
    if (deck) m.walked ||= !!(cmd.mx || cmd.my);
    else m.walked = false;
    const from = deck && m.walked && roomAt(deck, p.x - deck.ox, p.y)?.[0];
    stepPlayer(p, cmd, world, dt);
    if (deck && from) {
      const room = roomAt(deck, p.x - deck.ox, p.y)?.[0];
      if (room && room !== from && !m.seen.has(`${p.ship}:${room}`)) {
        m.seen.add(`${p.ship}:${room}`);
        if (!p.bot && m.seen.size < this.state.tourGoal && [...deck.rooms.values()].every(([key]) => m.seen.has(`${p.ship}:${key}`))) {
          this.say(id, "All rooms here! Choose Visit for another ship.");
        }
      }
    }
    if (flew && !p.tumble) this.glove.landed(p);
    const pads = PLACES[on - 1]?.pads;
    if (pads && up <= 0 && p.vz > 8 && !(p.perks & PERKS.springs)) {
      const hit = pads.reduce((best, a, i) => (a[0] * p.x + a[1] * p.y + a[2] * p.z > pads[best][0] * p.x + pads[best][1] * p.y + pads[best][2] * p.z ? i : best), 0);
      const before = m.pads.size;
      m.pads.add(hit);
      if (m.pads.size === before) return;
      if (m.pads.size >= 12) { this.perk(id, p, PERKS.springs); this.say(id, "Spring shoes! From now on you jump higher everywhere."); }
      else if (m.pads.size % 4 === 0) this.say(id, `${m.pads.size} of 12 different jumps.`);
    }
  }

  /** Sits in the seat that flies the ship. There is another chair on the bridge. */
  private steers(p: Player): boolean { return !!p.seat && !p.on && isSeat(this.state.ships.get(p.ship)?.pieces.get(String(p.seat))?.what ?? ""); }

  tick(dt: number): void {
    this.time += dt;
    if (super.mode.winBy === "kos" && this.state.phase === "playing") this.setTourGoal();
    this.stepPhase(dt);
    for (const [id, m] of this.meta) {
      m.orders = Math.min(ORDERS, m.orders + dt * ORDERS);
      if (m.brain && !this.derby.on) this.apply(id, botThink(this, id, this.state.players.get(id)!, m.brain, dt), dt);
    }
    if (this.derby.on) return this.derby.tick(dt);
    this.glove.tick(dt);
    this.thief.tick(dt);
    this.toys.tick(dt);
    this.moments.tick(dt); this.evening.tick(dt);
    this.crane.tick(dt);
    this.outings.tick(dt);
    this.homes.tick(dt);
    this.wait(dt);
    if ((this.creep += dt) > 0.8) { this.creep = 0; this.gnomes(); }
    if (this.state.tourGoal && this.state.phase === "playing") {
      // Collect everybody's moves together so two players can finish in a draw.
      for (const [id, p] of this.state.players) p.kos = this.meta.get(id)!.seen.size;
    }
    const write = (this.beat = (this.beat + 1) % 3) === 0;
    for (const [id, s] of this.state.ships) {
      const h = this.holds.get(id)!, crew = [...this.state.players].filter(([, p]) => p.alive && p.ship === id && !p.on), pilot = crew.find(([, p]) => this.steers(p)), m = pilot && this.meta.get(pilot[0]);
      const news = fly(s, h.motion, !!m?.go, m?.lean ?? 0, (h.trim ??= trimOf(s, this.content.flight.main)), this.content.flight.main, this.state.ships.values(), dt, this.homes.berths);
      if (news) this.emit({ k: news, ship: id });
      if (news === "bump" && h.motion.into && pilot && !pilot[1].bot && !s.goes) { const hit = [...this.state.ships].find(([, q]) => q === h.motion.into); if (hit) this.thief.bump(id, hit[0], h.motion.hard ?? 0, pilot[0]); }
      this.rollAll(id, s, h, crew.map(([, p]) => p), write, dt);
    }
  }
  private rollAll(id: string, s: Ship, h: Hold, crew: Player[], write: boolean, dt: number): void {
    if (!crew.length && ![...h.rolls.values()].some((r) => r.awake > 0)) return;
    const d = this.deck(id)!;
    for (const [k, r] of h.rolls) {
      const t = s.things.get(k)!;
      if (t.by) continue;
      const broke = roll(t, r, d, crew, dt);
      if (broke) { const cake = t.kind === "cake"; if (cake) this.toys.splat(broke.who, id); this.emit({ k: "egg", ship: id, x: r.x, y: r.y, z: r.z, nx: broke.nx, ny: broke.ny, ...(cake ? { cake } : {}) }); this.lose(id, k); continue; }
      if (write && (Math.abs(t.x - r.x) > 0.006 || Math.abs(t.y - r.y) > 0.006 || Math.abs(t.z - r.z) > 0.006)) { t.x = cm(r.x); t.y = cm(r.y); t.z = cm(r.z); }
    }
  }
  /** Everyone can walk into all but the arrival room on each other ship. The biggest ship's owner has the fewest to choose from. */
  private setTourGoal(): void {
    const s = this.state;
    let total = 0, biggest = 0;
    for (const [id, p] of s.players) {
      if (!p.inGame) continue;
      const rooms = Math.max(0, (s.ships.get(id)?.rooms.size ?? 0) - 1);
      total += rooms;
      biggest = Math.max(biggest, rooms);
    }
    // A ship can leave or lose rooms. A new arrival never moves the finish further away.
    if (total > biggest) this.tourLimit = Math.min(this.tourLimit, super.mode.koTarget, total - biggest);
    s.tourGoal = total > biggest ? this.tourLimit : 0;
  }
}

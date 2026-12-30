import type { TVCue } from "../../core/shared/game.ts";
import type { LawHooks } from "../../core/shared/lawbook.ts";
import { Match, type MatchMeta } from "../../core/shared/match.ts";
import { Slot } from "../../core/shared/schema.ts";
import { botThink, newBrain, type Brain } from "./bots.ts";
import { BLOCKS, CELL, buildCave, built, fallen, inTheWay, isBuilt, isSafe, openLine, passable, rolls, rollsEmpty, stopsTurret, teamOf, upright, whyNotHere, type Cave } from "./cave.ts";
import { defaultContent } from "./library.ts";
import { RADIUS, openSwing, stepPlayer, swingBlock, type MoveWorld, type Track } from "./move.ts";
import { along, railsOf, type Rail } from "./rails.ts";
import { calm, crack, heldByWall, lode, safeFor, schedule, type Happening } from "./events.ts";
import { pickTactic, type Tactic } from "./tactics.ts";
import { addTo, offer, pay, pileOf } from "./forge.ts";
import { Arrow, BAG, Bomb, BreachState, Cart, Player, SPIRIT, Sack, bagOf, loadOf, SYNC, pileAt, type CellsMessage, type Command, type Fx, type No, type Note, type PublicMap } from "./schema.ts";
import { BOT_SPIRIT_DELAY, SPIRIT_PAUSE, GEAR, KINDS, MATERIALS, bagSize, goodOf, isBuild, isGear, type Build, type Content, type Kind } from "./spec.ts";

interface Meta extends MatchMeta {
  swing: number; bow: number; throw: number; sting: number;
  /** Seconds since the last damage. */
  calm: number;
  /** Who pushed them last, and for how long that still counts when they end up in a hazard. */
  pusher: string; pushed: number;
  /** Seconds until a cart can run into them again. */
  rammed: number;
  act: number; spiritAt: number;
  /** Which clan's map this player has, 0 = none yet. */
  has: number;
  brain: Brain;
}
interface Options { content?: Content; rng?: () => number; emit?: (f: Fx) => void; note?: (f: Fx | Note) => void; tell?: (id: string, type: string, data: unknown) => void }

export class BreachSim extends Match<Player, Content, Meta> {
  readonly state = new BreachState();
  content: Content;
  readonly rng: () => number;
  cave!: Cave;
  /** The real map. Nobody gets to see all of it before the wall falls. */
  cells = new Uint8Array(0);
  private health = new Float32Array(0);
  /** What each clan knows of the map. Bots may only use this. */
  known: Uint8Array[] = [];
  private dirty = new Set<number>();
  /** What is still going to happen before the wall falls. */
  happenings: Happening[] = [];
  /** Veins that appeared. Their clan sees them from anywhere. */
  readonly bare = new Set<number>();
  /** Seconds left of a look over the wall, by clan. */
  peeking = [0, 0, 0, 0, 0];
  private builders = new Map<number, string>();
  private turrets = new Map<number, number>();
  /** Where the arrows really are, and how long until the bombs go off. Not synced, because everybody can work it out. */
  private flights = new Map<string, { x: number; y: number; damage: number; left: number; over: boolean }>();
  private fuses = new Map<string, number>();
  /** Kegs that were hit: how long until the bang, and who did it. */
  private kegs = new Map<number, { left: number; by: string }>();
  /** How the bots of each clan play this round. */
  tactics: Tactic[] = [];
  /** The railway of each clan, by team. */
  rails: Rail[][] = [];
  /** Who put what in the cart of each clan, and how long it still stands in the hall. */
  private owed: Map<string, number[]>[] = []; private unloading = [0, 0, 0, 0, 0];
  private alarmed = [0, 0, 0, 0, 0];
  private turn = false;
  private emit: (f: Fx) => void;
  private note: (f: Fx | Note) => void;
  private tell: (id: string, type: string, data: unknown) => void;

  constructor(opts: Options = {}) {
    super();
    this.content = opts.content ?? defaultContent();
    this.rng = opts.rng ?? Math.random;
    this.emit = opts.emit ?? (() => {});
    this.note = opts.note ?? (() => {});
    this.tell = opts.tell ?? (() => {});
    this.contentChanged();
    this.startMatch();
  }

  get rules() { return this.content.world.main; }
  get bot() { return this.content.bots[this.state.botLevel] ?? Object.values(this.content.bots)[0]; }
  setBotLevel(id: string): void { if (Object.hasOwn(this.content.bots, id)) this.state.botLevel = id; }
  protected newPlayer(): Player { const p = new Player(); p.a = new Slot(); p.b = new Slot(); return p; }
  protected newMeta(cls: string, _bot: boolean): Meta {
    return { respawnIn: 0, nextClass: cls, swing: 0, bow: 0, throw: 0, sting: 0, calm: 99, pusher: "", pushed: 0, rammed: 0, act: 0, spiritAt: 0, has: 0, brain: newBrain(this.rng) };
  }
  /** Lets go of the gear of somebody who leaves, and gives it back when they return in the same round. */
  private left = new Map<string, Partial<Player>>();
  override removePlayer(id: string): void {
    const p = this.state.players.get(id);
    if (p && !p.bot && p.inGame) this.left.set(id, { pick: p.pick, sword: p.sword, bow: p.bow, armour: p.armour, bombs: p.bombs, wood: p.wood, stone: p.stone, iron: p.iron, gem: p.gem, gotWood: p.gotWood, gotStone: p.gotStone, gotIron: p.gotIron, gotGem: p.gotGem });
    super.removePlayer(id);
  }
  override addPlayer(id: string, name: string, bot = false): Player {
    const p = super.addPlayer(id, name, bot);
    Object.assign(p, this.left.get(id));
    this.left.delete(id);
    return p;
  }
  readonly law: LawHooks = { push: () => 7 };
  /** Still in the round? Whoever is down comes back as long as the core stands. */
  active(p: Player): boolean { return p.inGame && (p.alive || this.state.cores[p.team] > 0 || p.lives > 0); }

  /** The numbers of the clans that live in this mountain. */
  private clans(): number[] { return Array.from({ length: this.cave.teams }, (_, i) => i + 1); }

  // ---------------------------------------------------------------- the map

  tvCue(): TVCue | undefined {
    // All the audience sees before the wall falls is its countdown.
    if (!this.state.open) return this.wallIn <= 8 ? "action" : "quiet";
    const untilStand = this.wallIn + this.mode.fight;
    if (untilStand + this.mode.collapse <= 15) return "finish";
    if (untilStand > 0 && untilStand <= 8) return "action";
  }

  /** Seconds until the wall falls. */
  get wallIn(): number { return this.state.phase === "playing" ? this.mode.prepare - this.state.timer : this.mode.prepare; }
  at(x: number, y: number): number { const { w, h } = this.cave; return x < 0 || y < 0 || x >= w || y >= h ? CELL.BEDROCK : this.cells[Math.floor(y) * w + Math.floor(x)]; }

  loadLevel(): void {
    const s = this.state, level = this.content.levels[s.level] ?? Object.values(this.content.levels)[0];
    this.cave = buildCave(level, this.rng, this.teams);
    this.cells = this.cave.cells.slice();
    this.health = Float32Array.from(this.cells, (c) => this.fullHealth(c));
    this.builders.clear(); this.turrets.clear(); this.flights.clear(); this.fuses.clear(); this.kegs.clear();
    s.arrows.clear(); s.bombs.clear(); s.sacks.clear();
    s.open = false;
    s.safe = 1;
    this.bare.clear();
    this.happenings = schedule(this.rules.events, this.mode.prepare, this.rng);
    this.peeking.fill(0);
    this.coreless.clear(); this.trophies.fill(0);
    this.left.clear();
    this.alarmed.fill(0);
    for (let t = 0; t <= 4; t++) { s.cores[t] = t && t <= this.teams ? this.rules.coreHealth : 0; for (let m = 0; m < MATERIALS.length; m++) s.piles[pileAt(t, m)] = 0; }
    for (const p of s.players.values()) { p.pick = p.sword = 1; p.bow = p.armour = 0; p.bombs = this.rules.startBombs; p.back = p.guard = p.lives = 0; p.riding = false; p.railV = 0; p.wood = p.stone = p.iron = p.gem = 0; for (const b of BAG) p[b] = 0; }
    for (const m of this.meta.values()) { m.spiritAt = 0; m.has = 0; m.brain = newBrain(this.rng); }
    this.tactics = [0, 1, 2, 3, 4].map((t) => this.newTactic(t));
    this.rails = this.cave.rails.map((r) => railsOf(r, this.cave.w)); this.owed = this.rails.map(() => new Map()); this.unloading.fill(0);
    s.carts.clear();
    if (this.rules.cartLoad >= 1) for (const t of this.clans()) if (this.rails[t].length > 3) s.carts.set(String(t), new Cart().assign({ s: 0.5 }));
    this.known = [];
    for (const t of this.clans()) this.known[t] = Uint8Array.from(this.cells, (_, i) => this.seen(t, i));
    this.dirty.clear();
    if (this.displays.size) this.publish(this.snapshot());
  }
  protected newTactic(_team: number): Tactic { return pickTactic(this.bot.tactics, this.rng); }
  fullHealth(c: number): number {
    const kind = BLOCKS[c];
    if (kind) return this.content.blocks[kind]?.health ?? 1;
    if (isBuilt(c, "forge") || isBuilt(c, "core") || !teamOf(c)) return Infinity;
    return isBuilt(c, "barricade") ? goodOf(this.content, "barricade")?.power ?? 10 : isBuilt(c, "turret") ? this.rules.turretHealth : this.rules.spikeHealth;
  }
  /** What a clan sees in a place. Nothing beyond the wall, and ore only close to where somebody dug. */
  private seen(team: number, i: number): number {
    const { land, w } = this.cave, c = this.cells[i];
    if (land[i] && land[i] !== team && !this.state.open && this.peeking[team] <= 0) return CELL.UNKNOWN;
    if (((c < CELL.STONE || c > CELL.GEM) && c !== CELL.KEG) || this.bare.has(i) || this.kegs.has(i)) return c;
    for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) { const n = this.cells[i + dy * w + dx]; if (n === CELL.FLOOR || n === CELL.HAZARD || n >= 16) return c; }
    return CELL.DIRT;
  }
  protected set(i: number, c: number): void {
    this.cells[i] = c;
    this.health[i] = this.fullHealth(c);
    const { w } = this.cave;
    for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) { const n = i + dy * w + dx; if (n >= 0 && n < this.cells.length) this.dirty.add(n); }
  }
  private lookAgain(): void { for (let i = 0; i < this.cells.length; i++) this.dirty.add(i); }

  private displays = new Set<(map: PublicMap) => void>();
  publicView(show: (map: PublicMap) => void): () => void {
    this.displays.add(show);
    show(this.snapshot());
    return () => this.displays.delete(show);
  }
  private publish(map: PublicMap): void { for (const show of this.displays) show(map); }
  private snapshot(): PublicMap {
    const { w, h, wall, rails } = this.cave;
    // Once open, every clan gets the same cells. Unexposed ore is still hidden.
    return this.state.open ? { w, h, all: [...this.known[1]], rails } : { w, h, wall };
  }

  /** Tells everybody what changed in the part of the map they know. */
  protected sendCells(opened = false): void {
    const { w, h } = this.cave;
    for (const t of this.clans()) {
      const at: number[] = [], to: number[] = [];
      for (const i of this.dirty) { const c = this.seen(t, i); if (c !== this.known[t][i]) { this.known[t][i] = c; at.push(i); to.push(c); } }
      if (t === 1 && this.state.open && this.displays.size) {
        if (opened) this.publish(this.snapshot());
        else if (at.length) this.publish({ at, to });
      }
      for (const [id, p] of this.state.players) {
        if (p.bot || p.team !== t) continue;
        const m = this.meta.get(id)!;
        if (m.has !== t) { m.has = t; this.tell(id, "cells", { w, h, all: [...this.known[t]], rails: this.cave.rails } satisfies CellsMessage); }
        else if (at.length) this.tell(id, "cells", { at, to } satisfies CellsMessage);
      }
    }
    this.dirty.clear();
  }
  /** Shows something that happens in one place, but not to a clan that can't see it. */
  private show(f: Fx, x: number, y: number): void {
    if (this.state.open) return this.emit(f);
    this.note(f);
    const i = Math.floor(y) * this.cave.w + Math.floor(x), land = this.cave.land[i];
    for (const [id, p] of this.state.players) if (!p.bot && (!land || land === p.team || this.peeking[p.team] > 0)) this.tell(id, "fx", [f]);
  }
  private toTeam(team: number, f: Fx): void { for (const [id, p] of this.state.players) if (!p.bot && p.team === team) this.tell(id, "fx", [f]); }

  /** Hits a block. `by` gets what is in it. Returns whether there was something to hit. Only a swing (`own`) does something to what your own clan built. */
  private hitCell(i: number, damage: number, by: string, spill = false, own = false): boolean {
    const c = this.cells[i], x = i % this.cave.w + 0.5, y = Math.floor(i / this.cave.w) + 0.5, p = this.state.players.get(by), owner = teamOf(c);
    if (c === CELL.FLOOR || c === CELL.HAZARD || (owner && owner === p?.team && !(own && upright(c)))) return false;
    // Your own barricade opens quickly, so that nobody is ever locked in.
    if (own && owner === p?.team && isBuilt(c, "barricade")) damage *= this.rules.openOwn;
    // Rage counts for buildings too, so whoever lost their core can still break into a fort.
    if (owner && p) damage *= this.rage(p.team);
    if (c === CELL.WALL || c === CELL.BEDROCK || isBuilt(c, "forge")) { this.show({ k: "clink", x, y }, x, y); return true; }
    if (isBuilt(c, "core")) { this.hitCore(owner, damage, x, y, by); return true; }
    if (c === CELL.KEG) { this.light(i, by, this.rules.kegFuse); return true; }
    this.health[i] -= damage;
    if (p && !this.state.open) {
      // Whoever lives right behind the wall hears it.
      const { w, h, land, teams } = this.cave, row = Math.floor(y), column = Math.floor(x);
      if (Math.abs(x - w / 2) < this.rules.hear) this.toTeam(land[row * w + w - 1 - column], { k: "knock", x: w / 2, y });
      if (teams > 2 && Math.abs(y - h / 2) < this.rules.hear) this.toTeam(land[(h - 1 - row) * w + column], { k: "knock", x, y: h / 2 });
    }
    if (this.health[i] > 0) { this.show({ k: "chip", i, left: this.health[i] / this.fullHealth(c) }, x, y); return true; }
    const loot = this.content.blocks[BLOCKS[c]], got = MATERIALS.map((m) => loot?.[m] ?? 0);
    this.show({ k: "gone", i, was: c, id: by, got: spill ? [] : got }, x, y);
    if (loot && p && got.some((n) => n > 0)) { if (spill) this.drop(x, y, got); else this.carry(by, p, got, x, y); }
    this.set(i, isBuilt(c, "bridge") ? CELL.HAZARD : CELL.FLOOR);
    this.builders.delete(i); this.turrets.delete(i);
    return true;
  }
  /** Somebody digs this up. With any room in the bag all of it fits, also a whole treasure. With a full bag it stays on the floor. */
  private carry(id: string, p: Player, got: number[], x: number, y: number): void {
    if (bagOf(p) < bagSize(this.rules, p.pick)) got.forEach((n, m) => { p[BAG[m]] += n; });
    else { this.drop(x, y, got); this.toOne(id, { k: "full", id }); }
    if (this.isHome(p)) this.bank(id, p);
  }
  private isHome(p: Player): boolean { const r = this.rules.bankReach, a = this.cave.forges[p.team], b = this.cave.cores[p.team]; return Math.hypot(a.x - p.x, a.y - p.y) <= r || (this.state.cores[p.team] > 0 && Math.hypot(b.x - p.x, b.y - p.y) <= r); }
  /** Everything in the bag goes to the pile. */
  private bank(id: string, p: Player): void {
    const got = BAG.map((b) => p[b]);
    MATERIALS.forEach((m, n) => { if (got[n]) addTo(this.content, this.state, p, m, got[n]); p[BAG[n]] = 0; });
    this.toTeam(p.team, { k: "bank", id, got });
  }
  /** Where the cart of a clan is, when it has one. */
  cartOf(team: number): { cart: Cart; x: number; y: number; a: number } | null {
    const cart = this.state.carts.get(String(team)), at = { x: 0, y: 0, a: 0 };
    if (!cart) return null;
    along(this.rails[team], cart.s, at);
    return { cart, ...at };
  }
  /** The carts roll by themselves: along with whoever digs the railway free, and home when somebody of the clan walks into them or when they are full. */
  private stepCarts(dt: number): void {
    const s = this.state, R = this.rules, { w, h } = this.cave;
    for (const team of this.clans()) {
      const cartHere = s.carts.get(String(team)), rider = this.riderOf(team);
      // Whoever is in it decides where it goes, and is seen to be in it.
      if (cartHere && rider) { cartHere.s = rider[1].rail; cartHere.home = false; }
      const found = this.cartOf(team);
      if (!found) continue;
      const { cart, x, y, a } = found, ax = Math.cos(a), ay = Math.sin(a);
      // In the last stand there is no home to go to: what is in it is for anybody.
      if (s.safe < 1) {
        if (rider) { rider[1].riding = false; rider[1].railV = 0; }
        if (loadOf(cart)) { this.drop(x, y, MATERIALS.map((m) => cart[m])); for (const m of MATERIALS) cart[m] = 0; this.owed[team].clear(); }
        if (!isSafe(x, y, w, h, s.safe)) s.carts.delete(String(team));
        continue;
      }
      const way = cart.home ? -1 : 1;
      let stop = false;
      for (const [id, p] of s.players) {
        const dx = p.x - x, dy = p.y - y, d = Math.hypot(dx, dy), mine = p.team === team, ahead = dx * ax + dy * ay;
        if (!p.alive || !p.inGame || d > Math.max(1.05, R.cartReach)) continue;
        // It pushes nobody over. Only on the way home the clan steps aside.
        if (d < 0.95 && ahead * way > 0.2 && !(mine && cart.home)) stop = true;
        // With somebody in it, it does push over whoever is in front of it.
        if (rider && !mine && d < 0.95 && Math.abs(rider[1].railV) > R.cartSpeed * 0.4 && ahead * rider[1].railV > 0) this.ram(id, rider[0], Math.sign(rider[1].railV) * ax, Math.sign(rider[1].railV) * ay);
        if (d < R.cartReach && this.clear(p.x, p.y, x, y)) { if (mine) this.fillCart(id, p, team, cart, x, y); else if (!rider) this.robCart(id, p, team, cart, x, y); }
        if (mine && !rider && !cart.home && d < 1.05 && ahead > -0.35 && -(p.mx * ax + p.my * ay) > 1.5) this.sendCart(team, cart, x, y);
      }
      if (cart.s <= 0.5 && loadOf(cart)) this.emptyCart(team, cart);
      if (rider) continue;
      if (loadOf(cart) >= R.cartLoad) this.sendCart(team, cart, x, y);
      if (stop || (this.unloading[team] -= dt) > 0) continue;
      const free = (n: number) => n >= 0 && n < this.rails[team].length - 1 && rollsEmpty(this.cells[this.rails[team][n].i], team);
      const to = cart.s + (cart.home ? -1 : 1) * R.cartSpeed * dt, here = Math.floor(cart.s);
      if (!free(here)) continue;
      if (cart.home) cart.s = Math.max(free(here - 1) ? 0.5 : here + 0.5, Math.min(cart.s, to));
      else cart.s = Math.max(cart.s, free(here + 1) ? to : Math.min(here + 0.5, to));
      if (cart.home && cart.s <= 0.5) this.emptyCart(team, cart);
    }
  }
  private ram(id: string, by: string, dx: number, dy: number): void {
    const m = this.meta.get(id)!, R = this.rules;
    if (m.rammed > 0) return;
    m.rammed = 0.8;
    // A little to the side as well, so they don't stay in front of it.
    const side = this.state.players.get(id)!.color % 2 ? 0.5 : -0.5;
    this.hurt(id, R.cartRam, by, (dx - dy * side) * R.cartKnock, (dy + dx * side) * R.cartKnock);
  }
  private sendCart(team: number, cart: Cart, x: number, y: number): void {
    if (cart.home || !loadOf(cart)) return;
    cart.home = true;
    this.show({ k: "roll", team, x, y }, x, y);
  }
  private fillCart(id: string, p: Player, team: number, cart: Cart, x: number, y: number): void {
    let room = this.rules.cartLoad - loadOf(cart);
    if (room <= 0 || !bagOf(p)) return;
    const owed = this.owed[team].get(id) ?? [0, 0, 0, 0];
    const got = MATERIALS.map((m, n) => { const k = Math.min(p[BAG[n]], room); room -= k; p[BAG[n]] -= k; cart[m] += k; owed[n] += k; return k; });
    this.owed[team].set(id, owed);
    this.show({ k: "load", id, x, y, got }, x, y);
  }
  private robCart(id: string, p: Player, team: number, cart: Cart, x: number, y: number): void {
    let room = bagSize(this.rules, p.pick) - bagOf(p);
    if (room <= 0 || !loadOf(cart)) return;
    const got = MATERIALS.map((m, n) => { const k = Math.min(cart[m], room); room -= k; cart[m] -= k; p[BAG[n]] += k; return k; });
    got.forEach((much, n) => { for (const owed of this.owed[team].values()) { const k = Math.min(owed[n], much); owed[n] -= k; much -= k; } });
    this.show({ k: "rob", id, team, x, y, got }, x, y);
  }
  /** It is home. Everybody gets what they put in, or the clan all of it. */
  private emptyCart(team: number, cart: Cart): void {
    const s = this.state, mate = [...s.players.values()].find((p) => p.inGame && p.team === team), { x, y } = this.cartOf(team)!, got = MATERIALS.map((m) => cart[m]);
    for (const [id, owed] of this.owed[team]) { const p = s.players.get(id) ?? mate; if (p) MATERIALS.forEach((m, n) => addTo(this.content, s, p, m, owed[n])); }
    this.owed[team].clear(); for (const m of MATERIALS) cart[m] = 0;
    cart.home = false; this.unloading[team] = 0.8;
    if (got.some((n) => n > 0)) this.toTeam(team, { k: "unload", team, x, y, got });
  }
  /** Leaves something on the floor, together with what lies there already. */
  private drop(x: number, y: number, got: number[]): void {
    if (!got.some((n) => n > 0)) return;
    for (const s of this.state.sacks.values()) if (Math.hypot(s.x - x, s.y - y) < 0.8) { MATERIALS.forEach((m, n) => { s[m] += got[n]; }); return; }
    this.state.sacks.set(`s${this.nextId++}`, new Sack().assign({ x, y, wood: got[0], stone: got[1], iron: got[2], gem: got[3] }));
  }
  private toOne(id: string, f: Fx): void { if (!this.state.players.get(id)?.bot) this.tell(id, "fx", [f]); }
  /** The fuse of a keg burns, and nothing stops it. */
  private light(i: number, by: string, left: number): void {
    const k = this.kegs.get(i);
    if (k) { k.left = Math.min(k.left, left); return; }
    this.kegs.set(i, { left, by }); this.dirty.add(i);
    const x = i % this.cave.w + 0.5, y = Math.floor(i / this.cave.w) + 0.5; this.show({ k: "fuse", i }, x, y);
  }
  private hitCore(team: number, damage: number, x: number, y: number, by = ""): void {
    const s = this.state;
    if (!(s.cores[team] > 0)) return;
    const third = this.rules.coreHealth / 3, had = Math.ceil(s.cores[team] / third - 1e-6);
    s.cores[team] = Math.max(0, s.cores[team] - damage);
    const left = Math.ceil(s.cores[team] / third - 1e-6);
    if (left < had && s.cores[team] > 0) this.crackCore(team, left, this.state.players.get(by)?.team ?? 0, x, y);
    this.show({ k: "clink", x, y }, x, y);
    if (this.alarmed[team] <= 0) { this.alarmed[team] = 6; this.emit({ k: "alarm", team }); }
    if (s.cores[team] > 0) return;
    // They all come back at once, one last time, and with rage. So whoever breaks a core still has to win the fight.
    for (const [id, p] of s.players) if (p.inGame && p.team === team) { p.lives = Math.round(this.rules.lastLives); if (p.alive) p.hp = this.rules.health; else this.spawn(id); }
    this.dropCore(team);
    const winner = s.players.get(by)?.team ?? 0;
    if (winner !== team) this.trophies[winner]++;
    this.emit({ k: "core", team, by: winner });
    this.note({ k: "broke", id: by, team });
  }
  /** A third of the core breaks off. That is worth something right away: health for whoever did it, and loot on the floor. */
  private crackCore(team: number, left: number, by: number, x: number, y: number): void {
    const s = this.state, R = this.rules;
    if (by && by !== team) for (const p of s.players.values()) if (p.alive && p.inGame && p.team === by) p.hp = Math.min(R.health, p.hp + R.crackHeal);
    if (R.crackLoot) for (const p of s.players.values()) if (p.team === by && p.alive && Math.hypot(p.x - x, p.y - y) < 4) { this.drop(p.x, p.y, MATERIALS.map(() => Math.round(R.crackLoot))); break; }
    this.emit({ k: "crack", team, left, by });
  }
  private dropCore(team: number): void { this.cells.forEach((c, i) => { if (c === built(team, "core")) this.set(i, CELL.FLOOR); }); }

  // ---------------------------------------------------------------- players

  spawn(id: string): void {
    const p = this.state.players.get(id), m = this.meta.get(id);
    if (!p || !m) return;
    // Next to the core, each in another spot.
    const { spot, mid } = this.cave, n = [...this.state.players.values()].filter((o) => o.team === p.team).indexOf(p), at = this.freeSpot(spot(p.team, 5.5 + n % 3, mid + [0, -1.2, 1.2, 2.2, 3.2][Math.floor(n / 3) % 5])), left = at.x > this.cave.w / 2;
    Object.assign(p, { ...at, vx: 0, vy: 0, mx: 0, my: 0, dashT: 0, dashCd: 0, drawT: 0, riding: false, railV: 0, aim: left ? Math.PI : 0, hp: this.rules.health, back: 0, guard: this.state.phase === "playing" ? this.rules.guard : 0, alive: true });
    Object.assign(m, { swing: 0, bow: 0, throw: 0, sting: 0, calm: 99, pusher: "", pushed: 0 });
    if (this.state.safe < 1) this.inside(p);
  }
  /** Here, or the closest free block when somebody built something in this place. */
  private freeSpot(at: { x: number; y: number }): { x: number; y: number } {
    if (passable(this.at(at.x, at.y))) return at;
    const { w } = this.cave;
    let low = Infinity, best = at;
    this.cells.forEach((c, i) => { const x = i % w + 0.5, y = Math.floor(i / w) + 0.5, d = Math.hypot(x - at.x, y - at.y); if (d < low && c !== CELL.HAZARD && passable(c)) { low = d; best = { x, y }; } });
    return best;
  }
  /** Home came down. So you come back on your own side of what is left, as far from the others as you can. */
  private inside(p: Player): void {
    const { w, h, cores } = this.cave, s = this.state, home = cores[p.team], foes = [...s.players.values()].filter((o) => o !== p && o.alive && o.inGame && o.team !== p.team);
    let best = -1, low = Infinity;
    for (let i = 0; i < this.cells.length; i++) {
      const x = i % w + 0.5, y = Math.floor(i / w) + 0.5;
      if (!isSafe(x, y, w, h, s.safe * 0.8) || !(this.cells[i] === CELL.FLOOR || (teamOf(this.cells[i]) === p.team && passable(this.cells[i])))) continue;
      const near = foes.reduce((n, o) => Math.min(n, Math.hypot(o.x - x, o.y - y)), 9), cost = Math.hypot(home.x - x, home.y - y) - near * 1.5;
      if (cost < low) { low = cost; best = i; }
    }
    if (best >= 0) { p.x = best % w + 0.5; p.y = Math.floor(best / w) + 0.5; } else Object.assign(p, this.freeSpot({ x: w / 2, y: h / 2 }));
  }
  /** Whoever stands close to the wall is thrown back when it falls, so that nobody ends up under it. */
  private throwBack(): void {
    const { w, wall } = this.cave, R = this.rules;
    for (const p of this.state.players.values()) {
      if (!p.alive || !p.inGame) continue;
      let near = Infinity, dx = 0, dy = 0;
      for (const i of wall) { const x = p.x - i % w - 0.5, y = p.y - Math.floor(i / w) - 0.5, d = Math.hypot(x, y); if (d < near) { near = d; dx = x; dy = y; } }
      if (near > R.wallNear + 0.5) continue;
      // Straight away from the wall, and not along it.
      if (Math.abs(dx) > Math.abs(dy)) p.vx += Math.sign(dx) * R.wallThrow; else p.vy += Math.sign(dy) * R.wallThrow;
    }
  }
  /** A visit only sends a picture and sound. No knockback, damage or credit. */
  private spirit(id: string, p: Player, m: Meta, color: number): void {
    const s = this.state;
    if (p.alive || !p.inGame || s.phase !== "playing" || s.timer < m.spiritAt) return;
    const target = [...s.players].find(([, q]) => q.color === color);
    if (!target || (!s.open && target[1].team !== p.team)) return;
    if (!target[1].alive || !target[1].inGame) {
      if (!p.bot) this.tell(id, "toast", "Already out. Pick another name.");
      return;
    }
    const [to, q] = target, cheer = p.team === q.team;
    const f: Fx = { k: "spirit", id, to, cheer, until: s.timer + SPIRIT_PAUSE };
    if (s.open) this.emit(f);
    else this.toTeam(p.team, f);
    m.spiritAt = p.bot ? Infinity : f.until;
  }
  private worldFor(p: Player): MoveWorld {
    const { w, h } = this.cave, s = this.state, free = s.safe < 1 && isSafe(p.x, p.y, w, h, s.safe);
    return {
      rules: this.rules, frozen: this.held, team: p.team, self: p, bow: () => p.bow > 0, others: () => s.players.values(), track: () => this.trackOf(p), hazard: (x, y) => this.at(x, y) === CELL.HAZARD,
      // Nobody walks back into the part that came down.
      solid: (x, y) => !passable(this.at(x, y)) || (free && fallen(x, y, w, h, s.safe)),
    };
  }
  /** The rails somebody can ride on. */
  private trackOf(p: Player): Track | null {
    const cart = this.state.carts.get(String(p.team)), rails = this.rails[p.team];
    if (!cart || !p.inGame || this.state.safe < 1) return null;
    return { rails, free: (n) => this.freeRail(p.team, n), cart: () => (this.riderOf(p.team) ? null : cart.s) };
  }
  private freeRail(team: number, n: number): boolean { const rails = this.rails[team]; return n >= 0 && n < rails.length - 1 && rolls(this.cells[rails[n].i], team); }
  /** Whoever is in the cart of this clan. */
  riderOf(team: number): [string, Player] | undefined { return [...this.state.players].find(([, p]) => p.riding && p.alive && p.inGame && p.team === team); }
  /** Everybody stands still: before the start, and while the wall falls. */
  get held(): boolean { const s = this.state; return s.phase === "lobby" || s.phase === "countdown" || heldByWall(s, this.mode.prepare, this.rules); }

  apply(id: string, cmd: Command, dt: number): void {
    const p = this.state.players.get(id), m = this.meta.get(id), R = this.rules;
    if (!p || !m) return;
    if (cmd.act !== m.act) {
      m.act = cmd.act;
      if (cmd.act === SYNC) m.has = 0;
      else if (cmd.act >= SPIRIT) this.spirit(id, p, m, cmd.act - SPIRIT);
      else if (KINDS[cmd.act - 1] && p.alive && p.inGame && this.state.phase === "playing") this.buy(id, p, KINDS[cmd.act - 1], p.x + Math.cos(cmd.aim) * cmd.dist, p.y + Math.sin(cmd.aim) * cmd.dist);
    }
    const riding = p.riding;
    stepPlayer(p, cmd, this.worldFor(p), dt);
    // At the end of the line the rider steps off before stepCarts can see the last move.
    if (riding && !p.riding && p.rail >= 0) {
      const cart = this.state.carts.get(String(p.team));
      if (cart) cart.s = p.rail;
    }
    m.swing -= dt; m.bow -= dt; m.throw -= dt;
    if (!p.alive || !p.inGame || this.state.phase !== "playing" || this.held) return;
    if (cmd.use || cmd.shoot || cmd.bomb) p.guard = 0;
    if (cmd.use && m.swing <= 0) { m.swing = R.swingTime; this.swing(id, p); }
    if (cmd.shoot && m.bow <= 0 && p.bow) {
      m.bow = R.bowTime;
      this.shoot(p.x, p.y, p.aim, p.team, id, this.power("bow", p.bow));
    }
    if (cmd.bomb && m.throw <= 0 && p.bombs) { m.throw = 0.5; p.bombs--; this.throwBomb(id, p, cmd.aim, Math.min(cmd.dist, R.bombThrow)); }
  }
  power(kind: Kind, level: number): number { return level ? goodOf(this.content, kind, level)?.power ?? 0 : 0; }

  /** One swing hits everybody in front of you, or else the block in front of you. */
  private swing(id: string, p: Player): void {
    const R = this.rules, ax = Math.cos(p.aim), ay = Math.sin(p.aim);
    p.swings = (p.swings + 1) % 256;
    let hit = false;
    for (const [other, o] of this.state.players) {
      const dx = o.x - p.x, dy = o.y - p.y, d = Math.hypot(dx, dy);
      if (o === p || !o.alive || !o.inGame || this.sameTeam(p, o) || d > R.swingReach + RADIUS || dx * ax + dy * ay < d * 0.45 || !openSwing(p, o, this.cells, this.cave.w)) continue;
      this.hurt(other, this.power("sword", p.sword), id, ax * R.swingKnock, ay * R.swingKnock);
      hit = true;
    }
    if (hit) return;
    const i = swingBlock(p, p.team, R.swingReach, this.cells, this.cave.w);
    if (i >= 0) this.hitCell(i, this.power("pick", p.pick), id, false, true);
  }
  private shoot(x: number, y: number, a: number, team: number, owner: string, damage: number, over = false): void {
    const v = this.rules.arrowSpeed, id = `a${this.nextId++}`;
    this.state.arrows.set(id, new Arrow().assign({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, team, owner }));
    this.flights.set(id, { x, y, damage, left: this.rules.arrowRange / v, over });
    this.show({ k: "twang", x, y }, x, y);
  }
  private throwBomb(id: string, p: Player, aim: number, dist: number): void {
    // Over everything except the great wall and the edge.
    let d = 0;
    while (d < dist && ![CELL.WALL, CELL.BEDROCK].includes(this.at(p.x + Math.cos(aim) * (d + 0.2), p.y + Math.sin(aim) * (d + 0.2)) as 7)) d += 0.1;
    const fly = 0.25 + d * 0.07, bomb = `b${this.nextId++}`;
    this.fuses.set(bomb, fly + this.rules.bombFuse);
    this.state.bombs.set(bomb, new Bomb().assign({ x: p.x, y: p.y, tx: p.x + Math.cos(aim) * d, ty: p.y + Math.sin(aim) * d, fly, fuse: fly + this.rules.bombFuse, team: p.team, owner: id }));
  }
  private explode(b: Bomb): void { const R = this.rules; this.blast(b.tx, b.ty, R.bombRadius, R.bombDig, goodOf(this.content, "bomb")?.power ?? 0, b.owner, b.team); }
  /** A bang that breaks rock and hurts people. That of a keg has no `team`: it hurts whoever is there. */
  private blast(X: number, Y: number, r: number, dig: number, damage: number, owner: string, team: number): void {
    const R = this.rules, { w } = this.cave;
    this.show({ k: "boom", x: X, y: Y, r, ...(team ? {} : { keg: true }) }, X, Y);
    const cores = new Set<number>();
    for (let y = Math.floor(Y - r); y <= Y + r; y++) for (let x = Math.floor(X - r); x <= X + r; x++) {
      if (Math.hypot(x + 0.5 - X, y + 0.5 - Y) > r) continue;
      const c = this.at(x, y);
      if (isBuilt(c, "core") && teamOf(c) !== team) cores.add(teamOf(c));
      // One keg lights the next, a moment later.
      else if (c === CELL.KEG) this.light(y * w + x, owner, 0.12 + Math.hypot(x + 0.5 - X, y + 0.5 - Y) * 0.05);
      else if (c !== CELL.WALL && c !== CELL.BEDROCK && !isBuilt(c, "forge")) this.hitCell(y * w + x, dig, owner, true);
    }
    for (const core of cores) this.hitCore(core, team ? R.bombCore * this.rage(team) : dig, X, Y, owner);
    for (const [id, p] of this.state.players) {
      const dx = p.x - X, dy = p.y - Y, d = Math.hypot(dx, dy);
      if (!p.alive || !p.inGame || d > r || (team && !this.canHurt(owner, p))) continue;
      const f = 1 - 0.5 * d / r;
      this.hurt(id, damage * f, owner, dx / (d || 1) * R.bombKnock * f, dy / (d || 1) * R.bombKnock * f);
    }
  }

  /** A clan without a core has nothing left to lose. */
  furious(team: number): boolean { const s = this.state; return s.open && s.safe === 1 && !(s.cores[team] > 0) && this.clans().some((t) => s.cores[t] > 0); }
  /** The clans whose core was gone before the last stand. */
  private coreless = new Set<number>();
  /** How many cores each clan broke this round. */
  private trophies = [0, 0, 0, 0, 0];
  private rage(team: number): number { return this.furious(team) ? this.rules.fury : this.state.safe < 1 && this.coreless.has(team) && this.coreless.size < this.cave.teams ? this.rules.standFury : 1; }

  /** An arrow gets nothing from the rage of who shot it, or else losing your core would be good for somebody with a bow. */
  hurt(id: string, damage: number, by: string, kx = 0, ky = 0, arrow = false): void {
    const p = this.state.players.get(id), m = this.meta.get(id);
    if (!p?.alive || !m || this.state.phase !== "playing") return;
    // Lava and the cave can still take whoever only just came back, but no blow can. Then everybody sees and hears that it did nothing.
    if (p.hp > 0 && safeFor(p, this.state, this.mode.prepare, this.rules) > 0) return this.show({ k: "block", id, x: p.x, y: p.y, by, ...((kx || ky) && { a: Math.atan2(ky, kx) }) }, p.x, p.y);
    if (calm(this.state, this.mode.prepare, this.rules)) return;
    const from = this.state.players.get(by);
    if (from && from !== p && !arrow) damage *= this.rage(from.team);
    damage *= 1 - Math.min(0.95, this.power("armour", p.armour));
    p.hp -= damage;
    p.vx += kx; p.vy += ky;
    // A good blow throws you out of the cart, and an arrow doesn't.
    if (p.riding && Math.hypot(kx, ky) >= this.rules.cartThrow) { p.riding = false; p.railV = 0; }
    if (kx || ky) { m.pusher = by; m.pushed = 3; }
    m.calm = 0;
    this.show({ k: "hit", id, x: p.x, y: p.y, by, much: damage }, p.x, p.y);
    if (p.hp > 0) return;
    p.hp = 0;
    p.alive = p.riding = false;
    p.falls++;
    p.back = this.state.safe < 1 ? this.rules.standBack : this.rules.respawn;
    m.spiritAt = this.state.timer + (p.bot ? BOT_SPIRIT_DELAY : 0);
    if (from && !this.sameTeam(from, p)) from.kos++;
    // Whatever they carried is for whoever gets there first.
    // After the wall fell there is always something, so holding out is worth it.
    const prize = this.state.open && from && !this.sameTeam(from, p) ? Math.round(this.rules.koLoot) : 0;
    this.drop(p.x, p.y, BAG.map((b) => p[b] + (b === "gotGem" ? 0 : prize))); for (const b of BAG) p[b] = 0;
    this.show({ k: "ko", id, by, x: p.x, y: p.y }, p.x, p.y);
  }

  /** Can an arrow fly from here to there? */
  clear(ax: number, ay: number, bx: number, by: number, cells: Uint8Array = this.cells): boolean { return openLine(cells, this.cave.w, ax, ay, bx, by); }

  // ---------------------------------------------------------------- the forge

  /** Why this can't be bought now, or "". */
  whyNot(p: Player, kind: Kind, tx = 0, ty = 0): No | "" {
    const R = this.rules, good = offer(this.content, this.state, p, kind);
    if (!good) return "best";
    if (kind === "bomb" && p.bombs >= 9) return "full";
    if (kind === "peek" && this.state.open) return "open";
    if (kind === "peek" && this.peeking[p.team] > 0) return "looking";
    if (!pay(pileOf(this.content, this.state, p), good.cost, R.swap)) return "pay";
    if (!isBuild(kind)) {
      const f = this.cave.forges[p.team];
      return Math.hypot(f.x - p.x, f.y - p.y) > R.forgeReach ? "forge" : "";
    }
    const x = Math.floor(tx), y = Math.floor(ty);
    if (Math.hypot(x + 0.5 - p.x, y + 0.5 - p.y) > R.buildReach) return "far";
    const blocked = whyNotHere(kind, this.at(x, y), y * this.cave.w + x, this.cave.rails[p.team]);
    if (blocked) return blocked;
    for (const o of this.state.players.values()) if (o.alive && o.inGame && inTheWay(kind, this.at(x, y), x, y, o, RADIUS, this.sameTeam(o, p))) return "taken";
    return "";
  }
  buy(id: string, p: Player, kind: Kind, tx = 0, ty = 0): boolean {
    const no = this.whyNot(p, kind, tx, ty);
    if (no) {
      const pile = pileOf(this.content, this.state, p), m = no === "pay" ? offer(this.content, this.state, p, kind)!.cost.findLastIndex((much, n) => pile[n] < much) : undefined;
      this.toOne(id, { k: "no", id, what: KINDS.indexOf(kind), why: no, ...(m !== undefined && { m }) });
      return false;
    }
    const good = offer(this.content, this.state, p, kind)!, i = Math.floor(ty) * this.cave.w + Math.floor(tx);
    const paid = pay(pileOf(this.content, this.state, p), good.cost, this.rules.swap)!;
    MATERIALS.forEach((m, n) => addTo(this.content, this.state, p, m, -paid[n]));
    if (isGear(kind)) p[kind]++;
    else if (kind === "bomb") p.bombs++;
    else if (kind === "peek") { this.peeking[p.team] = good.power; this.lookAgain(); this.toTeam(p.team, { k: "peek", team: p.team }); }
    else if (isBuild(kind)) {
      // A barricade over a hazard is a bridge, for everybody.
      this.set(i, built(p.team, this.cells[i] === CELL.HAZARD ? "bridge" : kind as Build));
      this.builders.set(i, id);
      if (kind === "turret") this.turrets.set(i, 0);
      this.show({ k: "built", i }, tx, ty);
      this.note({ k: "build", id });
      return true;
    }
    this.toTeam(p.team, { k: "bought", id, what: KINDS.indexOf(kind), level: isGear(kind) ? p[kind] : 1 });
    return true;
  }

  // ---------------------------------------------------------------- time

  tick(dt: number): void {
    const s = this.state, open = s.open;
    // Taking turns, because whoever moves first wins every close fight.
    this.turn = !this.turn;
    if (s.botMode !== "still") for (const [id, p] of this.turn ? [...s.players] : [...s.players].reverse()) if (p.bot && p.inGame) this.apply(id, botThink(this, id, p, this.meta.get(id)!.brain, dt), dt);
    if (s.phase === "playing") this.stepWorld(dt);
    this.stepPhase(dt);
    this.sendCells(!open && s.open);
  }
  private stepWorld(dt: number): void {
    const s = this.state, R = this.rules, mode = this.mode;
    for (const t of this.clans()) {
      this.alarmed[t] -= dt;
      if (this.peeking[t] > 0 && (this.peeking[t] -= dt) <= 0) this.lookAgain();
    }
    while (!s.open && this.happenings.length && s.timer >= this.happenings[0].at) this.happen(this.happenings.shift()!.what);
    if (!s.open && s.timer >= mode.prepare) {
      s.open = true;
      for (const i of this.cave.wall) this.set(i, this.cave.chests.includes(i) ? CELL.CHEST : CELL.FLOOR);
      this.lookAgain();
      this.throwBack();
      this.emit({ k: "open" });
    }
    const late = s.timer - mode.prepare - mode.fight;
    if (late > 0) {
      if (s.safe === 1) {
        // The last stand: whoever waits comes back once more, and then the cores go out. So the round always ends with a fight.
        // What was left of a core goes into its clan: a life for every third. So the fight before this counts.
        this.coreless = new Set(this.clans().filter((t) => !(s.cores[t] > 0)));
        for (const [id, p] of s.players) if (p.inGame && s.cores[p.team] > 0) { if (!p.alive) this.spawn(id); p.lives = Math.round(R.standLives * Math.ceil(s.cores[p.team] / (R.coreHealth / 3) - 1e-6)); }
        // Without a core, only a return already counting down carries over.
        for (const p of s.players.values()) if (this.coreless.has(p.team)) p.lives = p.alive ? 0 : Math.min(p.lives, 1);
        // Whoever broke a core gets something for it now, also when they were already out.
        for (const p of s.players.values()) if (p.inGame && this.trophies[p.team]) { if (!p.alive && !p.lives) p.back = R.standBack; p.lives += Math.round(R.coreLives * this.trophies[p.team]); }
        for (const t of this.clans()) { s.cores[t] = 0; this.dropCore(t); }
        this.emit({ k: "cave" });
      }
      // Fast at first, so that everybody meets soon, and then slowly.
      const k = late / mode.collapse, a = R.caveRushTime;
      s.safe = Math.max(0, 0.999 - (k < a ? k / a * R.caveRush : R.caveRush + (k - a) / (1 - a) * (1 - R.caveRush)));
    }

    if (R.gear === "shared") for (const g of GEAR) {
      const levels = [0, 0, 0, 0, 0];
      for (const p of s.players.values()) if (p.inGame) levels[p.team] = Math.max(levels[p.team], p[g]);
      for (const p of s.players.values()) if (p.inGame) p[g] = levels[p.team];
    }
    for (const [id, p] of s.players) {
      const m = this.meta.get(id)!;
      if (!p.inGame) continue;
      if (!p.alive) {
        if (s.cores[p.team] > 0 && (p.back -= dt) <= 0) this.spawn(id);
        else if (p.lives > 0 && (p.back -= dt) <= 0) { p.lives--; this.spawn(id); }
        else if (p.bot && s.botMode !== "still" && s.timer >= m.spiritAt) {
          const choices = [...s.players.values()].filter((q) => q.alive && q.inGame && (s.open || q.team === p.team));
          if (choices.length) this.spirit(id, p, m, choices[(p.color + p.falls) % choices.length].color);
        }
        continue;
      }
      m.calm += dt;
      p.guard = Math.max(0, p.guard - dt);
      m.sting -= dt;
      m.rammed -= dt;
      m.pushed -= dt;
      if (m.calm > R.healAfter && p.hp < R.health) p.hp = Math.min(R.health, p.hp + R.healing * dt);
      const i = Math.floor(p.y) * this.cave.w + Math.floor(p.x);
      if (m.sting <= 0 && isBuilt(this.cells[i], "spikes") && teamOf(this.cells[i]) !== p.team) {
        m.sting = R.spikeTime;
        this.hurt(id, goodOf(this.content, "spikes")?.power ?? 0, this.builders.get(i) ?? "");
        this.hitCell(i, 1, id);
      }
      // A dash takes you over it. Whoever pushed you in gets the knockout.
      if (this.cells[i] === CELL.HAZARD && p.dashT <= 0 && !calm(s, mode.prepare, R)) {
        p.hp -= R.hazardDamage * dt;
        m.calm = 0;
        if (m.sting <= 0) { m.sting = 0.3; this.show({ k: "burn", id, x: p.x, y: p.y }, p.x, p.y); }
        if (p.hp <= 0) {
          const by = m.pushed > 0 ? m.pusher : "";
          this.note({ k: "sank", id, by });
          this.hurt(id, 1, by);
        }
      }
      if (late > 0 && p.alive && !isSafe(p.x, p.y, this.cave.w, this.cave.h, s.safe)) {
        p.hp -= R.caveDamage * dt;
        m.calm = 0;
        if (p.hp <= 0) this.hurt(id, 1, "");
      }
    }
    for (const [id, p] of s.players) {
      if (!p.alive || !p.inGame) continue;
      if (bagOf(p) && this.isHome(p)) this.bank(id, p);
      for (const [k, q] of s.sacks) {
        if (Math.hypot(q.x - p.x, q.y - p.y) > 0.75 || bagOf(p) >= bagSize(R, p.pick)) continue;
        const got = [q.wood, q.stone, q.iron, q.gem], had = bagOf(p); s.sacks.delete(k);
        let room = bagSize(R, p.pick) - had;
        const took = got.map((n, m) => { const t = Math.min(n, Math.max(0, room)); room -= t; p[BAG[m]] += t; return t; });
        this.show({ k: "sack", id, x: q.x, y: q.y, got: took }, q.x, q.y); this.drop(q.x, q.y, got.map((n, m) => n - took[m]));
        break;
      }
    }
    this.stepCarts(dt);
    for (const [i, k] of [...this.kegs]) {
      if ((k.left -= dt) > 0) continue;
      this.kegs.delete(i); if (this.cells[i] !== CELL.KEG) continue;
      this.set(i, CELL.FLOOR); this.blast(i % this.cave.w + 0.5, Math.floor(i / this.cave.w) + 0.5, R.kegRadius, R.kegDig, R.kegPower, k.by, 0);
    }
    for (const [i, cd] of this.turrets) this.turrets.set(i, cd > 0 ? cd - dt : this.aimTurret(i));
    this.stepArrows(dt);
    for (const [id, b] of [...s.bombs]) {
      const left = (this.fuses.get(id) ?? 0) - dt;
      this.fuses.set(id, left);
      if (left <= 0) { s.bombs.delete(id); this.fuses.delete(id); this.explode(b); }
    }
  }
  /** Something happens in the same place on the land of every clan. Each clan only hears about its own. */
  private happen(what: Happening["what"]): void {
    const { cave, cells } = this, lands = cave.h > cave.lh ? 4 : 2, spots = what === "quake" ? crack(cave, this.rng) : lode(cave, cells, this.rng);
    if (!spots.length) return;
    for (let t = 1; t <= lands; t++) {
      const at = spots.map(([x, y]) => cave.index(t, x, y)).filter((i) => cells[i] >= CELL.DIRT && cells[i] <= (what === "quake" ? CELL.WOOD : CELL.GEM));
      for (const i of at) { if (what === "vein") this.bare.add(i); this.set(i, what === "quake" ? CELL.FLOOR : CELL.GEM); }
      if (cave.teams >= t) this.toTeam(t, what === "quake" ? { k: "quake", at } : { k: "vein", i: at[0] });
    }
  }
  /** Shoots at whoever is closest. Returns how long to wait. */
  private aimTurret(i: number): number {
    const x = i % this.cave.w + 0.5, y = Math.floor(i / this.cave.w) + 0.5, team = teamOf(this.cells[i]);
    let best: Player | null = null, near = this.rules.turretRange;
    for (const p of this.state.players.values()) {
      const d = Math.hypot(p.x - x, p.y - y);
      if (p.alive && p.inGame && p.team !== team && d < near && openLine(this.cells, this.cave.w, x, y, p.x, p.y, (c) => stopsTurret(c, team))) { near = d; best = p; }
    }
    if (!best) return 0.15;
    this.shoot(x, y, Math.atan2(best.y - y, best.x - x), team, this.builders.get(i) ?? "", goodOf(this.content, "turret")?.power ?? 0, true);
    return this.rules.turretTime;
  }
  private stepArrows(dt: number): void {
    const s = this.state;
    for (const [id, a] of [...s.arrows]) {
      const f = this.flights.get(id);
      let gone = !f || (f.left -= dt) <= 0;
      // Two short steps, so that arrows don't skip anybody.
      for (let n = 0; f && n < 2 && !gone; n++) {
        f.x += a.vx * dt / 2; f.y += a.vy * dt / 2;
        if (f.over ? stopsTurret(this.at(f.x, f.y), a.team) : !passable(this.at(f.x, f.y))) {
          const c = this.at(f.x, f.y);
          if (this.rules.arrowDig && (isBuilt(c, "barricade") || isBuilt(c, "turret"))) this.hitCell(Math.floor(f.y) * this.cave.w + Math.floor(f.x), f.damage * this.rules.arrowDig, a.owner);
          this.show({ k: "clink", x: f.x, y: f.y }, f.x, f.y); gone = true; break; }
        for (const [pid, p] of s.players) {
          if (!p.alive || !p.inGame || p.team === a.team || Math.hypot(p.x - f.x, p.y - f.y) > RADIUS + 0.1) continue;
          { const k = this.rules.arrowKnock / Math.hypot(a.vx, a.vy); this.hurt(pid, f.damage, a.owner, a.vx * k, a.vy * k, true); }
          gone = true;
          break;
        }
      }
      if (gone) { s.arrows.delete(id); this.flights.delete(id); }
    }
  }

  override contentChanged(): void {
    super.contentChanged();
    if (!Object.hasOwn(this.content.bots, this.state.botLevel)) this.state.botLevel = Object.keys(this.content.bots)[0];
    // Another number of clans needs another mountain.
    if (this.cave && this.cave.teams !== this.teams) { if (this.state.phase === "lobby") this.toLobby(); else this.startMatch(); }
  }
}

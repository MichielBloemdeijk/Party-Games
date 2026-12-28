import type { Game } from "./game.ts";
import { LAWS, type Law, type SignedLaw } from "./laws.ts";
import type { RoundOrder } from "./round.ts";

// Most laws change the settings of a round before it starts. The ones in here need somebody who watches the whole round.
// They work the same in every game: they only know where people are, and a game tells the rest in `law` (see LawHooks).

/** The laws that this file takes care of. */
export const LIVE: readonly Law[] = ["loud", "cuffs", "silent", "swap", "statues", "cold", "snitch", "pass"];

/** What a law has to know about a game. Everything is optional, except how to push. */
export interface LawHooks {
  /** How fast somebody has to be pushed to end up one unit further. 0 = nobody can be pushed here. */
  push(): number;
  /** Who is winning: higher is better, and the first number counts most. Without this, points. */
  rank?(id: string): number[];
  /** Seconds until the round has to end. Without this, the time limit of the mode. */
  left?(): number;
  /** False while it would be unfair to move people around or to make them stand still. */
  calm?(): boolean;
  /** False for somebody who can't be chained, moved or blown away right now. */
  free?(id: string): boolean;
  /** Somebody stands somewhere else from one moment to the next. */
  moved?(id: string, dx: number, dy: number): void;
}

/** Numbers that decide how annoying it gets. Distances are in units, about a big step, and times in seconds. */
export const RULES = {
  swap: { every: 20, warn: 3, shield: 1.2, /** Not this close to the end. */ late: 9 },
  cuffs: { long: 3.2, pull: 11, most: 8, reel: 7, /** How far you are dragged along when somebody on your chain is out. */ tug: 1.1, /** Before somebody who is alone gets a new chain. */ lonely: 1 },
  statues: { first: 7, play: 6, more: 6, stop: 3.4, grace: 0.7, far: 5, /** Whoever keeps walking is launched again, so ignoring the music never pays. */ again: 0.6, stick: 0.35, /** How many bots don't pay attention. */ sloppy: 0.15 },
  cold: { first: 3, every: 4, more: 2.5, ah: 1.1, range: 4.2, far: 3, back: 2 },
  silent: { judge: 5, again: 15, most: 4, votes: 6, slip: 2.6, late: 4 },
  pass: { first: 18, every: 24, hold: 6, late: 12 },
  loud: { again: 0.8 },
};

/** What everybody sees of the laws. Sent whenever it changes. */
export interface LawNews {
  written: SignedLaw[];
  /** Who judges a silent movie. "" = everybody together. */
  judge: string;
  leader: string;
  /** Groups of people on one chain. Everybody in it is tied to all the others. */
  chains: string[][];
  ill: string;
  /** Round time when the music returns, and who must stand still right now. */
  freeze?: { until: number; who: string[] };
}
/** Something that happens once. */
export type LawEvent =
  | { k: "soon"; in: number } | { k: "swap"; who: string[] }
  | { k: "stop"; for: number } | { k: "go" } | { k: "caught"; id: string }
  | { k: "ah"; id: string } | { k: "sneeze"; id: string; to: string }
  | { k: "pass"; for: number } | { k: "on" }
  | { k: "vote"; id: string; by: string } | { k: "judged"; id: string; by: string; how: "pie" | "peel" };
export interface LawMessage { news?: LawNews; event?: LawEvent }

/** The part of a player that laws touch. */
interface Body { x: number; y: number; z?: number; vx: number; vy: number; vz?: number; mx?: number; my?: number; dashT?: number; shield?: number; aim: number; alive: boolean; inGame: boolean; bot: boolean; team: number; kos: number }
type Someone = [string, Body];

const dist = (a: Body, b: Body) => Math.hypot(a.x - b.x, a.y - b.y);
const better = (a: number[], b: number[]) => { const i = a.findIndex((v, n) => v !== b[n]); return i >= 0 && a[i] > b[i]; };

/** Keeps the laws during one round. */
export class LawBook {
  readonly news: LawNews;
  /** Where the news goes. A test or a simulated war has nobody to tell. */
  send: (m: LawMessage) => void = () => {};
  /** Seconds that everything stands still, because people are passing on their devices. */
  held = 0;
  private readonly sim: Game<any>;
  private readonly on: Set<string>;
  private sent = "";
  private match = -1;
  private swapAt = 0; private warned = false;
  private ledAt = 0;
  private stillAt = 0; private catchAfter = new Map<string, number>(); private sloppy = new Set<string>(); private sticks = new Map<string, { x: number; y: number }>();
  private sneezeAt = 0; private ah = false;
  private passAt = 0;
  private ropes = new Map<string, number>(); private alone = new Map<string, number>(); private spots = new Map<string, { x: number; y: number }>();
  private judged = new Map<string, { at: number; times: number }>(); private judgedAt = -99; private served = 0; private votes = new Map<string, Map<string, number>>();

  constructor(sim: Game<any>, order: Pick<RoundOrder, "laws" | "written">) {
    this.sim = sim;
    this.on = new Set(order.laws);
    const written = order.laws.filter((l): l is Law => l in LAWS).map((law) => order.written?.find((w) => w.law === law) ?? { law, title: LAWS[law][0], by: "", name: "" });
    this.news = { written, judge: "", leader: "", chains: [], ill: "" };
    if (LIVE.some((l) => this.on.has(l))) this.watch();
  }

  /** Stands between the room and the game, so that no game has to do anything for it. */
  private watch(): void {
    const { sim } = this, { apply, tick } = sim;
    sim.apply = (id, cmd, dt) => { if (this.held <= 0) apply.call(sim, id, this.steer(id, cmd), dt); };
    sim.tick = (dt) => {
      if (this.held > 0) { if ((this.held -= dt) <= 0) { this.held = 0; this.event({ k: "on" }); } return; }
      tick.call(sim, dt);
      this.step(dt);
    };
  }

  // ---------------------------------------------------------------- lookups

  private has(law: Law): boolean { return this.on.has(law); }
  private event(event: LawEvent): void { this.send({ event }); }
  private body(id: string): Body | undefined { return this.sim.state.players.get(id) as unknown as Body | undefined; }
  /** Everybody who takes part. */
  private all(): Someone[] { return ([...this.sim.state.players] as unknown as Someone[]).filter(([, p]) => p.inGame); }
  /** Everybody who stands in the arena and can be moved. */
  private movable(id: string, p: Body): boolean { return p.inGame && p.alive && this.sim.active(p as never) && (this.sim.law?.free?.(id) ?? true); }
  private up(): Someone[] { return this.all().filter(([id, p]) => this.movable(id, p)); }
  private same(a: Body, b: Body): boolean { return this.sim.teams < 2 || a.team === b.team; }
  private get left(): number { const t = this.sim.mode.timeLimit; return this.sim.law?.left?.() ?? (t > 0 ? t - this.sim.state.timer : Infinity); }
  private get calm(): boolean { return this.sim.law?.calm?.() ?? true; }
  private get rng(): () => number { return this.sim.rng; }
  private throw(p: Body, dx: number, dy: number, far: number): boolean {
    const v = (this.sim.law?.push() ?? 0) * far, d = Math.hypot(dx, dy);
    if (!v || (p.shield ?? 0) > 0) return false;
    p.vx += (d > 1e-6 ? dx / d : 1) * v; p.vy += (d > 1e-6 ? dy / d : 0) * v;
    return true;
  }

  // ---------------------------------------------------------------- every step

  private reset(): void {
    const S = RULES;
    this.match = this.sim.matchId;
    this.swapAt = S.swap.every; this.warned = false; this.ledAt = 0;
    this.stillAt = S.statues.first + this.rng() * S.statues.more; this.catchAfter.clear(); this.sticks.clear();
    this.sneezeAt = S.cold.first + S.cold.every; this.ah = false; this.passAt = S.pass.first;
    this.ropes.clear(); this.alone.clear(); this.spots.clear();
    this.judged.clear(); this.votes.clear(); this.judgedAt = -99;
    delete this.news.freeze;
    Object.assign(this.news, { leader: "", chains: [], ill: "" });
  }

  private step(dt: number): void {
    const { phase, timer } = this.sim.state;
    if (this.match !== this.sim.matchId) this.reset();
    if (this.has("silent")) this.news.judge = this.judge();
    if (this.has("cuffs") && (phase === "countdown" || phase === "playing")) this.chain(dt, phase === "playing");
    if (phase === "playing") {
      if (this.has("loud")) this.lead(timer);
      if (this.has("statues")) this.music(timer);
      if (this.has("cold")) this.sneeze(timer);
      if (this.has("swap")) this.swap(timer);
      if (this.has("pass")) this.pass(timer);
    } else if (this.news.freeze) this.resume();
    const text = JSON.stringify(this.news);
    if (text !== this.sent) { this.sent = text; this.send({ news: this.news }); }
  }
  /** What somebody does. Bots listen to the music, most of the time. */
  private steer(id: string, cmd: any): any {
    if (!this.news.freeze) return cmd;
    const p = this.body(id);
    if (!p || !this.movable(id, p)) return cmd;
    if (!p.bot || this.sloppy.has(id)) { this.sticks.set(id, { x: cmd.mx ?? 0, y: cmd.my ?? 0 }); return cmd; }
    return { ...cmd, mx: 0, my: 0, ...("dash" in cmd ? { dash: false } : {}) };
  }

  // ---------------------------------------------------------------- Loud Leader

  /** Nobody leads while two people are just as good, except whoever led already. */
  private lead(now: number): void {
    if (now < this.ledAt) return;
    this.ledAt = now + RULES.loud.again;
    const rank = (id: string, p: Body) => this.sim.law?.rank?.(id) ?? [p.kos], all = this.all().map(([id, p]) => ({ id, rank: rank(id, p) })).sort((a, b) => (better(a.rank, b.rank) ? -1 : better(b.rank, a.rank) ? 1 : 0));
    const best = all.filter((x) => !better(all[0].rank, x.rank)).map((x) => x.id);
    this.news.leader = best.includes(this.news.leader) && best.length < all.length ? this.news.leader : best.length === 1 && all.length > 1 ? best[0] : "";
  }

  // ---------------------------------------------------------------- Handcuffs

  private chain(dt: number, live: boolean): void {
    const C = RULES.cuffs, up = new Map(this.up()), news = this.news;
    // Whoever is out lets go, but not without a last tug.
    const chains = news.chains.map((group) => {
      const stay = group.filter((id) => up.has(id));
      if (live) for (const id of group) {
        const at = up.has(id) ? null : this.spots.get(id);
        if (at) for (const o of stay) { const q = up.get(o)!; this.throw(q, at.x - q.x, at.y - q.y, C.tug); }
      }
      return stay;
    }).filter((g) => g.length > 1);
    const tied = new Set(chains.flat());
    for (const id of [...this.alone.keys()]) if (tied.has(id) || !up.has(id)) this.alone.delete(id);
    for (const [id] of up) if (!tied.has(id)) this.alone.set(id, (this.alone.get(id) ?? 0) + dt);
    // Before the start everybody is chained at once. Later you get a moment of freedom.
    const waiting = [...this.alone].filter(([, t]) => !live || t > C.lonely).map(([id]) => id);
    while (waiting.length) {
      const id = waiting.shift()!, p = up.get(id)!, near = (list: string[]) => list.filter((o) => this.same(p, up.get(o)!)).sort((a, b) => dist(p, up.get(a)!) - dist(p, up.get(b)!))[0];
      const mate = near(waiting);
      if (mate) { waiting.splice(waiting.indexOf(mate), 1); this.tie(chains, [id, mate], up); continue; }
      // One too many. A chain of three gives somebody back, and otherwise a pair becomes three. There everybody is tied to both others, so nobody is stuck in the middle.
      const trio = chains.find((g) => g.length > 2 && this.same(p, up.get(g[0])!));
      if (trio) { const o = near(trio)!; trio.splice(trio.indexOf(o), 1); this.tie(chains, [id, o], up); continue; }
      const pair = near(chains.flat());
      if (pair) { const g = chains.find((x) => x.includes(pair))!; g.push(id); for (const o of g) if (o !== id) this.rope(id, o, up); }
    }
    news.chains = chains;
    this.spots.clear();
    if (live) for (const g of chains) for (let i = 0; i < g.length; i++) for (let j = i + 1; j < g.length; j++) this.pull(up.get(g[i])!, up.get(g[j])!, [g[i], g[j]].sort().join(), dt);
    for (const g of chains) for (const id of g) { const { x, y } = up.get(id)!; this.spots.set(id, { x, y }); }
  }
  private tie(chains: string[][], pair: string[], up: Map<string, Body>): void { chains.push(pair); this.rope(pair[0], pair[1], up); for (const id of pair) this.alone.delete(id); }
  /** A new chain is as long as it has to be, and then gets shorter. */
  private rope(a: string, b: string, up: Map<string, Body>): void { this.ropes.set([a, b].sort().join(), dist(up.get(a)!, up.get(b)!)); this.alone.delete(a); }
  private pull(a: Body, b: Body, key: string, dt: number): void {
    const C = RULES.cuffs, d = dist(a, b), long = Math.max(C.long, Math.min(this.ropes.get(key) ?? d, Math.max(d, C.long)) - C.reel * dt), over = d - long;
    this.ropes.set(key, long);
    if (over <= 0 || !(this.sim.law?.push() ?? 0)) return;
    // Both are pulled just as hard. A wall is stronger than the chain.
    const k = Math.min(C.most, over * C.pull) * dt / d, dx = (b.x - a.x) * k, dy = (b.y - a.y) * k;
    a.x += dx; a.y += dy; b.x -= dx; b.y -= dy;
  }

  // ---------------------------------------------------------------- Trading Places

  private swap(now: number): void {
    const S = RULES.swap;
    if (now < this.swapAt - S.warn) return;
    if (!this.warned) {
      // It waits for a fair moment. Close to the end there is none.
      if (!this.calm || this.news.freeze) { this.swapAt = now + S.warn; return; }
      if (this.left < S.warn + S.late || this.up().length < 2) return;
      this.warned = true; this.swapAt = now + S.warn;
      return this.event({ k: "soon", in: S.warn });
    }
    if (now < this.swapAt) return;
    this.warned = false;
    this.swapAt = now + S.every;
    const up = this.up(), sides = new Map<number, Someone[]>(), who: string[] = [];
    for (const x of up) { const t = this.sim.teams < 2 ? 0 : x[1].team; sides.set(t, [...(sides.get(t) ?? []), x]); }
    for (const list of sides.values()) {
      if (list.length < 2) continue;
      for (let i = list.length - 1; i > 0; i--) { const j = Math.floor(this.rng() * (i + 1)); [list[i], list[j]] = [list[j], list[i]]; }
      // One big circle, so nobody keeps their own place.
      const at = list.map(([, p]) => ({ x: p.x, y: p.y, z: p.z }));
      list.forEach(([id, p], i) => {
        const to = at[(i + 1) % list.length], dx = to.x - p.x, dy = to.y - p.y;
        p.x = to.x; p.y = to.y; p.vx = p.vy = 0;
        if (p.z !== undefined) p.z = to.z;
        for (const k of ["vz", "mx", "my", "dashT"] as const) if (p[k] !== undefined) p[k] = 0;
        if (p.shield !== undefined) p.shield = Math.max(p.shield, S.shield);
        this.sim.law?.moved?.(id, dx, dy);
        who.push(id);
      });
    }
    // The chains are too long now, and pull everybody together again.
    for (const g of this.news.chains) for (const a of g) for (const b of g) if (a < b) this.ropes.set([a, b].join(), dist(this.body(a)!, this.body(b)!));
    this.event({ k: "swap", who });
  }

  // ---------------------------------------------------------------- Musical Statues

  private resume(): void {
    delete this.news.freeze;
    this.event({ k: "go" });
  }
  private music(now: number): void {
    const S = RULES.statues, freeze = this.news.freeze;
    if (!freeze) {
      if (now < this.stillAt || !this.calm || this.warned || this.left < S.stop + 2) return;
      this.catchAfter.clear(); this.sticks.clear(); this.sloppy.clear();
      for (const [id, p] of this.all()) if (p.bot && this.rng() < S.sloppy) this.sloppy.add(id);
      this.event({ k: "stop", for: S.stop });
    } else if (now >= freeze.until) {
      this.stillAt = now + S.play + this.rng() * S.more;
      return this.resume();
    }
    const up = this.up();
    // Keep the deadline fixed so the room only sends news on a change of players.
    this.news.freeze = { until: freeze?.until ?? now + S.stop, who: up.map(([id]) => id) };
    for (const [id, p] of up) {
      // Give somebody who just landed the same time to let go as at the start.
      if (!freeze?.who.includes(id)) this.catchAfter.set(id, now + S.grace);
      const s = this.sticks.get(id);
      // Backwards, so that nobody gets anywhere with it.
      if (!s || Math.hypot(s.x, s.y) < S.stick || now < this.catchAfter.get(id)! || !this.throw(p, -s.x, -s.y, S.far)) continue;
      this.catchAfter.set(id, now + S.again);
      this.event({ k: "caught", id });
    }
    this.sticks.clear();
  }

  // ---------------------------------------------------------------- A Cold Going Around

  private sneeze(now: number): void {
    const C = RULES.cold, up = this.up(), news = this.news, p = up.find(([id]) => id === news.ill)?.[1];
    if (!p) {
      // Somebody else gets it.
      if (now > C.first && up.length) { news.ill = up[Math.floor(this.rng() * up.length)][0]; this.sneezeAt = now + C.every; this.ah = false; }
      else news.ill = "";
      return;
    }
    if (!this.ah && now >= this.sneezeAt - C.ah) { this.ah = true; this.event({ k: "ah", id: news.ill }); }
    if (now < this.sneezeAt) return;
    const near = up.filter(([id, q]) => id !== news.ill && dist(p, q) < C.range && (q.shield ?? 0) <= 0).sort((a, b) => dist(p, a[1]) - dist(p, b[1])), id = news.ill;
    for (const [, q] of near) this.throw(q, q.x - p.x, q.y - p.y, C.far * (1 - 0.5 * dist(p, q) / C.range));
    this.throw(p, -Math.cos(p.aim), -Math.sin(p.aim), C.back);
    if (near[0]) news.ill = near[0][0];
    this.ah = false; this.sneezeAt = now + C.every + this.rng() * C.more;
    this.event({ k: "sneeze", id, to: near[0]?.[0] ?? "" });
  }

  // ---------------------------------------------------------------- Pass It On

  /** The whole round stands still, so passing on a device costs nobody anything. */
  private pass(now: number): void {
    const P = RULES.pass;
    if (now < this.passAt || this.warned || this.news.freeze) return;
    this.passAt = now + P.every;
    if (this.left < P.late || this.all().filter(([, p]) => !p.bot).length < 2) return;
    this.held = P.hold;
    this.event({ k: "pass", for: P.hold });
  }

  // ---------------------------------------------------------------- Silent Movie

  /** The writer, unless that is a bot or somebody who is not here. */
  private judge(): string {
    const by = this.news.written.find((l) => l.law === "silent")?.by ?? "", p = this.body(by);
    return p && !p.bot && p.inGame ? by : "";
  }
  /** How many people have to point at somebody. The judge does it alone. The others together can catch the judge, and without a judge everybody. 0 = it's not up to you. */
  needs(by: string, id: string): number {
    const { judge } = this.news;
    if (judge && by !== judge && id !== judge) return 0;
    return judge && by === judge ? 1 : Math.min(2, this.all().filter(([o, p]) => o !== id && !p.bot).length);
  }
  /** `by` heard `id` make a sound. */
  point(by: string, id: string): void {
    const S = RULES.silent, p = this.body(id), now = this.sim.state.timer, last = this.judged.get(id) ?? { at: -99, times: 0 }, need = this.needs(by, id);
    if (!this.has("silent") || this.sim.state.phase !== "playing" || this.held > 0 || this.left < S.late || by === id || !this.body(by)?.inGame || !p?.inGame || p.bot || !need) return;
    if (now - this.judgedAt < S.judge || now - last.at < S.again || last.times >= S.most) return;
    const votes = this.votes.get(id) ?? new Map<string, number>();
    votes.set(by, now); this.votes.set(id, votes);
    if ([...votes.values()].filter((at) => now - at < S.votes).length < need) return this.event({ k: "vote", id, by });
    this.votes.delete(id);
    this.judged.set(id, { at: now, times: last.times + 1 }); this.judgedAt = now;
    // Pie first, then a banana peel. Who is out, or can't be pushed here, only gets pie.
    const a = this.rng() * Math.PI * 2, slips = ++this.served % 2 === 0 && this.up().some(([o]) => o === id) && this.throw(p, Math.cos(a), Math.sin(a), S.slip);
    this.event({ k: "judged", id, by, how: slips ? "peel" : "pie" });
  }
}

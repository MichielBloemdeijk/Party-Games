/** Units beat each other in a circle: darts beat bombers, bombers beat tanks, tanks beat darts. */
export const UNITS = {
  dart: { speed: 0.3, life: 1, every: 3.4, beats: "bomber" },
  tank: { speed: 0.22, life: 1.6, every: 3.4, beats: "dart" },
  bomber: { speed: 0.25, life: 1.2, every: 3.3, beats: "tank" },
} as const;
export type Unit = keyof typeof UNITS;
export const UNIT_IDS = Object.keys(UNITS) as Unit[];
export type Army = Record<Unit, number>;
export const armyOf = (dart = 0, tank = 0, bomber = 0): Army => ({ dart, tank, bomber });
export const sizeOf = (a?: Army) => a ? a.dart + a.tank + a.bomber : 0;

export const FINALE = {
  /** Acts of so many seconds, with a game between every two of them. */
  seconds: 150,
  /** Units per second that one unit takes out, and how much more against what it beats. */
  hit: 0.1, beats: 2.5,
  /** Defenders on a planet with a fort count for this much more. */
  fort: 1.5, yard: 1.5,
  /** How much faster a ship builds than a planet, normally and for a side that has no planet left. */
  ship: 1, lonely: 2,
  /** Seconds of uninterrupted control needed to end an act or win the battle. */
  grip: 20,
  /** How much harder a side without any planet hits. It has nothing to lose. */
  brave: 1.5,
  /** The share of the crowns of its owner that you steal with every planet you take. So the leader is always the best target. */
  loot: 0.1,
  /** A planet with this many units of its owner stops building. */
  full: 30,
  /** What you start with, plus what every fleet of the war is worth. */
  base: 8, fleet: 4,
  /** Units for the best third in a game, and for anybody without planets who ends in the top half. */
  prize: 8, comeback: 14,
  /** Crowns for the best third in a game, times the number of the act. */
  crowns: 12,
  /** How many planets the black hole leaves for the last act. */
  left: 5, warning: 25,
};
export interface Node { x: number; y: number; next: number[]; owner: number; building: SpotBuilding; level: number; home: boolean; make: Unit; ready: number; gone: boolean; doomed: boolean; armies: Record<number, Army> }
export interface Move { side: number; from: number; to: number; at: number; army: Army }
export interface FinaleState { nodes: Node[]; moves: Move[]; act: number; left: number; /** Of one act. */ seconds: number; phase: "map" | "game" | "over"; acts: number; sides: number;
  /** Crowns: every planet gives its owner one every ten seconds, times the number of the act. The most crowns wins. */
  crowns: number[]; winner: number;
  /** Sides that had to draw lots for first place after counting crowns and units. */
  draw?: number[];
  /** Somebody holds every planet, and this is how long the others still have to take one back. */
  grip?: { side: number; left: number };
  /** The battle ended early, because the winner held every planet. */
  swept?: true }

export type SpotBuilding = "" | "mine" | "fort" | "yard" | "monument";
/** A planet at the start of the finale. A fort protects, and a yard builds faster. */
export interface Spot { x: number; y: number; next: number[]; owner: number; building: SpotBuilding; level: number }
/** Where the ship of a side starts, next to which planets, and with how many fleets. Neighbours are about 1 apart. */
export interface Home { x: number; y: number; next: number[]; fleets: number }

/** Equal planet time can add up in different orders. Ignore rounding noise far below a single tick. */
export function crownLeaders(crowns: number[]): number[] {
  const best = Math.max(...crowns);
  return crowns.map((_, side) => side).filter((side) => best - crowns[side] < 1e-8);
}

/** The last battle of a long game, on the same map. It runs by itself: planets build units, and you only say where they go. */
export class Finale {
  readonly state: FinaleState;
  private readonly rng: () => number;
  constructor(rng: () => number, state: FinaleState) { this.rng = rng; this.state = state; }

  /** The start of a finale. The ships come after all planets. */
  static state(spots: Spot[], homes: Home[], acts: number, seconds = FINALE.seconds): FinaleState {
    const nodes: Node[] = spots.map((p) => ({ x: p.x, y: p.y, next: [...p.next], owner: p.owner, building: p.building, level: p.level, home: false, make: "dart", ready: 0, gone: false, doomed: false, armies: p.owner < 0 ? {} : { [p.owner]: armyOf(3) } }));
    homes.forEach((h, i) => {
      const id = nodes.length;
      nodes.push({ x: h.x, y: h.y, next: [...h.next], owner: i, building: "", level: 0, home: true, make: "dart", ready: 0, gone: false, doomed: false, armies: { [i]: armyOf(FINALE.base + h.fleets * FINALE.fleet) } });
      for (const n of h.next) nodes[n].next.push(id);
    });
    return { nodes, moves: [], act: 1, left: seconds, seconds, phase: "map", acts, sides: homes.length, crowns: homes.map(() => 0), winner: -1 };
  }
  /** Marks what is eaten first. Call this once, for a new finale. */
  begin(): this { this.doom(); return this; }

  held(side: number): number { return this.state.nodes.filter((n) => !n.gone && !n.home && n.owner === side).length; }
  units(side: number): number { return this.state.nodes.reduce((a, n) => a + sizeOf(n.armies[side]), 0) + this.state.moves.reduce((a, m) => a + (m.side === side ? sizeOf(m.army) : 0), 0); }

  /** Sends part of the units on a planet to the next one. */
  send(side: number, from: number, to: number, share = 1): boolean {
    const s = this.state, n = s.nodes[from], mine = n?.armies[side];
    if (s.phase !== "map" || !mine || !n.next.includes(to) || s.nodes[to].gone || (s.nodes[to].home && s.nodes[to].owner !== side) || !(share > 0)) return false;
    const army = armyOf();
    for (const u of UNIT_IDS) { army[u] = share >= 1 ? mine[u] : Math.floor(mine[u] * share); mine[u] -= army[u]; }
    if (sizeOf(army) < 1) { for (const u of UNIT_IDS) mine[u] += army[u]; return false; }
    s.moves.push({ side, from, to, at: 0, army });
    return true;
  }
  setMake(side: number, node: number, unit: Unit): boolean {
    const n = this.state.nodes[node];
    if (!n || n.owner !== side || !Object.hasOwn(UNITS, unit)) return false;
    n.make = unit;
    return true;
  }

  tick(dt: number): void {
    const s = this.state;
    if (s.phase !== "map") return;
    for (const m of s.moves) {
      const a = s.nodes[m.from], b = s.nodes[m.to], slow = Math.min(...UNIT_IDS.filter((u) => m.army[u] > 0).map((u) => UNITS[u].speed));
      m.at += dt * slow / Math.max(0.5, Math.hypot(a.x - b.x, a.y - b.y));
      if (m.at < 1 || b.gone) continue;
      const at = b.armies[m.side] ??= armyOf();
      for (const u of UNIT_IDS) at[u] += m.army[u];
    }
    s.moves = s.moves.filter((m) => m.at < 1 && !s.nodes[m.to].gone);
    for (const n of s.nodes) if (!n.gone) {
      this.fight(n, dt); this.produce(n, dt);
      if (n.owner >= 0 && !n.home) s.crowns[n.owner] += dt / 10 * s.act;
    }
    s.left -= dt;
    this.squeeze(dt);
    if (s.phase === "map" && s.left <= 0) this.endAct();
  }
  /** With every planet in one hand there is nothing to wait for. Only taking one back stops the clock, because a single ship at a time could stretch it forever. */
  protected squeeze(dt: number, decisive = this.state.act >= this.state.acts): void {
    const s = this.state, open = s.nodes.filter((n) => !n.gone && !n.home), side = open[0]?.owner ?? -1;
    if (side < 0 || open.some((n) => n.owner !== side)) { delete s.grip; return; }
    if (s.grip?.side !== side) s.grip = { side, left: FINALE.grip };
    s.grip.left -= dt;
    // Whoever is about to take a planet may finish that fight. That can't last: the smaller side is always nearly gone.
    if (s.grip.left <= 0 && open.some((n) => Object.keys(n.armies).some((i) => +i !== side && sizeOf(n.armies[+i]) > sizeOf(n.armies[side] ?? armyOf())))) s.grip.left = Math.min(0.1, s.left);
    if (s.grip.left > 0 || s.left <= 0) return;
    delete s.grip;
    // They would have earned these anyway.
    s.crowns[side] += open.length * s.left / 10 * s.act;
    s.left = 0;
    if (decisive) { s.swept = true; this.end(side); }
  }
  private fight(n: Node, dt: number): void {
    const here = Object.keys(n.armies).map(Number).filter((i) => sizeOf(n.armies[i]) > 0);
    if (here.length > 1) {
      const brave = new Set(here.filter((i) => !this.held(i)));
      const hurt = new Map<number, Army>(here.map((i) => [i, armyOf()]));
      for (const a of here) {
        // Everybody spreads their fire over all others, so a fight of three has no favourite.
        const foes = here.filter((b) => b !== a), total = foes.reduce((t, b) => t + sizeOf(n.armies[b]), 0), strong = n.owner === a && n.building === "fort" ? FINALE.fort : brave.has(a) ? FINALE.brave : 1;
        for (const b of foes) for (const v of UNIT_IDS) for (const u of UNIT_IDS)
          hurt.get(b)![v] += n.armies[a][u] * n.armies[b][v] / total * (UNITS[u].beats === v ? FINALE.beats : 1) * FINALE.hit * strong / UNITS[v].life * dt;
      }
      for (const i of here) for (const u of UNIT_IDS) n.armies[i][u] = Math.max(0, n.armies[i][u] - hurt.get(i)![u]);
      for (const i of here) if (sizeOf(n.armies[i]) < 0.5) delete n.armies[i];
    }
    const left = Object.keys(n.armies).map(Number).filter((i) => sizeOf(n.armies[i]) > 0);
    if (left.length === 1 && left[0] !== n.owner) {
      if (n.owner >= 0) {
        n.building = n.building === "fort" ? "" : n.building;
        const { crowns } = this.state, loot = crowns[n.owner] * FINALE.loot;
        crowns[n.owner] -= loot; crowns[left[0]] += loot;
      }
      n.owner = left[0]; n.ready = 0;
    }
  }
  private produce(n: Node, dt: number): void {
    if (n.owner < 0 || Object.keys(n.armies).some((i) => +i !== n.owner && sizeOf(n.armies[+i]) > 0)) return;
    const mine = n.armies[n.owner] ??= armyOf();
    if (sizeOf(mine) >= FINALE.full) return;
    n.ready += dt / UNITS[n.make].every * (n.building === "yard" ? 1 + (FINALE.yard - 1) * n.level : 1) * (!n.home ? 1 : this.held(n.owner) ? FINALE.ship : FINALE.lonely);
    if (n.ready >= 1) { n.ready--; mine[n.make]++; }
  }

  /** Marks what the black hole eats after this act: always what is furthest out. */
  private doom(): void {
    const s = this.state, open = s.nodes.filter((n) => !n.gone && !n.home), acts = s.acts - s.act;
    if (acts < 1) return;
    const n = Math.ceil((open.length - FINALE.left) / acts);
    open.map((v) => ({ v, r: Math.hypot(v.x, v.y) + this.rng() * 0.1 })).sort((a, b) => b.r - a.r).slice(0, Math.max(0, n)).forEach((o) => { o.v.doomed = true; });
  }
  private endAct(): void {
    const s = this.state;
    for (const n of s.nodes) if (n.doomed && !n.gone) { n.gone = true; n.doomed = false; n.owner = -1; n.armies = {}; }
    s.moves = s.moves.filter((m) => !s.nodes[m.to].gone);
    delete s.grip;
    for (const n of s.nodes) n.next = n.next.filter((i) => !s.nodes[i].gone);
    // A ship is never eaten. It flies on to the two planets that are now closest.
    s.nodes.forEach((h, id) => {
      if (!h.home) return;
      const near = s.nodes.map((_, i) => i).filter((i) => !s.nodes[i].gone && !s.nodes[i].home).sort((a, b) => Math.hypot(s.nodes[a].x - h.x, s.nodes[a].y - h.y) - Math.hypot(s.nodes[b].x - h.x, s.nodes[b].y - h.y)).slice(0, 2);
      for (const i of near) { if (!h.next.includes(i)) h.next.push(i); if (!s.nodes[i].next.includes(id)) s.nodes[i].next.push(id); }
    });
    if (s.act >= s.acts) {
      const leaders = crownLeaders(s.crowns);
      if (leaders.length === 1) return this.end(leaders[0]);
      const most = Math.max(...leaders.map((side) => this.units(side)));
      const tied = leaders.filter((side) => this.units(side) === most);
      if (tied.length === 1) return this.end(tied[0]);
      s.draw = tied;
      return this.end(tied[Math.floor(this.rng() * tied.length)]);
    }
    s.phase = "game";
  }
  /** The game between two acts. The best third gets units, and so does whoever has no planet left and ends in the top half. `order` has the sides, best first. */
  played(order: number[]): boolean {
    const s = this.state;
    if (s.phase !== "game") return false;
    const back = Math.ceil(order.length / 2), prize = Math.ceil(order.length / 3);
    order.forEach((side, i) => {
      const mine = s.nodes.filter((n) => !n.gone && n.owner === side).sort((a, b) => sizeOf(b.armies[side]) - sizeOf(a.armies[side]))[0];
      const lost = !this.held(side);
      if (i < prize) s.crowns[side] += FINALE.crowns * s.act;
      if (!lost || i >= back) { if (i < prize) (mine.armies[side] ??= armyOf()).dart += FINALE.prize; return; }
      // They land where the fewest units are.
      const spot = s.nodes.filter((n) => !n.gone && !n.home).sort((a, b) => Object.values(a.armies).reduce((t, x) => t + sizeOf(x), 0) - Object.values(b.armies).reduce((t, x) => t + sizeOf(x), 0))[0];
      const at = spot.armies[side] ??= armyOf(); at.dart += FINALE.comeback;
    });
    s.act++; s.left = s.seconds; s.phase = "map";
    this.doom();
    return true;
  }
  private end(winner: number): void { this.state.winner = winner; this.state.phase = "over"; }
}

/** A simulated general. `sharp` is how often they look, per second. */
export function command(f: Finale, side: number, rng: () => number, dt: number, sharp: number): void {
  const s = f.state;
  if (rng() > dt * sharp) return;
  const mine = s.nodes.map((_, i) => i).filter((i) => sizeOf(s.nodes[i].armies[side]) >= 1), all = (i: number, not: number) => Object.entries(s.nodes[i].armies).reduce((t, [k, a]) => t + (+k === not ? 0 : sizeOf(a)), 0);
  if (!mine.length) return;
  const from = mine[Math.floor(rng() * mine.length)], n = s.nodes[from], here = sizeOf(n.armies[side]);
  if (n.owner === side && rng() < 0.2) f.setMake(side, from, UNIT_IDS[Math.floor(rng() * 3)]);
  const ways = n.next.filter((i) => !s.nodes[i].gone && !s.nodes[i].home);
  if (!ways.length) return;
  const r = (i: number) => Math.hypot(s.nodes[i].x, s.nodes[i].y);
  if (n.doomed && s.left < FINALE.warning) { f.send(side, from, ways.sort((a, b) => r(a) - r(b))[0]); return; }
  const target = ways.filter((i) => s.nodes[i].owner !== side && !(s.nodes[i].doomed && s.left < 40)).sort((a, b) => all(a, side) - all(b, side))[0];
  if (target !== undefined) { if (here * 0.8 > all(target, side) * (s.nodes[target].building === "fort" ? 1.5 : 1) + 1) f.send(side, from, target, 0.8); }
  else if (here > 4) f.send(side, from, ways[Math.floor(rng() * ways.length)], 0.7);
}

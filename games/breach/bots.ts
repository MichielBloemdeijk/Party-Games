import { BLOCKS, CELL, isBuilt, isSafe, passable, teamOf } from "./cave.ts";
import { offer, pay, pileOf } from "./forge.ts";
import { IDLE, bagOf, loadOf, type Command, type Player } from "./schema.ts";
import type { BreachSim } from "./sim.ts";
import { GEAR, KINDS, MATERIALS, bagSize, type Kind } from "./spec.ts";

export interface Brain {
  /** Seconds until the next plan, and until the next look around. */
  plan: number; look: number;
  path: number[];
  rest: number;
  /** Decides whether it attacks or guards, and what it likes to buy. */
  nature: number;
  foe: string; miss: number; act: number; dist: number; aim: number;
  /** The way out of the blast of a bomb, or nothing. */
  flee: number | undefined;
}
export const newBrain = (rng: () => number): Brain => ({ plan: rng(), look: 0, path: [], rest: 0, nature: rng(), foe: "", miss: 0, act: 0, dist: 1, aim: 0, flee: undefined });

export type Type = "builder" | "rusher" | "mixed";
/** What each type saves for. */
const WISHES: Record<Type, Kind[]> = {
  builder: ["pick", "armour", "sword", "bow", "armour", "sword", "bow", "armour", "sword", "pick", "bomb"],
  rusher: ["pick", "sword", "armour", "sword", "bow", "armour", "pick", "bomb"],
  mixed: ["pick", "sword", "armour", "bow", "sword", "armour", "pick", "bomb"],
};

const crewOf = (sim: BreachSim, team: number) => [...sim.state.players.values()].filter((o) => o.bot && o.inGame && o.team === team);
/** Of every two bots or more, the last ones are builders and stay home. The others rush, or are mixed. A bot on its own is mixed. */
export function typeOf(sim: BreachSim, p: Player, nature: number): Type {
  const crew = crewOf(sim, p.team), rank = crew.indexOf(p), raiders = Math.min(crew.length - 1, Math.round(crew.length * sim.bot.raiders));
  if (rank < 0 || crew.length < 2) return "mixed";
  if (rank >= raiders) return "builder";
  return (raiders > 1 ? rank % 2 === 0 : nature < 0.5) ? "rusher" : "mixed";
}

/** Plays for a bot through the same controls as people have, and only with what its clan knows of the map. */
export function botThink(sim: BreachSim, id: string, p: Player, b: Brain, dt: number): Command {
  const cmd: Command = { ...IDLE, aim: b.aim, dist: b.dist };
  if (!p.alive || sim.state.phase !== "playing") { b.path = []; return cmd; }
  const { w, h } = sim.cave, known = sim.known[p.team], open = sim.state.open;
  b.plan -= dt; b.look -= dt; b.rest -= dt;
  b.dist = 1;

  if (b.look <= 0) {
    b.look = sim.bot.reaction * (0.7 + sim.rng() * 0.6);
    b.miss = (sim.rng() - 0.5) * 2 * sim.bot.miss;
    b.foe = "";
    b.flee = undefined;
    for (const bomb of sim.state.bombs.values()) if (Math.hypot(p.x - bomb.tx, p.y - bomb.ty) < sim.rules.bombRadius + 0.3) b.flee = Math.atan2(p.y - bomb.ty, p.x - bomb.tx);
    let near = 8;
    for (const [other, o] of sim.state.players) {
      const d = Math.hypot(o.x - p.x, o.y - p.y);
      if (o.alive && o.inGame && o.team !== p.team && d < near && known[Math.floor(o.y) * w + Math.floor(o.x)] !== CELL.UNKNOWN && sim.clear(p.x, p.y, o.x, o.y, p.team, known)) { near = d; b.foe = other; }
    }
  }
  if (b.plan <= 0) { b.plan = 0.8 + sim.rng() * 0.5; plan(sim, p, b); }

  // Follow the path, and dig through whatever is in the way.
  while (b.path.length && Math.hypot(b.path[0] % w + 0.5 - p.x, Math.floor(b.path[0] / w) + 0.5 - p.y) < 0.22) b.path.shift();
  const next = b.path[0], hot = (x: number, y: number) => known[Math.floor(y) * w + Math.floor(x)] === CELL.HAZARD, inside = hot(p.x, p.y);
  /** Is there a hazard this close in that direction? */
  const risky = (dx: number, dy: number, far: number) => { for (let d = 0.3; d <= far; d += 0.3) if (hot(p.x + dx * d, p.y + dy * d)) return true; return false; };
  if (next !== undefined && b.rest <= 0) {
    const dx = next % w + 0.5 - p.x, dy = Math.floor(next / w) + 0.5 - p.y, d = Math.hypot(dx, dy);
    cmd.aim = Math.atan2(dy, dx);
    if (!passable(known[next], p.team)) { cmd.use = true; if (d > 1.02) { cmd.mx = dx / d; cmd.my = dy / d; } }
    else { cmd.mx = dx / d; cmd.my = dy / d; }
    // Over a hazard they build a bridge, or else they wait until they can dash.
    if (known[next] === CELL.HAZARD && !inside) {
      const x = next % w + 0.5, y = Math.floor(next / w) + 0.5;
      if (!b.act && !sim.whyNot(p, "barricade", x, y)) { b.act = KINDS.indexOf("barricade") + 1; b.aim = cmd.aim; b.dist = d; }
      else if (p.dashCd <= 0) cmd.dash = true;
      if (!cmd.dash) cmd.mx = cmd.my = 0;
    }
  }

  const foe = sim.state.players.get(b.foe);
  if (foe?.alive) {
    const dx = foe.x - p.x, dy = foe.y - p.y, d = Math.hypot(dx, dy);
    // Whoever is busy with a wall or the core only stops for somebody who is close.
    const busy = cmd.use && d > (isBuilt(known[next!], "core") ? 1.6 : 2.6), far = d > (p.bow ? 3 : 4.5);
    if (!busy) {
      cmd.aim = Math.atan2(dy, dx) + b.miss * Math.min(1, d / 4);
      cmd.use = d < sim.rules.swingReach + 0.2;
      cmd.shoot = d > 1.4;
      if (d < 1) { cmd.mx = cmd.my = 0; }
      else if (!inside && risky(dx / d, dy / d, Math.min(d, 1.2))) { /* Keep to the path. */ }
      else if (!far || !b.path.length) { cmd.mx = dx / d; cmd.my = dy / d; }
    }
    if (!busy && d > 2 && d < 3.5 && b.miss > 0 && !risky(cmd.mx, cmd.my, 2.4)) cmd.dash = true;
  }
  // Out of the way of a bomb, but not into lava.
  if (b.flee !== undefined && !inside && !risky(Math.cos(b.flee), Math.sin(b.flee), 1.2)) { cmd.mx = Math.cos(b.flee); cmd.my = Math.sin(b.flee); }
  // Bombs are for turrets and the core.
  if (open && p.bombs) {
    for (let y = -4; y <= 4; y++) for (let x = -4; x <= 4; x++) {
      const i = (Math.floor(p.y) + y) * w + Math.floor(p.x) + x, c = known[i] ?? 0, d = Math.hypot(x, y);
      if (d < 2.6 || teamOf(c) === p.team || Math.floor(p.y) + y >= h || !(isBuilt(c, "turret") || isBuilt(c, "core"))) continue;
      cmd.bomb = true; cmd.aim = Math.atan2(y, x); cmd.dist = d;
    }
  }
  // Orders for the forge last one step, and need a pause in between.
  if (b.act) { cmd.act = b.act; cmd.aim = b.aim; cmd.dist = b.dist; b.act = 0; }
  if (!cmd.act) b.aim = cmd.aim;
  return cmd;
}

const total = (p: Player) => GEAR.reduce((n, g) => n + p[g], 0);

function plan(sim: BreachSim, p: Player, b: Brain): void {
  const { w, h, lw, lh, mid, teams, spot, cores, forges } = sim.cave, known = sim.known[p.team], open = sim.state.open, own = cores[p.team], pile = pileOf(sim.content, sim.state, p);
  const { cost, from } = reachable(sim, p, known);
  const cell = (x: number, y: number) => Math.floor(y) * w + Math.floor(x);
  /** The block this far from the outer edges, on the land of this clan. */
  const mine = (x: number, y: number) => { const s = spot(p.team, x + 0.5, y + 0.5); return cell(s.x, s.y); };
  const go = (i: number) => { const path: number[] = []; for (let at = i; at >= 0 && from[at] !== -1; at = from[at]) path.unshift(at); b.path = path; };
  /** The closest block that `ok` likes, where being liked less counts as further away. */
  const best = (ok: (i: number) => number): number => { let at = -1, low = Infinity; for (let i = 0; i < known.length; i++) { const like = ok(i); if (like > 0 && cost[i] / like < low) { low = cost[i] / like; at = i; } } return at; };
  const next = (kind: Kind) => offer(sim.content, sim.state, p, kind);
  const canPay = (kind: Kind) => { const g = next(kind); return !!g && !!pay(pile, g.cost, sim.rules.swap); };

  // People come first: bots don't empty the pile while somebody of flesh and blood still has less, unless there is plenty for both.
  const people = [...sim.state.players.values()].filter((o) => !o.bot && o.inGame && o.team === p.team), hurry = open || sim.wallIn < 30;
  const free = hurry || sim.rules.materials === "personal" || !people.length, shared = sim.rules.gear === "shared";
  const plenty = (kind: Kind) => free || !!next(kind)?.cost.every((much, n) => pile[n] >= 2 * much);
  const mayBuy = (kind: Kind) => plenty(kind) || (!shared && total(p) <= Math.min(...people.map(total)));
  const crew = crewOf(sim, p.team), type = typeOf(sim, p, b.nature), builder = type === "builder", guard = builder || (crew.length < 2 && b.nature >= sim.bot.raiders);
  // Halfway through the fight the whole clan goes for their core, and builders a bit earlier.
  const push = open && sim.state.timer > sim.mode.prepare + sim.mode.fight * (builder ? 0.35 : 0.5);
  const raider = !guard || push || sim.state.safe < 1 || !(sim.state.cores[p.team] > 0);
  // Builders dig and shop first, and build when the wall is about to fall. Earlier costs them too much gear in long preparations.
  const buildTime = builder && p.pick > 1 && !open && sim.wallIn < 75;
  let walls = 0, guns = 0;
  for (const c of known) if (teamOf(c) === p.team && (c & 15) < 3) { walls++; if (isBuilt(c, "turret")) guns++; }

  // Shared gear is for the whole clan, so they all save for the same next thing.
  const wishes = WISHES[shared ? "rusher" : type], have: Partial<Record<Kind, number>> = {};
  // What they want most, and the first thing on the list that the pile can pay for now.
  let wish: Kind | undefined, buy: Kind | undefined;
  for (const k of wishes) {
    have[k] = (have[k] ?? 0) + 1;
    const level = k === "bomb" ? p.bombs : k === "pick" || k === "sword" ? p[k] - 1 : k === "bow" || k === "armour" ? p[k] : 0;
    if (level >= have[k]!) continue;
    // Until there are two turrets, a builder keeps its iron for them.
    if (buildTime && guns < 2 && next(k)?.cost[2]) continue;
    wish ??= k;
    if (canPay(k)) { buy = k; break; }
    if (shared && k !== "bomb") break;
  }
  const f = forges[p.team], atForge = Math.hypot(f.x - p.x, f.y - p.y) < sim.rules.forgeReach - 0.3, homeRow = mine(6, mid), middle = mine(w / 2 - 1, teams > 2 ? h / 2 - 1 : mid);
  const room = walls < 12, turret = canPay("turret") && plenty("turret");
  // When it is time to build, a builder pays for two turrets before anything else.
  if (buy && mayBuy(buy) && (!open || atForge) && !(buildTime && guns < 2 && turret)) {
    if (atForge) { b.act = KINDS.indexOf(buy) + 1; b.path = []; b.plan = 0.4; return; }
    return go(mine(6, mid - 2));
  }

  if (type !== "rusher" && room && (builder ? buildTime : open ? !raider : sim.wallIn < 60 || !wish)) {
    // Cheap walls leave what the next wish needs: for the mixed one better gear comes first.
    const goal = builder && guns < 2 ? (pile[2] > 0 ? next("turret") : undefined) : wish && next(wish), spare = (k: Kind) => canPay(k) && plenty(k) && next(k)!.cost.every((much, n) => !much || pile[n] - much >= (goal?.cost[n] ?? 0));
    const kind: Kind | undefined = turret && (guns < 2 || spare("turret")) ? "turret" : spare("barricade") && sim.rng() < 0.6 ? "barricade" : spare("spikes") ? "spikes" : undefined;
    if (kind) {
      // Counted from the back of the hall, so that all clans build in the same places. In a corner the enemy comes from two sides.
      const out = kind === "turret" ? 6 + Math.floor(sim.rng() * 2) : 7 + Math.floor(sim.rng() * 2), along = Math.floor(sim.rng() * 6), { x, y } = teams > 2 && sim.rng() < 0.5 ? spot(p.team, 2.5 + along, mid + out - 4.5) : spot(p.team, out + 0.5, mid - 2.5 + along);
      if (!sim.whyNot(p, kind, x, y)) {
        b.act = KINDS.indexOf(kind) + 1;
        b.aim = Math.atan2(y - p.y, x - p.x);
        b.dist = Math.hypot(x - p.x, y - p.y);
        b.plan = 0.3;
        return;
      }
      if (Math.hypot(own.x - p.x, own.y - p.y) > 4) return go(homeRow);
    }
  }

  if (open) {
    if (!isSafe(p.x, p.y, w, h, sim.state.safe - 0.08)) return go(middle);
    if (raider) {
      // Alone or hurt you get nowhere, so heal at home, and wait for the others there.
      const full = sim.rules.health, home = Math.hypot(own.x - p.x, own.y - p.y) < 8, together = push ? crew : crew.slice(0, Math.max(1, Math.round(crew.length * sim.bot.raiders)));
      if (sim.state.safe === 1 && sim.state.cores[p.team] > 0 && (p.hp < full * 0.22 || (home && (p.hp < full * 0.7 || type !== "rusher" && together.some((o) => (!o.alive && o.back > 2.5) || (o.hp < full * 0.45 && Math.hypot(own.x - o.x, own.y - o.y) < 8)))))) return go(homeRow);
      const core = best((i) => (isBuilt(known[i], "core") && teamOf(known[i]) !== p.team ? 1 : 0));
      if (core >= 0 && sim.state.safe === 1) return go(core);
      let near = Infinity, at = -1;
      for (const o of sim.state.players.values()) if (o.alive && o.inGame && o.team !== p.team) { const i = cell(o.x, o.y); if (cost[i] < near) { near = cost[i]; at = i; } }
      return go(at >= 0 ? at : middle);
    }
    // Guards go after whoever comes close.
    let near = 9, at = homeRow;
    for (const o of sim.state.players.values()) { const d = Math.hypot(o.x - own.x, o.y - own.y); if (o.alive && o.inGame && o.team !== p.team && d < near) { near = d; at = cell(o.x, o.y); } }
    return go(at);
  }
  if (sim.wallIn < 6) return go(raider ? (teams > 2 && b.nature * 100 % 1 < 0.5 ? mine(mid + 4, lh - 2) : mine(lw - 2, teams > 2 ? mid + 4 : Math.floor(p.y))) : homeRow);

  // A full bag goes home first, and so does a half full one when it is almost time. Or to the cart, when that is closer and there is still time.
  const hall = mine(6, mid - 1), ride = sim.cartOf(p.team), size = bagSize(sim.rules, p.pick), late = sim.wallIn < 25, cartAt = ride ? cell(ride.x, ride.y) : -1;
  if (bagOf(p) >= size * (late ? 0.3 : 0.85)) return go(ride && !late && !ride.cart.home && cost[cartAt] < cost[hall] * 0.7 ? cartAt : hall);
  // When it is almost time, whoever is closest sends the cart home.
  if (ride && late && !ride.cart.home && loadOf(ride.cart)) {
    const far = (o: Player) => Math.hypot(o.x - ride.x, o.y - ride.y);
    if (crew.every((o) => o === p || !o.alive || far(o) >= far(p))) return go(far(p) < 0.6 ? hall : cartAt);
  }
  // What somebody else could not carry is easy to take.
  if (bagOf(p) < size * 0.6) { let near = 7, at = -1; for (const q of sim.state.sacks.values()) { const i = cell(q.x, q.y), far = cost[i]; if (known[i] === CELL.FLOOR && far < near) { near = far; at = i; } } if (at >= 0) return go(at); }

  // Dig for what the next wish needs.
  if (b.path.length && !passable(known[b.path.at(-1)!], p.team)) return;
  if (sim.rng() < sim.bot.idle * 0.4) b.rest = 0.5 + sim.rng() * 1.5;
  // A new vein is worth a longer way.
  const lure = sim.bare.size ? best((i) => (known[i] === CELL.GEM && sim.bare.has(i) ? 1 : 0)) : -1;
  if (lure >= 0 && cost[lure] < 60) return go(lure);
  const g = buildTime && guns < 2 ? next("turret") : wish && next(wish), need = MATERIALS.map((_, n) => Math.max(0.35, Math.min(3, ((g?.cost[n] ?? 0) - pile[n]) / 4 + 0.6)));
  const ore = best((i) => { const block = sim.content.blocks[BLOCKS[known[i]] ?? ""]; return block ? MATERIALS.reduce((sum, m, n) => sum + block[m] * need[n], 0) * (0.8 + sim.rng() * 0.4) : 0; });
  if (ore >= 0 && cost[ore] < 9) return go(ore);
  // Nothing in sight. Then the railway is worth digging free, for the cart.
  const track = ride && sim.rails[p.team].find((r) => !passable(known[r.i], p.team));
  if (track && cost[track.i] < 40 && sim.rng() < 0.5) return go(track.i);
  // Or else they look for it further from home.
  let far = -1, most = -Infinity;
  for (let n = 0; n < 12; n++) {
    const x = 1 + Math.floor(sim.rng() * (lw - 2)), y = 1 + Math.floor(sim.rng() * (lh - 2)), i = mine(x, y);
    const worth = (teams > 2 ? Math.max(x, y) : x) * 0.3 - cost[i] * 0.5 + sim.rng() * 5;
    if (known[i] === CELL.DIRT && worth > most) { most = worth; far = i; }
  }
  go(far >= 0 ? far : ore);
}

/** How long it takes to get to every block, digging included, and where you come from. Dijkstra. */
function reachable(sim: BreachSim, p: Player, known: Uint8Array): { cost: Float64Array; from: Int32Array } {
  const { w } = sim.cave, n = known.length, cost = new Float64Array(n).fill(Infinity), from = new Int32Array(n).fill(-1), dig = sim.rules.swingTime * sim.rules.speed / Math.max(0.1, sim.power("pick", p.pick));
  const price = (c: number): number => {
    if (c === CELL.HAZARD) return 10;
    if (c === CELL.KEG) return 60;
    if (passable(c, p.team)) return isBuilt(c, "spikes") && teamOf(c) !== p.team ? 5 : 1;
    if (c === CELL.WALL || c === CELL.BEDROCK || c === CELL.UNKNOWN || isBuilt(c, "forge") || (isBuilt(c, "core") && teamOf(c) === p.team)) return Infinity;
    return 1 + dig * (sim.content.blocks[BLOCKS[c] ?? ""]?.health ?? 10);
  };
  const start = Math.floor(p.y) * w + Math.floor(p.x), heap: [number, number][] = [[0, start]];
  cost[start] = 0;
  while (heap.length) {
    const [d, i] = heap[0], last = heap.pop()!;
    if (heap.length) {
      let k = 0;
      for (;;) { let c = 2 * k + 1; if (c >= heap.length) break; if (c + 1 < heap.length && heap[c + 1][0] < heap[c][0]) c++; if (heap[c][0] >= last[0]) break; heap[k] = heap[c]; k = c; }
      heap[k] = last;
    }
    if (d > cost[i]) continue;
    for (const j of [i - 1, i + 1, i - w, i + w]) {
      const to = d + price(known[j] ?? CELL.BEDROCK);
      if (!(to < cost[j])) continue;
      cost[j] = to;
      from[j] = i;
      let k = heap.push([to, j]) - 1;
      while (k > 0) { const up = (k - 1) >> 1; if (heap[up][0] <= to) break; heap[k] = heap[up]; k = up; }
      heap[k] = [to, j];
    }
  }
  return { cost, from };
}

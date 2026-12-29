import { BLOCKS, CELL, isBuilt, isSafe, passable, rolls, teamOf } from "./cave.ts";
import { offer, pay, pileOf } from "./forge.ts";
import { IDLE, bagOf, loadOf, type Command, type Player } from "./schema.ts";
import type { BreachSim } from "./sim.ts";
import { countAround, fort, opening, tacticOf } from "./tactics.ts";
import { bombSpot, can, easyCore, inCover, onFloor, outOfTheWay, underFire } from "./tricks.ts";
import { GEAR, KINDS, MATERIALS, bagSize, isBuild, type Kind } from "./spec.ts";

export interface Brain {
  /** Seconds until the next plan, and until the next look around. */
  plan: number; look: number;
  path: number[];
  rest: number;
  /** Decides whether it attacks or guards, and what it likes to buy. */
  nature: number;
  foe: string; miss: number; act: number; dist: number; aim: number; at: number;
  /** The way out of the blast of a bomb, or nothing. */
  flee: number | undefined;
  /** What they are about to order, how long they still think about it, and how long ago the last order was. */
  want: number; wait: number; ordered: number;
  /** Stays in a wall of the fort, and fights from there. */
  hide: boolean;
  /** Seconds until they shoot again, and until they look for something to bomb. */
  shot: number; lob: number;
  /** Which way an archer walks around somebody. */
  side: number;
  /** How often they had fallen when the wall fell. */
  fell: number;
  /** Until when they are out, because there was an opening. */
  out: number;
  /** Wants to go this way in the cart: 1 is out, -1 is home, 0 is on foot. And for how long it has stood still. */
  ride: number; stuck: number;
  /** Stays out of the fight of the others for now. */
  hold: boolean;
  /** Seconds that they still stay in the barricade they put around themselves. */
  dug: number;
  /** The clan whose core they go for. */
  prey: number;
}
export const newBrain = (rng: () => number): Brain => ({ plan: rng(), look: 0, path: [], rest: 0, nature: rng(), foe: "", miss: 0, act: 0, dist: 1, aim: 0, at: 0, flee: undefined, want: 0, wait: 0, ordered: 99, hide: false, shot: 0, lob: 0, side: 1, fell: 0, out: 0, ride: 0, stuck: 0, hold: false, dug: 0, prey: 0 });

export type Type = "builder" | "rusher" | "mixed" | "archer";
/** What each type saves for. */
const WISHES: Record<Type, Kind[]> = {
  builder: ["pick", "bow", "armour", "sword", "bow", "armour", "bow", "sword", "armour", "sword", "pick", "bomb"],
  rusher: ["pick", "sword", "bow", "armour", "sword", "armour", "pick", "bomb", "bomb"],
  mixed: ["pick", "sword", "armour", "bow", "sword", "armour", "pick", "bomb"],
  archer: ["pick", "bow", "bow", "armour", "sword", "bow", "armour", "armour", "sword", "pick", "bomb", "bomb"],
};

const crewOf = (sim: BreachSim, team: number) => [...sim.state.players.values()].filter((o) => o.bot && o.inGame && o.team === team);
/** What a clan does together decides who somebody is. Without that, of every two bots or more, the last ones are builders and stay home. The others rush, or are mixed. A bot on its own is mixed. */
export function typeOf(sim: BreachSim, p: Player, nature: number): Type {
  const crew = crewOf(sim, p.team), rank = crew.indexOf(p), raiders = Math.min(crew.length - 1, Math.round(crew.length * sim.bot.raiders));
  const tactic = tacticOf(sim, p.team);
  if (rank >= 0 && tactic !== "mixed") return tactic === "raid" ? "rusher" : tactic === "fort" ? "builder" : "archer";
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
  if (!b.want) b.dist = 1;

  if (b.look <= 0) {
    b.look = sim.bot.reaction * (0.7 + sim.rng() * 0.6);
    b.miss = (sim.rng() - 0.5) * 2 * sim.bot.miss;
    b.foe = "";
    b.flee = undefined;
    if (sim.rng() < 0.3) b.side = -b.side;
    // A bomb of a teammate does nothing to them.
    for (const bomb of sim.state.bombs.values()) if ((bomb.team !== p.team || bomb.owner === id || sim.mode.friendlyFire) && Math.hypot(p.x - bomb.tx, p.y - bomb.ty) < sim.rules.bombRadius + 0.3) b.flee = Math.atan2(p.y - bomb.ty, p.x - bomb.tx);
    let near = 8;
    const picky = can(sim, b, "finish");
    for (const [other, o] of sim.state.players) {
      const far = Math.hypot(o.x - p.x, o.y - p.y), d = far >= 8 ? far : far + (picky ? (o.guard > 0 ? 3 : 0) - 1.5 * (1 - o.hp / sim.rules.health) : 0);
      if (o.alive && o.inGame && o.team !== p.team && d < near && known[Math.floor(o.y) * w + Math.floor(o.x)] !== CELL.UNKNOWN && sim.clear(p.x, p.y, o.x, o.y, p.team, known)) { near = d; b.foe = other; }
    }
  }
  b.ordered += dt; b.shot -= dt; b.dug -= dt; b.lob -= dt;
  if (!open) b.fell = p.falls;
  if (p.riding) return steer(sim, p, b, cmd, dt);
  // Whoever is choosing something does not walk on.
  if (b.want) b.path = [];
  else if (b.plan <= 0) { b.plan = 0.8 + sim.rng() * 0.5; plan(sim, p, b); }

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
      if (!b.want && !sim.whyNot(p, "barricade", x, y)) order(sim, b, "barricade", cmd.aim, d);
      else if (p.dashCd <= 0) cmd.dash = true;
      if (!cmd.dash) cmd.mx = cmd.my = 0;
    }
  }

  const foe = sim.state.players.get(b.foe);
  if (foe?.alive) {
    const dx = foe.x - p.x, dy = foe.y - p.y, d = Math.hypot(dx, dy);
    // Whoever is busy with a wall or the core only stops for somebody who is close.
    const busy = cmd.use && d > (isBuilt(known[next!], "core") ? 1.6 : 2.6), far = d > (foe.bow ? 6 : p.bow ? 3 : 4.5);
    const keeps = typeOf(sim, p, b.nature) === "archer" && p.bow > 0, dug = b.dug > 0 && inCover(sim, p, known), hiding = b.hide || dug || (b.hold && d > 3.5);
    if (!busy) {
      // An arrow takes a while to get there, and so does a good shot.
      const ahead = d > 1.4 && p.bow ? sim.bot.lead * d / sim.rules.arrowSpeed : 0;
      cmd.aim = Math.atan2(dy + foe.my * ahead, dx + foe.mx * ahead) + b.miss * Math.min(1, d / 4);
      cmd.use = d < sim.rules.swingReach + 0.2;
      // A shot slows you down, so whoever runs after somebody with a sword only shoots from afar.
      if (p.bow && b.shot <= 0 && d > (keeps || hiding ? 1.4 : 3)) { cmd.shoot = true; b.shot = sim.rules.bowTime + 0.02; }
      const away = keeps && d < 5.5 ? stepBack(sim, p, dx / d, dy / d, d, b.side, known, w) : undefined;
      if (dug) cmd.mx = cmd.my = 0;
      else if (hiding) { /* Get to the wall and stay in it. */ }
      else if (away) { cmd.mx = away.x; cmd.my = away.y; if (d < 2.2 && p.dashCd <= 0 && !risky(away.x, away.y, 2.4)) cmd.dash = true; }
      else if (d < 1) { cmd.mx = cmd.my = 0; }
      else if (!inside && risky(dx / d, dy / d, Math.min(d, 1.2))) { /* Keep to the path. */ }
      // Straight at somebody with a bow is asking for it, so good bots weave.
      else if (!far || !b.path.length) { const weave = foe.bow && d > 2 && !risky(dx / d, dy / d, 2) ? 0.6 * sim.bot.lead * b.side : 0; cmd.mx = (dx - dy * weave) / d; cmd.my = (dy + dx * weave) / d; }
    }
    // Losing, or somebody with a bow who has them in reach: a barricade right where they stand.
    if (!b.want && b.dug < -3 && d < (keeps ? 6 : 4) && d > 0.9 && b.flee === undefined && !p.riding && can(sim, b, "cover") && (keeps || p.hp < sim.rules.health * 0.5 || outnumbered(sim, p)) && onFloor(sim, p, known) && !sim.whyNot(p, "barricade", p.x, p.y)) { order(sim, b, "barricade", 0, 0); b.dug = 7; }
    if (!busy && !keeps && !hiding && d > 2 && d < 3.5 && b.miss > 0 && !risky(cmd.mx, cmd.my, 2.4)) cmd.dash = true;
  }
  // Out of the way of a bomb, but not into lava.
  if (b.flee !== undefined && !inside && !risky(Math.cos(b.flee), Math.sin(b.flee), 1.2)) { cmd.mx = Math.cos(b.flee); cmd.my = Math.sin(b.flee); }
  // A fort that threw them out once is not for running into: from outside the reach of its turrets they shoot those first.
  const reach = careful(sim, p, b) ? Math.floor(sim.rules.bombThrow) : 4;
  if (open && p.bow && reach > 4 && !(foe?.alive && Math.hypot(foe.x - p.x, foe.y - p.y) < 5)) {
    const aim = turretInSight(sim, p, known);
    if (aim) {
      const d = Math.hypot(aim.x - p.x, aim.y - p.y), dx = (aim.x - p.x) / d, dy = (aim.y - p.y) / d, safe = sim.rules.turretRange + 0.4;
      cmd.aim = Math.atan2(dy, dx) + b.miss * 0.5; cmd.use = cmd.dash = false; cmd.mx = cmd.my = 0;
      if (b.shot <= 0) { cmd.shoot = true; b.shot = sim.rules.bowTime + 0.02; }
      if (d < safe) { const back = stepBack(sim, p, dx, dy, 1, b.side, known, w); if (back) { cmd.mx = back.x; cmd.my = back.y; } }
    }
  }
  if (open && p.bombs && can(sim, b, "bomb")) {
    if (b.lob <= 0) {
      b.lob = sim.bot.reaction;
      const spot = bombSpot(sim, p, known);
      if (spot) { cmd.bomb = true; cmd.aim = Math.atan2(spot.y - p.y, spot.x - p.x) + b.miss * 0.3; cmd.dist = Math.hypot(spot.x - p.x, spot.y - p.y); }
    }
  // Others only bomb turrets and the core.
  } else if (open && p.bombs) {
    for (let y = -reach; y <= reach; y++) for (let x = -reach; x <= reach; x++) {
      const i = (Math.floor(p.y) + y) * w + Math.floor(p.x) + x, c = known[i] ?? 0, d = Math.hypot(x, y);
      if (d < sim.rules.bombRadius + 0.3 || d > sim.rules.bombThrow || teamOf(c) === p.team || Math.floor(p.y) + y >= h || !(isBuilt(c, "turret") || isBuilt(c, "core"))) continue;
      cmd.bomb = true; cmd.aim = Math.atan2(y, x); cmd.dist = d;
    }
  }
  // Into the cart, with a dash like everybody.
  const cart = b.ride && !b.want ? sim.cartOf(p.team) : null;
  if (cart) {
    const dx = cart.x - p.x, dy = cart.y - p.y, d = Math.hypot(dx, dy);
    if (d < 1.9 && !sim.riderOf(p.team) && sim.clear(p.x, p.y, cart.x, cart.y, p.team, known)) {
      const [x, y] = d > 0.3 ? [dx / d, dy / d] : [Math.cos(cart.a) * b.ride, Math.sin(cart.a) * b.ride];
      cmd.mx = x; cmd.my = y; cmd.dash = p.dashCd <= 0; cmd.shoot = false;
    }
  }
  // Choosing takes a moment, as with the wheel. Somebody with a sword is more urgent than the forge, but not than the wall you were building.
  if (b.want) {
    if (!isBuild(KINDS[b.want - 1]) && foe?.alive && Math.hypot(foe.x - p.x, foe.y - p.y) < 5) b.want = 0;
    else if ((b.wait -= dt) <= 0) { b.act = b.want; b.want = 0; b.ordered = 0; }
    else if (!foe?.alive && b.flee === undefined) cmd.mx = cmd.my = 0;
  }
  // Orders for the forge last one step, and need a pause in between.
  if (b.act) { cmd.act = b.act; cmd.aim = b.at; cmd.dist = b.dist; b.act = 0; }
  if (!cmd.act) b.aim = cmd.aim;
  return cmd;
}

/** Are there more of them around than of us? */
function outnumbered(sim: BreachSim, p: Player): boolean {
  let more = 0;
  for (const o of sim.state.players.values()) if (o.alive && o.inGame && Math.hypot(o.x - p.x, o.y - p.y) < 5) more += o.team === p.team ? -1 : 1;
  return more > 0;
}
/** Goes slowly at a fort: archers always, and others after they were knocked out once, or when they can't come back for ever. */
const careful = (sim: BreachSim, p: Player, b: Brain): boolean => typeOf(sim, p, b.nature) === "archer" || !(sim.state.cores[p.team] > 0) || p.falls > b.fell;
/** The closest turret of somebody else that an arrow can reach. */
function turretInSight(sim: BreachSim, p: Player, known: Uint8Array): { x: number; y: number } | undefined {
  const { w } = sim.cave, far = Math.min(sim.rules.arrowRange - 0.6, 8.5), px = Math.floor(p.x), py = Math.floor(p.y);
  let near = far, at: { x: number; y: number } | undefined;
  for (let y = -9; y <= 9; y++) for (let x = -9; x <= 9; x++) {
    const c = px + x >= 0 && px + x < w ? known[(py + y) * w + px + x] ?? 0 : 0;
    if (!isBuilt(c, "turret") || teamOf(c) === p.team) continue;
    const q = { x: px + x + 0.5, y: py + y + 0.5 }, d = Math.hypot(q.x - p.x, q.y - p.y);
    // Up to the edge of the turret. A wall in front of it is in the way.
    if (d < near && sim.clear(p.x, p.y, q.x - (q.x - p.x) / d * 0.8, q.y - (q.y - p.y) / d * 0.8, p.team, known)) { near = d; at = q; }
  }
  return at;
}

/** In the cart: along the rails, over whoever is in front of it, and out when something stops it. */
function steer(sim: BreachSim, p: Player, b: Brain, cmd: Command, dt: number): Command {
  const cart = sim.cartOf(p.team), foe = sim.state.players.get(b.foe);
  b.path = []; b.want = 0; b.plan = 0;
  if (!cart) return cmd;
  const way = p.hp < sim.rules.health * 0.35 ? -1 : b.ride || 1;
  cmd.mx = Math.cos(cart.a) * way; cmd.my = Math.sin(cart.a) * way; cmd.aim = b.aim = Math.atan2(cmd.my, cmd.mx);
  b.stuck = Math.abs(p.railV) < 0.5 ? b.stuck + dt : 0;
  if (b.stuck > 0.6) { cmd.dash = true; b.stuck = 0; b.ride = 0; }
  if (foe?.alive && Math.hypot(foe.x - p.x, foe.y - p.y) < sim.rules.swingReach + 0.2) { cmd.aim = Math.atan2(foe.y - p.y, foe.x - p.x); cmd.use = true; }
  return cmd;
}

/** Starts to order something. How long that takes depends on how good they are. */
function order(sim: BreachSim, b: Brain, kind: Kind, aim = b.aim, dist = 1): void {
  b.want = KINDS.indexOf(kind) + 1;
  b.at = aim; b.dist = dist;
  b.wait = sim.bot.shop * (0.7 + sim.rng() * 0.8) * (isBuild(kind) ? 0.45 : b.ordered < 3 ? 0.6 : 1);
}

/** Where an archer goes to stay out of reach: back, or else to the side. Nothing when there is no room, so then they fight. */
function stepBack(sim: BreachSim, p: Player, dx: number, dy: number, d: number, side: number, known: Uint8Array, w: number): { x: number; y: number } | undefined {
  // From close by straight back, and from further away around them, which makes you harder to hit.
  for (const turn of d < 3.6 ? [Math.PI, Math.PI - side * 0.7, Math.PI + side * 0.7, side * 1.6, -side * 1.6] : [side * 1.75, -side * 1.75, Math.PI]) {
    const x = dx * Math.cos(turn) - dy * Math.sin(turn), y = dx * Math.sin(turn) + dy * Math.cos(turn);
    let free = true;
    for (const far of [0.5, 0.9, 1.3]) { const c = known[Math.floor(p.y + y * far) * w + Math.floor(p.x + x * far)]; if (c === CELL.HAZARD || !passable(c, p.team) || (isBuilt(c, "spikes") && teamOf(c) !== p.team)) free = false; }
    if (free) return { x, y };
  }
  return undefined;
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
  const ride = sim.cartOf(p.team), cartAt = ride ? cell(ride.x, ride.y) : -1;
  b.ride = 0;
  /** Takes the cart when it stands close by and the rails are free for long enough to be worth it. */
  const hop = (way: 1 | -1): boolean => {
    if (!ride || sim.riderOf(p.team) || !(cost[cartAt] < 5) || sim.state.safe < 1) return false;
    const rails = sim.rails[p.team], from = Math.floor(ride.cart.s);
    let far = 0;
    while (rails[from + far * way] && rolls(known[rails[from + far * way].i], p.team)) far++;
    if (far < 9) return false;
    b.ride = way; go(cartAt);
    return true;
  };
  const next = (kind: Kind) => offer(sim.content, sim.state, p, kind);
  const canPay = (kind: Kind) => { const g = next(kind); return !!g && !!pay(pile, g.cost, sim.rules.swap); };

  // People come first: bots don't empty the pile while somebody of flesh and blood still has less, unless there is plenty for both.
  const people = [...sim.state.players.values()].filter((o) => !o.bot && o.inGame && o.team === p.team), hurry = open || sim.wallIn < 30;
  const free = hurry || sim.rules.materials === "personal" || !people.length, shared = sim.rules.gear === "shared";
  const plenty = (kind: Kind) => free || !!next(kind)?.cost.every((much, n) => pile[n] >= 2 * much);
  const mayBuy = (kind: Kind) => plenty(kind) || (!shared && total(p) <= Math.min(...people.map(total)));
  const crew = crewOf(sim, p.team), type = typeOf(sim, p, b.nature), builder = type === "builder", guard = builder || (crew.length < 2 && b.nature >= sim.bot.raiders);
  // Halfway through the fight the whole clan goes for their core, and builders a bit earlier.
  const push = open && tacticOf(sim, p.team) !== "fort" && sim.state.timer > sim.mode.prepare + sim.mode.fight * (builder ? 0.35 : 0.5);
  const tactic = tacticOf(sim, p.team), holds = tactic === "fort", now = sim.state.timer, foes = [...sim.state.players.values()].filter((o) => o.alive && o.inGame && o.team !== p.team), closest = (x: number, y: number) => foes.reduce((n, o) => Math.min(n, Math.hypot(o.x - x, o.y - y)), Infinity);
  // Whoever stayed home goes out when the others are down, and long enough to get there.
  if (open && holds && now > b.out && opening(sim, p.team)) b.out = now + 12;
  // A hall is empty, because they are out for ours or for the treasure. Then one of a fort goes for that core, and the others stay home.
  const empty = (t: number) => t !== p.team && sim.state.cores[t] > 0 && !foes.some((o) => Math.hypot(o.x - cores[t].x, o.y - cores[t].y) < 10);
  const sneaks = can(sim, b, "sneak") && holds && [1, 2, 3, 4].some(empty);
  if (sneaks && open && now > b.out && sim.state.safe === 1 && sim.state.cores[p.team] > 0 && crew[0] === p && crew.some((o) => o !== p && o.alive)) b.out = now + 6;
  // A broken core is worth a life, so later in the fight everybody goes for one. With two clans a fort is better off at home.
  const hunts = open && can(sim, b, "hunt") && (teams > 2 || !holds) && now > sim.mode.prepare + sim.mode.fight * 0.4;
  const raider = !guard || push || hunts || now < b.out || sim.state.safe < 1 || !(sim.state.cores[p.team] > 0);
  // Builders dig and shop first, and build when the wall is about to fall. Earlier costs them too much gear in long preparations.
  const buildTime = builder && p.pick > 1 && !open && sim.wallIn < 75;
  const nests = holds ? 3 : 2;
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
    if (buildTime && guns < nests && next(k)?.cost[2]) continue;
    wish ??= k;
    if (canPay(k)) { buy = k; break; }
    if (shared && k !== "bomb") break;
  }
  // A fort takes bombs, so whoever goes at it slowly takes a few along.
  if (open && raider && p.bombs < 3 && careful(sim, p, b) && canPay("bomb") && known.some((c) => isBuilt(c, "turret") && teamOf(c) !== p.team)) buy = "bomb";
  const f = forges[p.team], atForge = Math.hypot(f.x - p.x, f.y - p.y) < sim.rules.forgeReach - 0.3, homeRow = mine(6, mid), middle = mine(w / 2 - 1, teams > 2 ? h / 2 - 1 : mid);
  const room = walls < 12, turret = canPay("turret") && plenty("turret");
  const home = Math.hypot(own.x - p.x, own.y - p.y), stands = sim.state.safe === 1 && sim.state.cores[p.team] > 0, door = closest(own.x, own.y), near = closest(p.x, p.y);
  const place = (kind: Kind, x: number, y: number) => { b.path = []; order(sim, b, kind, Math.atan2(y - p.y, x - p.x), Math.hypot(x - p.x, y - p.y)); };
  // The last stand is in the middle, so whoever builds makes a nest there. Archers only want something to stand behind.
  const last = open && now > sim.mode.prepare + sim.mode.fight - 11, heart = { x: w / 2, y: h / 2 }, inMiddle = Math.hypot(p.x - heart.x, p.y - heart.y) < 5;
  const spends = can(sim, b, "save");
  if (last && (builder || type === "archer" || spends) && near > 4) {
    const guards = countAround(sim, p.team, "turret", heart.x, heart.y, 7), nest = (builder || spends) && guards < (spends ? 4 : 2) && canPay("turret") ? "turret" : countAround(sim, p.team, "barricade", heart.x, heart.y, 7) < 6 && canPay("barricade") ? "barricade" : undefined;
    if (nest && plenty(nest)) {
      if (!inMiddle) return go(middle);
      for (let n = 0; n < 8; n++) { const a = sim.rng() * 7, x = p.x + Math.cos(a) * 1.7, y = p.y + Math.sin(a) * 1.7; if (!sim.whyNot(p, nest, x, y)) return place(nest, x, y); }
    }
  }

  b.hide = b.hold = false;
  // With guns around you there is no reason to leave the nest: fight from its walls, and let the falling cave bring them to you.
  if (last && (builder || spends) && countAround(sim, p.team, "turret", heart.x, heart.y, 7) && Math.hypot(p.x - heart.x, p.y - heart.y) < 9) {
    const by = foes.sort((o, q) => Math.hypot(o.x - p.x, o.y - p.y) - Math.hypot(q.x - p.x, q.y - p.y))[0];
    let low = Infinity, at = -1;
    known.forEach((c, i) => {
      const x = i % w + 0.5, y = Math.floor(i / w) + 0.5;
      if (teamOf(c) !== p.team || !isBuilt(c, "barricade") || Math.hypot(x - heart.x, y - heart.y) > 7 || !isSafe(x, y, w, h, sim.state.safe - 0.06) || crew.some((o) => o !== p && o.alive && Math.hypot(o.x - x, o.y - y) < 0.6)) return;
      const far = by ? Math.hypot(by.x - x, by.y - y) : 0;
      if (far < low) { low = far; at = i; }
    });
    if (at >= 0 || near > 3) { b.hide = true; return go(at >= 0 ? at : middle); }
  }
  if (builder && open && !raider && stands) {
    const there = foes.filter((o) => Math.hypot(o.x - own.x, o.y - own.y) < 9.5), first = there.sort((o, q) => Math.hypot(o.x - p.x, o.y - p.y) - Math.hypot(q.x - p.x, q.y - p.y))[0];
    if (first) {
      const mates = crew.filter((o) => o.alive && Math.hypot(o.x - own.x, o.y - own.y) < 7).length, far = (q: { x: number; y: number }) => Math.hypot(q.x - first.x, q.y - first.y);
      const ring = fort(mid).filter(([k]) => k !== "spikes").map(([, x, y]) => spot(p.team, x + 0.5, y + 0.5));
      // With enough of them inside, they fight next to their turrets. A wall is for when you are with fewer, or while they are still outside.
      const brawl = there.length <= mates && Math.hypot(first.x - own.x, first.y - own.y) < 7.5 && p.hp > sim.rules.health * 0.35;
      // In your own wall no sword or arrow gets to you, and you do get to them. So take the wall closest to them that nobody stands in yet.
      const cover = ring.filter((q) => isBuilt(known[cell(q.x, q.y)], "barricade") && !crew.some((o) => o !== p && o.alive && Math.hypot(o.x - q.x, o.y - q.y) < 0.6)).sort((q, o) => far(q) - far(o))[0];
      if (cover && !brawl) { b.hide = true; return go(cell(cover.x, cover.y)); }
      // Too many of them and no wall left: put one up, on the other side of the core.
      if (there.length > mates) {
        const safest = ring.filter((q) => known[cell(q.x, q.y)] === CELL.FLOOR).sort((q, o) => far(o) - far(q))[0];
        if (safest) { b.hide = true; if (near > 1.1 && !sim.whyNot(p, "barricade", safest.x, safest.y)) place("barricade", safest.x, safest.y); return go(cell(safest.x, safest.y)); }
      }
    }
  }
  // What lies around from the last fight pays for the next one.
  if (open && !last && near > 5 && (!raider || p.bow > 0)) { let far = raider ? 4 : 10, at = -1; for (const q of sim.state.sacks.values()) { const i = cell(q.x, q.y); if (cost[i] < far) { far = cost[i]; at = i; } } if (at >= 0 && bagOf(p) < bagSize(sim.rules, p.pick) * 0.8) return go(at); if (bagOf(p) && !raider) return go(mine(6, mid - 1)); }
  // A core that is almost gone, close by: everything else can wait.
  const weak = open && sim.state.safe === 1 && can(sim, b, "hunt") ? best((i) => { const t = teamOf(known[i]); return isBuilt(known[i], "core") && t !== p.team && sim.state.cores[t] < sim.rules.coreHealth * 0.4 ? 1 : 0; }) : -1, snipe = weak >= 0 && cost[weak] < 22;
  if (snipe) b.out = Math.max(b.out, now + 3);
  // Almost down: let the others of the clan take over, and heal out of sight.
  if (open && !snipe && (sim.state.safe < 1 || home > 12) && p.hp < sim.rules.health * 0.35 && near < 7 && b.dug <= 0 && crew.some((o) => o !== p && o.alive && Math.hypot(o.x - p.x, o.y - p.y) < 8) && can(sim, b, "retreat")) {
    const at = outOfTheWay(sim, p, known, { cost }, closest);
    if (at >= 0) { b.hold = true; return go(at); }
  }
  const hall = mine(6, mid - 1), size = bagSize(sim.rules, p.pick);
  // The treasure where the wall was, while there is time left to spend it. A fort leaves somebody at home.
  const loots = can(sim, b, "treasure") && (holds ? crew.indexOf(p) < Math.max(1, crew.length - 1) : !builder) && !snipe;
  if (loots && open && !last && stands && near > 3) {
    if (bagOf(p) > size * 0.6 && cost[hall] < 60) { if (!hop(-1)) go(hall); return; }
    if (now < sim.mode.prepare + sim.mode.fight * 0.55) {
      const chest = best((i) => (known[i] === CELL.CHEST && !crew.some((o) => o !== p && o.alive && Math.hypot(o.x - i % w - 0.5, o.y - Math.floor(i / w) - 0.5) < 1.6) ? 1 : 0));
      if (chest >= 0 && cost[chest] < 34 && bagOf(p) < size * 0.6) return go(chest);
    }
  }
  if (open && !last && stands && near > 4 && !snipe) {
    // Our own cart is only safe at home, so whoever is closest sends it there.
    if (ride && loadOf(ride.cart) > 5 && !ride.cart.home && !sim.riderOf(p.team) && cost[cartAt] < (raider ? 6 : 18)) {
      const far = (o: Player) => Math.hypot(o.x - ride.x, o.y - ride.y);
      if (crew.every((o) => o === p || !o.alive || far(o) >= far(p))) return go(far(p) < 0.6 ? hall : cartAt);
    }
    // And that of others is a prize. First something on the rails, so that it does not get away.
    if (raider) for (let t = 1; t <= teams; t++) {
      const theirs = t !== p.team ? sim.cartOf(t) : null, spare = size - bagOf(p);
      if (!theirs || known[cell(theirs.x, theirs.y)] === CELL.UNKNOWN || !(loadOf(theirs.cart) > 5 || sim.riderOf(t)) || Math.hypot(theirs.x - p.x, theirs.y - p.y) > 9) continue;
      const block = b.ordered > 5 && canPay("barricade") && plenty("barricade") ? sim.rails[t].find((q, n) => n < theirs.cart.s - 1 && n > theirs.cart.s - 5 && !sim.whyNot(p, "barricade", q.x, q.y)) : undefined;
      if (block) return place("barricade", block.x, block.y);
      if (!sim.riderOf(t) && spare > 5 && cost[cell(theirs.x, theirs.y)] < 10) return go(cell(theirs.x, theirs.y));
    }
    // What you took counts once it is home.
    if (raider && bagOf(p) > size * 0.6 && cost[hall] < 60) { if (!hop(-1)) go(hall); return; }
  }
  /** Is there enough left for a nest after paying this? */
  const leaves = (cost: number[]) => { const paid = pay(pile, cost, sim.rules.swap); return !!paid && [14, 14, 8].every((much, n) => !paid[n] || pile[n] - paid[n] >= much); };
  // A fort also saves for its nest in the last stand.
  const ending = open && stands && now > sim.mode.prepare + sim.mode.fight * 0.55, thrifty = can(sim, b, "save"), saves = ending && (thrifty ? !!buy && !leaves(next(buy)!.cost) : holds);
  // When it is time to build, a builder pays for turrets before anything else.
  if (buy && !saves && mayBuy(buy) && (!open || atForge || (builder && !raider && door > 12)) && !(buildTime && guns < nests && turret)) {
    if (atForge) { order(sim, b, buy); b.path = []; b.plan = 0.2; return; }
    return go(mine(6, mid - 2));
  }

  if (builder && (buildTime || (open && !saves && !raider && stands && home < 9 && near > 4))) {
    // Turrets first. After that a fort wants its walls before better gear, and a builder among others does not.
    const goal = guns < nests ? (pile[2] > 0 ? next("turret") : undefined) : holds ? undefined : wish && next(wish), spare = (k: Kind) => canPay(k) && plenty(k) && (k === "turret" && guns < nests || next(k)!.cost.every((much, n) => !much || pile[n] - much >= (goal?.cost[n] ?? 0)));
    const free = fort(mid).map(([kind, x, y]) => ({ kind, ...spot(p.team, x + 0.5, y + 0.5) })).filter((q) => known[cell(q.x, q.y)] === CELL.FLOOR && spare(q.kind));
    // Every builder takes another place.
    const at = free[Math.min(free.length - 1, crew.filter((o) => typeOf(sim, o, 0) === "builder").indexOf(p) % 3)] ?? free[0];
    if (at) {
      if (!sim.whyNot(p, at.kind, at.x, at.y)) return place(at.kind, at.x, at.y);
      if (Math.hypot(at.x - p.x, at.y - p.y) > sim.rules.buildReach - 0.6) return go(homeRow);
    }
  }
  if (type === "mixed" && room && (open ? !raider : sim.wallIn < 60 || !wish)) {
    // Cheap walls leave what the next wish needs: better gear comes first.
    const goal = wish && next(wish), spare = (k: Kind) => canPay(k) && plenty(k) && next(k)!.cost.every((much, n) => !much || pile[n] - much >= (goal?.cost[n] ?? 0));
    const kind: Kind | undefined = turret && (guns < nests || spare("turret")) ? "turret" : spare("barricade") && sim.rng() < 0.6 ? "barricade" : spare("spikes") ? "spikes" : undefined;
    if (kind) {
      // Counted from the back of the hall, so that all clans build in the same places. In a corner the enemy comes from two sides.
      const out = kind === "turret" ? 6 + Math.floor(sim.rng() * 2) : 7 + Math.floor(sim.rng() * 2), along = Math.floor(sim.rng() * 6), { x, y } = teams > 2 && sim.rng() < 0.5 ? spot(p.team, 2.5 + along, mid + out - 4.5) : spot(p.team, out + 0.5, mid - 2.5 + along);
      if (!sim.whyNot(p, kind, x, y)) {
        place(kind, x, y);
        return;
      }
      if (home > 4) return go(homeRow);
    }
  }

  // Nobody at the door, so whoever stays home digs on.
  const digs = builder && open && !raider && stands && door > 13 && p.hp > sim.rules.health * 0.4;
  if (open && !digs) {
    if (!isSafe(p.x, p.y, w, h, sim.state.safe - 0.08)) return go(middle);
    if (raider) {
      // Alone or hurt you get nowhere, so heal at home, and wait for the others there.
      const full = sim.rules.health, inside = home < 8, together = push ? crew : crew.slice(0, Math.max(1, Math.round(crew.length * sim.bot.raiders)));
      if (sim.state.safe === 1 && sim.state.cores[p.team] > 0 && !snipe && (p.hp < full * 0.22 || (inside && (p.hp < full * 0.7 || type !== "rusher" && together.some((o) => (!o.alive && o.back > 2.5) || (o.hp < full * 0.45 && Math.hypot(own.x - o.x, own.y - o.y) < 8)))))) { if (inside || !hop(-1)) go(homeRow); return; }
      const fits = (t: number) => !sneaks || empty(t), core = snipe ? weak : can(sim, b, "hunt") ? easyCore(sim, p, b, known, { cost }, foes, fits) : best((i) => (isBuilt(known[i], "core") && teamOf(known[i]) !== p.team && fits(teamOf(known[i])) ? 1 : 0));
      if (core >= 0 && sim.state.safe === 1 && b.ordered > 1.5) {
        const theirs = cores[teamOf(known[core])];
        // Close enough to hit it, and somebody can hit us: dig from inside a barricade.
        if (Math.hypot(theirs.x - p.x, theirs.y - p.y) < 2.6 && onFloor(sim, p, known) && (near < 9 || underFire(sim, p, known)) && can(sim, b, "cover") && !sim.whyNot(p, "barricade", p.x, p.y)) { b.dug = 9; return place("barricade", p.x, p.y); }
      }
      if (core >= 0 && sim.state.safe === 1) { if (home > 14 || !hop(1)) go(core); return; }
      // With several clans left, let the others fight first. Stay away from them and from their turrets, and shoot when you can.
      if (sim.state.safe < 1 && can(sim, b, "wait") && new Set([...sim.state.players.values()].filter((o) => o.team !== p.team && sim.active(o)).map((o) => o.team)).size > 1) {
        const at = outOfTheWay(sim, p, known, { cost }, closest);
        b.hold = true;
        return go(at >= 0 ? at : middle);
      }
      let low = Infinity, at = -1;
      for (const o of sim.state.players.values()) if (o.alive && o.inGame && o.team !== p.team) { const i = cell(o.x, o.y); if (cost[i] < low) { low = cost[i]; at = i; } }
      return go(at >= 0 ? at : middle);
    }
    // Guards go after whoever comes close.
    let low = 9, at = homeRow;
    for (const o of sim.state.players.values()) { const d = Math.hypot(o.x - own.x, o.y - own.y); if (o.alive && o.inGame && o.team !== p.team && d < low) { low = d; at = cell(o.x, o.y); } }
    return go(at);
  }
  // Everybody stands ready at another treasure: on both arms of the cross, and in the middle.
  if (!open && loots && sim.wallIn < 9) { const n = crew.indexOf(p) % 3; return go(teams > 2 ? (n === 0 ? mine(lw - 2, lh >> 1) : n === 1 ? mine(lw >> 1, lh - 2) : mine(lw - 2, lh - 2)) : mine(lw - 2, Math.round((n + 1) * h / 4))); }
  if (!open && sim.wallIn < 6) return go(raider ? (teams > 2 && b.nature * 100 % 1 < 0.5 ? mine(mid + 4, lh - 2) : mine(lw - 2, teams > 2 ? mid + 4 : Math.floor(p.y))) : homeRow);

  // A full bag goes home first, and so does a half full one when it is almost time. Or to the cart, when that is closer and there is still time.
  const late = !open && sim.wallIn < 25;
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
  const g = buildTime && guns < nests ? next("turret") : wish && next(wish), need = MATERIALS.map((_, n) => Math.max(0.35, Math.min(3, ((g?.cost[n] ?? 0) - pile[n]) / 4 + 0.6)));
  const ore = best((i) => { const block = sim.content.blocks[BLOCKS[known[i]] ?? ""]; return block ? MATERIALS.reduce((sum, m, n) => sum + block[m] * need[n], 0) * (0.8 + sim.rng() * 0.4) : 0; });
  if (digs) return go(ore >= 0 && cost[ore] < 14 && sim.cave.land[ore] === p.team ? ore : homeRow);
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

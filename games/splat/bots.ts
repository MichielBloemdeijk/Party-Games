import { abilityOf } from "./abilities.ts";
import { refills, type Wish } from "./goals.ts";
import { planThrow } from "./grenades.ts";
import { BALL_R, RIDE, eyeOf, floorAt } from "./move.ts";
import { IDLE, type Command, type Player } from "./schema.ts";
import { aloft, newSenses, sense, turnTo, type Contact, type Eyes, type Senses } from "./senses.ts";
import type { PaintSim } from "./sim.ts";
import { castRay, pushOut } from "./solids.ts";
import type { Entry, WeaponDef } from "./spec.ts";
import { HELD, Rewards, bitOf } from "./streaks.ts";
import { styleOf, type Style } from "./tactics.ts";
import { crowds, explore, newRoutes, placeOf, routeTo, terrainOf, viewOf, type Routes, type Terrain } from "./terrain.ts";

/** What a bot is doing: fighting somebody it sees, hiding, going after somebody it remembers, looking around or doing what the mode is about, or running home with a flag. */
type Plan = "fight" | "hide" | "hunt" | "roam" | "run";

export interface Brain {
  cmd: Command;
  senses: Senses;
  /** The enemy it is busy with, as a key of the contacts. */
  foe: string;
  plan: Plan;
  /** Next moments to choose a plan, and to choose where to step. */
  think: number; steer: number;
  /** The place it goes to, the way there, and until when it stays. */
  goal: number; way: number[]; stay: number;
  routes: Routes | null;
  /** Hiding until this moment at most. */
  hidden: number;
  /** Strafing: which way, and until when. */
  side: number; swap: number;
  /** Where it looks while there is nobody to aim at, and until when. */
  gaze: number; gazeUp: number; glance: number;
  /** How fast the view turns, and how far the hand is off. */
  turn: number; lift: number; offX: number; offY: number;
  /** Leaning to a side until this moment. */
  lean: number; leaning: number;
  /** Throwing a grenade: where to look, and when it gives up. */
  throwing: { a: number; up: number; t: number } | null;
  nextThrow: number;
  /** Shots from about the same place. */
  shots: number; ammo: number;
  /** To notice that it is stuck. */
  x: number; y: number; stuck: number;
}
export const newBrain = (): Brain => ({
  cmd: { ...IDLE }, senses: newSenses(), foe: "", plan: "roam", think: 0, steer: 0, goal: -1, way: [], stay: 0, routes: null, hidden: 0, side: 1, swap: 0,
  gaze: 0, gazeUp: 0, glance: 0, turn: 0, lift: 0, offX: 0, offY: 0, lean: 0, leaning: 0, throwing: null, nextThrow: 0, shots: 0, ammo: 0, x: 0, y: 0, stuck: 0,
});

type Skill = Entry<"bots">;
/** Everything the steps below need. */
interface Self { sim: PaintSim; id: string; p: Player; b: Brain; B: Skill; S: Style; t: Terrain; me: number; now: number; gun: WeaponDef | undefined; foe: Contact | undefined; /** What the mode is about, for this bot. */ wishes: Wish[] }

export function botThink(sim: PaintSim, id: string, p: Player, b: Brain, dt: number): Command {
  const c = b.cmd, behaviour = sim.mode.winBy === "none" ? sim.state.botMode : "fight";
  Object.assign(c, IDLE, { aim: p.aim, pitch: p.pitch, mx: c.mx, my: c.my, duck: c.duck, zoom: c.zoom, lean: c.lean });
  if (behaviour === "still" || !p.alive || sim.frozen) return Object.assign(c, { mx: 0, my: 0, duck: false, zoom: false, lean: 0 });

  const C = sim.classOf(p), t = terrainOf(sim.field), B = sim.skillOf(p), heli = sim.state.helis.get(id), eyes = heli ? aloft(p, heli) : p, s: Self = { sim, id, p, b, B, S: sim.styleOf(p), t, me: placeOf(t, eyes), now: sim.time, gun: sim.content.weapons[C.primary], foe: undefined, wishes: [] };
  if (!b.routes || b.routes.price.length !== t.n) { b.routes = newRoutes(t.n); b.goal = -1; b.way = []; }
  if (behaviour === "fight") sense(sim, id, p, b.senses, B, t, s.me, dt, eyes);
  if (p.a.ammo !== b.ammo) { if (p.a.ammo < b.ammo) b.shots++; b.ammo = p.a.ammo; }

  if (p.ride) { pilot(s, dt, eyes); return c; }

  s.foe = b.senses.contacts.get(b.foe);
  const known = [...b.senses.contacts.values()];
  // Something new does not wait for the next plan. The delay is already in noticing it.
  if (b.think <= s.now || (b.plan !== "fight" && b.plan !== "hide" && b.plan !== "run" && known.some((k) => k.seen))) {
    b.think = s.now + 0.25 + sim.rng() * 0.15;
    s.wishes = sim.goals.wishes(id, p, moodOf(id, s.now));
    choose(s, known);
    s.foe = b.senses.contacts.get(b.foe);
  }
  if (b.steer <= s.now) {
    b.steer = s.now + 0.08;
    steer(s, known);
  }
  act(s);
  aim(s, dt);
  return c;
}

// ---------------------------------------------------------------- what to do

/** From 0 to 1, and different after a while. Not everybody should want the same. */
const moodOf = (id: string, now: number): number => { let h = 7; for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) % 9973; return (h / 9973 + Math.floor(now / 25 + h / 9973) * 0.618) % 1; };
/** Higher above you than any wall, so in the air. */
const HIGH = 6;
/** Only deadly within reach, so there is no point in keeping a distance. */
const arm = (S: Style): boolean => S.far < 3;

const fresh = (s: Self, c: Contact | undefined, seconds: number): c is Contact => !!c && !c.gone && s.now - c.at < seconds;

/** The enemy that matters most: close, weak, looking this way, and preferably the one it was busy with. */
function pickFoe(s: Self): void {
  const { b, p } = s;
  let best = "", most = -Infinity;
  for (const [id, c] of b.senses.contacts) {
    if (c.gone || s.now - c.at > s.B.memory) continue;
    // Nobody reaches a helicopter with a brush.
    if (arm(s.S) && !p.ride && c.z - p.z > HIGH) continue;
    const d = Math.hypot(c.x - p.x, c.y - p.y), facing = Math.cos(turnTo(c.aim, Math.atan2(p.y - c.y, p.x - c.x)));
    const score = (c.seen ? 20 : 0) - (s.now - c.at) * 2 - d * 0.5 + (c.seen ? facing * 2 + (1 - Math.min(1, c.hp / 100)) * 4 : 0) - (c.shield ? 28 : 0) + (id === b.foe ? 3 : 0);
    if (score > most) { most = score; best = id; }
  }
  b.foe = best;
  s.foe = b.senses.contacts.get(best);
}

function choose(s: Self, known: Contact[]): void {
  const { b, p, S, B, sim, now, t } = s, rng = sim.rng;
  pickFoe(s);
  const foe = s.foe, hp = p.hp / p.maxHp, alarm = b.senses.alarm && now - b.senses.alarm.t < 1.5 ? b.senses.alarm : null;
  const danger = fresh(s, foe, 4) || !!alarm, busy = p.a.reload > 0.35 || (s.gun && s.gun.magazine > 0 && p.a.ammo === 0 && refills(sim.content, p)), between = S.peek > 0 && p.a.cd > 0.45;
  if (sim.goals.hurry(s.id)) {
    if (b.plan !== "run" || !b.way.length || now > b.stay) { b.plan = "run"; find(s, "run", known); }
    return;
  }
  // A careful player does not stay in the open while hurt or without paint, unless the other is nearly out.
  const winning = !!foe?.seen && foe.hp < Math.min(40, p.hp) && !busy;
  if (b.plan !== "hide" && danger && now > b.hidden + 1.5 && rng() < 0.3 + B.careful * 0.7) {
    const why = hp < S.retreat * (sim.mode.respawn ? 1 : 1.6) && !sim.mode.oneHit && !winning ? 6.5 : busy ? 2.6 : (between && foe?.seen && rng() < S.peek) || (alarm && !foe?.seen) ? 0.9 : 0;
    if (why && find(s, "hide", known)) { b.plan = "hide"; b.hidden = now + why; return; }
  }
  if (b.plan === "hide") {
    const healed = hp > 0.85 || hp >= S.retreat + 0.35, close = foe?.seen && Math.hypot(foe.x - p.x, foe.y - p.y) < 5;
    if (now < b.hidden && !(healed && !busy && p.a.cd < 0.2) && !(close && !busy)) {
      // Found: look for another place.
      if (foe?.seen && b.way.length === 0) find(s, "hide", known);
      return;
    }
    b.hidden = now;
  }
  if (foe?.seen) {
    b.plan = "fight";
    find(s, "fight", known);
    return;
  }
  const urge = s.wishes.reduce((n, w) => Math.max(n, w.worth), 0);
  if (fresh(s, foe, urge > 1.5 ? Math.min(B.memory, 2) : B.memory)) {
    // Wait at the corner first: whoever walks into it loses.
    const wait = S.hold * (sim.mode.respawn ? 1 : 1.6);
    if (now - foe.at < wait) { if (b.plan !== "hunt") { b.plan = "hunt"; b.goal = s.me; b.way = []; } return; }
    b.plan = "hunt";
    if (b.goal < 0 || !b.way.length || now > b.stay) find(s, "hunt", known);
    return;
  }
  // Nobody known. Pick a place and go there, and stay a moment to look around.
  if (b.plan !== "roam") { b.plan = "roam"; b.goal = -1; }
  // Flags and checkpoints change all the time, so look again now and then.
  if (urge && b.goal >= 0 && now < b.stay) return;
  if (!urge && b.goal >= 0 && b.way.length) return;
  if (!urge && b.goal >= 0 && now < b.stay) return;
  find(s, "roam", known);
  b.stay = now + (urge ? 1.5 + rng() * 1.5 : 60);
  if (b.goal >= 0 && t.far[b.goal] > 0) b.shots = 0;
}

/** Chooses the best place for a plan, and the way to it. */
function find(s: Self, plan: Plan, known: Contact[]): boolean {
  const { b, p, S, B, t, sim, now, me } = s, rng = sim.rng, r = b.routes!, care = S.care * B.careful * (sim.mode.respawn ? 1 : 1.4);
  const enemies = known.filter((c) => fresh(s, c, 5)).map((c) => ({ c, at: placeOf(t, c), d: 0 })), views = enemies.map((e) => viewOf(t, e.at));
  const mates = sim.teams ? [...sim.state.players.values()].filter((q) => q !== p && q.alive && sim.sameTeam(p, q)) : [];
  const strikes = [...sim.state.strikes.values()], prize = plan === "roam" && !p.gold ? [...sim.state.crates.values()].find((k) => !k.owner) : undefined;
  const loot = plan === "roam" && !p.ability && sim.state.loot.size ? [...sim.state.loot.values()] : [];
  const by = crowds(t, mates, 3, false), close = crowds(t, mates, 3.5, true), limit = plan === "roam" || plan === "run" ? 1e9 : plan === "hide" ? 9 : plan === "fight" ? (arm(S) ? 60 : 10 + S.flank * 8) : 60;
  // Open ground costs more, and so does the view of somebody who was just there.
  explore(t, r, me, (n) => {
    let price = 1 + care * t.open[n] * 0.04;
    for (let i = 0; i < views.length; i++) if (views[i][n]) price += care * ((plan === "hunt" ? 1.2 : 0.5) + S.flank * 1.5);
    for (let i = by[n]; i > 0; i--) price += 0.7;
    for (const k of strikes) if (Rewards.inStrike(k, t.x[n], t.y[n], 1.5)) price += 6;
    return price;
  }, limit);

  const foe = s.foe, main = foe ? placeOf(t, foe) : -1, view = foe ? viewOf(t, main) : null, low = foe && plan === "hide" ? viewOf(t, main, true) : null;
  // Hit by somebody unknown: hide from that direction.
  const alarm = plan === "hide" && !fresh(s, foe, 4) ? b.senses.alarm : null;
  const reach = Math.min(S.far * 1.6, (s.gun?.range ?? 40) * 0.9);
  let best = -1, most = -Infinity;
  // Straight to whoever it is.
  if (arm(S) && (plan === "fight" || plan === "hunt") && r.price[main] < 60) best = main;
  else for (let n = 0; n < t.n; n++) {
    const price = r.price[n];
    if (!(price < limit)) continue;
    let v = n === b.goal ? 0.15 : 0;
    v += rng() * (plan === "roam" ? 0.35 : 0.1);
    for (let i = close[n]; i > 0; i--) v -= 0.4;
    for (const k of strikes) if (Rewards.inStrike(k, t.x[n], t.y[n], 1.5)) v -= 3;
    // Of what the mode is about only the best counts, and in a fight it is a reason to stay near.
    if (s.wishes.length && plan !== "hide") {
      let worth = 0;
      for (const w of s.wishes) if (w.worth > worth && Math.abs(w.x - t.x[n]) < w.r + 0.6 && Math.abs(w.y - t.y[n]) < w.r + 0.6 && Math.hypot(w.x - t.x[n], w.y - t.y[n]) < Math.max(w.r, 1.1) && Math.abs(w.z - t.z[n]) < 1.2) worth = w.worth;
      v += worth * (plan === "roam" ? 1 : plan === "run" ? 3 : 0.35);
    }
    if (plan === "run") v -= price * 0.02;
    else if (plan === "roam") {
      // Where it has not looked for a while, and where something was going on.
      v += Math.min(1, (now - b.senses.viewed[n]) / 25) * 0.8 + b.senses.heat[n] * 0.8 - price * 0.018 - care * t.open[n] * 0.01;
      v += S.nest * (t.far[n] * 0.02 + t.z[n] * 0.12) + S.high * t.z[n] * 0.05;
      if (n === me && !s.wishes.length) v -= 1;
      // Everybody sees a golden marker coming, so it is worth going there.
      if (prize && Math.hypot(prize.x - t.x[n], prize.y - t.y[n]) < 1.2 && Math.abs(prize.z - t.z[n]) < 0.6) v += 1.5;
      for (const l of loot) if (Math.hypot(l.x - t.x[n], l.y - t.y[n]) < 1.2 && Math.abs(l.z - t.z[n]) < 0.6) v += 1.2 * B.abilityRate;
    } else if (alarm) {
      const x = t.x[n] - p.x, y = t.y[n] - p.y;
      if (castRay(t.field.solids, t.x[n], t.y[n], t.z[n] + 1, Math.cos(alarm.a) * 12, Math.sin(alarm.a) * 12, 0)) v += 1.5;
      v -= price * 0.12 + Math.max(0, x * Math.cos(alarm.a) + y * Math.sin(alarm.a)) * 0.1;
    } else if (foe && view) {
      const d = Math.hypot(foe.x - t.x[n], foe.y - t.y[n]);
      let edge = false;
      for (const l of t.field.links[n]) if (view[l.to] !== view[n]) { edge = true; break; }
      if (plan === "hide") {
        // Low cover is fine too, because it can crouch.
        v += (view[n] ? (low![n] ? -2.5 : -0.3) : 0.6) + (edge ? 0.25 : 0) - price * 0.14 - (d < 4 ? (4 - d) * 0.3 : 0);
      } else {
        // Being in view is only worth it where the gun does something.
        v += view[n] ? (d < reach ? 1.2 : -0.5) : 0;
        v -= d < S.near ? ((S.near - d) / S.near) * 0.9 : d > S.far ? Math.min(1.5, (d - S.far) / S.far) : 0;
        // Next to cover, so that one step is enough to be safe.
        if (view[n] && edge) v += 0.45 * care;
        // Everybody knows by now where these shots come from.
        if (S.move && b.shots >= S.move && Math.hypot(t.x[n] - p.x, t.y[n] - p.y) < 5) v -= 0.6;
        v += Math.max(-2, Math.min(2.5, t.z[n] - foe.z)) * 0.14 * S.high - price * (plan === "fight" ? 0.055 : 0.03) - care * t.open[n] * 0.012;
        if (S.flank) v += S.flank * 0.35 * (1 - Math.cos(turnTo(foe.aim, Math.atan2(t.y[n] - foe.y, t.x[n] - foe.x))));
      }
      for (let i = 0; i < enemies.length; i++) if (enemies[i].at !== main && views[i][n]) v -= 0.35 * care + (plan === "hide" ? 0.8 : 0);
    }
    if (v > most) { most = v; best = n; }
  }
  if (best < 0 || (plan === "hide" && !alarm && view?.[best] && low![best])) return false;
  if (best !== b.goal) b.shots = 0;
  b.goal = best;
  b.way = routeTo(r, best);
  b.stay = now + (plan === "run" ? 1 : 4);
  return true;
}

// ---------------------------------------------------------------- where to step

/** Is there room to walk straight to a point, on the same height? */
function straight(s: Self, x: number, y: number): boolean {
  const { sim, p, t } = s, dx = x - p.x, dy = y - p.y, d = Math.hypot(dx, dy), wide = sim.rules.playerRadius + 0.04, solids = sim.solids();
  if (castRay(solids, p.x, p.y, p.z + 0.55, dx, dy, 0, wide - 0.02) || castRay(solids, p.x, p.y, p.z + 1.35, dx, dy, 0, wide - 0.02)) return false;
  for (let u = 1; u < d; u += 1) {
    const n = placeOf(t, { x: p.x + (dx / d) * u, y: p.y + (dy / d) * u, z: p.z });
    if (Math.abs(t.z[n] - p.z) > 0.35) return false;
  }
  return true;
}

/** Can it step this way without bumping into something or falling off? */
function free(s: Self, x: number, y: number): boolean {
  const { sim, p } = s, f = sim.field, ax = p.x + x * 1.1, ay = p.y + y * 1.1;
  if (Math.abs(ax) > f.hx - 0.5 || Math.abs(ay) > f.hy - 0.5) return false;
  if (sim.near(p.x, p.y).some((o) => o.z1 > p.z + 0.45 && o.z0 < p.z + 1.5 && o.kind !== "ramp" && pushOut(o, ax, ay, 0.38))) return false;
  return p.air > 0 || p.z - floorAt(sim.near(p.x, p.y), ax, ay, p.z, 0.25, 0.6) < 1;
}

function steer(s: Self, known: Contact[]): void {
  const { b, p, S, B, t, sim, now, me } = s, c = b.cmd, rng = sim.rng, foe = s.foe;
  c.mx = c.my = 0;
  c.duck = c.zoom = false;
  const go = (x: number, y: number, much = 1) => { const l = Math.hypot(x, y); if (l > 1e-6) { c.mx += (x / l) * much; c.my += (y / l) * much; } };

  // Away from what is about to burst. Only what it can see or hear bounce next to it.
  for (const g of sim.state.bombs.values()) {
    const d = Math.hypot(g.x - p.x, g.y - p.y), w = sim.content.weapons[g.weapon], from = sim.state.players.get(g.owner);
    if (!w || d > w.blastRadius + 1 || (from && from !== p && sim.sameTeam(from, p) && !sim.mode.friendlyFire) || (g.owner === s.id && d > 3)) continue;
    if (!sim.clear(p.x, p.y, p.z + 1.4, g.x, g.y, g.z + 0.1) || w.fuse - g.fuse < B.reaction * 1.3 || (d > 2.5 && Math.abs(turnTo(p.aim, Math.atan2(g.y - p.y, g.x - p.x))) > 1)) continue;
    const a = Math.atan2(p.y - g.y, p.x - g.x);
    for (const off of [0, 0.7, -0.7, 1.4, -1.4]) if (free(s, Math.cos(a + off), Math.sin(a + off))) { go(Math.cos(a + off), Math.sin(a + off)); break; }
    if (g.fuse < 0.5 && d < 2 && rng() < B.abilityRate * 0.5) c.dash = true;
    return;
  }
  for (const k of sim.state.strikes.values()) {
    if (!Rewards.inStrike(k, p.x, p.y, 1.5) || sim.content.streaks.main.strikeDelay - k.t < B.reaction * 2) continue;
    const side = -(p.x - k.x) * Math.sin(k.a) + (p.y - k.y) * Math.cos(k.a) < 0 ? -1 : 1;
    go(-Math.sin(k.a) * side, Math.cos(k.a) * side);
    c.dash = rng() < 0.1;
    return;
  }

  // A big paintball that comes this way: step aside. A duck: keep away from it.
  for (const k of sim.state.things.values()) {
    if ((k.kind !== "boulder" && k.kind !== "duck") || (k.kind === "duck" && k.owner === s.id)) continue;
    const x = p.x - k.x, y = p.y - k.y, d = Math.hypot(x, y), ahead = x * Math.cos(k.aim) + y * Math.sin(k.aim), side = -x * Math.sin(k.aim) + y * Math.cos(k.aim), from = sim.state.players.get(k.owner);
    if (Math.abs(k.z - p.z) > 1.5 || (from && from !== p && sim.sameTeam(from, p) && !sim.mode.friendlyFire) || !sim.clear(p.x, p.y, p.z + 1.4, k.x, k.y, k.z + 0.6)) continue;
    if (k.kind === "boulder" ? ahead < 0 || ahead > 9 || Math.abs(side) > k.r + 1 : d > 4) continue;
    const a = k.kind === "duck" ? Math.atan2(y, x) : k.aim + (side < 0 ? -Math.PI / 2 : Math.PI / 2);
    for (const off of [0, 0.7, -0.7, 1.4, -1.4]) if (free(s, Math.cos(a + off), Math.sin(a + off))) { go(Math.cos(a + off), Math.sin(a + off)); break; }
    if (d < 3.5 && rng() < B.abilityRate * 0.15) c.dash = true;
    return;
  }
  // A hot potato has to go to somebody else. Straight at whoever it knows about.
  if (sim.state.things.size && sim.abilities.carrying(s.id)) {
    const to = known.filter((k) => fresh(s, k, 4)).sort((a, b) => Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(b.x - p.x, b.y - p.y))[0];
    if (to && Math.abs(to.z - p.z) < 1 && straight(s, to.x + (p.x - to.x) * 0.1, to.y + (p.y - to.y) * 0.1)) { go(to.x - p.x, to.y - p.y); c.dash = false; return; }
  }

  // The way to the goal. It cuts corners where there is room.
  while (b.way.length && (b.way[0] === me || Math.hypot(t.x[b.way[0]] - p.x, t.y[b.way[0]] - p.y) < 0.5) && (b.way.length > 1 || Math.hypot(t.x[b.way[0]] - p.x, t.y[b.way[0]] - p.y) < 0.5)) b.way.shift();
  if (b.way.length) {
    let k = 0;
    const flat = (n: number) => Math.abs(t.z[n] - p.z) < 0.35;
    if (p.air === 0) for (let i = Math.min(6, b.way.length) - 1; i > 0; i--) if (b.way.slice(0, i + 1).every(flat) && straight(s, t.x[b.way[i]], t.y[b.way[i]])) { k = i; break; }
    if (k) b.way.splice(0, k);
    const n = b.way[0], x = t.x[n] - p.x, y = t.y[n] - p.y, d = Math.hypot(x, y);
    go(x, y);
    // Up a block, or over a bunker that somebody put in the way.
    if (t.z[n] - p.z > 0.45 && d < 2.3 && b.routes!.jump[n]) c.jump = true;
    else if (d < 3 && sim.near(p.x, p.y).some((o) => o.id && o.z1 > p.z + 0.4 && o.z0 < p.z + 1 && pushOut(o, p.x + (x / d) * 0.9, p.y + (y / d) * 0.9, 0.42))) c.jump = true;
    b.stuck = Math.hypot(p.x - b.x, p.y - b.y) < 0.06 ? b.stuck + 1 : 0;
    if (b.stuck > 8) { b.stuck = 0; b.goal = -1; b.way = []; b.think = 0; const a = rng() * 6.28; go(Math.cos(a), Math.sin(a), 3); c.jump = true; b.steer = now + 0.35; }
  } else if (b.plan === "roam" && b.goal >= 0 && b.stay > now + 20) b.stay = now + (0.3 + rng() * 0.6) * (1 + S.nest * S.hold * 2.5);
  b.x = p.x; b.y = p.y;

  // A crate nearby is worth a few steps.
  if (b.plan === "roam") for (const k of sim.state.crates.values()) if ((k.owner || !p.gold) && k.fall < 1 && (k.hold < 1 || k.owner === s.id) && Math.hypot(k.x - p.x, k.y - p.y) < 14 && Math.abs(k.z - p.z) < 0.5 && straight(s, k.x, k.y)) { c.mx = c.my = 0; go(k.x - p.x, k.y - p.y); }

  if (b.plan === "roam" && !p.ability) for (const l of sim.state.loot.values()) if (Math.hypot(l.x - p.x, l.y - p.y) < 12 && Math.abs(l.z - p.z) < 0.5 && straight(s, l.x, l.y)) { c.mx = c.my = 0; go(l.x - p.x, l.y - p.y); break; }

  if (!foe) { b.leaning = 0; c.lean = 0; return; }
  const dx = foe.x - p.x, dy = foe.y - p.y, d = Math.hypot(dx, dy) || 1, ux = dx / d, uy = dy / d;

  // With only an arm's length it runs straight at them.
  if (arm(S) && foe.seen && Math.abs(foe.z - p.z) < 0.6 && (d < 2.5 || straight(s, foe.x - ux * 0.9, foe.y - uy * 0.9))) { c.mx = c.my = 0; if (d > 1.1) go(ux, uy, 1.6); }

  // Somebody with a brush is harmless from a few steps away, so walk backwards while shooting.
  const them = sim.state.players.get(b.foe);
  if (!arm(S) && foe.seen && d < 9 && them && arm(sim.styleOf(them)) && b.plan !== "run") {
    const back = Math.atan2(-uy, -ux);
    for (const off of [0, 0.6, -0.6, 1.2, -1.2]) if (free(s, Math.cos(back + off), Math.sin(back + off))) { c.mx = c.my = 0; go(Math.cos(back + off), Math.sin(back + off), 1.5); break; }
  }

  // Sidestepping, with irregular changes so that others cannot aim ahead.
  if (foe.seen && b.plan !== "hide") {
    if (now > b.swap) { if (rng() < 0.8) b.side *= -1; b.swap = now + 0.22 + rng() * (0.4 + 0.5 * (1 - B.dodge) + d * 0.012); }
    if (!free(s, -uy * b.side, ux * b.side)) { b.side *= -1; b.swap = now + 0.3; }
    if (free(s, -uy * b.side, ux * b.side)) { if (b.way.length) { c.mx *= 0.75; c.my *= 0.75; } go(-uy * b.side, ux * b.side, B.dodge * (S.nest && d > S.near ? 0.5 : 1)); }
    // Standing still or going round and round on the spot is what a beginner does.
    if (d < 5 && p.air === 0 && rng() < 0.012 * B.dodge * (1 + S.dash)) c.jump = true;
  }

  // Around a corner: lean out instead of stepping into the open.
  const far = sim.rules.leanDistance, height = foe.z + foe.tall * 0.85;
  if (far && b.plan !== "hide" && fresh(s, foe, 5) && d > 5 && B.careful > 0) {
    const from = (lean: number) => eyeOf({ x: p.x, y: p.y, z: p.z, duck: p.duck, aim: Math.atan2(dy, dx), lean }), sees = (lean: number) => { const e = from(lean); return sim.clear(e.x, e.y, e.z, foe.x, foe.y, height); };
    if (sees(0)) { if (now > b.leaning) b.lean = 0; }
    else if (now > b.leaning || !sees(b.lean * far)) {
      b.lean = 0;
      for (const side of rng() < 0.5 ? [1, -1] : [-1, 1]) { const e = from(side * far); if (rng() < B.careful && sim.clear(p.x, p.y, e.z, e.x, e.y, e.z) && sees(side * far)) { b.lean = side; b.leaning = now + 0.8; break; } }
    }
  } else b.lean = 0;
  c.lean = b.lean;
  if (b.lean) { c.mx *= 0.15; c.my *= 0.15; }

  const sights = (d > S.sights && foe.seen) || (S.nest > 0 && d > S.sights && fresh(s, foe, 2) && !b.way.length);
  c.zoom = b.lean !== 0 || (b.plan !== "hide" && sights && !(p.a.reload > 0.4));
  // Down behind low cover while hiding, and now and then in a fight.
  if (b.plan === "hide" && b.way.length < 2) {
    const covered = (h: number) => known.every((k) => !fresh(s, k, 4) || !sim.clear(k.x, k.y, k.z + 1.4, p.x, p.y, p.z + h));
    c.duck = !covered(1.45) && covered(0.95);
  }
  if (b.plan === "fight" && c.zoom && d > 18 && !b.way.length) c.duck = Math.sin(b.swap * 7) > 0.4;
}

// ---------------------------------------------------------------- everything but walking and aiming

function act(s: Self): void {
  const { b, p, S, B, sim, now, gun, foe } = s, c = b.cmd, rng = sim.rng, second = sim.content.weapons[p.b.weapon], C = sim.classOf(p);
  // These are asked 60 times per second, so `often` is a chance per second.
  const chance = (often: number) => rng() < often / 60, d = foe ? Math.hypot(foe.x - p.x, foe.y - p.y) : 99;
  const quiet = !foe?.seen && (!foe || now - foe.at > 1.2);
  if (gun?.magazine) c.reload = (quiet && p.a.ammo < gun.magazine * (b.plan === "roam" ? 0.8 : 0.45)) || (b.plan === "hide" && !foe?.seen && p.a.ammo < gun.magazine * 0.7);

  if (p.held) {
    if (p.held & 1 && quiet && chance(1)) c.use = 1;
    else if (p.held & 2 && fresh(s, foe, 4) && d > 5 && d < 18 && chance(1.5)) c.use = 2;
    else if (p.held & 4 && foe?.seen && d > 9 && Math.abs(turnTo(p.aim, Math.atan2(foe.y - p.y, foe.x - p.x))) < 0.15 && chance(2)) c.use = 3;
    // While it steers something its body stands there. So not in the middle of a fight.
    else if (p.held & bitOf("missile") && quiet && chance(1)) c.use = HELD.indexOf("missile") + 1;
    else if (p.held & bitOf("heli") && quiet && sim.rewards.sky && !sim.rewards.carries(s.id) && chance(1)) c.use = HELD.indexOf("heli") + 1;
  }

  if (p.ability) c.ability = trick(s, d, quiet) && chance(3 * B.abilityRate);
  // Keep still in a barrel, until somebody comes close.
  if (p.barrel > 0 && !(foe?.seen && d < 9)) { c.mx = c.my = 0; c.jump = c.dash = false; }

  // Grenades: at somebody behind cover, standing still or close to others. In plain sight, shooting is mostly better, except while the gun is not ready.
  if (!b.throwing && second?.kind === "lob" && p.b.cd <= 0 && now > b.nextThrow) {
    b.nextThrow = now + 0.45 + rng() * 0.2;
    // An empty corner is no reason to forget who just went around it.
    const known = [...b.senses.contacts.values()], to = foe?.seen ? foe : known.filter((k) => now - k.at < 3.5).sort((x, y) => y.at - x.at)[0], far = to && to.z - p.z < HIGH ? Math.hypot(to.x - p.x, to.y - p.y) : 0;
    if (to && far > 3 && far < 24 && !to.shield && rng() < B.grenades) {
      const plan = planThrow(sim, p, second, to, known), least = second.damage * (to.seen && p.a.reload < 0.4 ? S.throwSeen : S.throwHidden), off = () => (rng() - 0.5) * B.aimError * 4;
      if (plan && (plan.worth > least || (to.hp <= plan.worth && !sim.mode.oneHit))) b.throwing = { a: plan.a + off(), up: plan.up + off(), t: now + 0.9 };
    }
  }

  // Something that flies straight, like a can of paint.
  if (!b.throwing && second?.kind === "bullet" && p.b.cd <= 0 && now > b.nextThrow && foe?.seen && d > 2 && d < second.speed * 0.6 && !foe.shield) {
    b.nextThrow = now + 0.6;
    if (rng() < 0.4 * Math.min(1, B.abilityRate)) {
      const eye = eyeOf(p), fly = d / second.speed, lead = fly * B.lead, x = foe.x + foe.vx * lead - eye.x, y = foe.y + foe.vy * lead - eye.y, off = () => (rng() - 0.5) * B.aimError * 3;
      b.throwing = { a: Math.atan2(y, x) + off(), up: Math.atan2(foe.z + foe.tall * 0.6 + (second.drop * sim.rules.ballDrop * fly * fly) / 2 - eye.z, Math.hypot(x, y)) + off(), t: now + 0.6 };
    }
  }

  // A bunker, when there is nothing else to hide behind.
  if (C.barrierMax >= 1 && p.barrierCd <= 0 && foe?.seen && d > 5 && p.air === 0 && (p.a.reload > 0.5 || p.hp < p.maxHp * 0.55 || (d > 9 && b.way.length === 0)) && (b.plan !== "hide" || b.way.length > 2) && chance(B.abilityRate * 1.6)) c.barrier = true;

  if (p.dashCd <= 0 && p.dashT <= 0) {
    const moving = Math.hypot(c.mx, c.my) > 0.5;
    if (foe?.seen && d < 3.6 && !foe.shield && C.dashDamage > 0 && Math.abs(foe.z - p.z) < 1 && b.plan !== "hide" && chance(S.dash * B.abilityRate * (foe.hp <= C.dashDamage ? 9 : 2.5))) {
      c.mx = (foe.x + foe.vx * 0.1 - p.x) / d; c.my = (foe.y + foe.vy * 0.1 - p.y) / d;
      c.dash = true;
    } else if (moving && foe?.seen && b.way.length && (b.plan === "hide" || (S.flank > 0.5 && d > S.far && d < S.far + 6)) && chance(S.dash * B.abilityRate * 5)) c.dash = true;
  }
  // Dashing into a sentry breaks it.
  if (!foe?.seen) for (const k of sim.state.turrets.values()) {
    const from = sim.state.players.get(k.owner), far = Math.hypot(k.x - p.x, k.y - p.y);
    if (from && !sim.sameTeam(p, from) && far < 3 && p.dashCd <= 0) { c.mx = (k.x - p.x) / far; c.my = (k.y - p.y) / far; c.dash = true; }
  }
}

/** Is this a good moment for the ability that it holds? */
function trick(s: Self, d: number, quiet: boolean): boolean {
  const { p, sim, foe, b, now } = s, A = sim.content.abilities.main, seen = !!foe?.seen && !foe.shield, at = foe ? Math.abs(turnTo(p.aim, Math.atan2(foe.y - p.y, foe.x - p.x))) : 9, hurt = p.hp < p.maxHp * 0.55, alarm = !!b.senses.alarm && now - b.senses.alarm.t < 0.8;
  switch (abilityOf(p.ability)) {
    case "spring": return !!foe && (seen || fresh(s, foe, 4)) && d > 4;
    // Out of trouble, into theirs.
    case "swap": return seen && at < 0.15 && d > 7 && d < A.swapRange && (hurt || d > 14);
    case "hook": return b.way.length > 5 && p.air === 0 && (quiet || hurt);
    case "blower": return seen && at < 0.4 && d < A.blowRange * 0.7;
    case "duck": return fresh(s, foe, 4) && d > 4;
    case "boulder": return seen && at < 0.15 && d > 3 && d < 22 && Math.abs(foe!.z - p.z) < 1;
    case "bubble": return hurt && (seen || alarm);
    case "mirror": return (seen && Math.abs(turnTo(foe!.aim, Math.atan2(p.y - foe!.y, p.x - foe!.x))) < 0.25) || alarm;
    case "barrel": return quiet && !b.way.length;
    case "potato": return seen && at < 0.15 && d > 4 && d < A.potatoRange;
    case "soap": return seen && at < 0.3 && d > 4 && d < A.soapRange;
    case "face": return seen && d < A.faceRange * 0.8 && Math.abs(turnTo(foe!.aim, Math.atan2(p.y - foe!.y, p.x - foe!.x))) < 0.6;
  }
  return false;
}

// ---------------------------------------------------------------- a missile or a helicopter

function pilot(s: Self, dt: number, eyes: Eyes): void {
  const { b, p, B, sim, now } = s, c = b.cmd, rng = sim.rng, m = sim.state.missiles.get(s.id);
  // What it was doing on the ground is over.
  b.goal = -1; b.way = []; b.plan = "roam"; b.throwing = null;
  c.mx = c.my = c.lean = 0; c.duck = c.zoom = false;
  if (p.ride === RIDE.missile) {
    if (!m) return;
    if (b.think <= now) {
      b.think = now + 0.5;
      // Everybody is marked on the screen. It takes the spot with the most of them, close to where it flies already.
      const r = sim.content.weapons.missile?.blastRadius ?? 0, foes = [...sim.state.players.values()].filter((q) => q.alive && q.shield <= 0 && !sim.sameTeam(p, q));
      let most = -Infinity; b.foe = "";
      for (const [id, q] of sim.state.players) {
        if (!foes.includes(q) || Math.hypot(q.x - p.x, q.y - p.y) < r + 1) continue;
        const v = foes.filter((o) => Math.hypot(o.x - q.x, o.y - q.y) < r * 0.7).length - Math.hypot(q.x - m.x, q.y - m.y) * 0.06;
        if (v > most) { most = v; b.foe = id; }
      }
      b.offX = (rng() - 0.5) * B.aimError * 12; b.offY = (rng() - 0.5) * B.aimError * 12;
    }
    const to = sim.state.players.get(b.foe);
    c.aim = m.aim; c.pitch = m.pitch;
    if (!to) return;
    const d = Math.hypot(to.x - m.x, to.y - m.y);
    c.aim = Math.fround(Math.atan2(to.y - m.y, to.x - m.x) + b.offX); c.pitch = Math.fround(Math.atan2(to.z - m.z, d) + b.offY);
    c.a = Math.abs(c.pitch - m.pitch) < 0.1 && (d < 2 || Math.abs(turnTo(m.aim, c.aim)) < 0.15);
    return;
  }
  // Somebody found its body: that matters more.
  if (p.hp < p.maxHp * 0.6 && rng() < dt * 4) { c.use = HELD.indexOf("heli") + 1; return; }
  // It flies by itself, so there is only shooting to do, from up there.
  s.gun = sim.content.weapons.heli; s.p = { ...eyes, ride: p.ride, hp: p.hp, maxHp: p.maxHp } as Player;
  if (b.think <= now) { b.think = now + 0.3; pickFoe(s); }
  s.foe = b.senses.contacts.get(b.foe);
  aim(s, dt);
}

// ---------------------------------------------------------------- looking and shooting

/** A direction worth looking at: long ago, far away or suspicious, and preferably where it walks. */
function lookAround(s: Self): void {
  const { b, p, t, me, now, sim, B } = s, view = viewOf(t, me), worth = new Float32Array(16), up = new Float32Array(16), sum = new Float32Array(16);
  for (let n = 0; n < t.n; n++) {
    if (!view[n]) continue;
    const dx = t.x[n] - p.x, dy = t.y[n] - p.y, d = Math.hypot(dx, dy);
    if (d < 3) continue;
    const k = Math.floor(((Math.atan2(dy, dx) / Math.PI + 2) * 8) % 16), v = (Math.min(6, now - b.senses.viewed[n]) / 6 + b.senses.heat[n]) / (8 + d * 0.4);
    worth[k] += v; up[k] += Math.atan2(t.z[n] - p.z, d); sum[k]++;
  }
  let best = 0, most = -Infinity;
  const walking = Math.hypot(b.cmd.mx, b.cmd.my) > 0.3, way = Math.atan2(b.cmd.my, b.cmd.mx);
  for (let k = 0; k < 16; k++) {
    const a = ((k + 0.5) / 8) * Math.PI, side = (i: number) => worth[(k + i + 16) % 16] * 0.6;
    // Turning far takes time, and somebody who walks has to see where to.
    const v = (worth[k] + side(1) + side(-1)) * (0.4 + B.awareness * 0.6) + (walking ? 0.55 * Math.cos(turnTo(a, way)) : 0) - Math.abs(turnTo(p.aim, a)) * 0.08 + sim.rng() * 0.25;
    if (v > most) { most = v; best = k; }
  }
  b.gaze = ((best + 0.5) / 8) * Math.PI + (sim.rng() - 0.5) * 0.25;
  b.gazeUp = sum[best] ? up[best] / sum[best] : 0;
  b.glance = now + (0.35 + sim.rng() * 0.5) * (1.8 - 0.8 * B.awareness);
}

function aim(s: Self, dt: number): void {
  const { b, p, S, B, sim, now, gun, foe } = s, c = b.cmd, rng = sim.rng, eye = eyeOf(p), alarm = b.senses.alarm;
  let want = b.gaze, up = b.gazeUp, wantV = 0, size = 0, speed = B.turnSpeed * 0.55, shoot = false;

  const at = (x: number, y: number, z: number) => { want = Math.atan2(y - eye.y, x - eye.x); up = Math.atan2(z - eye.z, Math.hypot(x - eye.x, y - eye.y)); };
  const since = foe ? now - foe.at : 99;
  if (b.throwing) {
    want = b.throwing.a; up = b.throwing.up; speed = B.turnSpeed;
    if (now > b.throwing.t) b.throwing = null;
  } else if (foe && gun && !foe.gone && (foe.seen || since < Math.max(0.35, S.suppress))) {
    // Where the paint and the target will meet, as far as anybody can tell. Paint also has to come from above the drop.
    const d = Math.hypot(foe.x - eye.x, foe.y - eye.y), fly = d / gun.speed, ahead = foe.seen ? (B.tracking + fly) * B.lead : 0.1;
    // Aim ahead of somebody who runs, and at the middle of somebody who steps back and forth.
    const run = foe.seen ? 1 - (1 - foe.steady) * B.lead * Math.min(1, ahead / 0.3) : 1, x = foe.midX * (1 - run) + (foe.x + foe.vx * ahead) * run, y = foe.midY * (1 - run) + (foe.y + foe.vy * ahead) * run;
    const ground = S.splash > 0 && foe.z < p.z - 0.5 && d > gun.blastRadius + 1, part = ground ? 0.12 : foe.onlyHead ? 0.86 : 0.45 + 0.38 * (sim.mode.oneHit || gun.damage >= 100 ? 0.2 : S.head); // When every hit counts, the helmet is just a smaller target.
    at(x, y, foe.z + foe.tall * part + (gun.drop * sim.rules.ballDrop * fly * fly) / 2);
    wantV = foe.seen ? run * ((foe.vy * Math.cos(want) - foe.vx * Math.sin(want)) - (p.my * Math.cos(want) - p.mx * Math.sin(want))) / Math.max(1, d) : 0;
    speed = B.turnSpeed;
    size = Math.atan((sim.rules.playerRadius * (S.nest ? 0.7 : 0.95) + gun.blastRadius * 0.4) / d) + gun.spread * 0.4;
    shoot = d < gun.range * 0.95 && fly < 1 && !foe.shield && (foe.seen || (S.suppress > 0 && since < S.suppress)) && !(S.nest && d > S.sights && p.zoom < 0.9 && b.plan !== "hide");
  } else if (alarm && now - alarm.t < 1.6 && now - alarm.t > B.reaction * 0.5) { want = alarm.a; up = 0; speed = B.turnSpeed * 0.8; b.gaze = want; b.gazeUp = 0; b.glance = now + 0.2; }
  else {
    // Somebody was here a moment ago: keep the gun on the corner, with a look around now and then.
    if (now > b.glance) {
      if (foe && !foe.gone && since < B.memory && rng() < 0.75) {
        at(foe.x + foe.vx * Math.min(0.5, since) * 0.6, foe.y + foe.vy * Math.min(0.5, since) * 0.6, foe.z + 1.3);
        b.gaze = want; b.gazeUp = up;
        b.glance = now + 0.5 + rng() * 0.8;
      } else lookAround(s);
    }
    want = b.gaze; up = b.gazeUp;
    for (const k of sim.state.turrets.values()) {
      const from = sim.state.players.get(k.owner), d = Math.hypot(k.x - p.x, k.y - p.y);
      if (!gun || !from || k.owner === s.id || sim.sameTeam(p, from) || d > Math.min(25, gun.range * 0.9) || Math.abs(turnTo(p.aim, Math.atan2(k.y - p.y, k.x - p.x))) > 1) continue;
      if (castRay(sim.solids().filter((o) => o.x !== k.x || o.y !== k.y), eye.x, eye.y, eye.z, k.x - eye.x, k.y - eye.y, k.z + 0.6 - eye.z)) continue;
      at(k.x, k.y, k.z + 0.6 + (gun.drop * (d / gun.speed) ** 2) / 2);
      size = 0.4 / d; shoot = true; speed = B.turnSpeed;
      break;
    }
  }

  // The hand is never still: worse right after turning to somebody, while running and in the air, better along the sights.
  const settle = foe?.seen ? 1 + 1.6 * Math.exp(-(now - foe.since) / 0.35) : 1, run = Math.hypot(p.mx, p.my) / 6.5, hand = B.aimError * settle * (0.75 + 0.4 * run + 0.35 * Math.min(2, Math.abs(wantV)) + (p.air > 0 ? 0.6 : 0)) * (1 - 0.35 * p.zoom) * (1 - 0.15 * p.duck);
  const keep = Math.exp(-dt / 0.22), push = Math.sqrt(1 - keep * keep), bell = () => (rng() + rng() + rng() - 1.5) * 2;
  b.offX = b.offX * keep + bell() * hand * push;
  b.offY = b.offY * keep + bell() * hand * 0.7 * push;

  // Turning speeds up and slows down like an arm does, and follows somebody who keeps moving.
  const quick = 9 + B.turnSpeed * 1.1, follow = wantV * B.lead;
  c.aim = p.aim; c.pitch = p.pitch;
  // In small steps, because the reference match asks less often than the game.
  for (let n = Math.max(1, Math.round(dt * 60)), step = dt / n; n > 0; n--) {
    b.turn += (quick * quick * turnTo(c.aim, want + b.offX) - 2 * quick * (b.turn - follow)) * step;
    b.lift += (quick * quick * (up + b.offY - c.pitch) - 2 * quick * b.lift) * step;
    b.turn = Math.max(-speed, Math.min(speed, b.turn));
    b.lift = Math.max(-speed, Math.min(speed, b.lift));
    c.aim = turnTo(0, c.aim + b.turn * step);
    c.pitch = Math.max(-1.5, Math.min(1.5, c.pitch + b.lift * step));
  }

  // Let go of a grenade when the view has arrived, not while it still swings past.
  if (b.throwing && Math.abs(turnTo(c.aim, want)) < 0.04 && Math.abs(c.pitch - up) < 0.04) { c.b = true; b.throwing = null; }

  // Shoot when the crosshair is on them. A bot sees its crosshair, but not where its hand goes next.
  if (shoot && Math.abs(turnTo(p.aim, want)) < size && Math.abs(up - p.pitch) < size * 1.5 && !blocked(s, want, up)) c.a = true;
}

/** Does the paint hit cover right in front, or splash back? */
function blocked(s: Self, a: number, up: number): boolean {
  const { sim, p, gun, foe } = s, eye = eyeOf(p), size = BALL_R * (gun?.size ?? 1) + 0.03, d = Math.min(foe ? Math.hypot(foe.x - p.x, foe.y - p.y) - 1 : 6, 6);
  if (gun?.blastRadius) {
    // Not onto its own feet. Somebody this close is only worth it with health to spare.
    const r = gun.blastRadius + 0.5, wall = castRay(sim.solids(), eye.x, eye.y, eye.z, Math.cos(p.aim) * Math.cos(p.pitch) * r, Math.sin(p.aim) * Math.cos(p.pitch) * r, Math.sin(p.pitch) * r, size);
    if (wall || (foe && d + 1 < r && (sim.mode.oneHit || p.hp < gun.damage || foe.hp > gun.damage * 1.5))) return true;
  }
  if (d <= 0.5) return false;
  if (gun?.blastRadius && foe && !foe.seen) {
    // Paint that bursts can still reach somebody around the corner, but not through a whole building.
    const far = Math.hypot(foe.x - eye.x, foe.y - eye.y), wall = castRay(sim.solids(), eye.x, eye.y, eye.z, Math.cos(a) * far, Math.sin(a) * far, foe.z + 0.5 - eye.z, 0.09);
    if (wall && far * (1 - wall.t) > gun.blastRadius * 0.7) return true;
  }
  const hit = castRay(sim.solids(), eye.x, eye.y, eye.z, Math.cos(a) * Math.cos(up) * d, Math.sin(a) * Math.cos(up) * d, Math.sin(up) * d, size);
  return !!hit && (!hit.solid?.id || (gun?.blastRadius ?? 0) > 0) && hit.solid !== null;
}

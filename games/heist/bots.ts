import { lap, onRoad, type Spot } from "./place.ts";
import { binAhead, HALF } from "./getaway.ts";
import { canOpen, gateTime } from "./gates.ts";
import { CHASE, DIZZY, FLY, HELD, type Command, type Player } from "./schema.ts";
import { beamGap, laserOn } from "./guards.ts";
import { canBoard, lookout } from "./seats.ts";
import type { HeistSim } from "./sim.ts";

/** What a bot has in mind. */
export interface Brain {
  next: number;
  /** What it is going to do there. */
  goal: "loot" | "help" | "car" | "steal" | "run" | "seat" | "free" | "wait" | "left" | "key";
  loot: string; car: number; to: Spot | null;
  /** How many seconds before the end it wants to be at the car. Everybody dares something else. */
  nerve: number;
  /** Everybody likes something else, 0 to 1. */
  taste: number;
  /** Presses a button only for a moment. */
  tap: number; mx: number; my: number; stuck: number; x: number; y: number; bored: Map<string, number>; tick: number; kick: number;
  /** Seconds of pulling at the same thing as another crew. */
  tug: number;
}
export const newBrain = (): Brain => ({ next: 0, goal: "wait", loot: "", car: 0, to: null, nerve: 0, taste: 0, tap: 0, mx: 0, my: 0, stuck: 0, x: 0, y: 0, bored: new Map(), tick: 0, kick: 0, tug: 0 });

/** Plays for somebody: one input for this step. */
export function botThink(sim: HeistSim, id: string, p: Player, b: Brain, dt: number): Command {
  const s = sim.state, B = sim.content.bots[s.botLevel] ?? Object.values(sim.content.bots)[0], cmd: Command = { mx: 0, my: 0, a: false, b: false, c: false };
  if (!b.nerve) { b.nerve = 11 + sim.rng() * 17; b.taste = sim.rng(); }
  b.tick += dt; b.tap = Math.max(0, b.tap - dt); b.kick = Math.max(0, b.kick - dt);
  const press = (k: "a" | "b" | "c", every = 0.3) => { if (b.tap <= 0) { cmd[k] = true; b.tap = every * (1.4 - B.skill * 0.5); } };
  if (p.cuffs > 0) { press("a", 0.42); return cmd; }
  if (p.stun > 0) return cmd;
  if (p.can === "zip") { press("a"); return cmd; }
  if (sim.stage === "chase" || (p.seat && s.cars[p.seat - 1].gone)) return chase(sim, id, p, b, B.skill, dt, cmd, press);
  if (p.seat) {
    const c = s.cars[p.seat - 1], thief = sim.getaway.pullers(p.seat).length > 0;
    if (c.duo && p.whistleCd <= 0 && sim.people().some(([, q]) => q.team === p.team && !q.seat)) press("a");
    // Whoever is not the one that goes out is in less of a hurry.
    if (thief && p.dashCd <= 0) { if (!b.kick) b.kick = 0.3 + (1 - B.skill) * 1.3 + sim.rng() * 0.9 + (c.who === id ? 0 : 0.7); else if (b.kick <= dt * 1.5) cmd.b = true; }
    if (thief && c.who === id && c.tug > 0.5 * (1 - B.skill)) cmd.a = true;
    return cmd;
  }
  if ((b.next -= dt) <= 0) { b.next = B.reaction * (0.7 + sim.rng() * 0.6); decide(sim, id, p, b, B.skill); }

  const go = (to: Spot, ahead = 2) => { const f = sim.ground.way(to, true), d = sim.ground.head(f, p, ahead); cmd.mx = d.x; cmd.my = d.y; return sim.ground.steps(f, p); };
  const l = p.hold ? s.loot.get(p.hold) : undefined, big = l && sim.isBig(l), scared = b.goal === "run";
  if (l && big) {
    // Everybody who holds it looks at the same way, so they pull in the same direction.
    const f = sim.ground.way(sim.ground.dock(p.team - 1)), d = sim.ground.haul(f, sim.things.get(p.hold)!.body);
    cmd.mx = d.x; cmd.my = d.y;
    if (b.goal === "seat") press("a");
    // The wiser one lets go.
    b.tug = sim.carriers(p.hold).some(([, q]) => q.team !== p.team) ? b.tug + dt : 0;
    if (b.tug > 3 + b.taste * 7) { b.tug = 0; b.bored.set(p.hold, sim.now + 9); b.next = 0; press("a", 0.5); }
    if (B.skill > 0.5 && p.dashCd <= 0 && sim.rng() < dt * 0.25 && straight(sim, sim.things.get(p.hold)!.body, d)) cmd.b = true;
  } else if (l) {
    if (b.goal === "seat") go(sim.ground.dock(b.car)); else go(sim.ground.dock(p.team - 1));
    if (b.goal === "seat" && b.car !== p.team - 1 && sim.ground.gap(b.car, p.x, p.y) < 1.1) press("a");
  } else if (b.goal === "loot" || b.goal === "help") {
    const at = s.loot.get(b.loot);
    if (at) {
      const body = sim.things.get(b.loot)!.body, far = Math.hypot(at.x - p.x, at.y - p.y);
      if (far < 1.6 && sim.ground.sees(p.x, p.y, at.x, at.y)) { cmd.mx = (body.x - p.x) / Math.max(0.3, far); cmd.my = (body.y - p.y) / Math.max(0.3, far); } else go(body);
      if (p.can === "grab" && sim.offer(id, p).loot === b.loot) press("a");
      else if (p.can === "grab" && far < 0.9) press("a");
    } else b.next = 0;
  } else if (b.goal === "steal" || b.goal === "seat") {
    const d = sim.ground.dock(b.car, (b.taste - 0.5) * 2.6), left = Math.hypot(d.x - p.x, d.y - p.y);
    if (sim.ground.gap(b.car, p.x, p.y) > 0.85) { if (left > 0.5) go(d); else { const c = sim.ground.place.cars[b.car]; cmd.mx = (c.side % 2 ? c.x - p.x : 0) / 2; cmd.my = (c.side % 2 ? 0 : c.y - p.y) / 2; } }
    if (b.goal === "seat" && p.can === "pull") { cmd.mx = cmd.my = 0; cmd.a = true; }
    else if (p.can === (b.goal === "steal" ? "steal" : "sit")) { cmd.mx = cmd.my = 0; if (!sim.meta.get(id)!.task) press("a", 0.36); }
    // With nobody in the way it is only a matter of pushing.
    if (b.goal === "seat" && p.dashCd <= 0 && left < 2.5 && left > 1.2 && sim.people().some(([, q]) => q !== p && !q.seat && ahead(p, q, cmd))) cmd.b = true;
  } else if (b.goal === "key" && b.to) {
    if (s.cars[p.team - 1].hasKey) b.next = 0;
    else {
      const d = sim.ground.head(sim.ground.way(b.to), p);
      cmd.mx = d.x; cmd.my = d.y;
    }
  } else if (b.to) {
    if (Math.hypot(b.to.x - p.x, b.to.y - p.y) > 0.6) go(b.to);
    if (b.goal === "free" && p.can === "free") press("a");
  }

  // A lock on the way.
  const door = sim.ground.place.doors.findIndex((d, n) => { if (!s.locks[n]) return false; const x = d.flat ? d.x + 1 : d.x + 0.5, y = d.flat ? d.y + 0.5 : d.y + 1, w = Math.hypot(x - p.x, y - p.y); return w < 1.4 && (cmd.mx * (x - p.x) + cmd.my * (y - p.y)) / Math.max(0.1, w) > 0.35; });
  if (door >= 0 && p.can === "unlock") press("a");
  else if (door >= 0 && !big && !scared) {
    if (p.can === "open") { cmd.mx = cmd.my = 0; if (!sim.meta.get(id)!.task) press("a"); }
    else if (p.hold && !big) press("a", 0.6);
  }

  // Guards.
  for (const [i, g] of [...s.guards].entries()) {
    const d = Math.hypot(g.x - p.x, g.y - p.y);
    if (g.mood === DIZZY || d > 6) continue;
    const facing = (cmd.mx * (g.x - p.x) + cmd.my * (g.y - p.y)) / Math.max(0.1, d);
    if (g.mood === CHASE && !p.hold && p.dashCd <= 0 && d < 1.9 && d > 0.5 && sim.rng() < B.skill * dt * 9) { cmd.mx = (g.x - p.x) / d; cmd.my = (g.y - p.y) / d; cmd.b = true; break; }
    if (g.mood === CHASE && l && !big && d < 2.2 && p.dashCd <= 0 && sim.rng() < B.skill * dt * 4) { p.aim = Math.atan2(g.y - p.y, g.x - p.x); cmd.mx = (g.x - p.x) / d; cmd.my = (g.y - p.y) / d; cmd.b = true; break; }
    // Lure him away from somebody who is busy with something heavy.
    if (g.mood === CHASE && !p.hold && p.whistleCd <= 0 && d > 2.5 && sim.rng() < B.skill * dt * 1.5) { cmd.c = true; break; }
    // Not into his arms.
    if (!l && facing > 0.5 && d < 4.5 && g.mood !== CHASE && B.skill > 0.4 && sim.guards.sees(g, p)) { const side = i % 2 ? 1 : -1; cmd.mx = -(g.y - p.y) / d * side - (g.x - p.x) / d * 0.5; cmd.my = (g.x - p.x) / d * side - (g.y - p.y) / d * 0.5; }
  }

  // Wait for a laser to go off.
  if (sim.stage === "quiet" && s.dark <= 0 && !big && !scared && !cmd.b && B.skill > 0.35) for (const l of sim.ground.place.lasers) if (laserOn(l, sim.now, sim.rules) && beamGap(l, p.x, p.y) > 0.3 && beamGap(l, p.x + cmd.mx * 0.55, p.y + cmd.my * 0.55) < 0.35) cmd.mx = cmd.my = 0;

  // Something is in the way: try another way for a moment.
  const moved = Math.hypot(p.x - b.x, p.y - b.y);
  if (moved > 0.35 || Math.hypot(cmd.mx, cmd.my) < 0.2) { b.x = p.x; b.y = p.y; b.stuck = 0; } else b.stuck += dt;
  if (b.stuck > 1.6) {
    if (b.stuck > (big ? 6 : 3.4)) { b.stuck = 0; b.bored.set(b.loot || p.hold, sim.now + 14); b.next = 0; if (p.hold) press("a", 0.5); }
    else { const a = Math.sin(b.tick * 1.3 + p.x * 3) * 3; cmd.mx = Math.cos(a); cmd.my = Math.sin(a); }
  }
  return cmd;
}
const ahead = (p: Player, q: Player, c: Command) => { const d = Math.hypot(q.x - p.x, q.y - p.y); return d < 1.8 && (c.mx * (q.x - p.x) + c.my * (q.y - p.y)) / Math.max(0.1, d) > 0.8; };
const straight = (sim: HeistSim, at: Spot, d: Spot) => { for (let i = 1; i < 5; i++) if (sim.ground.solid(at.x + d.x * i, at.y + d.y * i)) return false; return true; };

function decide(sim: HeistSim, id: string, p: Player, b: Brain, skill: number): void {
  const s = sim.state, g = sim.ground, R = sim.rules, speed = R.speed, home = g.way(g.dock(p.team - 1), true), way = g.steps(home, p), people = sim.people();
  const chased = [...s.guards].some((q) => q.mood === CHASE && Math.hypot(q.x - p.x, q.y - p.y) < 5 && g.inside(p.x, p.y));
  if (sim.stage === "alarm") {
    const need = way / (speed * 0.8) + b.nerve, near = !p.hold && g.gap(p.team - 1, p.x, p.y) < 5 && sim.getaway.inside(p.team).length > 0;
    // Whoever is at the car while others sit in it does not wait for his turn.
    if (s.clock < need || (near && b.taste < 0.7)) {
      // The best car with a chance: your own, or one with a free seat and more in it.
      let best = -1, top = -1;
      for (let i = 0; i < s.cars.length; i++) {
        if (!canBoard(s, p, i + 1)) continue;
        const c = s.cars[i], far = g.steps(g.way(g.dock(i), true), p) / speed;
        if (far > s.clock + 1) continue;
        const free = c.seats - sim.getaway.inside(i + 1).length, crowd = people.filter(([k, q]) => k !== id && !q.seat && sim.meta.get(k)!.brain.goal === "seat" && sim.meta.get(k)!.brain.car === i).length;
        const v = (c.total / sim.crew[i] + 12) * (free > crowd ? 1 : 0.62) * (i === p.team - 1 ? 1.7 : 0.75) / (1 + 0.22 * Math.max(0, crowd - free)) - far * 1.5;
        if (v > top) { top = v; best = i; }
      }
      b.goal = "seat"; b.car = best >= 0 ? best : p.team - 1; b.loot = "";
      return;
    }
  }
  if (p.hold) { b.goal = "car"; return; }
  if (chased) { b.goal = "run"; b.to = g.dock(p.team - 1); return; }
  const stuck = people.find(([, q]) => q !== p && q.cuffs > 1.5 && q.team === p.team && Math.hypot(q.x - p.x, q.y - p.y) < 5);
  if (stuck && skill > 0.3) { b.goal = "free"; b.to = { x: stuck[1].x, y: stuck[1].y }; return; }
  // Send just one thief for a nearby key. Leave it behind once the locks are gone.
  const car = s.cars[p.team - 1];
  if (sim.stage === "quiet" && !car.hasKey && car.keyX >= 0 && s.clock > 12 && s.locks.some((n) => n > 0)
    && !people.some(([k, q]) => k !== id && q.team === p.team && sim.meta.get(k)!.brain.goal === "key")) {
    const key = { x: car.keyX, y: car.keyY };
    if (g.steps(g.way(key), p) < 8 + skill * 10) { b.goal = "key"; b.to = key; return; }
  }

  // What is worth the walk? Something heavy only with the others.
  const from = g.way(p, true), mates = people.filter(([, q]) => q.team === p.team), left = s.clock + (sim.stage === "quiet" ? sim.mode.getaway * 0.8 : 0) - b.nerve;
  let best = 0;
  b.goal = sim.stage === "alarm" ? "seat" : "wait"; b.car = p.team - 1; b.to = g.dock(p.team - 1); b.loot = "";
  for (const [k, l] of s.loot) {
    if ((b.bored.get(k) ?? 0) > sim.now || l.state === FLY) continue;
    const d = sim.lootDef(l.kind), hands = sim.carriers(k), big = d.people > 1;
    // The prize is worth a fight, for some of them.
    const fight = l.prize && hands.length > 0 && hands[0][1].team !== p.team && b.taste > 0.45 && Math.hypot(l.x - p.x, l.y - p.y) < 7;
    if (l.state === HELD && !fight && (!big || hands.length >= d.people || hands[0][1].team !== p.team)) continue;
    const others = mates.filter(([m, q]) => m !== id && !q.hold && sim.meta.get(m)!.brain.loot === k && q.bot).length, there = hands.length + others;
    if (!big && there) continue;
    if (big && !fight && there >= d.people) continue;
    if (big && mates.length < Math.min(d.people, 2)) continue;
    const walk = g.steps(from, l) / speed, back = g.steps(home, l) / (speed * d.pace * (big && mates.length < d.people ? R.alone ** (d.people - mates.length) : 1));
    if (walk > 900 || walk + back > left) continue;
    // Somebody who is dragging already needs help now.
    let v = l.value * (big ? 1 / Math.min(d.people, mates.length) + 0.12 : 1) / (walk + back + 3) * (hands.length ? 2.2 : there ? 1.7 : 1);
    if (d.trick === "goose") v *= 0.8;
    v *= 0.8 + ((b.taste * 97 + k.charCodeAt(k.length - 1) * 13) % 10) / 25;
    if (v > best) { best = v; b.loot = k; b.goal = hands.length ? "help" : "loot"; }
  }
  if (sim.stage === "quiet" && skill > 0.4) for (let i = 0; i < s.cars.length; i++) {
    if (i === p.team - 1 || !s.cars[i].things || s.cars[i].beep > 1) continue;
    const top = Math.max(...sim.stock[i].map((x) => (sim.lootDef(x.kind).people > 1 ? 0 : x.value))), far = g.steps(g.way(g.dock(i), true), p), v = top / ((far + g.steps(home, g.dock(i))) / speed + R.stealTime + 4) * 0.85;
    if (v > best) { best = v; b.goal = "steal"; b.car = i; b.loot = ""; }
  }
}

/** The last seconds: drive, keep the police away, hold on, or throw cones. */
function chase(sim: HeistSim, id: string, p: Player, b: Brain, skill: number, dt: number, cmd: Command, press: (k: "a" | "b", every?: number) => void): Command {
  const s = sim.state, c = p.bumper ? s.cars[p.bumper - 1] : null;
  if (c) {
    // Back to the middle of the road, some better than others.
    if (p.dashCd <= 0 && Math.abs(p.lean - c.side) > 0.6 && sim.rng() < skill * dt * 3) cmd.a = true;
    const out = -p.lean * (0.5 + skill * 0.9) + Math.sin(b.tick * 2 + b.nerve) * (1 - skill) * 0.8;
    cmd.mx = Math.max(-1, Math.min(1, out)) * Math.sin(p.aim); cmd.my = -Math.max(-1, Math.min(1, out)) * Math.cos(p.aim);
    return cmd;
  }
  if (p.seat) {
    const car = s.cars[p.seat - 1], P = sim.ground.place, L = lap(P);
    const passenger = lookout(car, id), alone = sim.getaway.inside(p.seat).length === 1;
    if (car.duo ? !passenger : sim.getaway.inside(p.seat)[0]?.[0] === id) {
      // The first thing on this half of the road, as far ahead as this one looks.
      const next = P.bins.map((k, i) => ({ side: k.side, far: s.bins[i] || (i * 7.3 + b.nerve * 5) % 1 > 0.55 + skill * 0.4 ? 99 : (((k.s - car.s) % L) + L) % L })).filter((k) => k.far < 5 + skill * 6).sort((x, y) => x.far - y.far)[0];
      const lane = gateTime(car) < 0.9 + skill && (car.passed + b.nerve) % 4 < 2.4 + skill * 1.6 ? car.lane : next ? -next.side : 0;
      if (lane && car.side * lane < HALF * 0.85) { const a = onRoad(P, car.s).a; cmd.mx = Math.sin(a) * lane; cmd.my = -Math.cos(a) * lane; }
    }
    if ((!car.duo || passenger || alone) && canOpen(car, sim.rules) && sim.rng() < dt * (1.5 + skill * 4)) cmd.c = true;
    if ((!car.duo || passenger || alone) && car.gap < 3 + b.taste * 3) press("a", 1.5 + (1 - skill));
    if (passenger && p.dashCd <= 0) {
      const hazard = binAhead(s, P, car, 0.5);
      if ((hazard || car.gap < 1.5) && sim.rng() < skill * dt * 5) cmd.b = true;
    } else if (sim.getaway.hanging(p.seat).length && p.dashCd <= 0 && sim.rng() < 0.012 * skill) cmd.b = true;
    return cmd;
  }
  if (sim.getaway.rejoining(p)) {
    cmd.c = p.shortcut;
    cmd.a = true;
    return cmd;
  }
  // What fell out of a car is for whoever is quick.
  const found = p.left ? [...s.loot.values()].filter((l) => l.state === 0 && !sim.ground.inside(l.x, l.y) && Math.hypot(l.x - p.x, l.y - p.y) < 9)[0] : undefined;
  if (found) { const d = sim.ground.head(sim.ground.way(found, true), p), far = Math.hypot(found.x - p.x, found.y - p.y) || 1; cmd.mx = far < 1.5 ? (found.x - p.x) / far : d.x; cmd.my = far < 1.5 ? (found.y - p.y) / far : d.y; return cmd; }
  if (p.shortcut && skill > b.taste) { cmd.c = true; return cmd; }
  let near = 99, at: Spot | null = null;
  for (const q of s.players.values()) if ((q.bumper || q.seat) && q !== p) { const d = Math.hypot(q.x - p.x, q.y - p.y) - (q.bumper ? 2 : 0); if (d < near) { near = d; at = q; } }
  if (p.can === "cling") { press("a", 0.2); return cmd; }
  const road = sim.ground.dock(p.team - 1);
  if (at && near < 6) { const d = Math.hypot(at.x - p.x, at.y - p.y) || 1; cmd.mx = (at.x - p.x) / d * 0.5; cmd.my = (at.y - p.y) / d * 0.5; if (sim.rng() < skill * 0.12) press("a", 0.5); }
  else if (Math.hypot(road.x - p.x, road.y - p.y) > 1) { const d = sim.ground.head(sim.ground.way(road, true), p); cmd.mx = d.x; cmd.my = d.y; }
  return cmd;
}

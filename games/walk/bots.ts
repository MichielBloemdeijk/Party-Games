import { buttonAt, halfOf, polesOf, seatAt } from "./move.ts";
import { HANDLE, LIT, REST, STOP, type Player } from "./schema.ts";
import { caseNear, worthOf, type BusSim } from "./sim.ts";

/** What a bot is doing, and what kind of person it is. */
export interface Brain {
  wait: number; mx: number; my: number; a: boolean; b: boolean;
  /** Likes the wheel, likes to shove, and how long it dares to wait at a button. All from 0 to 1. */
  keen: number; mean: number; nerve: number;
  /** For which moment it made this plan, and what it is. */
  at: number; race: boolean; saw: boolean; pick: number; pressAt: number; go: number;
}
export const newBrain = (rng: () => number): Brain => ({ wait: rng() * 0.3, mx: 0, my: 0, a: false, b: false, keen: rng(), mean: rng(), nerve: rng(), at: -1, race: true, saw: true, pick: 0, pressAt: 0, go: 0 });

/** Is the wheel free, is a button mine, or do I have to hold on? */
export function think(sim: BusSim, id: string, p: Player, b: Brain, skill: number): void {
  const s = sim.state, { W, B, D } = sim.rules, rng = sim.rng, t = s.time, poles = polesOf(s.poles), others = sim.in.filter(([i]) => i !== id).map(([, q]) => q), two = s.wheels.length > 1;
  const far = (q: { x: number; y: number }, x: number, y: number) => Math.hypot(q.x - x, q.y - y);
  const go = (x: number, y: number, stop = 0.15) => { const dx = x - p.x, dy = y - p.y, d = Math.hypot(dx, dy); if (d < stop) b.mx = b.my = 0; else { b.mx = dx / d; b.my = dy / d; } return d; };
  const at = (q: Player) => { const a = Math.atan2(q.y - p.y, q.x - p.x); b.mx = Math.cos(a); b.my = Math.sin(a); b.b = true; };
  b.a = b.b = false;
  if (s.pause > 0) { b.mx = b.my = 0; return; }
  const seats = [...s.wheels].map((w, i) => ({ w, i, at: seatAt(i, s.long) })), stand = others.filter((q) => !q.up && !q.seat && !q.air);

  // Somebody has a hand on a red button.
  const brave = others.find((q) => q.held > HANDLE && s.what === LIT);
  if (p.held > HANDLE && s.what === LIT) {
    // Every moment gives more, but somebody comes for you, or the driver winds up. Let go in time, and not too soon.
    b.mx = b.my = 0; b.pressAt ||= t;
    const { now, later } = worthOf(s, B, id, sim.rides), w = s.wheels[halfOf(p.x, s.wheels.length)], swing = !!w && t - w.at < D.warn && w.power > B.brave, close = stand.some((q) => !q.held && !q.stun && far(p, q.x, q.y) < 1.5 + skill * 0.7 && (q.dashCd <= 0.3 || q.dash > 0)), sweaty = b.nerve > 0.55 && others.some((q) => q.held > 0 && q.held <= HANDLE && q.grip < 0.45);
    b.a = !((now >= later && now > 0 && !sweaty) || now >= later * (0.4 + b.nerve * 0.6) && now > 1 || (swing || close) && rng() < 0.3 + skill * 0.65 || !later && t - b.pressAt > 1.5);
    return;
  }

  if (p.seat) {
    // Straight on until somebody is close, and then away with them.
    const w = s.wheels[p.seat - 1], [x, y] = seatAt(p.seat - 1, s.long); b.mx = b.my = 0;
    const close = stand.filter((q) => !q.held && q.stun <= 0 && far(q, x, y) < 2.6).sort((q, r) => far(q, x, y) - far(r, x, y)), pulled = Math.max(0, ...others.map((q) => (far(q, x, y) < 2 ? q.pull : 0)));
    const enough = pulled > 0.5 ? D.least : pulled > 0.1 ? 0.4 + skill * 0.25 : 0.65 + skill * 0.3, open = s.stage > 0 && w.charge > 0.7 && stand.some((q) => !q.held && Math.abs(q.y) > s.wide * 0.22);
    if (brave && halfOf(brave.x, s.wheels.length) === p.seat - 1 && w.charge > B.brave + 0.05 && rng() < 0.25 + skill * 0.45) { b.my = -Math.sign(brave.y) || (rng() < 0.5 ? 1 : -1); return; }
    if ((close.length && w.charge >= enough && rng() < 0.35 + skill * 0.6) || (open && rng() < skill) || rng() < 0.03) { const q = close[0]; b.my = q && Math.abs(q.y) > 0.15 && rng() < 0.4 + skill * 0.5 ? Math.sign(q.y) : rng() < 0.5 ? 1 : -1; }
    else if (rng() < 0.012) b.a = true;
    return;
  }
  const lit = [s.lit, s.lit2].filter((d) => d >= 0 && !others.some((q) => q.held === HANDLE + d + 1)).map((d) => buttonAt(d, s.long, s.wide, s.wheels.length)), near = (list: readonly (readonly [number, number])[]) => [...list].sort((u, v) => far(p, ...u) - far(p, ...v))[0];
  if (b.at !== s.since) {
    // Something new happened. Less clever people see it later, or judge it wrong.
    b.at = s.since; b.pick = rng(); b.pressAt = 0; b.saw = rng() < 0.35 + skill * 0.62;
  }
  if (p.up > 0) {
    // Next to the button when nobody is there yet, or on the head of somebody who matters.
    const prey = [...stand].sort((q, r) => worth(r) - worth(q))[0], button = near(lit);
    function worth(q: Player) { return (q.held ? 2 : 0) + q.pull * 3 + (s.hat && s.players.get(s.hat) === q ? 2 : 0) - far(p, q.x, q.y) * 0.4; }
    if (button && s.what === LIT && (b.pick < 0.3 + skill * 0.4 || !prey)) { if (go(button[0], button[1], 0.6) < 1 && rng() < 0.3 + skill * 0.6) b.a = true; }
    else if (prey && go(prey.x, prey.y, 0.2) < 0.7 && rng() < 0.2 + skill * 0.6) b.a = true;
    return;
  }
  if (p.air > 0) { b.mx = b.my = 0; b.a = true; return; }
  const free = (i: number) => !others.some((q) => q.held === i + 1);
  const pole = () => poles.map((o, i) => ({ o, i, d: far(p, ...o) + (free(i) ? 0 : 3) })).sort((u, v) => u.d - v.d)[0];

  // ---- the bell: hold on, or take somebody along
  if (s.what === STOP) {
    if (p.held) { b.a = true; return; }
    if (t > s.since + B.warn + 0.3) { b.a = true; b.mx = b.my = 0; return; }
    if (!b.saw && t < s.since + 0.45) return;
    const o = pole(); if (!o) return;
    b.a = true; go(...o.o, 0.4);
    if (!free(o.i) && p.dashCd <= 0) { const q = stand.find((r) => r.held === o.i + 1); if (q && far(p, q.x, q.y) < 1.9 && !q.tough) at(q); }
    const who = s.players.get(s.by); if (who && who.held > HANDLE && !who.tough && far(p, who.x, who.y) < 1.9 && p.dashCd <= 0 && b.mean < 0.3 + skill * 0.5) { at(who); b.a = false; }
    return;
  }

  // ---- somebody has a hand on it: throw something, push them off, or find a pole before they let go
  if (brave && p.bag && !brave.tough && far(p, brave.x, brave.y) < 7) { const a = Math.atan2(brave.y - p.y, brave.x - p.x); b.mx = Math.cos(a); b.my = Math.sin(a); b.a = Math.abs(Math.atan2(Math.sin(p.aim - a), Math.cos(p.aim - a))) < 0.4 && rng() < 0.3 + skill * 0.6; return; }
  if (brave && b.saw && !p.bag) {
    const d = far(p, brave.x, brave.y), o = pole();
    if (!p.held && b.mean > 0.45 && d < 2.6 + b.mean * 2 && p.dashCd < 0.3 && !brave.tough) { if (d < 1.7 && p.dashCd <= 0) at(brave); else go(brave.x, brave.y, 0.5); return; }
    if (p.held) { b.a = p.grip > 0.04; b.mx = b.my = 0; return; }
    if (o && free(o.i) && rng() < 0.35 + skill * 0.6) { if (go(...o.o, 0.5) < W.reach && p.grip > 0.5) b.a = true; return; }
  }
  // ---- a button is lit: am I first?
  const seat = [...seats].sort((u, v) => far(p, ...u.at) + (u.w.driver ? 2 : 0) - far(p, ...v.at) - (v.w.driver ? 2 : 0))[0], toSeat = far(p, ...seat.at);
  if (s.what === LIT && lit.length) {
    const time = (q: Player, o: readonly [number, number]) => Math.max(0, far(q, ...o) - W.reach) / W.run + q.stun + (q.up ? q.up : 0) + (q.air ? q.air : 0), mine = near(lit), first = Math.min(9, ...others.filter((q) => !q.seat).map((q) => time(q, mine)));
    if (!b.pressAt || b.go < t) { b.go = t + 0.5; b.race = time(p, mine) < first + (1 - skill) * 0.6 + (rng() - 0.4) * 0.6; }
    if (b.race && (seat.w.driver || toSeat > 3)) {
      const d = go(...mine, 0.4);
      if (d > W.reach) { const rival = stand.find((q) => !q.tough && !q.held && far(q, p.x, p.y) < 1.7 && far(q, ...mine) < d - 0.2); if (rival && p.dashCd <= 0 && rng() < 0.1 + b.mean * 0.25) at(rival); return; }
      // A hand on it, and then see how long you dare.
      b.pressAt = t; b.a = true; return;
    }
    // Somebody will press it any moment. Close to a pole is a good place.
    const soon = others.some((q) => !q.seat && time(q, mine) < 0.35), o = pole();
    if (p.held) { b.a = soon || p.grip > 0.5; b.mx = b.my = 0; return; }
    if (o && b.saw && soon && rng() < 0.3 + skill * 0.6) { if (go(...o.o, 0.5) < W.reach && p.grip > 0.4) b.a = true; return; }
  }

  // ---- a suitcase: for the driver, or for whoever leads
  if (p.bag) {
    const gold = s.cases[p.bag - 1]?.gold, rich = (q: Player) => (gold && q.kos > p.kos ? 8 : 0);
    const aims = others.filter((q) => !q.up && !q.air && !q.tough && far(q, p.x, p.y) < 7.5 && (!q.seat || t - s.wheels[q.seat - 1].sat > D.belt)).sort((q, r) => rich(r) - rich(q) + (r.seat ? 6 : 0) + (r.held ? 1 : 0) - far(p, r.x, r.y) - (q.seat ? 6 : 0) - (q.held ? 1 : 0) + far(p, q.x, q.y)), q = aims[0];
    // Nobody in between, and look first.
    if (q) { const a = Math.atan2(q.y - p.y, q.x - p.x), off = (1 - skill) * (rng() - 0.5) * 1.2; b.mx = Math.cos(a + off); b.my = Math.sin(a + off); b.a = Math.abs(Math.atan2(Math.sin(p.aim - a), Math.cos(p.aim - a))) < 0.5 && rng() < 0.3 + skill * 0.6; } else go(...seat.at, 2);
    return;
  }
  if (!p.held && seat.w.driver && toSeat > 2.2 && b.pick < 0.85) {
    const near = s.cases.some((o) => o.gold && !o.up && !o.who) && p.place > 1 && b.pick < 0.3 + skill * 0.5 ? s.cases.length - 1 : caseNear(s, p, 4.2, p.place > 1), c = s.cases[near];
    if (c) { go(c.x, c.y, 0.3); b.a = far(p, c.x, c.y) < W.reach * 0.9 && poles.every((o) => far(p, ...o) > W.reach) && rng() < 0.7; return; }
  }

  // ---- the wheel
  const w = seat.w, belt = w.driver && t - w.sat < D.belt - 0.2, full = w.driver && w.charge > 0.75 && t - w.at > 1;
  if (p.held) { b.a = !!full && p.grip > 0.3 && toSeat < 5 && rng() < 0.7; if (b.a) { b.mx = b.my = 0; return; } }
  // Wait for the swing just out of reach, and then go. Whoever has no patience goes anyway.
  if (full && s.what === REST && toSeat < 3.6 && toSeat > D.seat && b.keen > 0.35 && skill > b.pick && !others.some((q) => q.pull > 0.3)) { const o = pole(); if (o && free(o.i) && o.d < W.reach + 0.6 && p.grip > 0.5) { b.a = true; go(...o.o, 0.5); } else go(p.x, p.y); return; }
  const d = go(...seat.at, 0.2);
  const rival = stand.find((q) => !q.tough && far(q, p.x, p.y) < 1.8 && far(q, ...seat.at) < d + 0.1 && (q.pull > p.pull + 0.1 || (!w.driver && far(q, ...seat.at) < d)));
  if (rival && p.dashCd <= 0 && d > 0.6 && rng() < 0.08 + b.mean * 0.3) { at(rival); return; }
  if (belt && d < 1.6 && two === false) b.mx *= 0.2;
}
void REST;

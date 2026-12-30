import type { Brain } from "../bots.ts";
import { sizeOf as wide, walk } from "../move.ts";
import type { Command, PartyState, Player, Thing } from "../schema.ts";
import { Mini, type Moves } from "./mini.ts";

// Everybody walks to -y over rows of glass, in four short runs. A gate holds everybody together before every run but the first.
// state.beat = the number that decides which glass is fake for whom, state.r = half the width.
// Player: tag = your number, from 1, meter = the furthest row you reached, hold = "done" after the finish, "late" for whoever comes there when it is over and "lift" while something carries you over the gap, barrierCd = seconds until you can warn again.
// Thing "size": n = how many rows there are, v = for how many people every tile is fake, a = how many people there are, r = how many rows have fallen down from the start, z = seconds until the whole bridge comes down, 0 when nobody knows yet, and below 0 while it comes down.
// Thing "gate": it stands behind row n - 1. v = seconds until it opens, which only count once somebody is there. a = 1 when it is open, r = how many people are there.
// Thing "hole": glass that somebody broke. Nobody can stand there while it is open, v = for how many seconds.
// Thing "no": somebody says that a tile is fake. True or not. v = for how many seconds, owner = who says so, target = whom they said it to.
export const TILE = 2.1, ACROSS = 5;
/** Everybody waits behind y = 0. Row 0 is the first one that can be fake. */
export const rowAt = (y: number) => Math.floor(-y / TILE), colAt = (x: number) => Math.floor(x / TILE + ACROSS / 2);
export const middle = (row: number, col: number) => ({ x: (col - (ACROSS - 1) / 2) * TILE, y: -(row + 0.5) * TILE });
/** Every fifth row is safe for everybody, to catch your breath. */
export const safeRow = (row: number, rows: number) => row < 0 || row >= rows || row % 5 === 4;

const mix = (a: number) => { a = Math.imul(a ^ (a >>> 15), 0x2c1b3c6d); a = Math.imul(a ^ (a >>> 12), 0x297a2d39); return (a ^ (a >>> 15)) >>> 0; };
/** What a run is about. COUNT = every tile has the same number of faces. ASK = every tile has another number, so only the others know. DARK = the faces go out when the gate opens. */
export const COUNT = 0, ASK = 1, DARK = 2;
export const kindOf = (row: number, rows: number) => { const run = Math.floor(row / 5), runs = Math.ceil(rows / 5); return runs > 1 && run >= runs - 1 ? ASK : [COUNT, ASK, DARK, ASK][Math.max(0, run) % 4]; };
/** Where every tile is fake for another number of people. */
export const wild = (row: number, rows: number) => kindOf(row, rows) === ASK && !safeRow(row, rows);
/** For which numbers (1 to `of`) this tile is fake. The same number of people for every tile, so you can count who is missing. Except where it is wild. */
export function fakes(seed: number, row: number, col: number, of: number, many: number, odd = false): number[] {
  const all = Array.from({ length: of }, (_, i) => i + 1);
  // Everybody can always go on: one tile of a row is never fake for the same people as the one next to it.
  for (let i = of - 1, h = mix(seed * 7919 + row * 131 + 17); i > 0; i--) { h = mix(h + i); const j = h % (i + 1); [all[i], all[j]] = [all[j], all[i]]; }
  let from = col * many, count = Math.min(many, of);
  if (odd) {
    // From nobody to one more than usual, and never the same person on two tiles next to each other.
    let before = 0; from = 0;
    for (let c = 0; c <= col; c++) { from += before; count = Math.min(of - before, mix(seed * 31 + row * 977 + c * 57) % (many + 2)); if (c < col) before = count; }
  }
  return Array.from({ length: count }, (_, i) => all[(from + i) % of]);
}
export const sizeOf = (s: Pick<PartyState, "things">) => { for (const t of s.things.values()) if (t.kind === "size") return t; return undefined; };

/** The first gate that is still closed. */
export const gateOf = (s: Pick<PartyState, "things">) => { let g: Thing | undefined; for (const t of s.things.values()) if (t.kind === "gate" && !t.a && (!g || t.n < g.n)) g = t; return g; };
/** The first run is for looking and counting: nobody can push you there, and nobody has anything to shout. */
export const learning = (p: Pick<Player, "meter">) => p.meter < 4;
/** On which tile your NO lands: the one that somebody close by is about to step on, or else the one that you look at. The rules and the screen both use this. */
export function aimed(s: Pick<PartyState, "things" | "players">, id: string): { row: number; col: number; who: string } | null {
  const p = s.players.get(id), z = sizeOf(s); if (!p || !z || p.z < 0 || p.hold || learning(p)) return null;
  const c = Math.cos(p.aim), d = Math.sin(p.aim), ok = (row: number, col: number) => !safeRow(row, z.n) && row >= z.r && col >= 0 && col < ACROSS;
  let best = 1e9, found: { row: number; col: number; who: string } | null = null;
  for (const [o, q] of s.players) {
    if (o === id || !q.inGame || !q.alive || q.z < 0 || q.hold) continue;
    const row = rowAt(q.y) + 1, col = colAt(q.x); if (!ok(row, col)) continue;
    const m = middle(row, col), dx = m.x - p.x, dy = m.y - p.y, far = Math.hypot(dx, dy), front = (dx * c + dy * d) / (far || 1);
    if (far > TILE * 3.4 || (front < 0.35 && far > TILE * 1.3)) continue;
    const score = far - front * TILE; if (score < best) { best = score; found = { row, col, who: o }; }
  }
  if (found) return found;
  for (const k of [1, 2]) { const row = rowAt(p.y + d * TILE * k), col = colAt(p.x + c * TILE * k); if (ok(row, col)) return { row, col, who: "" }; }
  return null;
}

export const tileMoves: Moves = {
  step(p, cmd, G, dt) {
    // Falling
    if (p.alive && p.z < 0) { p.vz -= 30 * dt; p.z = Math.max(-14, p.z + p.vz * dt); p.x += p.mx * 0.3 * dt; p.y += p.my * 0.3 * dt; return; }
    walk(p, cmd, G, dt);
    if (!p.alive) return;
    const X = (ACROSS * TILE) / 2 - 0.35, end = -(G.hy ?? 400) + wide(G.world) + 0.12;
    p.x = Math.max(-X, Math.min(X, p.x)); p.y = Math.min(4.2, p.y);
    // The gate. Whoever is past it already is not pulled back.
    if (p.y < end && p.y > end - 1.2) { p.y = end; if (p.vy < 0) p.vy *= -0.4; }
  },
  ground: (s) => { const g = gateOf(s); return { r: s.r, hx: 40, hy: g ? g.n * TILE : 400, edge: "open" }; },
};

interface Note { row: number; col: number; owner: string; t: number; seen: Set<string>; saved: boolean; bluff?: Thing }

/** Fake tiles that only the others can see, and gates that keep everybody together. */
export class Tiles extends Mini {
  private get T() { return this.sim.content.tiles.main; }
  // Before it begins nobody knows how long it takes, so the screen shows no clock of its own. The stage does.
  get limit() { return this.size ? this.T.time + this.T.show + 1 : 0; }
  private rows = 20;
  private many = 2;
  private done = 0;
  private back = new Map<string, number>();
  private people = 1;
  private size: Thing | null = null;
  private notes: Note[] = [];
  /** Who pushed somebody, and how long ago. */
  private shoved = new Map<string, { by: string; t: number }>();
  /** How far the bridge may fall down now, and when that starts. */
  private fallTo = 0; private fallAt = Infinity; private end = Infinity;
  /** Rows per second when all of it comes down. */
  private crash = 3;
  /** Who hangs below a balloon, from where to where. */
  private lifts = new Map<string, { x: number; y: number; z: number; tx: number; ty: number; t: number; long: number }>();
  /** Points for being early at the gate, which count when it opens. */
  private owed = new Map<string, number>();
  /** Seconds since the last gate opened. */
  private alone = 0;

  begin(): void {
    const n = this.sim.all().length;
    // With two people somebody grey joins in, or else every other tile would be yours.
    this.people = Math.max(3, n);
    this.many = Math.max(1, Math.round(this.people * this.T.fake));
    this.rows = Math.max(5, Math.round(this.T.rows / 5) * 5);
    this.s.r = (ACROSS * TILE) / 2;
    // A bridge that everybody can cross, without a corner where you are stuck.
    for (let i = 0; i < 150; i++) {
      this.s.beat = 1 + Math.floor(this.rng() * 250);
      if (Array.from({ length: this.people }, (_, k) => k + 1).every((tag) => { for (let r = -1; r < this.rows - 1; r += 5) if (!this.way({ tag }, r, 2)) return false; return true; })) break;
    }
    this.size = this.sim.add("size", { n: this.rows, v: this.many, a: this.people, r: 0 });
    for (let n = 5; n < this.rows; n += 5) this.sim.add("gate", { n, y: -n * TILE, v: this.T.gate, r: 0 });
    if (this.rows <= 5) this.end = this.T.last;
  }
  override spot(n: number) { return { x: ((n % 6) - 2.5) * 1.5, y: 1 + Math.floor(n / 6) * 1.4, aim: -Math.PI / 2 }; }
  override ready(): void { this.sim.all().forEach(([, p], i) => { p.tag = i + 1; }); }
  // Not when the first ones are almost there.
  override fair(): boolean { return this.sim.all().every(([, p]) => p.meter < this.rows * 0.8); }
  override movable(p: Player): boolean { return p.z >= 0 && !p.hold; }
  private fake(p: Pick<Player, "tag">, row: number, col: number): boolean { return !safeRow(row, this.rows) && fakes(this.s.beat, row, col, this.people, this.many, wild(row, this.rows)).includes(p.tag); }
  /** The next tile on the shortest way to a safe row, or null when there is none. Sideways in a safe row is free. */
  private way(p: Pick<Player, "tag">, row: number, col: number, avoid?: (row: number, col: number) => boolean): [number, number] | null {
    const from = new Map<number, number>(), key = (r: number, c: number) => (r + 2) * ACROSS + c, start = key(row, col), queue: [number, number][] = [[row, col]];
    if (safeRow(row, this.rows)) for (let d = 1; d < ACROSS; d++) for (const c of [col - d, col + d]) if (c >= 0 && c < ACROSS) { from.set(key(row, c), start); queue.push([row, c]); }
    from.set(start, start);
    for (let i = 0; i < queue.length; i++) {
      const [r, c] = queue[i];
      if (r > row && safeRow(r, this.rows)) { let k = key(r, c); while (from.get(k) !== start) k = from.get(k)!; return [Math.floor(k / ACROSS) - 2, k % ACROSS]; }
      for (const [a, b] of [[r + 1, c], [r, c - 1], [r, c + 1], [r - 1, c]]) {
        if (a < row - 1 || a < -1 || b < 0 || b >= ACROSS || from.has(key(a, b)) || this.fake(p, a, b) || avoid?.(a, b)) continue;
        from.set(key(a, b), key(r, c)); queue.push([a, b]);
      }
    }
    return null;
  }
  private at(kind: string, row: number, col: number): [string, Thing] | undefined {
    const m = middle(row, col);
    for (const e of this.kind(kind)) if (Math.abs(e[1].x - m.x) + Math.abs(e[1].y - m.y) < 0.1) return e;
    return undefined;
  }
  private warn(id: string, row: number, col: number, who = ""): boolean {
    if (safeRow(row, this.rows) || row < this.size!.r || col < 0 || col >= ACROSS) return false;
    const m = middle(row, col), old = this.at("no", row, col);
    if (old) this.sim.remove(old[1]);
    const sign = this.sim.add("no", { x: m.x, y: m.y, v: this.T.warn, owner: id, target: who });
    const note: Note = { row, col, owner: id, t: this.T.warn + 1.5, seen: new Set(), saved: false };
    // Anyone can heed a true warning. A bluff needs a runner clearly in this lane.
    const runner = this.s.players.get(who);
    if (runner && this.sure(runner, row - 1, col)) {
      for (const n of this.notes) if (n.bluff?.target === who) n.bluff = undefined;
      if (!this.fake(runner, row, col) && !this.at("hole", row, col)) note.bluff = sign;
    }
    this.notes.push(note);
    this.sim.do("no", id, m.x, m.y);
    return true;
  }

  override act(id: string, p: Player, _cmd: Command, pressed: { a: boolean; b: boolean }): void {
    if (p.stun > 0 || p.z < 0 || p.hold || learning(p)) return;
    if (pressed.b && p.barrierCd <= 0) { const at = aimed(this.s, id); if (at && this.warn(id, at.row, at.col, at.who)) p.barrierCd = this.T.warnPause; }
    if (!pressed.a || p.dashCd > 0) return;
    p.dashCd = this.T.pushPause;
    this.sim.do("push", id, p.x, p.y, p.aim);
    for (const [o, q] of this.sim.up()) {
      const dx = q.x - p.x, dy = q.y - p.y, d = Math.hypot(dx, dy);
      if (o === id || q.z < 0 || q.shield > 0 || q.hold || learning(q) || d > this.T.reach || (dx * Math.cos(p.aim) + dy * Math.sin(p.aim)) / (d || 1) < 0.1) continue;
      this.sim.shove(q, dx, dy, this.T.push); q.stun = 0.25; this.shoved.set(o, { by: id, t: 1.1 });
      this.sim.emit({ k: "hit", id: o, x: q.x, y: q.y, a: Math.atan2(dy, dx), power: 1.4 });
    }
  }
  /** Points for what you did with somebody else. */
  private earn(id: string, points: number, what: string, other: string): void { const p = this.s.players.get(id), q = this.s.players.get(other); if (!p?.inGame || !q) return; this.sim.give(id, points); this.sim.say(q.x, q.y, { saved: "Saved!", fooled: "Fooled!", shoved: "Pushed!" }[what] ?? "", what === "saved", other); this.sim.do(what, id, q.x, q.y, q.tag, points); }

  /** Somebody stands on another row than before, or falls. Was that because of what somebody shouted? */
  private heard(id: string, row: number, col: number, outcome: "safe" | "trap" | "drop"): void {
    for (const n of this.notes) {
      if (n.bluff?.target === id && (row >= n.row || outcome !== "safe")) {
        // A bluff must send them onto a different, fresh trap while this NO is still visible.
        const turned = outcome === "trap" && row === n.row && col !== n.col;
        if (turned && this.at("no", row, n.col)?.[1] === n.bluff && !this.at("hole", row, n.col)) this.earn(n.owner, this.T.lied, "fooled", id);
        n.bluff = undefined;
      }
      if (row < n.row || !n.seen.has(id)) continue;
      n.seen.delete(id);
      if (outcome === "safe" && !n.saved) { n.saved = true; this.earn(n.owner, this.T.saved, "saved", id); }
    }
  }
  private get over_(): number { return Math.min(3, Math.max(1, this.sim.all().length - 1)); }

  /** Something carries them through the air to the steel of that row. */
  private lift(id: string, p: Player, row: number, from: { x: number; y: number; z: number }, long: number): void {
    const at = row < 0 ? { x: 0, y: 1.2 } : middle(row, 2), wide = [...this.lifts.values()].map((l) => l.tx);
    let x = 0, most = -1; for (let i = 0; i < 5; i++) { const to = (this.rng() - 0.5) * 7, free = Math.min(9, ...wide.map((w) => Math.abs(w - to))); if (free > most) { most = free; x = to; } }
    this.lifts.set(id, { ...from, tx: x, ty: at.y, t: 0, long });
    Object.assign(p, { hold: "lift", x: from.x, y: from.y, z: from.z, vx: 0, vy: 0, vz: 0, mx: 0, my: 0, aim: -Math.PI / 2, stun: 0 }); p.meter = Math.max(p.meter, row);
  }

  step(dt: number): void {
    const S = this.sim, T = this.T, now = this.s.timer, size = this.size!, was = Math.floor(size.r), all = S.up();
    for (const [, t] of this.s.things) if ((t.kind === "hole" || t.kind === "no") && (t.v -= dt) <= 0) S.remove(t);
    this.notes = this.notes.filter((n) => (n.t -= dt) > 0);
    for (const [id, h] of this.shoved) if ((h.t -= dt) <= 0) this.shoved.delete(id);
    // The gate counts down from the moment that the first one is there, and faster when most of them are.
    const gate = gateOf(this.s);
    if (gate) {
      gate.r = all.filter(([, p]) => p.meter >= gate.n - 1 && p.z >= 0).length;
      this.alone += dt;
      if (all.some(([, p]) => p.meter >= gate.n - 1) || this.alone > T.patience) { const before = gate.v; if (gate.r >= Math.ceil(all.length * T.most)) gate.v = Math.min(gate.v, T.study); gate.v = Math.max(0, gate.v - dt); for (const k of [3, 2, 1]) if (before > k && gate.v <= k) S.do("tick", "", 0, gate.y, 0, k); }
      if (gate.v <= 0) {
        gate.a = 1; this.alone = 0; for (const [id, n] of this.owed) S.give(id, n); this.owed.clear(); this.fallTo = gate.n - 1; this.fallAt = now + T.breakAfter;
        if (gate.n + 5 >= this.rows) this.end = now + T.last;
        S.do("gate", "", 0, gate.y, 0, gate.n);
      }
    }
    // Behind everybody the bridge falls down, up to the last steel. At the end all of it does.
    if (this.done >= this.over_ && this.end > now + T.goodbye) this.end = now + T.goodbye;
    if (now > T.time) this.end = Math.min(this.end, now);
    size.z = this.end < Infinity ? this.end - now || -0.01 : 0;
    if (now > this.end && this.fallTo < this.rows) { this.fallTo = this.rows; this.crash = Math.max(T.crash, (this.rows - size.r) / Math.max(0.5, T.show - T.groan - 1)); this.lifts.clear(); for (const t of [...this.s.things.values()]) if (t.kind === "no") S.remove(t); S.do("collapse", "", 0, -this.rows * TILE * 0.7); }
    if ((now > this.end ? now > this.end + T.groan : now > this.fallAt) && size.r < this.fallTo) size.r = Math.min(this.fallTo, size.r + (now > this.end ? this.crash : T.breakSpeed) * dt);
    // Nobody stays behind on the first roof when the way to the others is gone.
    if (now > this.fallAt && now <= this.end) for (const [id, p] of all) if (!p.hold && p.z >= 0 && rowAt(p.y) < 0 && this.fallTo < this.rows) { S.do("lift", id, p.x, p.y); this.lift(id, p, this.fallTo, { x: p.x, y: p.y, z: 0 }, T.lift); }
    for (let r = was; r < Math.floor(size.r); r++) S.do("break", "", 0, middle(r, 2).y, 0, r);
    for (const n of this.notes) for (const [id, p] of all) if (id !== n.owner && p.z >= 0 && rowAt(p.y) === n.row - 1 && colAt(p.x) === n.col && this.fake(p, n.row, n.col)) n.seen.add(id);
    // Whoever fell with the bridge climbs out on the other side, to clap for the winner.
    if (now > this.end + T.show - 0.1) for (const [, p] of all) if (!p.hold) { p.hold = "late"; Object.assign(p, { x: (this.rng() - 0.5) * 11, y: -this.rows * TILE - 4 - this.rng() * 3, z: 0, vz: 0, vx: 0, vy: 0, mx: 0, my: 0, aim: Math.PI / 2 }); }
    // Everybody who crosses the line on this tick shares the same place.
    const gatePlace = this.owed.size + 1, finishPlace = this.done + 1;
    for (const [id, p] of all) {
      p.barrierCd = Math.max(0, p.barrierCd - dt);
      const lift = this.lifts.get(id);
      if (p.hold === "lift") {
        if (!lift) { p.hold = ""; p.z = -0.05; continue; }
        const k = Math.min(1, (lift.t += dt) / lift.long), e = k * k * (3 - 2 * k);
        Object.assign(p, { x: lift.x + (lift.tx - lift.x) * e, y: lift.y + (lift.ty - lift.y) * e, z: lift.z * (1 - e) + Math.sin(Math.PI * k) * (lift.z ? 0 : 3.4), vx: 0, vy: 0, mx: 0, my: 0, stun: 0.06, aim: -Math.PI / 2 });
        if (k >= 1) { this.lifts.delete(id); Object.assign(p, { hold: "", z: 0, stun: 0, shield: 0.8 }); S.do("landed", id, p.x, p.y); }
        continue;
      }
      const row = rowAt(p.y), col = colAt(p.x);
      if (p.z < 0) {
        // Back to the last steel, after a moment. Or to the first one that is still there. When all of it came down, that was it.
        const wait = (this.back.get(id) ?? 0) - dt; this.back.set(id, wait);
        if (wait > 0 || now > this.end) continue;
        const own = Math.floor((p.meter + 1) / 5) * 5 - 1, there = this.fallTo > 0 && now > this.fallAt ? this.fallTo : -1, to = Math.max(own, there), at = to < 0 ? { x: 0, y: 1.2 } : middle(to, 2);
        this.lift(id, p, to, { x: at.x, y: at.y, z: 4.5 }, T.land); const l = this.lifts.get(id)!; l.x = p.x = l.tx;
        continue;
      }
      if (p.hold) { p.y = Math.min(p.y, -this.rows * TILE - 0.6); continue; }
      // Cut the corners off the danger area. A diagonal step can brush past a trap,
      // but running straight down a seam still puts your weight on one panel.
      const m = middle(row, col), gone = row >= 0 && row < Math.floor(size.r);
      const on = Math.abs(p.x - m.x) + Math.abs(p.y - m.y) < TILE * T.footing;
      const open = !gone && row >= 0 && on && this.at("hole", row, col);
      if (gone || open || (on && this.fake(p, row, col))) {
        p.z = -0.05; p.vz = 0; p.falls++; this.back.set(id, T.fall);
        const push = this.shoved.get(id);
        if (gone || open) S.do("drop", id, p.x, p.y);
        else { S.add("hole", { x: m.x, y: m.y, v: T.open, r: TILE / 2 }); S.do("fall", id, m.x, m.y); }
        if (push) { this.shoved.delete(id); if (!gone) this.earn(push.by, T.shove, "shoved", id); }
        this.heard(id, row, col, push || gone || open ? "drop" : "trap");
        continue;
      }
      if (row > p.meter) {
        // The first ones at a gate get the most. Whoever comes after it opened gets nothing.
        const g = [...this.kind("gate")].find(([, t]) => t.n - 1 > p.meter && t.n - 1 <= row)?.[1]; p.meter = Math.min(this.rows, row);
        if (g && !g.a) { const points = Math.max(1, T.first + 1 - gatePlace); this.owed.set(id, points); S.do("there", id, p.x, p.y, gatePlace, points); }
      }
      if (this.notes.length && this.sure(p, row, col)) this.heard(id, row, col, "safe");
      if (row >= this.rows && now > this.end) p.hold = "late";
      else if (row >= this.rows) {
        p.hold = "done"; this.done++;
        const points = Math.max(1, Math.round(T.finish * [1, 0.7, 0.5][finishPlace - 1] || 1)); S.give(id, points);
        S.do("finish", id, p.x, p.y, points, finishPlace);
      }
    }
  }
  /** Only count a decision for a shout or a bot once they are well inside the tile. */
  private sure(p: Player, row: number, col: number): boolean { const m = middle(row, col); return Math.abs(p.x - m.x) < TILE * 0.37 && Math.abs(p.y - m.y) < TILE * 0.37; }
  override over(): boolean { return this.s.timer > this.end + this.T.show; }
  override rank(_id: string, p: Player): number[] { return [p.score, p.meter]; }

  /** Computer players shout too, mostly at people. Most of the time it is true. */
  private shout(id: string, p: Player, b: Brain): void {
    if (p.barrierCd > 0 || learning(p) || this.rng() > 0.022) return;
    const at = aimed(this.s, id), q = at && this.s.players.get(at.who); if (!at || !q || (q.bot && this.rng() < 0.6)) return;
    const all = [at.col, at.col - 1, at.col + 1].filter((c) => c >= 0 && c < ACROSS && !this.at("no", at.row, c) && this.fake(q, at.row, c) !== (this.rng() < this.T.lies));
    if (all.length && this.warn(id, at.row, all[0], at.who)) { p.barrierCd = this.T.warnPause * 1.6; b.wait = Math.max(b.wait, this.s.timer + 0.3); }
  }
  bot(id: string, p: Player, b: Brain, skill: number): void {
    if (p.z < 0) return;
    if (p.hold) { b.mx = (this.rng() - 0.5) * 0.5; return; }
    const row = rowAt(p.y), here = Math.max(0, Math.min(ACROSS - 1, colAt(p.x))), key = `${row}:${here}`, kind = kindOf(row + 1, this.rows), gate = gateOf(this.s), waits = !!gate && row === gate.n - 1;
    this.shout(id, p, b);
    if (!b.goal || ((b.goal !== key || (b.gx === row && b.gy === here)) && (row < 0 || this.sure(p, row, here))) || this.s.timer > b.wait + 2.5) {
      // Look around, and count. Somebody who says no is believed, now and then. Where counting does not help it is a guess more often.
      b.goal = key;
      const way = this.way(p, row, here, (r, c) => !!this.at("hole", r, c) || (r > row && this.at("no", r, c)?.[1].owner !== undefined && this.at("no", r, c)![1].owner !== id && this.rng() < 0.4)) ?? this.way(p, row, here) ?? [row + 1, here];
      const right = this.rng() < (kind === ASK ? 0.74 : kind === DARK ? 0.82 : 0.92) + skill * 0.07;
      [b.gx, b.gy] = right || this.at("hole", row + 1, here) ? way : [row + 1, here];
      b.wait = this.s.timer + (safeRow(b.gx, this.rows) ? 0 : this.T.think * (1.35 - skill * 0.45) * (0.5 + this.rng()) * (kind === COUNT ? 1 : 1.2));
    }
    const near = this.sim.up().find(([o, q]) => o !== id && q.z >= 0 && !q.hold && Math.hypot(q.x - p.x, q.y - p.y) < this.T.reach * 0.8);
    if (near && !learning(p) && !learning(near[1]) && this.rng() < (waits ? 0.05 : 0.035) * skill && p.dashCd <= 0) { b.mx = near[1].x - p.x; b.my = near[1].y - p.y; b.a = true; return; }
    // Fingers are late, so look at where you will be.
    const mine = middle(row, here), to = middle(b.gx, b.gy), ahead = 0.38, px = p.x + p.mx * ahead + p.vx * 0.15, py = p.y + p.my * ahead + p.vy * 0.15;
    if (waits && gate.v > 0.35) { b.goal = ""; const spread = ((p.tag * 2.4) % 5 - 2.5) * 1.8; b.mx = Math.max(-0.6, Math.min(0.6, (spread + Math.sin(this.s.timer * 0.9 + p.tag) - px) * 0.5)); b.my = Math.max(-0.6, Math.min(0.6, mine.y - 0.2 - py)); return; }
    if (this.s.timer < b.wait) { b.mx = (mine.x - px) * 0.4; b.my = row < 0 ? 0 : (mine.y - py) * 0.4; return; }
    // Nobody walks into a hole that they can see.
    if (b.gx !== row && b.gx > row && this.at("hole", b.gx, b.gy)) { b.goal = ""; b.mx = (mine.x - px) * 0.6; b.my = row < 0 ? 0 : (mine.y - py) * 0.6; return; }
    // Straight over the edge, not over a corner.
    const dx = to.x - px, dy = to.y - py, side = b.gx === row, calm = safeRow(b.gx, this.rows) ? 1 : 0.76 + skill * 0.2;
    b.mx = Math.max(-calm, Math.min(calm, dx * 0.55)); b.my = side ? Math.max(-1, Math.min(1, (mine.y - py) * 0.5)) : Math.abs(to.x - p.x) > 0.75 ? Math.max(-1, Math.min(1, ((row < 0 ? py : mine.y) - py) * 0.5)) : Math.max(-calm, Math.min(calm, dy * 0.8));
  }
}

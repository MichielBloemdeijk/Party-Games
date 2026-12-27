import { go, stayIn, type Brain } from "../bots.ts";
import { walk, type Step } from "../move.ts";
import { IDLE, type Command, type Player, type Thing } from "../schema.ts";
import { Mini, type Moves } from "./mini.ts";

// Player: tag = what you are doing (REACHING for a plate, CHEWING, BURNT), meter = seconds left of that, hold = the plate you reach for.
// Thing "plate": n = what lies on it (EMPTY, HOT, READY), v = what it is worth now, a = 1 for the last one of the game.
export const REACHING = 1, CHEWING = 2, BURNT = 3;
export const EMPTY = 0, HOT = 1, READY = 2;

const step: Step = (p, cmd, G, dt) => {
  if (p.alive && !G.frozen && p.tag) p.meter = Math.max(0, p.meter - dt);
  walk(p, p.tag === REACHING ? IDLE : cmd, G, dt);
};
export const bitterbalMoves: Moves = {
  step,
  ground: (s) => ({ r: s.r, edge: "wall", dash: "b", solids: [...s.things.values()].filter((t) => t.kind === "plate") }),
};

/** The longer it lies there, the more it is worth. But two hands on one plate burn both. */
export class Bitterbal extends Mini {
  private get B() { return this.sim.content.bitterbal.main; }
  get limit() { return this.B.time; }
  private plates: { id: string; t: Thing; wait: number }[] = [];

  begin(): void {
    const S = this.sim, n = S.all().length, many = Math.max(1, Math.round(n / this.B.perPlate));
    this.s.r = S.fit(this.B.arena);
    const plate = (x: number, y: number, r: number, last: number, wait: number) => { const t = S.add("plate", { x, y, r, a: last }); this.plates.push({ id: [...this.s.things].at(-1)![0], t, wait }); };
    // The one in the middle only gets the last one of the game.
    plate(0, 0, 1.05, 1, this.B.time - this.B.last);
    for (let i = 0; i < many; i++) { const a = (i / many) * Math.PI * 2 - Math.PI / 2, r = this.s.r * 0.56; plate(Math.cos(a) * r, Math.sin(a) * r, 0.75, 0, 0.6 + i * 0.7); }
  }
  override spot(n: number, of: number) {
    const a = ((n + 0.5) / of) * Math.PI * 2, r = this.s.r * 0.88;
    return { x: Math.cos(a) * r, y: Math.sin(a) * r };
  }
  override blocks() { return this.plates.filter(({ t }) => t.n).map(({ t }) => t); }

  private near(p: Player): { id: string; t: Thing } | undefined {
    return this.plates.find(({ t }) => t.n && Math.hypot(t.x - p.x, t.y - p.y) < t.r + this.sim.radius + this.B.reach);
  }
  override act(id: string, p: Player, _cmd: Command, pressed: { a: boolean; b: boolean }): void {
    if (!pressed.a || p.tag || p.stun > 0) return;
    const at = this.near(p);
    if (!at) return;
    p.tag = REACHING; p.meter = this.B.bite; p.hold = at.id;
    p.aim = Math.atan2(at.t.y - p.y, at.t.x - p.x);
    this.sim.do("reach", id, p.x, p.y);
    // Somebody else has a hand there already.
    const hands = this.sim.up().filter(([, q]) => q.tag === REACHING && q.hold === at.id);
    if (hands.length > 1) {
      for (const [o, q] of hands) this.burn(o, q, at.t, this.B.burn);
      at.t.v = Math.max(1, at.t.v / 2);
      this.sim.do("clash", id, at.t.x, at.t.y);
    } else if (at.t.n === HOT) this.burn(id, p, at.t, this.B.burn);
  }
  private burn(id: string, p: Player, t: Thing, cost: number): void {
    p.tag = BURNT; p.meter = this.B.burnTime; p.stun = this.B.burnTime * 0.4; p.hold = "";
    this.sim.shove(p, p.x - t.x, p.y - t.y, 9);
    this.sim.give(id, -Math.min(p.score, cost), "Hot!");
    this.sim.do("burn", id, p.x, p.y);
  }

  step(dt: number): void {
    const S = this.sim, B = this.B, now = this.s.timer, ending = now > B.time - B.last;
    for (const h of this.plates) {
      const t = h.t, last = t.a > 0;
      if (t.n === EMPTY) {
        if ((h.wait -= dt) <= 0 && (last || !ending)) { t.n = HOT; t.v = 1; h.wait = B.hot * (last ? 1 : 0.8 + this.rng() * 0.6); S.do(last ? "last" : "serve", "", t.x, t.y); }
      } else {
        if (t.n === HOT && (h.wait -= dt) <= 0) t.n = READY;
        if (t.n === READY) {
          // Hardly anything at first, and then faster and faster.
          const most = last ? B.most * 2 : B.most, part = Math.sqrt(Math.max(0, (t.v - 1) / (most - 1))) + dt / B.grow;
          t.v = Math.min(most, 1 + (most - 1) * part * part);
        }
      }
    }
    for (const [id, p] of S.up()) {
      if (p.tag === REACHING) {
        const h = this.plates.find((o) => o.id === p.hold);
        // A push makes you let go.
        if (!h?.t.n || Math.hypot(p.vx, p.vy) > 3) { p.tag = 0; p.meter = 0; p.hold = ""; continue; }
        if (p.meter > 0) continue;
        const worth = Math.round(h.t.v), hot = 1 - h.t.v / (B.most * 0.6);
        S.give(id, worth);
        S.do("eat", id, h.t.x, h.t.y, 0, worth);
        p.tag = CHEWING; p.meter = B.chew + Math.max(0, hot) * B.chewHot; p.hold = "";
        h.t.n = EMPTY; h.t.v = 0; h.wait = h.t.a ? 999 : B.pause;
      } else if (p.tag && p.meter <= 0) p.tag = 0;
      p.pace = p.tag === CHEWING ? 0.6 : p.tag === BURNT ? 1.25 : 1;
    }
  }
  /** Over as soon as the last one is eaten. */
  override over(): boolean { return super.over() || (this.plates[0].wait > 900 && !this.sim.up().some(([, p]) => p.tag === CHEWING && p.meter > 0.8)); }

  bot(id: string, p: Player, b: Brain, skill: number): void {
    const S = this.sim, clever = this.rng() < skill, others = S.up().filter(([o]) => o !== id);
    const full = this.plates.filter(({ t }) => t.n);
    if (p.tag === BURNT || !full.length) {
      b.mood += (this.rng() - 0.5) * 1.8;
      const next = this.plates.find(({ t }) => t.a) as { t: Thing };
      if (this.s.timer > this.B.time - this.B.last - 4) go(b, p, next.t.x, next.t.y, Math.hypot(p.x, p.y) > 2.6 ? 0.8 : 0);
      else { b.mx = Math.cos(b.mood) * 0.5; b.my = Math.sin(b.mood) * 0.5; }
      return void stayIn(b, p, this.s.r);
    }
    // The plate with the most on it for the fewest hands.
    const worth = ({ id: pid, t }: { id: string; t: Thing }) => t.v + 2 - Math.hypot(t.x - p.x, t.y - p.y) * 0.45 - others.filter(([, q]) => Math.hypot(q.x - t.x, q.y - t.y) < 2.6).length * 0.7 + (b.goal === pid ? 1.5 : 0);
    const at = full.sort((x, y) => worth(y) - worth(x))[0], { t } = at;
    if (b.goal !== at.id || b.wait > t.v + 40) { b.goal = at.id; const most = t.a ? this.B.most * 1.9 : this.B.most; b.mood = most * (clever ? 0.42 + this.rng() * 0.22 : 0.12 + this.rng() * 0.75); }
    const dx = p.x - t.x, dy = p.y - t.y, d = Math.hypot(dx, dy), close = d < t.r + S.radius + this.B.reach * 0.7;
    if (!close) go(b, p, t.x, t.y);
    else {
      // Not behind somebody else's back.
      const side = others.map(([, q]) => q).find((q) => Math.hypot(q.x - p.x, q.y - p.y) < 1.1);
      if (side) go(b, p, side.x, side.y, -0.25);
    }
    if (p.tag) return;
    const hand = others.find(([, q]) => q.tag === REACHING && q.hold === at.id), rivals = others.filter(([, q]) => !q.tag && q.stun <= 0 && Math.hypot(q.x - t.x, q.y - t.y) < t.r + 1.6).length;
    if (hand) {
      // Push them away, and otherwise spoil it when they would get a lot.
      const q = hand[1], far = Math.hypot(q.x - p.x, q.y - p.y);
      if (clever && far < 3 && this.rng() < 0.6) { go(b, p, q.x, q.y); b.b = true; }
      else if (close && t.v > 5 && this.rng() < 0.07) b.a = true;
      return;
    }
    if (close && t.n === READY) b.a = t.v > b.mood - rivals * (clever ? 1.1 : 0.4) || (rivals === 0 && t.v > this.B.most * 0.7);
    // Shove a rival away before it gets interesting.
    if (clever && !b.a && t.v > 2 && this.rng() < 0.06) { const q = others.map(([, o]) => o).find((o) => Math.hypot(o.x - p.x, o.y - p.y) < 2 && Math.hypot(o.x - t.x, o.y - t.y) < t.r + 1.4); if (q) { go(b, p, q.x, q.y); b.b = true; } }
  }
}

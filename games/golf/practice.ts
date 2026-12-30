import { Lesson, LOOK } from "../../core/shared/practice.ts";
import { rngFrom } from "../../core/shared/random.ts";
import { lies } from "./ball.ts";
import { CELL, cellAt, clear, middle, type Point } from "./course.ts";
import { STAGE, type Fx, type GolfState, type Player } from "./schema.ts";
import { OneBall, PART, pairOf, paired } from "./oneball.ts";
import type { Content } from "./spec.ts";

// Practice before a match: you lie in sight of the cup of the first hole, and putt it in. Then you start again from further away,
// and the others play along. See "Practice" in CONTRIBUTING.md.

/** How far from the cup you start: the first time, and at most. */
const NEAR = 6, FURTHEST = 13;
/** Seconds to enjoy that it went in. */
const ENJOY = 1.4;
/** After this long without getting it in you start again. */
const LONG = 25;

export class PracticeSim extends OneBall {
  /** How often you got it in. */
  done = 0;
  private me = "";
  private since = 0;
  /** You sank it with a shot of your own. */
  mine = false;

  /** Everybody in their place. */
  begin(me: string): void {
    this.me = me; this.since = 0; this.mine = false;
    this.startMatch();
    const s = this.state, taken: Point[] = [];
    s.phase = "playing"; s.timer = 0; s.stage = STAGE.play; s.left = 999;
    const far = Math.min(FURTHEST, NEAR + this.done * 2.5), spots = this.spots(), wanted = (id: string) => (id === me ? far : far + 2);
    for (const [id, p] of [...s.players].sort(([a], [b]) => Number(b === me) - Number(a === me))) {
      const free = spots.filter((q) => taken.every((o) => Math.hypot(o.x - q.x, o.y - q.y) > 1.3) && (id === me || !this.between(q)));
      const { cup } = this.hole, off = (q: Point) => Math.abs(Math.hypot(q.x - cup.x, q.y - cup.y) - wanted(id)) + (id === me ? Math.abs(q.x - cup.x) * 0.3 - (q.y > cup.y ? 1 : 0) : 0);
      const at = free.sort((a, b) => off(a) - off(b))[0] ?? this.hole.tees[0];
      taken.push(at);
      Object.assign(p, { x: at.x, y: at.y, bx: at.x, by: at.y, vx: 0, vy: 0, shots: 0, wet: 0, sunk: false, came: 0, ghost: false });
    }
    this.share(me);
  }
  /** Dry grass from which you can see the cup. */
  private spots(): Point[] {
    const h = this.hole, R = this.rules.radius, open = (q: Point) => ".TO,".includes(h.cells[cellAt(h, q.x, q.y)] ?? " ");
    return h.cells.flatMap((k, i) => (".T".includes(k) ? [middle(h, i)] : [])).filter((q) => {
      const dx = h.cup.x - q.x, dy = h.cup.y - q.y, d = Math.hypot(dx, dy); if (d < CELL) return false;
      // As wide as a ball, and nothing on the way: no water or ice at its side either, because corners are round.
      for (const side of [-1, 1]) { const ox = (-dy / d) * R * side, oy = (dx / d) * R * side; if (!clear(h, { x: q.x + ox, y: q.y + oy }, { x: h.cup.x + ox, y: h.cup.y + oy })) return false; }
      for (let k = 0; k <= d; k += 0.5) { const at = { x: q.x + (dx / d) * k, y: q.y + (dy / d) * k }; if (![-1.6, 0, 1.6].every((k) => open({ x: at.x - (dy / d) * R * k, y: at.y + (dx / d) * R * k })) || h.posts.some((o) => Math.hypot(o.x - at.x, o.y - at.y) < o.r + R * 2) || h.mills.some((o) => Math.hypot(o.x - at.x, o.y - at.y) < o.long + R * 2)) return false; }
      return true;
    });
  }
  /** Is this in the way of your first shot? */
  private between(q: Point): boolean {
    const p = this.state.players.get(this.me)!, { cup } = this.hole, dx = cup.x - p.x, dy = cup.y - p.y, d = Math.hypot(dx, dy) || 1, along = ((q.x - p.x) * dx + (q.y - p.y) * dy) / d;
    return along > -1.5 && along < d + 1.5 && Math.abs((q.x - p.x) * dy - (q.y - p.y) * dx) / d < 1.7;
  }
  private get calm(): boolean { return !this.done || this.since < LOOK; }
  /** Your partner on the ball does play. */
  protected override holds(id: string): boolean { return this.calm && this.state.players.get(id)?.team !== this.state.players.get(this.me)?.team; }
  protected override waitForBoth(p: Player): boolean { return p.team === this.state.players.get(this.me)?.team; }
  override tick(dt: number): void {
    this.since += dt;
    // Nobody else moves until you know how it works.
    for (const [id, m] of this.meta) if (id !== this.me && this.calm) m.brain?.reset();
    this.state.left = 999;
    super.tick(dt);
    const p = this.state.players.get(this.me);
    if (p?.sunk && p.shots > 0) this.mine = true;
  }
  /** You are in and saw it, or it takes too long. */
  get over(): boolean {
    const p = this.state.players.get(this.me)!;
    if (p.sunk) { this.sunkFor += 1 / 60; return this.sunkFor > ENJOY; }
    this.sunkFor = 0;
    return this.since > LONG && p.shots > 0 && lies(p, this.rules);
  }
  private sunkFor = 0;
}

/** The lesson for one person, on the first hole of the match that is about to start. */
export function lessonOf(live: GolfState, content: Content, me: string, show: (f: Fx) => void): Lesson<PracticeSim, Fx> {
  const own = structuredClone(content), you = live.players.get(me)!;
  let round = 0;
  // The holes that were drawn for the match, and not others.
  // Without presents: first the shot itself.
  for (const m of Object.values(own.modes)) { m.powerUps = false; m.popTime = 99; }
  // Both roles practise the opening hole, even on a shuffled course.
  if (own.levels[live.level]) own.levels[live.level].holes = paired(own.modes[live.mode]) ? live.course.split(",")[0] : live.course;
  return new Lesson<PracticeSim, Fx>(me, {
    start: (emit, used) => {
      const sim = new PracticeSim({ content: own, rng: rngFrom(11 + round++), emit });
      sim.done = used ? used.done + Number(used.mine) : 0;
      sim.setBots(0); sim.toLobby();
      sim.setMode(live.mode); sim.setLevel(live.level);
      sim.addPlayer(me, you.name); sim.setProfile(me, { skin: you.skin, color: you.color });
      sim.setBots(3); sim.setBotLevel("easy");
      sim.begin(me);
      if (sim.pairs) {
        // Start on your half of the real pair. Keep the swap from the last shot when the lesson resets.
        const part = used?.state.players.get(me)?.part || you.part || (pairOf(live, me)[0]?.[0] === me ? PART.aim : PART.power);
        for (const [id, p] of pairOf(sim.state, me)) p.part = id === me ? part : 3 - part;
      }
      return sim;
    },
    over: (sim) => sim.over,
    got: (sim) => sim.mine,
  }, show);
}

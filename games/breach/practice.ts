import { Lesson, LOOK } from "../../core/shared/practice.ts";
import { rngFrom } from "../../core/shared/random.ts";
import { CELL, built } from "./cave.ts";
import { addTo, offer, pay, pileOf } from "./forge.ts";
import { IDLE, type BreachState, type CellsMessage, type Fx, type Player } from "./schema.ts";
import { BreachSim } from "./sim.ts";
import { MATERIALS, type Content } from "./spec.ts";

// Practice before a match: you stand at home, with timber in front of you, the forge next to you, and somebody of another clan right behind the rock.
// Dig, make the sword that you can pay with that timber, and fight. After that they come for you, and their core is waiting a bit further.
// See "Practice" in CONTRIBUTING.md.

/** Seconds until somebody is back. */
const BACK = 3;
/** What a blow does here, next to what it does in the match: to you, and to them. */
const SOFT = 0.3, FRAGILE = 2.4;
/** Swings of the first pickaxe that a core takes here. */
const CORE = 9;
/** Seconds between their blows and how fast they walk, before and after you know how it works. */
const SLOW = 1.5, QUICK = 0.95, STROLL = 0.35, WALK = 0.6;
/** Seconds that you see how it ended. */
const SHOW = 1.6;
/** Where everything is, counted from the outer edge like in cave.ts. The row is that of the upper half of your core. */
const YOU = 8.3, TIMBER = 9, ROCK = 10, ROOM = [11, 13], THEM = 11.75, THEIRS = 15;

/** What you have to do now. */
export type Step = "dig" | "forge" | "fight" | "core";
export interface Next { what: Step; x: number; y: number; near: boolean }

export class PracticeSim extends BreachSim {
  /** You did it all once, so from now on they come for you. */
  private awake = false;
  private me = ""; private foe = "";
  /** You made something, and you beat somebody. */
  private made = false; private beat = false;
  private since = 0; private next = 0; private done = 0;

  begin(me: string): void {
    this.me = me; this.foe = [...this.state.players.keys()].find((id) => id !== me)!;
    this.made = this.beat = this.awake = false; this.since = this.done = 0; this.next = LOOK;
    this.startMatch();
    const p = this.you, sword = offer(this.content, this.state, p, "sword");
    // The timber in front of you is what is missing.
    if (sword) sword.cost.forEach((n, m) => addTo(this.content, this.state, p, MATERIALS[m], Math.max(0, n - (MATERIALS[m] === "wood" ? this.content.blocks.wood.wood : 0))));
    else this.made = true;
    // Your browser shows all of it before the first step.
    this.sendCells();
  }
  get you(): Player { return this.state.players.get(this.me)!; }
  get them(): Player { return this.state.players.get(this.foe)!; }
  /** What you do counts from the first try to the last. */
  learn(fx: readonly Fx[]): boolean {
    for (const f of fx) if (f.k === "bought" && f.id === this.me) this.made = true; else if (f.k === "ko" && f.by === this.me && f.id === this.foe) this.beat = true;
    if (this.made && this.beat) this.awake = true;
    return this.awake;
  }
  /** Never over by itself, because it only begins again after you saw how it ended. */
  protected override forced(): string { return ""; }
  get over(): boolean { return this.state.phase !== "playing" || this.done > SHOW; }

  private cell(x: number, up = 0): number { return this.cave.index(this.you.team, x, this.cave.mid - 1 + up); }
  private at_(x: number, up = 0) { return this.cave.spot(this.you.team, x, this.cave.mid - 0.5 + up); }
  /** Can you hit what is there, `size` large, from where you stand? */
  private near(x: number, y: number, size: number): boolean { return Math.hypot(x - this.you.x, y - this.you.y) < this.rules.swingReach + size; }
  /** What to do now, where that is, and whether you are close enough for it. */
  get step(): Next | null {
    const p = this.you, rock = [TIMBER, ROCK].find((x) => this.cells[this.cell(x)] !== CELL.FLOOR), sword = this.made ? undefined : offer(this.content, this.state, p, "sword");
    if (!p.alive) return null;
    if (sword && pay(pileOf(this.content, this.state, p), sword.cost, this.rules.swap)) { const f = this.cave.forges[p.team]; return { what: "forge", ...f, near: this.near(f.x, f.y, this.rules.forgeReach - this.rules.swingReach) }; }
    if (rock) { const at = this.at_(rock + 0.5); return { what: "dig", ...at, near: this.near(at.x, at.y, 0.45) }; }
    const q = this.them, core = this.state.cores[q.team] > 0 && this.cell(THEIRS) >= 0;
    // First whoever is close, and then their core.
    if (q.alive && (!core || !this.awake || Math.hypot(q.x - p.x, q.y - p.y) < 2.6)) return { what: "fight", x: q.x, y: q.y, near: this.near(q.x, q.y, 1.1) };
    const at = this.at_(THEIRS + 1, 0.5);
    return core && this.awake ? { what: "core", ...at, near: this.near(at.x, at.y, 0.95) } : null;
  }

  override loadLevel(): void {
    super.loadLevel();
    if (!this.me) return;
    const { them } = this, put = (x: number, up: number, c: number) => { const i = this.cell(x, up); if (i >= 0) this.set(i, c); };
    // Solid rock all around, with nothing in it that bangs or burns.
    for (let x = TIMBER; x <= THEIRS + 3; x++) for (let up = -4; up <= 5; up++) { const i = this.cell(x, up), c = this.cells[i]; if (i >= 0 && (c === CELL.FLOOR || c === CELL.HAZARD || c === CELL.KEG)) this.set(i, CELL.DIRT); }
    put(TIMBER, 0, CELL.WOOD); put(ROCK, 0, CELL.DIRT); put(THEIRS - 1, 0, CELL.FLOOR);
    for (let x = ROOM[0]; x <= ROOM[1]; x++) for (const up of [-1, 0, 1]) put(x, up, CELL.FLOOR);
    for (const x of [0, 1]) for (const up of [0, 1]) put(THEIRS + x, up, built(them.team, "core"));
  }
  override spawn(id: string): void {
    super.spawn(id);
    if (!this.me) return;
    const p = this.state.players.get(id)!, { you } = this;
    // Whoever comes back does not land on top of you.
    const far = id !== this.me && you.alive && Math.hypot(this.at_(THEM).x - you.x, this.at_(THEM).y - you.y) < 1.2;
    Object.assign(p, this.at_(id === this.me ? YOU : far ? ROOM[1] + 0.4 : THEM, far ? (you.y > this.at_(0).y ? -0.9 : 0.9) : 0));
    p.aim = Math.atan2(0, (id === this.me ? 1 : -1) * (this.at_(1).x - this.at_(0).x));
  }
  override hurt(...[id, damage, by, ...rest]: Parameters<BreachSim["hurt"]>): void { super.hurt(id, damage * (id === this.me ? SOFT : by === this.me ? FRAGILE : 1), by, ...rest); }

  override tick(dt: number): void {
    this.since += dt;
    if (this.me && this.since > LOOK && this.them.alive) this.think(dt);
    if (this.me && !this.them.alive && !(this.state.cores[this.them.team] > 0)) this.done += dt;
    super.tick(dt);
  }
  /** Stands there until you made something and opened the way, and hits back a little. When you know how it works, it walks and digs right at you. */
  private think(dt: number): void {
    const p = this.them, q = this.you, dx = q.x - p.x, dy = q.y - p.y, d = Math.hypot(dx, dy), sees = q.alive && this.clear(p.x, p.y, q.x, q.y, p.team), close = sees && d < 1.4;
    this.next -= dt;
    // You get to hit first.
    if (!close) this.next = Math.max(this.next, 0.6);
    const go = !q.alive || d < 1.05 ? 0 : this.awake ? WALK : this.made && sees ? STROLL : 0, dig = this.awake && go > 0 && !close && !sees, use = (close || dig) && this.next <= 0;
    if (use) this.next = this.awake ? QUICK : SLOW;
    this.apply(this.foe, { ...IDLE, aim: sees || this.awake ? Math.atan2(dy, dx) : p.aim, mx: (dx / (d || 1)) * go, my: (dy / (d || 1)) * go, use }, dt);
  }
}

/** Practice of the match that `live` is about to be. It never touches that. `map` gets what you know of the mountain, as in the match. */
export function lessonOf(live: BreachState, content: Content, me: string, show: (f: Fx) => void, map: (m: CellsMessage) => void = () => {}): Lesson<PracticeSim, Fx> {
  const { name, skin, color, team } = live.players.get(me)!, copy = structuredClone(content), { mode, level, split } = live;
  Object.assign(copy.modes[mode], { countdown: 0, prepare: 1800 });
  // Only the sword can be paid, so there is one thing to choose.
  Object.assign(copy.world.main, { events: "off", respawn: BACK, guard: 0, lastLives: 0, startBombs: 0, coreHealth: CORE, swap: 0 });
  let rng = rngFrom(42);
  return new Lesson<PracticeSim, Fx>(me, {
    start(emit, used) {
      rng = rngFrom(42);
      const sim = used ?? new PracticeSim({ content: copy, rng: () => rng(), emit, tell: (_id, type, data) => { if (type === "fx") for (const f of data as Fx[]) emit(f); else if (type === "cells") map(data as CellsMessage); } });
      if (!used) {
        sim.toLobby();
        sim.state.mode = mode; sim.state.level = level; sim.state.split = split; sim.state.botMode = "still";
        sim.addPlayer(me, name); sim.setProfile(me, { skin, color, team });
        sim.setBots(1); sim.setBotLevel("easy");
      }
      sim.begin(me);
      return sim;
    },
    over: (sim) => sim.over,
    got: (sim, fx) => sim.learn(fx),
  }, show);
}

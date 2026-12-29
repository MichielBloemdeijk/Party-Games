import { Lesson, LOOK } from "../../core/shared/practice.ts";
import { rngFrom } from "../../core/shared/random.ts";
import { newBrain } from "./bots.ts";
import { FEW } from "./level.ts";
import { IDLE, TILE, type Fx, type GameState, type Player } from "./schema.ts";
import { Sim } from "./sim.ts";
import type { Content } from "./spec.ts";

// Practice before a match: somebody stands with their back to the edge, right in front of you, and you shoot them off. Between walls you
// shoot them down instead. After that they play too, but softly. It is in the same place as the match. See "Practice" in CONTRIBUTING.md.

/** Seconds until somebody is back, how long they are safe once the others play too, and how long those wait before they begin. */
const BACK = 0.4, SAFE = 1.5, BREATH = 1.2;
/** The first ones took some hits already, and every hit of yours counts for more, so you see the number jump and then they fly. */
const TIRED = 50, MORE = 4;
/** What a hit on you does here, next to what it does in the match. */
const SOFT = 0.35, LIGHT = 0.6;
/** How far away the first one stands, and how much floor is left behind them. */
const NEAR = 4.4, LEDGE = 1.9;
/** This much air behind the edge, or they would land on the other side of a hole. */
const AIR = 3.5;
/** The others stand at least this much higher on the screen than you. */
const CLEAR = 1.6;
interface Spot { x: number; y: number }
interface Stand extends Spot { aim: number }

export class PracticeSim extends Sim {
  /** You did it, so from now on the others play too. */
  private awake = false;
  private me = "";
  private small = false;
  private stands: Stand[] | null = null;

  /** You, and everybody in front of you. */
  begin(me: string, few: boolean): void {
    this.me = me; this.small = few; this.awake = false; this.stands = null;
    this.loadLevel(); this.stands = this.grid.kind === "square" ? this.inRooms() : this.atEdge();
    this.mode.spawnShield = 0; this.state.botMode = "still";
    this.startMatch();
  }
  wake(): void {
    this.awake = true; this.mode.spawnShield = SAFE; this.state.botMode = "fight";
    for (const [id, m] of this.meta) if (id !== this.me) m.brain = { ...newBrain(), next: BREATH };
  }
  /** The match may have more people, and then the place is larger. */
  protected override playing(): number { return this.small ? 1 : FEW; }

  private standOf(id: string): Stand | undefined { return this.stands?.[id === this.me ? 0 : 1 + [...this.state.players.keys()].filter((k) => k !== this.me).indexOf(id)]; }
  override spawn(id: string): void {
    super.spawn(id);
    // Always close to where it began, so that nobody has to look for them. Not right on top of somebody.
    const p = this.state.players.get(id)!, at = this.standOf(id), near = (r: number) => [...this.state.players.values()].some((q) => q !== p && this.active(q) && Math.hypot(q.x - at!.x, q.y - at!.y) < r);
    if (at && !(this.awake && near(id === this.me ? 1.2 : 3))) { p.x = at.x; p.y = at.y; p.aim = at.aim; }
    if (at && id !== this.me && p.maxHp <= 0) p.dmg = TIRED;
  }

  override hurt(...[id, dx, dy, knock, damage, by, src, health = 0]: Parameters<Sim["hurt"]>): void {
    const soft = id === this.me && by !== id, more = by === this.me && by !== id && !this.awake;
    super.hurt(id, dx, dy, soft ? knock * LIGHT : knock, soft ? damage * SOFT : more ? damage * MORE : damage, by, src, soft ? health * SOFT : health);
  }

  override tick(dt: number): void {
    // Until you know how it works they only shuffle a little, and walk back to where they stood.
    if (!this.awake && this.me) for (const [id, m] of this.meta) {
      if (id === this.me) continue;
      m.brain = null;
      const p = this.state.players.get(id)!, at = this.standOf(id), t = this.state.timer - LOOK;
      if (!at || t < 0 || !this.active(p)) { this.apply(id, { ...IDLE, aim: p.aim }, dt); continue; }
      const side = Math.sin(t * 2) * 0.3, x = at.x - Math.sin(at.aim) * side - p.x, y = at.y + Math.cos(at.aim) * side - p.y, k = Math.min(0.4, Math.hypot(x, y)) / (Math.hypot(x, y) || 1);
      this.apply(id, { ...IDLE, aim: at.aim, mx: x * k, my: y * k }, dt);
    }
    super.tick(dt);
  }

  // ---------------------------------------------------------------- where everybody stands

  /** Is there floor everywhere between two points, and nothing in the way? */
  private free(a: Spot, b: Spot): boolean {
    const d = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    for (let s = 0; s <= d; s += 0.5) if (!this.solidAt(a.x + ((b.x - a.x) * s) / d, a.y + ((b.y - a.y) * s) / d)) return false;
    // Wide enough for a rocket, not only for a look.
    const x = (-(b.y - a.y) / d) * 0.6, y = ((b.x - a.x) / d) * 0.6;
    return [0, 1, -1].every((k) => !this.walled(a.x + x * k, a.y + y * k, b.x + x * k, b.y + y * k)) && [...this.state.obstacles.values()].every((o) => {
      const t = Math.max(0, Math.min(1, ((o.x - a.x) * (b.x - a.x) + (o.y - a.y) * (b.y - a.y)) / (d * d)));
      return Math.hypot(a.x + (b.x - a.x) * t - o.x, a.y + (b.y - a.y) * t - o.y) > o.r + 0.7;
    });
  }
  /** Tiles that somebody can stand on, and how many of their neighbours are floor too. */
  private open(): { x: number; y: number; room: number }[] {
    const { tiles } = this.grid, whole = (i: number) => this.tile(i) === TILE.SOLID || this.tile(i) === TILE.CRACKED;
    return tiles.flatMap((t, i) => (whole(i) && this.free(t, t) ? [{ x: t.x, y: t.y, room: t.neighbors.filter(whole).length }] : []));
  }
  private look(a: Spot, others: Spot[]): Stand[] {
    return [{ ...a, aim: Math.atan2(others[0].y - a.y, others[0].x - a.x) }, ...others.map((b) => ({ x: b.x, y: b.y, aim: Math.atan2(a.y - b.y, a.x - b.x) }))];
  }
  /** The best one or two spots for the others: a bit further, one on each side. */
  private beside<S extends Spot>(a: S, b: S, all: S[], far: number, like: (s: S) => number): S[] {
    const way = Math.atan2(b.y - a.y, b.x - a.x);
    return [-1, 1].map((side) => {
      let top = -Infinity, pick = b;
      for (const s of all) {
        const d = Math.hypot(s.x - a.x, s.y - a.y), turn = Math.atan2(s.y - a.y, s.x - a.x) - way, off = Math.atan2(Math.sin(turn), Math.cos(turn)) * side;
        if (d < NEAR - 0.5 || Math.hypot(s.x - b.x, s.y - b.y) < 2.5) continue;
        // Lower than you on the screen is where the buttons of a phone are.
        const score = like(s) - Math.abs(off - 1) * 8 - Math.abs(d - far) * 1.5 - Math.max(0, s.y - a.y + CLEAR) * 6;
        if (score > top) { top = score; pick = s; }
      }
      return pick;
    });
  }

  /** Somebody at the edge, and you with your back to the middle. Up and to the right on the screen is best: thumbs cover the lower half, and the top is where it says that you got it. */
  private atEdge(): Stand[] {
    const open = this.open(), edge = new Set<string>();
    let most = -Infinity, best: Spot[] = [open[0], open[1] ?? open[0]];
    for (const t of open) for (let n = 0; n < 24; n++) {
      const way = (n / 24) * Math.PI * 2, c = Math.cos(way), s = Math.sin(way), on = (d: number): Spot => ({ x: t.x + c * d, y: t.y + s * d });
      let out = 0; while (out < 3.5 && this.solidAt(on(out).x, on(out).y)) out += 0.1;
      if (out >= 3.5) continue;
      let air = 0.1; while (air < AIR && !this.solidAt(on(out + air).x, on(out + air).y)) air += 0.5;
      if (air < AIR) continue;
      edge.add(`${t.x} ${t.y}`);
      const b = on(out - LEDGE), a = on(out - LEDGE - NEAR), score = Math.cos(way + 0.85) * 6 - Math.hypot(a.x, a.y) * 0.1 + open.filter((o) => Math.hypot(o.x - a.x, o.y - a.y) < 3.5).length;
      if (score > most && this.free(on(out - LEDGE - NEAR - 1), on(out - 0.2))) { most = score; best = [a, b]; }
    }
    const [a, b] = best;
    return this.look(a, [b, ...this.beside(a, b, open, 6, (s) => (edge.has(`${s.x} ${s.y}`) ? 4 : 0) + (this.free(a, s) ? 3 : 0))]);
  }

  /** In plain sight in the same room, with space around both of you. */
  private inRooms(): Stand[] {
    const open = this.open(), wide = open.filter((t) => t.room === 4), spots = wide.length > 1 ? wide : open;
    let most = -Infinity, best = [open[0], open[1] ?? open[0]];
    for (const a of spots) for (const b of spots) {
      const d = Math.hypot(b.x - a.x, b.y - a.y);
      if (d < NEAR || d > NEAR + 2) continue;
      const score = Math.cos(Math.atan2(b.y - a.y, b.x - a.x) + 1) * 4 - Math.abs(d - 5.2) - Math.hypot(a.x + b.x, a.y + b.y) * 0.05;
      if (score > most && this.free(a, b)) { most = score; best = [a, b]; }
    }
    const [a, b] = best;
    return this.look(a, [b, ...this.beside(a, b, spots, 6.5, (s) => (this.free(a, s) ? 8 : 0))]);
  }
}

/** Practice of the match that `live` is about to be. It never touches that. */
export function lessonOf(live: GameState, content: Content, me: string, show: (f: Fx) => void): Lesson<PracticeSim, Fx> {
  const { name, skin, color, cls } = live.players.get(me)! as Player, copy = structuredClone(content), { mode, level, few } = live, m = copy.modes[mode];
  // A direct hit is as strong as in the match.
  if (m.winBy === "kos" && m.health <= 0) for (const w of Object.values(copy.weapons)) if (!w.blastRadius) w.knock *= w.racePower;
  // Everybody against you, without an end, and the floor stays.
  Object.assign(m, { winBy: "none", teams: 0, countdown: 0, timeLimit: 0, respawn: true, respawnWait: 0, crumbleAfter: 0, starEvery: 0, crown: 0, finale: 0, tileRegrow: 4, obstacleRegrow: 6 });
  copy.world.main.respawnDelay = BACK;
  Object.assign(copy.bots.main, { aimError: 0.3, reaction: 0.45, aggression: 0.3, abilityRate: 0.2, tactics: 0.3, notice: 0.8 });
  return new Lesson<PracticeSim, Fx>(me, {
    start(emit, used) {
      const sim = used ?? new PracticeSim({ content: copy, rng: rngFrom(42), emit });
      if (!used) {
        sim.toLobby();
        sim.addPlayer(me, name); sim.setProfile(me, { skin, color, cls });
        sim.setBots(3); sim.state.mode = mode; sim.state.level = level;
        // Nobody who is hard to push.
        for (const [id, p] of sim.state.players) if (p.bot) sim.setClass(id, Object.keys(copy.classes)[0]);
      }
      sim.begin(me, few);
      return sim;
    },
    // Whoever falls is back by themselves, so it never has to begin again.
    over: (sim) => sim.state.phase !== "playing",
    got(sim, fx) {
      const did = fx.some((f) => (f.k === "fall" || f.k === "down") && f.by === me && f.id !== me);
      if (did) sim.wake();
      return did;
    },
  }, show);
}

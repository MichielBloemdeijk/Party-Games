import type { MatchResult } from "../../core/shared/result.ts";
import { cellAt, covered, nodeAt, nodeSpot, type Field, type Spot } from "./level.ts";
import { floorAt } from "./move.ts";
import { Flag, Tag, Zone, type PaintState, type Player } from "./schema.ts";
import type { PaintSim } from "./sim.ts";
import type { Content, Entry, ModeDef } from "./spec.ts";

// Everything that a mode can be about besides splats: guns to climb, checkpoints, flags, tags, tickets and an infection.
// The sim calls this at a few moments, and nothing else knows how a mode works.

export interface Place3 extends Spot { z: number }
/** In Infected, team 1 is after team 2. */
export const SICK = 1, CLEAN = 2;
/** Modes in which the score belongs to a team, and is not the splats of its players together. */
const TEAM_SCORE = new Set<string>(["zones", "hill", "flags", "tags", "battle"]);
export const scoresByTeam = (mode: ModeDef | undefined): boolean => !!mode && mode.teams > 1 && TEAM_SCORE.has(mode.goal);
/** Is it about places on the field that everybody sees on the screen? */
export const hasZones = (mode: ModeDef | undefined): boolean => !!mode && mode.teams > 1 && ["zones", "hill", "battle"].includes(mode.goal);

/** The points of every side: by team number, or by player when everybody plays alone. */
export function pointsOf(s: PaintState, mode: ModeDef | undefined): Map<string | number, number> {
  const points = new Map<string | number, number>(), own = scoresByTeam(mode);
  for (const [id, p] of s.players) if (p.inGame) { const side = (mode?.teams ?? 0) > 1 ? p.team : id; points.set(side, own ? s.scores[p.team] ?? 0 : (points.get(side) ?? 0) + p.kos); }
  return points;
}
/** What somebody runs and shoots with: a kit from the mode, or their class. */
export const classFor = (c: Content, p: { kit: string; cls: string }): Entry<"classes"> => c.kits[p.kit] ?? c.classes[p.cls] ?? Object.values(c.classes)[0];
/** Without it, a gun stays empty until you splat somebody. */
export const refills = (c: Content, p: { kit: string }): boolean => c.kits[p.kit]?.refill ?? true;
/** Do you come back after this? */
export const comesBack = (mode: ModeDef | undefined, p: { lives: number }): boolean => !!mode?.respawn && (mode.goal !== "lastball" || p.lives > 0);

/** The guns of Gun Game in order, and which one you have with `n` points. */
export const ladderOf = (c: Content): string[] => Object.entries(c.kits).filter(([, k]) => k.step > 0).sort(([, a], [, b]) => a.step - b.step).map(([id]) => id);
export function rung(c: Content, mode: ModeDef, n: number): string {
  const all = ladderOf(c), most = Math.max(1, mode.koTarget);
  return all[Math.min(all.length - 1, Math.floor((Math.max(0, n) * all.length) / most))] ?? "";
}

// ---------------------------------------------------------------- places on the field

const walked = new WeakMap<Field, Place3[]>();
/** Where everybody can walk to: no slopes and no bridges. */
export function reachable(f: Field): Place3[] {
  let list = walked.get(f);
  if (list) return list;
  const from = f.starts[1][0] ?? f.open[0], start = from ? nodeAt(f, from.x, from.y, 0) : 0, seen = new Set([start]), queue = [start];
  for (let i = 0; i < queue.length; i++) for (const l of f.links[queue[i]]) if (!seen.has(l.to)) { seen.add(l.to); queue.push(l.to); }
  // Inside a room it is about the floor, not about its roof.
  list = queue.filter((n) => !/[<>^v=]/.test(cellAt(f, n)) && n < f.grid.length * f.cols).map((n) => { const s = nodeSpot(f, n); return { ...s, z: covered(f, n) ? 0 : floorAt(f.solids, s.x, s.y, 99, 0.05, 0) }; });
  walked.set(f, list);
  return list;
}
/** The middle of a map lies between squares, so squares that are just as near count together. Otherwise one team has a shorter way. */
function nearest(f: Field, x: number, y: number): Place3 {
  const far = (s: Place3) => Math.hypot(s.x - x, s.y - y), all = reachable(f), best = all.reduce((a, b) => (far(b) < far(a) - 1e-6 ? b : a), all[0] ?? { x: 0, y: 0, z: 0 });
  const same = far(best) < 1.5 ? all.filter((s) => far(s) < far(best) + 0.01 && s.z === best.z) : [best], mid = (of: (s: Place3) => number) => same.reduce((n, s) => n + of(s), 0) / Math.max(1, same.length);
  return same.length > 1 ? { x: mid((s) => s.x), y: mid((s) => s.y), z: best.z } : best;
}
/** The middle of where a team starts. */
function homeOf(f: Field, team: number): Spot {
  const all = f.starts[team] ?? [], side = team % 2 ? -1 : 1;
  if (!all.length) return { x: f.hx * 0.8 * side, y: 0 };
  return { x: all.reduce((n, s) => n + s.x, 0) / all.length, y: all.reduce((n, s) => n + s.y, 0) / all.length };
}
/** Places for checkpoints, from the home of the first team to that of the second. The map can say where, with a P. The rest is spread out evenly. */
export function zoneSpots(f: Field, n: number): Place3[] {
  const a = homeOf(f, 1), b = homeOf(f, 2), dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 1, out: Place3[] = [], wide = Math.min(f.hx, f.hy) * 0.62;
  const add = (s: Place3) => { if (out.length < n && !out.some((o) => Math.hypot(o.x - s.x, o.y - s.y) < 5)) out.push(s); };
  // Always two at a time, because the two halves of a map are the same.
  const pair = (x: number, y: number) => { const s = nearest(f, x, y); add(s); add(nearest(f, a.x + b.x - s.x, f.flip ? s.y : a.y + b.y - s.y)); };
  const at = (along: number, side = 0) => pair(a.x + dx * along - (dy / d) * side, a.y + dy * along + (dx / d) * side);
  if (n % 2) add(nearest(f, (a.x + b.x) / 2, (a.y + b.y) / 2));
  // On a reflected map a P on the line in the middle is just as far for both, so it stands alone, and those come first.
  if (f.flip) for (const m of f.marks.filter((m) => m.x < 0).map((m) => (m.x > -3 ? { x: 0, y: m.y } : m)).sort((p, q) => q.x - p.x)) pair(m.x, m.y);
  else for (const m of f.marks.slice(0, Math.ceil(f.marks.length / 2))) pair(m.x, m.y);
  at(0.24); at(0.5, wide); at(0.36, wide); at(0.36, -wide);
  return out.sort((p, q) => (p.x - q.x) * dx + (p.y - q.y) * dy || p.y - q.y);
}
/** Where the flag of a team stands: at an F, or a few steps in front of home. */
export function flagSpot(f: Field, team: number): Place3 {
  const home = homeOf(f, team), mark = [...f.flags].sort((p, q) => Math.hypot(p.x - home.x, p.y - home.y) - Math.hypot(q.x - home.x, q.y - home.y))[0];
  // Not right where everybody comes back, or nobody ever gets to it.
  const other = homeOf(f, team === 1 ? 2 : 1), away = f.starts[team]?.length ? 0.2 : 0;
  return nearest(f, mark?.x ?? home.x + (other.x - home.x) * away, mark?.y ?? home.y + (other.y - home.y) * away);
}

/** A place that a bot may want to go to. Everybody has these on the screen. */
export interface Wish extends Place3 { r: number; worth: number }

export class Goals {
  private sim: PaintSim;
  /** Only while a match goes on. In the lobby everybody has their own class. */
  on = false;
  private due = new Map<number, number>();
  private homes = new Map<string, Place3>();
  /** In what order people went out for good. */
  private gone: string[] = [];
  private nextTag = 1;
  /** In what team everybody was before an infection. */
  private before = new Map<string, number>();
  private paid = false;
  /** In what order the hot spot goes around. It starts in the middle, and then nobody knows whose side comes first. */
  private route = [2, 1, 3, 4, 0];
  constructor(sim: PaintSim) { this.sim = sim; }

  private get G(): Entry<"goals"> { return this.sim.content.goals.main; }
  private get s(): PaintState { return this.sim.state; }
  get kind(): ModeDef["goal"] { return this.sim.mode.goal; }
  /** Do teams start and come back at home? An infection has no home. */
  get atHome(): boolean { return this.sim.teams > 0 && this.kind !== "infected"; }
  /** Nobody can be hurt before the first ones are infected. */
  get peace(): boolean { return this.on && this.kind === "infected" && !this.members(SICK).length; }
  private members(team: number): [string, Player][] { return [...this.s.players].filter(([, p]) => p.inGame && p.team === team); }

  // ---------------------------------------------------------------- the start

  /** Back to the teams that people chose. */
  restore(): void { for (const [id, team] of this.before) { const p = this.s.players.get(id); if (p) p.team = team; } this.before.clear(); }
  /** A new round, on a new field. */
  reset(): void {
    const { s, sim, G } = this, mode = sim.mode, f = sim.field;
    s.zones.clear(); s.flags.clear(); s.tags.clear();
    this.due.clear(); this.homes.clear(); this.seats.clear(); this.gone = []; this.paid = false;
    this.restore();
    while (s.scores.length) s.scores.pop();
    for (let i = 0; i <= sim.teams; i++) s.scores.push(this.kind === "battle" && i ? mode.koTarget : 0);
    for (const p of s.players.values()) { p.lives = this.on && this.kind === "lastball" ? G.lives : 0; if (!this.on) p.kit = ""; }
    if (!this.on) return;
    if (this.kind === "infected") for (const [id, p] of s.players) { this.before.set(id, p.team); p.team = CLEAN; }
    if (hasZones(mode)) {
      const hill = this.kind === "hill";
      zoneSpots(f, hill ? 5 : mode.zones).forEach((at, i) => { const z = new Zone(); Object.assign(z, { ...at, r: G.zoneRadius, on: !hill }); s.zones.set("ABCDE"[i], z); });
      if (hill) { this.route = this.sim.rng() < 0.5 ? [2, 1, 3, 4, 0] : [2, 3, 1, 0, 4]; this.moveHill(); }
    }
    if (this.kind === "flags") for (let t = 1; t <= sim.teams; t++) { const at = flagSpot(f, t), flag = new Flag(); Object.assign(flag, at); this.homes.set(String(t), at); s.flags.set(String(t), flag); }
  }
  /** What somebody gets for this life. */
  kitFor(p: Player): string {
    const { sim } = this, mode = sim.mode;
    if (!this.on) return "";
    if (this.kind === "ladder") return rung(sim.content, mode, p.kos);
    if (this.kind === "infected" && p.team === SICK) return "infected";
    return mode.kit;
  }
  /** Somebody comes in while the round goes on. */
  join(id: string, p: Player): void {
    if (!this.on) return;
    if (this.kind === "infected") { this.before.set(id, p.team); p.team = CLEAN; }
    if (this.s.phase !== "playing") return;
    if (this.kind === "infected") p.team = this.members(SICK).length ? SICK : CLEAN;
    // They were not there from the start, so they get one life less than whoever is doing worst.
    if (this.kind === "lastball" && !p.alive) p.lives = Math.max(1, Math.min(this.G.lives, ...[...this.s.players.values()].filter((q) => q !== p && q.inGame && q.lives > 0).map((q) => q.lives)));
  }

  // ---------------------------------------------------------------- somebody is out

  /** `enemy` splatted them, unless it was their own paint. Their splat is counted already. */
  out(id: string, p: Player, by: string, enemy: Player | null, weapon: string): void {
    const { s, sim, G } = this, mode = sim.mode;
    if (!this.on || s.phase !== "playing") return;
    this.drop(id, p);
    switch (this.kind) {
      case "ladder": {
        const was = p.kos;
        // Being caught up close costs you a gun. Whoever did it stays where they are, except with the last one.
        if (!weapon || !enemy) p.kos = Math.max(0, p.kos - Math.round(G.ladderBack));
        if (p.kos < was) sim.emit({ k: "gun", id, up: false });
        if (!enemy) break;
        if (!weapon && enemy.kos < mode.koTarget) enemy.kos--;
        else { const kit = rung(sim.content, mode, enemy.kos); if (kit !== enemy.kit) this.wear(enemy, kit); if (enemy.kos < mode.koTarget) sim.emit({ k: "gun", id: by, up: true }); }
        break;
      }
      case "sticks": if (enemy && sim.content.weapons[weapon]?.look === "can" && p.kos > 0) { sim.emit({ k: "broke", id, by, n: p.kos }); p.kos = 0; } break;
      case "lastball":
        if (p.lives > 0) p.lives--;
        if (!p.lives) this.gone.push(id);
        if (enemy?.alive) enemy.a.ammo = Math.min(255, enemy.a.ammo + G.ballsBack);
        break;
      case "infected":
        if (p.team !== CLEAN) break;
        if (enemy) enemy.kos += Math.round(G.infectPoints) - 1;
        this.infect(id, p, enemy ? by : "");
        for (const [, q] of this.members(CLEAN)) q.kos += Math.round(G.outlivePoints);
        break;
      case "tags":
        if (enemy) {
          const t = new Tag();
          Object.assign(t, { x: p.x, y: p.y, z: floorAt(sim.solids(), p.x, p.y, p.z, 0.2, 0.4), team: p.team, owner: id, left: G.tagLife });
          s.tags.set(`g${this.nextTag++}`, t);
        }
        break;
      case "battle": s.scores[p.team] = Math.max(0, (s.scores[p.team] ?? 0) - 1); break;
    }
  }
  /** Another kit in the middle of a life. What you were waiting for goes on. */
  private wear(p: Player, kit: string): void {
    const { dashCd } = p;
    p.kit = kit;
    this.sim.outfit(p);
    p.dashCd = dashCd;
  }
  private infect(id: string, p: Player, by: string): void {
    p.team = SICK;
    this.sim.emit({ k: "infected", id, by });
  }

  // ---------------------------------------------------------------- while it goes on

  tick(dt: number): void {
    if (!this.on || this.s.phase !== "playing") return;
    if (this.kind === "infected") this.stepInfection(dt);
    if (this.s.zones.size) this.stepZones(dt);
    if (this.s.flags.size) this.stepFlags(dt);
    if (this.s.tags.size) this.stepTags(dt);
  }

  private stepInfection(_dt: number): void {
    const { s, G, sim } = this, clean = this.members(CLEAN), sick = this.members(SICK);
    if (!sick.length && s.timer >= G.infectAfter && clean.length > 1) {
      for (let n = Math.max(1, Math.floor(clean.length / G.infectOneIn)); n > 0; n--) {
        const [[id, p]] = clean.splice(Math.floor(sim.rng() * clean.length), 1);
        this.infect(id, p, "");
        if (p.alive) { this.wear(p, "infected"); p.hp = p.maxHp; }
      }
      return;
    }
    // Nobody can hide until the end.
    if (sick.length && (clean.length <= G.huntBelow || (sim.mode.timeLimit > 0 && s.timer > sim.mode.timeLimit - G.huntLast))) sick[0][1].uav = Math.max(sick[0][1].uav, 0.3);
  }

  /** The teams that stand in a zone, with how many. */
  private inside(z: Zone): Map<number, Player[]> {
    const here = new Map<number, Player[]>();
    for (const p of this.s.players.values()) if (p.alive && p.inGame && Math.hypot(p.x - z.x, p.y - z.y) < z.r && Math.abs(p.z - z.z) < 1.7) { const list = here.get(p.team); if (list) list.push(p); else here.set(p.team, [p]); }
    return here;
  }
  private stepZones(dt: number): void {
    const { s, G, sim } = this, hill = this.kind === "hill";
    if (hill) this.moveHill();
    for (const [n, z] of s.zones) {
      if (!z.on) continue;
      const here = this.inside(z), [team, who] = here.size === 1 ? [...here][0] : [0, []], fight = here.size > 1;
      if (z.fight !== fight) z.fight = fight;
      if (hill) {
        if (z.team !== team) z.team = team;
        if (team) this.earn(team, dt / G.hillEvery);
        continue;
      }
      if (fight) continue;
      if (!team || team === z.team) { if (z.take > 0) { z.take = Math.max(0, z.take - dt / G.zoneTake); if (!z.take) z.by = 0; } continue; }
      const step = ((1 + (Math.min(who.length, G.zoneMost) - 1) * G.zoneHelp) * dt) / G.zoneTake;
      if (z.by !== team) { z.take -= step; if (z.take <= 0) { z.take = 0; z.by = team; } continue; }
      z.take = Math.min(1, z.take + step);
      if (z.take < 1) continue;
      const from = z.team;
      z.team = from ? 0 : team;
      z.take = 0;
      if (!from) z.by = 0;
      for (const p of who) p.kos += from ? 0 : Math.round(G.zonePoints);
      sim.emit({ k: "zone", n, team: z.team, from, x: z.x, y: z.y, z: z.z });
    }
    if (hill) return;
    const have = Array.from({ length: sim.teams + 1 }, (_, t) => [...s.zones.values()].filter((z) => z.team === t).length), most = Math.max(...have.slice(1));
    for (let t = 1; t <= sim.teams; t++) if (this.kind === "zones") this.earn(t, (have[t] * dt) / G.zoneEvery); else this.earn(t, (-(most - have[t]) * dt) / G.bleed);
  }
  /** Points come in parts, and the score only shows whole ones. */
  private earn(team: number, much: number): void {
    const s = this.s, now = (this.due.get(team) ?? 0) + much, whole = Math.trunc(now + Math.sign(now) * 1e-6);
    this.due.set(team, now - whole);
    if (whole) s.scores[team] = Math.max(0, (s.scores[team] ?? 0) + whole);
  }
  private moveHill(): void {
    const { s, G } = this, all = [...s.zones], order = this.route.filter((i) => i < all.length), at = order[Math.floor(s.timer / G.hillMove + 1e-6) % Math.max(1, order.length)];
    if (!all[at] || all[at][1].on) return;
    for (const [, z] of all) if (z.on) { z.on = z.fight = false; z.team = 0; }
    const z = all[at][1];
    z.on = true;
    if (s.phase === "playing") this.sim.emit({ k: "hill", x: z.x, y: z.y, z: z.z });
  }

  private carried(id: string): [string, Flag] | undefined { return [...this.s.flags].find(([, f]) => f.by === id); }
  /** Where a flag is, also while somebody runs with it. */
  private flagAt(f: Flag): Place3 { return this.s.players.get(f.by) ?? f; }
  private tell(what: "taken" | "dropped" | "back" | "scored", id: string, team: string, f: Flag): void { this.sim.emit({ k: "flag", what, id, team: Number(team), x: f.x, y: f.y, z: f.z }); }
  private bringHome(t: string, f: Flag): void { Object.assign(f, { ...this.homes.get(t)!, home: true, by: "", left: 0 }); }
  private drop(id: string, p: Player): void {
    const held = this.carried(id);
    if (!held) return;
    const [t, f] = held;
    Object.assign(f, { x: p.x, y: p.y, z: floorAt(this.sim.solids(), p.x, p.y, p.z, 0.2, 0.4), by: "", home: false, left: this.G.flagBack });
    this.tell("dropped", id, t, f);
  }
  private stepFlags(dt: number): void {
    const { s, G, sim } = this;
    for (const [t, f] of s.flags) {
      if (f.by) { const p = s.players.get(f.by); if (!p?.inGame || !p.alive) { this.bringHome(t, f); this.tell("back", "", t, f); } continue; }
      if (!f.home && (f.left -= dt) <= 0) { this.bringHome(t, f); this.tell("back", "", t, f); }
      for (const [id, p] of s.players) {
        if (!p.alive || !p.inGame || Math.hypot(p.x - f.x, p.y - f.y) > G.flagReach || Math.abs(p.z - f.z) > 1.6) continue;
        if (p.team !== Number(t)) {
          if (this.carried(id)) continue;
          f.by = id; f.home = false; f.left = 0; p.shield = 0;
          this.tell("taken", id, t, f);
          break;
        }
        if (!f.home) { this.bringHome(t, f); p.kos++; this.tell("back", id, t, f); break; }
        const held = this.carried(id);
        if (!held) continue;
        this.bringHome(...held);
        p.kos += Math.round(G.flagPoints);
        s.scores[p.team]++;
        this.tell("scored", id, held[0], f);
        if (sim.mode.koTarget <= s.scores[p.team]) return;
      }
    }
  }

  private stepTags(dt: number): void {
    const { s, G, sim } = this;
    for (const [key, t] of [...s.tags]) {
      if ((t.left -= dt) <= 0) { s.tags.delete(key); continue; }
      for (const [id, p] of s.players) {
        if (!p.alive || !p.inGame || Math.hypot(p.x - t.x, p.y - t.y) > G.flagReach || Math.abs(p.z - t.z) > 1.6) continue;
        const own = p.team === t.team;
        if (!own) { s.scores[p.team]++; p.kos++; }
        s.tags.delete(key);
        sim.emit({ k: "tag", id, own, x: t.x, y: t.y, z: t.z });
        break;
      }
    }
  }

  // ---------------------------------------------------------------- the end

  /** Like Match.forced: who wins now, "" while nobody may win, "nobody" for a draw, or undefined for the usual rules. */
  forced(): string | undefined {
    const { s, sim } = this, mode = sim.mode, late = mode.timeLimit > 0 && s.timer >= mode.timeLimit;
    if (!this.on) return undefined;
    if (this.kind === "lastball") {
      const all = [...s.players].filter(([, p]) => p.inGame), left = all.filter(([, p]) => p.alive || p.lives > 0);
      if (left.length === 1 && all.length > 1) return left[0][0];
      if (!left.length && all.length) return this.gone.at(-1) ?? "nobody";
      if (!late) return "";
      // Whoever was careful wins, and otherwise whoever splatted most.
      const worth = ([, p]: [string, Player]) => p.lives * 1000 + p.kos, [a, b] = left.sort((x, y) => worth(y) - worth(x));
      return !b || worth(a) > worth(b) ? a[0] : s.timer >= mode.timeLimit + mode.overtime ? "nobody" : "";
    }
    if (this.kind === "infected") {
      const clean = this.members(CLEAN), sick = this.members(SICK);
      if (sick.length && !clean.length) return sick[0][0];
      if (!late) return "";
      if (sick.length && !this.paid) for (const [, p] of clean) p.kos += Math.round(this.G.survivePoints);
      this.paid = true;
      return clean[0]?.[0] ?? "nobody";
    }
    if (!scoresByTeam(mode)) return undefined;
    const list = Array.from({ length: sim.teams }, (_, i) => ({ team: i + 1, n: s.scores[i + 1] ?? 0 })).sort((a, b) => b.n - a.n), ahead = list[0].n > list[1].n;
    const over = this.kind === "battle" ? list.at(-1)!.n <= 0 : list[0].n >= mode.koTarget;
    if (!over && !late) return "";
    if (ahead) return this.members(list[0].team)[0]?.[0] ?? "nobody";
    return over || s.timer >= mode.timeLimit + mode.overtime ? "nobody" : "";
  }
  /** Some modes know better who came where than the splats do. */
  rank(r: MatchResult): MatchResult {
    if (this.kind === "infected") {
      // Nearly everybody ends up on the same side, so the points decide.
      const players = r.players.map((p) => ({ ...p, team: 0, place: 1 + r.players.filter((o) => o.score > p.score).length })).sort((a, b) => a.place - b.place);
      return { ...r, teams: false, players };
    }
    if (this.kind === "lastball") {
      const worth = (id: string) => { const p = this.s.players.get(id), i = this.gone.indexOf(id); return i >= 0 ? i : 1000 + (p?.wins ?? 0) * 1e6 + (p?.lives ?? 0) * 1000 + (p?.kos ?? 0); };
      const players = r.players.map((p) => ({ ...p, place: 1 + r.players.filter((o) => worth(o.id) > worth(p.id)).length })).sort((a, b) => a.place - b.place);
      return { ...r, players };
    }
    return r;
  }

  // ---------------------------------------------------------------- coming back

  /** Where every team came back last. */
  private seats = new Map<number, Spot[]>();
  /**
   * A team keeps coming back in the same place, so that both teams know where to expect each other. Only when enemies get there it moves:
   * to the place that is furthest from them, and rather close to teammates. Never to where the other team comes back.
   */
  private seat(p: Player): Spot[] | null {
    const { sim } = this, f = sim.field, safe = this.G.homeSafe, home = f.starts[p.team] ?? [];
    if (!f.havens.length || !home.length || !safe || this.s.phase !== "playing") return null;
    const live = [...this.s.players.values()].filter((q) => q !== p && q.alive && q.inGame), foes = live.filter((q) => !sim.sameTeam(p, q)), mates = live.filter((q) => sim.sameTeam(p, q));
    const far = (spots: Spot[], who: Player[]) => Math.min(60, ...who.flatMap((q) => spots.map((s) => Math.hypot(q.x - s.x, q.y - s.y)))), now = this.seats.get(p.team) ?? home;
    if (far(now, foes) >= safe) return now;
    const theirs = f.starts.flatMap((_, t) => (t && t !== p.team && t <= sim.teams ? [this.seats.get(t) ?? f.starts[t]] : [])), free = [...f.starts.slice(1, sim.teams + 1), ...f.havens].filter((g) => g.length && !theirs.includes(g));
    const worth = (g: Spot[]) => far(g, foes) - (mates.length ? far(g, mates) * 0.3 : 0), best = free.reduce((a, b) => (worth(b) > worth(a) ? b : a), now);
    this.seats.set(p.team, best);
    return best;
  }
  /** Where a team can come back besides home: in Big Battle around the checkpoints that it has, and where nobody fights. */
  bases(p: Player): Spot[] | null {
    // A flag needs a home that stays where it is.
    if (this.on && this.atHome && !["battle", "flags"].includes(this.kind)) return this.seat(p);
    if (!this.on || this.kind !== "battle" || this.s.phase !== "playing") return null;
    const { s, sim } = this, mine = [...s.zones.values()].filter((z) => z.team === p.team && !z.fight && !z.by && ![...s.players.values()].some((q) => q.alive && !sim.sameTeam(p, q) && Math.hypot(q.x - z.x, q.y - z.y) < 15));
    const z = mine[Math.floor(sim.rng() * (mine.length + 1))];
    if (!z) return null;
    const near = sim.field.open.filter((o) => { const d = Math.hypot(o.x - z.x, o.y - z.y); return d > z.r + 1 && d < 13; });
    return near.length > 3 ? near : null;
  }

  // ---------------------------------------------------------------- for the bots

  /** Runs with a flag, so nothing else matters. */
  hurry(id: string): boolean { return this.on && !!this.s.flags.size && !!this.carried(id); }
  /** What is worth going to for this bot. `mood` is a number from 0 to 1 that stays the same for a while, so that they don't all do the same. */
  wishes(id: string, p: Player, mood: number): Wish[] {
    const out: Wish[] = [], { s, sim } = this;
    if (!this.on || s.phase !== "playing") return out;
    let i = 0;
    for (const z of s.zones.values()) {
      if (!z.on) continue;
      const taste = ((mood * 7.3 + i++ * 0.37) % 1) * 1.1, ours = z.team === p.team, hot = this.kind === "hill";
      out.push({ x: z.x, y: z.y, z: z.z, r: z.r * 0.85, worth: hot ? 3.2 : ours ? (z.fight || (z.by && z.by !== p.team) ? 2.4 : 0.1) + taste * 0.5 : 2.2 + taste });
    }
    if (s.flags.size) {
      const mine = this.carried(id), guard = mood < 0.35;
      for (const [t, f] of s.flags) {
        const own = Number(t) === p.team, at = this.flagAt(f);
        if (mine) { if (own) { const home = this.homes.get(t)!; out.push({ ...home, r: 1.1, worth: 12 }); } continue; }
        if (f.by && !own && sim.sameTeam(p, s.players.get(f.by) ?? p)) { out.push({ x: at.x, y: at.y, z: at.z, r: 5, worth: 1.6 }); continue; }
        // Your own flag on the ground, or walking away, matters more than theirs.
        out.push({ x: at.x, y: at.y, z: at.z, r: own && f.home ? 9 : 1.1, worth: own ? (f.home ? (guard ? 2.2 : 0) : 3.6) : guard ? 0.6 : 3 });
      }
    }
    for (const t of s.tags.values()) { const d = Math.hypot(t.x - p.x, t.y - p.y); if (d < 26) out.push({ x: t.x, y: t.y, z: t.z, r: 1.1, worth: (p.team === t.team ? 1.8 : 2.8) - d * 0.03 }); }
    return out;
  }
}

import type { Achievement, Achievements, Memo, Progress, Standing } from "../shared/achievements.ts";
import type { Game } from "../shared/game.ts";
import type { MatchResult } from "../shared/result.ts";
import type { Store } from "../shared/store.ts";
import { isPlayerId } from "./player.ts";

/**
 * Notices achievements in one game. What people do in a round is handed over when that round is over. Of a round that is
 * stopped, only what has to be done many times still counts. Somebody who earns something new gets it at once, unless that would give a secret away.
 */
export class Watcher {
  private list: Map<string, Achievement>;
  private memos = new Map<string, Memo>();
  private round = new Map<string, Progress>();
  private match = -1;
  /** Who was there when the match started. */
  private there = new Set<string>();
  /** How far everybody is, from the front door. Without it, everything waits for the end of the round. */
  private standings = new Map<string, Standing>();
  /** Somebody earned something new in the middle of a round. Not set in games with a secret. */
  onEarned?: (p: Progress) => void;
  /** Achievements that can't be earned in this match, because of a setting. */
  private spoiled = new Set<string>();
  /** The built-in settings. */
  private normal: Record<string, Record<string, Record<string, unknown>>>;
  constructor(list: Achievements, store: Store<any>) { this.list = new Map(Object.entries(list)); this.normal = store.defaultContent(); }

  /** A round starts. Returns what still counts of the one before, if that was stopped. */
  start(sim: Game<any>): Progress[] {
    const left = this.stop();
    if (this.match !== sim.matchId) {
      this.match = sim.matchId;
      this.memos.clear();
      this.spoiled.clear();
      this.there = new Set([...sim.state.players].filter(([, p]) => p.inGame).map(([id]) => id));
    }
    this.check(sim);
    return left;
  }
  /** Call after changing settings. Putting one back does not help until the next match. */
  check(sim: Game<any>): void {
    // Only the mode and level that are being played matter.
    const playing: Record<string, string> = { modes: sim.state.mode, levels: sim.state.level };
    const changed = (setting: string) => {
      const [group, key] = setting.split(".");
      // Whatever people made themselves has nothing to compare it with, so it counts as normal.
      return Object.entries(this.normal[group]).some(([id, e]) => id === (playing[group] ?? id) && sim.content[group][id][key] !== e[key]);
    };
    for (const [id, a] of this.list) if (a.spoiledBy?.some(changed)) this.spoiled.add(id);
  }
  /** The front door tells how far somebody is. */
  know(player: string, standing: Standing): void { this.standings.set(player, standing); }
  /** Something happened. */
  see(f: { k: string }, sim: Game<any>): void {
    if (sim.state.phase !== "playing") return;
    for (const [id, a] of this.list) {
      const on = a.on?.[f.k];
      if (on) this.attempt(id, () => { for (const player of [on(f, sim, this.memo(id)) || []].flat()) this.add(id, a, player, sim); });
    }
  }
  /** Somebody won the match. */
  result(r: MatchResult, sim: Game<any>): void {
    for (const [id, a] of this.list) if (a.result) this.attempt(id, () => {
      for (const p of r.players) if (this.there.has(p.id) && a.result!(p, r, sim, this.memo(id))) this.add(id, a, p.id, sim);
    });
  }
  /** The round is over: what everybody did in it. */
  end(): Progress[] {
    return this.take(() => true);
  }
  /** The round was stopped: only what has to be done many times still counts. */
  stop(): Progress[] {
    const all = this.take((p) => p.goal > 1);
    this.round.clear();
    return all;
  }
  /** The round goes on: what has to be done many times, as far as nobody learns anything new from it. */
  soFar(): Progress[] {
    return this.take((p) => p.goal > 1 && !this.list.get(p.id)?.late && this.standings.has(p.player));
  }
  /** Hands these over, so they never count twice. */
  private take(which: (p: Progress) => boolean): Progress[] {
    const all = [...this.round].filter(([, p]) => which(p));
    for (const [key] of all) this.round.delete(key);
    const good = all.map(([, p]) => p).filter((p) => !this.spoiled.has(p.id));
    for (const p of good) this.stand(p);
    return good;
  }
  /** Adds this to what we know. */
  private stand({ player, id, times, goal }: Progress): void {
    const all = this.standings.get(player);
    if (!all) return;
    const s = all[id] ??= { times: 0, earned: false };
    s.times += times;
    s.earned ||= s.times >= goal;
  }

  private memo(id: string): Memo {
    let m = this.memos.get(id);
    if (!m) this.memos.set(id, m = new Map());
    return m;
  }
  /** Bots and people without a code earn nothing. */
  private add(id: string, a: Achievement, player: string, sim: Game<any>): void {
    if (!isPlayerId(player)) return;
    const key = `${player} ${id}`, before = this.round.get(key), p = sim.state.players.get(player);
    const now: Progress = before ?? { player, name: p?.name ?? "Player", color: p?.color ?? 0, id, title: a.name, about: a.about, times: 0, goal: a.goal ?? 1 };
    now.times++;
    this.round.set(key, now);
    const known = this.standings.get(player), s = known?.[id];
    if (!this.onEarned || a.late || !known || s?.earned || this.spoiled.has(id) || sim.state.phase !== "playing" || (s?.times ?? 0) + now.times < now.goal) return;
    this.round.delete(key);
    this.stand(now);
    this.onEarned(now);
  }
  /** A mistake in an achievement must never stop a game, so that one is switched off. */
  private attempt(id: string, act: () => void): void {
    try { act(); }
    catch (e) { this.list.delete(id); console.warn(`  Achievement "${id}" does not work and is off until the game restarts`, e); }
  }
}

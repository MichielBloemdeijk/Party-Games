import { compare } from "../shared/fair.ts";
import type { Memo } from "../shared/achievements.ts";
import type { Game } from "../shared/game.ts";
import type { MatchResult } from "../shared/result.ts";
import type { GameStats, MatchRow, Stat, Tallied } from "../shared/stats.ts";
import type { Store } from "../shared/store.ts";
import { isPlayerId } from "./player.ts";

/** Counts what people do in one match, and whether its settings were normal enough to compare it with other matches. */
export class Tally {
  private game?: GameStats;
  /** A game outside this round can have teams of its own. */
  allies: string[][] = [];
  onRival?: (by: string, id: string, what: string) => void;
  private list: Map<string, Stat>;
  private store: Store<any>;
  private normal: object;
  private match = -1;
  private fair: Tallied["fair"] = 2;
  private memos = new Map<string, Memo>();
  private counts = new Map<string, Map<string, number>>();
  private combat = new Map<string, { kills: number; deaths: number }>();
  table?: MatchRow[];
  private beaten = new Map<string, [by: string, id: string, times: number]>();
  /** How many people somebody took out since they were taken out themselves. */
  private streaks = new Map<string, number>();
  constructor(game: GameStats | undefined, store: Store<any>) { this.game = game; this.list = new Map(Object.entries(game?.list ?? {})); this.store = store; this.normal = store.defaultContent(); }

  /** A round starts. */
  start(sim: Game<any>): void {
    this.table = undefined;
    if (this.match !== sim.matchId) {
      this.match = sim.matchId;
      this.fair = 2;
      for (const m of [this.memos, this.counts, this.beaten, this.streaks, this.combat]) m.clear();
    }
    this.check(sim);
  }
  /** Call after changing settings. Putting one back does not help until the next match. */
  check(sim: Game<any>): void {
    const { odd, exact } = compare(this.store, this.normal, sim.content, sim.state.mode);
    this.fair = Math.min(this.fair, odd.length ? 0 : exact ? 2 : 1) as Tallied["fair"];
  }
  /** Something happened. */
  see(f: { k: string }, sim: Game<any>, visible = true): void {
    if (sim.state.phase !== "playing") return;
    const ko = this.game?.ko.on[f.k];
    if (ko) this.attempt("ko", () => { const r = ko(f, sim, this.memo("ko")); if (r) this.beat(r.by, r.id, sim, visible); });
    for (const [id, stat] of this.list) {
      const on = stat.on?.[f.k];
      if (on) this.attempt(id, () => {
        const points = on(f, sim, this.memo(id));
        if (!points) return;
        if (typeof points === "string" || Array.isArray(points)) for (const p of [points].flat()) this.add(p, id, 1);
        else for (const [p, n] of Object.entries(points)) this.add(p, id, n, stat.highest);
      });
    }
  }
  /** Somebody won the match: everything that was counted in it. */
  result(r: MatchResult, sim: Game<any>): Tallied {
    if (this.game?.matchTable) this.table = r.players.map(({ id, name, bot, team, place, score, wins }) =>
      ({ id, name, bot, team, place, score, wins, ...this.totals(id) }));
    for (const [id, stat] of this.list) if (stat.result) this.attempt(id, () => { for (const p of r.players) this.add(p.id, id, stat.result!(p, r, sim, this.memo(id)), stat.highest); });
    return { fair: this.fair, stats: Object.fromEntries([...this.counts].map(([p, all]) => [p, Object.fromEntries(all)])), beaten: [...this.beaten.values()] };
  }

  private totals(id: string) {
    let n = this.combat.get(id);
    if (!n) this.combat.set(id, n = { kills: 0, deaths: 0 });
    return n;
  }
  private beat(by: string, id: string, sim: Game<any>, visible: boolean): void {
    const p = sim.state.players.get(id), from = sim.state.players.get(by);
    if (!p) return;
    if (this.game?.matchTable) {
      this.totals(id).deaths++;
      if (from && !sim.sameTeam(from, p)) this.totals(by).kills++;
    }
    // Only the saved leaderboards exclude bots on both sides.
    if (p.bot) return;
    this.streaks.delete(id);
    if (from?.bot) return;
    this.add(id, "out", 1);
    if (!from || !isPlayerId(id) || sim.sameTeam(from, p) || this.allies.some((group) => group.includes(id) && group.includes(by))) return;
    const pair = this.beaten.get(`${by} ${id}`) ?? [by, id, 0], streak = (this.streaks.get(by) ?? 0) + 1;
    pair[2]++;
    if (isPlayerId(by)) {
      this.beaten.set(`${by} ${id}`, pair);
      if (visible && from.inGame && p.inGame && !sim.state.practice && !sim.waiting && sim.mode.winBy !== "none") this.onRival?.(by, id, this.game!.ko.name);
    }
    this.streaks.set(by, streak);
    this.add(by, "ko", 1);
    this.add(by, "streak", streak, true);
  }
  private add(player: string, stat: string, n: number, highest = false): void {
    if (!isPlayerId(player) || !n || !Number.isFinite(n)) return;
    let all = this.counts.get(player);
    if (!all) this.counts.set(player, all = new Map());
    const before = all.get(stat);
    all.set(stat, highest ? Math.max(before ?? n, n) : (before ?? 0) + n);
  }
  private memo(id: string): Memo {
    let m = this.memos.get(id);
    if (!m) this.memos.set(id, m = new Map());
    return m;
  }
  /** A mistake in a stat must never stop a game, so that one is switched off. */
  private attempt(id: string, act: () => void): void {
    try { act(); }
    catch (e) {
      if (id === "ko") this.game = undefined; else this.list.delete(id);
      console.warn(`  Stat "${id}" does not work and is off until the game restarts`, e);
    }
  }
}

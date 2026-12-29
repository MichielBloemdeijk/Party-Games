import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { DatabaseSync } from "node:sqlite";
import type { Listing, Progress, Standing } from "../shared/achievements.ts";
import type { News, PlayerResult, Report, SavedPlayer } from "../shared/result.ts";
import type { BoardQuery, Boards, StatInfo } from "../shared/stats.ts";
import { Accounts } from "./accounts.ts";
import { ACROSS, measure } from "./across.ts";
import { Leaderboards } from "./boards.ts";
import { tables } from "./games.ts";
import { nightOf } from "./night.ts";
import { Rivalries } from "./rivals.ts";
import { isPlayerId } from "./player.ts";

export interface PlayedMatch { id: number; game: string; mode: string; level: string; ended: string; seconds: number; teams: boolean; tuned: boolean; players: PlayerResult[] }

/** What somebody is called who never chose a name. */
const NOBODY = "Player";

/** A stand-in bot keeps its owner's seat id so War can hand it back. Only the person earns credit. */
const countsForPlayer = (p: PlayerResult) => !p.bot && isPlayerId(p.id);

/** An achievement as the list in the menu shows it. */
export type Earnable = Pick<Progress, "id" | "title" | "about" | "goal">;

/** Everybody who ever played, every finished match with its stats, and all achievements, in one file. Only the front door uses it, games send reports. */
export class History {
  private db: DatabaseSync;
  private leaderboards: Leaderboards;
  private rivalries: Rivalries;
  readonly accounts: Accounts;
  constructor(file: string) {
    if (file !== ":memory:") mkdirSync(dirname(file), { recursive: true });
    this.db = new DatabaseSync(file);
    // Two copies of the games may use the same file.
    this.db.exec(`PRAGMA journal_mode = WAL; PRAGMA synchronous = NORMAL; PRAGMA busy_timeout = 2000;
      CREATE TABLE IF NOT EXISTS players (id TEXT PRIMARY KEY, name TEXT NOT NULL, skin TEXT NOT NULL, color INTEGER NOT NULL, classes TEXT NOT NULL DEFAULT '{}', seen TEXT NOT NULL) STRICT;
      CREATE TABLE IF NOT EXISTS matches (id INTEGER PRIMARY KEY, game TEXT NOT NULL, mode TEXT NOT NULL, level TEXT NOT NULL, ended TEXT NOT NULL, seconds REAL NOT NULL, teams INTEGER NOT NULL, tuned INTEGER NOT NULL) STRICT;
      CREATE INDEX IF NOT EXISTS matches_ended ON matches (ended);
      CREATE TABLE IF NOT EXISTS broken_pacts (match INTEGER NOT NULL REFERENCES matches, attackers TEXT NOT NULL, defenders TEXT NOT NULL, cost INTEGER NOT NULL) STRICT;
      CREATE INDEX IF NOT EXISTS broken_pacts_match ON broken_pacts (match);
      -- player is empty for bots. name is what they were called then.
      CREATE TABLE IF NOT EXISTS results (match INTEGER NOT NULL REFERENCES matches, player TEXT, name TEXT NOT NULL, bot INTEGER NOT NULL, team INTEGER NOT NULL, place INTEGER NOT NULL, score REAL NOT NULL, wins INTEGER NOT NULL, falls INTEGER NOT NULL) STRICT;
      CREATE INDEX IF NOT EXISTS results_match ON results (match);
      CREATE INDEX IF NOT EXISTS results_player ON results (player);
      -- times is counted over all matches. earned is when somebody got the achievement, or empty.
      CREATE TABLE IF NOT EXISTS achievements (player TEXT NOT NULL, game TEXT NOT NULL, achievement TEXT NOT NULL, times INTEGER NOT NULL, earned TEXT, PRIMARY KEY (player, game, achievement)) STRICT;
      -- Who tried what kind of game before playing it. name is what they were called then.
      CREATE TABLE IF NOT EXISTS practised (player TEXT NOT NULL, name TEXT NOT NULL, game TEXT NOT NULL, kind TEXT NOT NULL, PRIMARY KEY (player, game, kind)) STRICT;`);
    this.leaderboards = new Leaderboards(this.db);
    this.rivalries = new Rivalries(this.db);
    this.accounts = new Accounts(this.db);
  }

  /** Keeps what a game reports, and answers when that is news for the players. A problem here must never stop a game. */
  add(r: Report): News | undefined {
    try {
      if (r.k === "player") { this.player(r); return { k: "standing", game: r.game, player: r.id, list: this.standing(r.id, r.game) }; }
      else if (r.k === "learned") this.db.prepare("INSERT OR IGNORE INTO practised VALUES (?, ?, ?, ?)").run(r.player, r.name, r.game, r.kind);
      else if (r.k === "rival") return this.together(() => this.rivalries.hit(r));
      else if (r.k === "stopped") this.leaderboards.stopped(r.player, r.game, r.mode);
      else {
        const list = r.k === "match" ? this.across(r, this.match(r)) : this.progress(r);
        if (list.length) return { k: "earned", game: r.game, list };
      }
    } catch (e) { console.warn("  Could not save a result", e); }
  }
  /** The same, and also tells who moved up on the leaderboard. */
  report(r: Report): News[] {
    try {
      const before = r.k === "match" ? this.leaderboards.places(r.game) : null, news = [this.add(r) ?? []].flat();
      if (r.k === "player") { const game = tables[r.game] ?? r.game; news.push({ k: "knows", game, player: r.id, kinds: this.knows(r.id, r.name, game) }); }
      if (r.k === "player" && r.collection) {
        this.collectors.add(r.game);
        this.share(r.id, [r.game]);
      } else if (this.collectors.size && news[0]?.k === "earned") {
        for (const id of new Set(news[0].list.map((p) => p.player))) this.share(id, this.collectors);
      }
      if (r.k !== "match" || !before) return news;
      const now = this.leaderboards.places(r.game), list = r.result.players.filter(countsForPlayer).map((p) => ({ player: p.id, place: now.get(p.id) ?? 0, before: before.get(p.id) ?? 0 }));
      const up = list.filter((p) => p.place && (!p.before || p.place < p.before));
      return up.length ? [...news, { k: "ranked", game: r.game, list: up }] : news;
    } catch (e) { console.warn("  Could not work out the leaderboard", e); return []; }
  }
  /** A game can keep running in another tab while its player earns something elsewhere. */
  onCollection?: (n: Extract<News, { k: "collection" }>) => void;
  private collectors = new Set<string>();
  private share(player: string, games: Iterable<string>): void {
    if (!this.onCollection || !isPlayerId(player)) return;
    const rows = this.db.prepare("SELECT game, achievement FROM achievements WHERE player = ? AND earned IS NOT NULL ORDER BY earned, game, achievement").all(player);
    const list = rows.map((r) => ({ game: String(r.game), id: String(r.achievement) }));
    for (const game of games) this.onCollection({ k: "collection", game, player, list });
  }
  /** What somebody practised in a game. The same name on another device is the same person, unless they never chose one. */
  private knows(player: string, name: string, game: string): string[] {
    return this.db.prepare("SELECT DISTINCT kind FROM practised WHERE game = ? AND (player = ? OR lower(name) = ?)").all(game, player, name === NOBODY ? "" : name.toLowerCase()).map((r) => String(r.kind));
  }
  private nameOf(player: string): string { return String(this.db.prepare("SELECT name FROM players WHERE id = ?").get(player)?.name ?? NOBODY); }
  practised(player: string, game: string): string[] { return this.knows(player, this.nameOf(player), game); }
  /** Somebody wants to practise this game again, as if it were the first time. */
  again(player: string, game: string): News {
    const name = this.nameOf(player);
    this.db.prepare("DELETE FROM practised WHERE game = ? AND (player = ? OR lower(name) = ?)").run(game, player, name === NOBODY ? "" : name.toLowerCase());
    return { k: "knows", game, player, kinds: [], all: true };
  }
  rivals(player: string) { return this.rivalries.show(player); }
  boards(q: BoardQuery, player: string, games: Record<string, StatInfo>): Boards { return this.leaderboards.show(q, player, games); }
  /** All of it or nothing. */
  private together<T>(act: () => T): T {
    this.db.exec("BEGIN IMMEDIATE");
    try { const out = act(); this.db.exec("COMMIT"); return out; }
    catch (e) { this.db.exec("ROLLBACK"); throw e; }
  }
  private player(r: Extract<Report, { k: "player" }>): void {
    this.db.prepare(`INSERT INTO players VALUES (:id, :name, :skin, :color, json_object(:game, :cls), :seen)
      ON CONFLICT DO UPDATE SET name = excluded.name, skin = excluded.skin, color = excluded.color, seen = excluded.seen, classes = json_patch(classes, excluded.classes)`)
      .run({ id: r.id, name: r.name, skin: r.skin, color: r.color, game: r.game, cls: r.cls, seen: new Date().toISOString() });
    if (r.name !== NOBODY) this.accounts.renamed(r.id, r.name);
  }
  private match({ game, tuned, result: m, tally }: Extract<Report, { k: "match" }>): number {
    return this.together(() => {
      const { lastInsertRowid: id } = this.db.prepare("INSERT INTO matches (game, mode, level, ended, seconds, teams, tuned, fair) VALUES (?, ?, ?, ?, ?, ?, ?, ?)")
        .run(game, m.mode, m.level, new Date().toISOString(), Math.round(m.seconds), Number(m.teams), Number(tuned), tally?.fair ?? null);
      const add = this.db.prepare("INSERT INTO results VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)");
      for (const p of m.players) add.run(id, countsForPlayer(p) ? p.id : null, p.name, Number(p.bot), p.team, p.place, p.score, p.wins, p.falls);
      const took = this.db.prepare("INSERT INTO took VALUES (?, ?, ?, ?, ?, ?, ?)");
      for (const p of m.players) if (countsForPlayer(p) && p.came !== undefined) took.run(id, p.id, p.name, p.team, p.came, 1 - p.came, 0);
      for (const p of m.left ?? []) if (isPlayerId(p.id)) took.run(id, p.id, p.name, p.team, p.came, p.stayed, p.out ? 2 : 1);
      const stat = this.db.prepare("INSERT INTO stats VALUES (?, ?, ?, ?)"), beaten = this.db.prepare("INSERT INTO beaten VALUES (?, ?, ?, ?)");
      for (const [player, all] of Object.entries(tally?.stats ?? {})) for (const [name, n] of Object.entries(all)) stat.run(id, player, name, n);
      for (const b of tally?.beaten ?? []) beaten.run(id, ...b);
      if (Array.isArray(m.betrayals) && m.betrayals.length) {
        const save = this.db.prepare("INSERT INTO broken_pacts VALUES (?, ?, ?, ?)");
        const side = (ids: string[]) => Array.isArray(ids) && ids.every(isPlayerId) ? ids.toSorted().join(" ") : "";
        for (const pact of m.betrayals) {
          if (!Number.isSafeInteger(pact?.cost) || pact.cost < 0) continue;
          const by = side(pact.by), against = side(pact.against);
          if (by && against) save.run(id, by, against, pact.cost);
        }
      }
      if (m.allies?.length) this.rivalries.allies(Number(id), m.allies);
      return Number(id);
    });
  }
  /** Looks for achievements across all games. */
  private across({ result }: Extract<Report, { k: "match" }>, match: number): Progress[] {
    const color = this.db.prepare("SELECT color FROM players WHERE id = ?");
    const list = result.players.filter(countsForPlayer).flatMap((p) => measure(this.db, p.id, match).filter(([, , times]) => times > 0)
      .map(([id, a, times]) => ({ player: p.id, name: p.name, color: Number(color.get(p.id)?.color ?? 0), id, title: a.name, about: a.about, times, goal: a.goal })));
    // These are counted from all matches every time, instead of added up.
    return this.count("", list, "excluded.times");
  }
  /** Returns what somebody has now and did not have before. */
  private progress({ game, list }: Extract<Report, { k: "progress" }>): Progress[] {
    return this.count(game, list, "times + excluded.times");
  }
  private count(game: string, list: Progress[], times: string): Progress[] {
    const count = this.db.prepare(`INSERT INTO achievements (player, game, achievement, times) VALUES (?, ?, ?, ?) ON CONFLICT DO UPDATE SET times = ${times}`);
    const earn = this.db.prepare("UPDATE achievements SET earned = ? WHERE player = ? AND game = ? AND achievement = ? AND earned IS NULL AND times >= ?");
    return this.together(() => list.filter((p) => {
      count.run(p.player, game, p.id, p.times);
      return Number(earn.run(new Date().toISOString(), p.player, game, p.id, p.goal).changes) > 0;
    }));
  }

  private standing(player: string, game: string): Standing {
    const all = this.db.prepare("SELECT achievement, times, earned FROM achievements WHERE player = ? AND game = ?").all(player, game);
    return Object.fromEntries(all.map((a) => [String(a.achievement), { times: Number(a.times), earned: !!a.earned }]));
  }
  /** Everything that can be earned, how far this player is, and who has it. */
  listing(player: string, games: Record<string, Earnable[]>): Listing {
    const who = this.db.prepare("SELECT name FROM achievements JOIN players ON players.id = player WHERE game = ? AND achievement = ? AND earned IS NOT NULL ORDER BY earned");
    const all = { ...games, "": Object.entries(ACROSS).map(([id, a]) => ({ id, title: a.name, about: a.about, goal: a.goal })) };
    return Object.fromEntries(Object.entries(all).map(([game, list]) => {
      const mine = this.standing(player, game);
      return [game, list.map(({ id, ...a }) => ({ ...a, ...(mine[id] ?? { times: 0, earned: false }), who: who.all(game, id).map((p) => String(p.name)) }))];
    }));
  }
  find(id: string): SavedPlayer | null {
    const p = this.db.prepare("SELECT name, skin, color, classes FROM players WHERE id = ?").get(id);
    return p ? { name: String(p.name), skin: String(p.skin), color: Number(p.color), classes: JSON.parse(String(p.classes)), login: this.accounts.loginName(id) } : null;
  }
  /** Somebody who is logged in changed their name outside of a game. */
  rename(id: string, name: string): void {
    if (!this.accounts.has(id)) return;
    this.db.prepare("UPDATE players SET name = ? WHERE id = ?").run(name, id); this.accounts.renamed(id, name);
  }
  /** Only this evening. No codes or player ids leave the server. */
  night(games: Record<string, StatInfo>) { return nightOf(this.db, games, Date.now()); }
  /** The last matches, newest first. */
  matches(limit = 20): PlayedMatch[] {
    const of = this.db.prepare("SELECT * FROM results WHERE match = ? ORDER BY place, score DESC");
    return this.db.prepare("SELECT * FROM matches ORDER BY id DESC LIMIT ?").all(limit).map((m) => ({
      id: Number(m.id), game: String(m.game), mode: String(m.mode), level: String(m.level), ended: String(m.ended), seconds: Number(m.seconds), teams: !!m.teams, tuned: !!m.tuned,
      players: of.all(m.id).map((p) => ({ id: p.bot ? "" : String(p.player ?? ""), name: String(p.name), bot: !!p.bot, team: Number(p.team), place: Number(p.place), score: Number(p.score), wins: Number(p.wins), falls: Number(p.falls) })),
    }));
  }
  close(): void { this.db.close(); }
}

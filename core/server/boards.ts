import type { DatabaseSync } from "node:sqlite";
import type { Award, BoardQuery, Boards, Period, Ranked, StatBoard, StatInfo } from "../shared/stats.ts";
import { RULES, UNKNOWN, eveningOf, scoreOf, strengths, type Contest, type Side, type Strength } from "./ranking.ts";

/** Somebody in a finished match. `id` is empty for bots, and for people without a player code. */
interface Took { id: string; name: string; bot: boolean; team: number; place: number; score: number; came: number; left: boolean; out: boolean; stayed: number }
interface Past {
  game: string; mode: string; evening: string; minutes: number; teams: boolean;
  /** No setting that matters was changed, so records count. */
  exact: boolean;
  /** Everybody who was there at the end. */
  end: Took[];
  /** The people for whom this match counts, also when they left. */
  people: Took[];
  /** Left when they could have played on, not for the first time that evening. */
  quit: Took[];
  stats: Map<string, Record<string, number>>;
  beaten: { by: string; victim: string; times: number }[];
  contest: Contest;
}
type Row = Record<string, unknown>;
interface Total { matches: number; exact: number; wins: number; lasts: number; minutes: number; sum: Record<string, number>; best: Record<string, number> }

const LAST = 1e6;
const times = (n: number) => (n === 1 ? "once" : n === 2 ? "twice" : `${n} times`);
const more = <K>(m: Map<K, number>, key: K, n = 1) => m.set(key, (m.get(key) ?? 0) + n);
const list = (names: string[]) => (names.length > 3 ? `${names.slice(0, 2).join(", ")} and ${names.length - 2} others` : names.join(" and "));

/** Leaderboards, stats and awards from all stored matches. Those stay in memory, because this process also passes on what everybody does. */
export class Leaderboards {
  private db: DatabaseSync;
  private past: Past[] = [];
  private seen = 0;
  /** Who left before on the last evening. */
  private leavers = { evening: "", times: new Map<string, number>() };
  private kept = new Map<string, unknown>();
  private keptOn = "";
  constructor(db: DatabaseSync) {
    this.db = db;
    db.exec(`
      -- Every person who took part, also who left. came and stayed are parts of the match. gone: 1 left, 2 left when they could not come back into the match.
      CREATE TABLE IF NOT EXISTS took (match INTEGER NOT NULL REFERENCES matches, player TEXT NOT NULL, name TEXT NOT NULL, team INTEGER NOT NULL, came REAL NOT NULL, stayed REAL NOT NULL, gone INTEGER NOT NULL, PRIMARY KEY (match, player)) STRICT, WITHOUT ROWID;
      CREATE TABLE IF NOT EXISTS stats (match INTEGER NOT NULL REFERENCES matches, player TEXT NOT NULL, stat TEXT NOT NULL, amount REAL NOT NULL, PRIMARY KEY (match, player, stat)) STRICT, WITHOUT ROWID;
      CREATE TABLE IF NOT EXISTS beaten (match INTEGER NOT NULL REFERENCES matches, player TEXT NOT NULL, victim TEXT NOT NULL, times INTEGER NOT NULL, PRIMARY KEY (match, player, victim)) STRICT, WITHOUT ROWID;
      -- Who ended a match before it was decided.
      CREATE TABLE IF NOT EXISTS stopped (player TEXT NOT NULL, game TEXT NOT NULL, mode TEXT NOT NULL, ended TEXT NOT NULL) STRICT;`);
    // Older files don't have this. It is empty for matches from before, and else what Tallied calls fair.
    if (!db.prepare("SELECT 1 FROM pragma_table_info('matches') WHERE name = 'fair'").get()) db.exec("ALTER TABLE matches ADD COLUMN fair INTEGER");
    this.load();
  }

  /** Reads the matches that are new. Another copy of the games may have added some too. */
  private load(): void {
    const all = this.db.prepare("SELECT * FROM matches WHERE id > ? ORDER BY id").all(this.seen);
    if (!all.length) return;
    const of = (table: string) => {
      const by = new Map<number, Row[]>();
      for (const r of this.db.prepare(`SELECT * FROM ${table} WHERE match > ? ORDER BY match`).all(this.seen)) { const id = Number(r.match), l = by.get(id); if (l) l.push(r); else by.set(id, [r]); }
      return (id: number) => by.get(id) ?? [];
    };
    const results = of("results"), took = of("took"), stats = of("stats"), beaten = of("beaten");
    for (const m of all) {
      const id = Number(m.id), past = this.read(m, results(id), took(id), stats(id), beaten(id));
      if (past) this.past.push(past);
      this.seen = id;
    }
    this.kept.clear();
  }
  /** Returns nothing for a match that does not count. */
  private read(m: Row, results: Row[], took: Row[], stats: Row[], beaten: Row[]): Past | null {
    const evening = eveningOf(Date.parse(String(m.ended))), teams = !!m.teams, extra = new Map(took.map((t) => [String(t.player), t]));
    const end = results.map((r): Took => {
      const id = r.bot ? "" : String(r.player ?? "");
      return { id, name: String(r.name), bot: !!r.bot, team: Number(r.team), place: Number(r.place), score: Number(r.score), came: Number(extra.get(id)?.came ?? 0), left: false, out: false, stayed: 1 };
    });
    const gone = took.filter((t) => Number(t.gone)).map((t): Took => ({ id: String(t.player), name: String(t.name), bot: false, team: Number(t.team), place: LAST, score: 0, came: Number(t.came), left: true, out: Number(t.gone) === 2, stayed: Number(t.stayed) }));
    if (this.leavers.evening !== evening) this.leavers = { evening, times: new Map() };
    // Whoever was out for good has just lost. That is no reason to stay and watch.
    const quit = gone.filter((p) => !p.out && p.stayed >= RULES.stayed && more(this.leavers.times, p.id).get(p.id)! > RULES.freeLeaves);
    const people = [...end.filter((p) => p.id && p.came <= RULES.late), ...gone.filter((p) => p.out || quit.includes(p))], counts = new Set(people);
    const sides: Side[] = [];
    if (teams) for (const team of new Set(end.map((p) => p.team))) {
      const all = end.filter((p) => p.team === team);
      // Somebody who came in late helped a little, about like a bot.
      if (all.some((p) => counts.has(p))) sides.push({ ids: all.map((p) => (counts.has(p) ? p.id : "")), place: all[0].place });
    }
    for (const p of people) if (!teams || p.left) sides.push({ ids: [p.id], place: p.place });
    // A team that plays against bots only has no opponents.
    const fair = m.fair === null ? (m.tuned ? 0 : 2) : Number(m.fair);
    if (!fair || new Set(people.map((p) => (teams ? p.team : p.id))).size < 2) return null;
    const amounts = new Map<string, Record<string, number>>();
    for (const s of stats) { const id = String(s.player), all = amounts.get(id) ?? {}; all[String(s.stat)] = Number(s.amount); amounts.set(id, all); }
    return {
      game: String(m.game), mode: String(m.mode), evening, minutes: Number(m.seconds) / 60, teams, exact: fair === 2, end, people, quit, stats: amounts,
      beaten: beaten.map((b) => ({ by: String(b.player), victim: String(b.victim), times: Number(b.times) })), contest: { evening, sides },
    };
  }

  /** Somebody ended a match before it was decided. */
  stopped(player: string, game: string, mode: string): void {
    this.db.prepare("INSERT INTO stopped VALUES (?, ?, ?, ?)").run(player, game, mode, new Date().toISOString());
    this.kept.clear();
  }

  /** Calculates something only once, until there is a new match or a new evening. */
  private once<T>(key: string, make: () => T): T {
    const today = eveningOf(Date.now());
    if (this.keptOn !== today || this.kept.size > 200) { this.kept.clear(); this.keptOn = today; }
    if (!this.kept.has(key)) this.kept.set(key, make());
    return this.kept.get(key) as T;
  }
  private during(period: Period, evening: string): boolean {
    const now = eveningOf(Date.now());
    return period === "all" || (period === "month" ? evening.slice(0, 7) === now.slice(0, 7) : evening === now);
  }
  private pick({ game, mode, period }: BoardQuery): Past[] {
    return this.past.filter((m) => (!game || m.game === game) && (!mode || m.mode === mode) && this.during(period, m.evening));
  }
  private strengths(q: BoardQuery): Map<string, Strength> {
    return this.once(`strength ${q.game} ${q.mode} ${q.period}`, () => strengths(this.pick(q).map((m) => m.contest), q.period === "all"));
  }

  /** Everybody with a score, best first, and then who still needs matches. */
  private ranking(q: BoardQuery): (Omit<Ranked, "name" | "color" | "me"> & { id: string })[] {
    return this.once(`ranking ${q.game} ${q.mode} ${q.period}`, () => {
      const need = RULES.need[q.period];
      let all: { id: string; score: number; matches: number; need: string }[];
      if (q.game) all = [...this.strengths(q)].map(([id, s]) => ({ id, score: scoreOf(s.value), matches: s.matches, need: s.matches < need.matches ? `${s.matches} of ${need.matches} matches` : "" }));
      else {
        // The average of all games that anybody plays, so that somebody who is good at one thing does not win from who is good at everything.
        const games = [...new Set(this.pick(q).map((m) => m.game))].map((game) => this.strengths({ ...q, game, mode: "" }));
        all = [...new Set(games.flatMap((g) => [...g.keys()]))].map((id) => {
          const mine = games.map((g) => g.get(id)), matches = mine.reduce((n, s) => n + (s?.matches ?? 0), 0), played = mine.filter((s) => s).length;
          const missing = [...(matches < need.total ? [`${matches} of ${need.total} matches`] : []), ...(played < need.games ? [`${played} of ${need.games} games`] : [])];
          return { id, matches, score: mine.reduce((n, s) => n + scoreOf(s?.value ?? UNKNOWN), 0) / games.length, need: missing.join(", ") };
        });
      }
      const ranked = all.filter((p) => !p.need).sort((a, b) => b.score - a.score || (a.id < b.id ? -1 : 1));
      return [...ranked.map((p, i) => ({ ...p, place: i + 1 })), ...all.filter((p) => p.need).sort((a, b) => b.matches - a.matches || (a.id < b.id ? -1 : 1)).map((p) => ({ ...p, place: 0 }))];
    });
  }
  /** Who is where in this game, by player id. Without those who have no place yet. */
  places(game: string): Map<string, number> {
    this.load();
    return new Map(this.ranking({ game, mode: "", period: "all" }).filter((p) => p.place).map((p) => [p.id, p.place]));
  }

  private totals(q: BoardQuery): Map<string, Total> {
    return this.once(`totals ${q.game} ${q.mode} ${q.period}`, () => {
      const all = new Map<string, Total>();
      for (const m of this.pick(q)) {
        const worst = Math.max(...m.end.map((p) => p.place), ...(m.people.some((p) => p.left) ? [LAST] : []));
        for (const p of m.people) {
          let t = all.get(p.id);
          if (!t) all.set(p.id, t = { matches: 0, exact: 0, wins: 0, lasts: 0, minutes: 0, sum: {}, best: {} });
          t.matches++;
          t.minutes += m.minutes * (p.left ? p.stayed : 1 - p.came);
          if (m.exact) t.exact++;
          if (p.place === 1) t.wins++;
          else if (p.place === worst) t.lasts++;
          for (const [stat, n] of Object.entries(m.stats.get(p.id) ?? {})) {
            t.sum[stat] = (t.sum[stat] ?? 0) + n;
            if (m.exact) t.best[stat] = Math.max(t.best[stat] ?? 0, n);
          }
        }
      }
      return all;
    });
  }
  private stats(q: BoardQuery, me: string, info: StatInfo | undefined): StatBoard[] {
    const all = [...this.totals(q)], person = this.people();
    const board = (id: string, name: string, columns: StatBoard["columns"], values: (t: Total) => number[], about = "", unit = ""): StatBoard =>
      ({ id, name, about, unit, columns, rows: all.map(([p, t]) => ({ ...person(p, me), few: t.matches < RULES.need[q.period].matches, values: values(t) })) });
    const counted = (id: string, name: string, about = "", unit = "") => board(id, name, ["total", "each", "best"], (t) => [t.sum[id] ?? 0, (t.sum[id] ?? 0) / t.matches, t.best[id] ?? 0], about, unit);
    const highest = (id: string, name: string, about = "", unit = "") => board(id, name, ["best"], (t) => [t.best[id] ?? 0], about, unit);
    const ko = info?.ko ?? "Knockouts", out = info?.out ?? "Times out";
    return all.length ? [
      counted("ko", ko, q.game ? "Only people count, not bots" : "Whatever each game calls it. Only people count, not bots"),
      counted("out", out, "By people, or by yourself"),
      board("ratio", "Ratio", ["ratio"], (t) => [(t.sum.ko ?? 0) / Math.max(1, t.sum.out ?? 0)], `${ko} divided by ${out.toLowerCase()}`),
      highest("streak", "Best streak", `${ko} without going out yourself, in one match`),
      ...(info?.list ?? []).map((s) => (s.highest ? highest : counted)(s.id, s.name, s.about, s.unit)),
      board("wins", "Wins", ["total", "share"], (t) => [t.wins, t.wins / t.matches]),
      board("lasts", "Last places", ["total", "share"], (t) => [t.lasts, t.lasts / t.matches]),
      board("matches", "Matches", ["total"], (t) => [t.matches]),
      board("minutes", "Time played", ["total"], (t) => [t.minutes], "", " min"),
    // Something that nobody did yet, or that can't happen in this mode, is no leaderboard.
    ].filter((b) => b.rows.some((r) => r.values.some((v) => v > 0))) : [];
  }

  /** Funny titles. Whoever did something most has it. */
  private awards(q: BoardQuery): Award[] {
    return this.once(`awards ${q.game} ${q.mode} ${q.period}`, () => {
      const matches = this.pick(q), person = this.people(), name = (id: string) => person(id, "").name, out: Award[] = [];
      const give = (title: string, about: string, all: Map<string, number>, least: number, detail = times) => {
        const top = Math.max(0, ...all.values());
        if (top >= least) out.push({ title, about, who: list([...all].filter(([, n]) => n === top).map(([id]) => name(id))), detail: detail(top) });
      };
      const count = (who: (m: Past) => Took[]) => { const all = new Map<string, number>(); for (const m of matches) for (const p of who(m)) more(all, p.id); return all; };
      const top = (m: Past) => m.people.filter((p) => !p.left);

      const pairs = new Map<string, number>();
      for (const m of matches) for (const b of m.beaten) more(pairs, `${b.by} ${b.victim}`, b.times);
      const [pair, often] = [...pairs].reduce((a, b) => (b[1] > a[1] ? b : a), ["", 0]);
      if (often >= 3) { const [by, victim] = pair.split(" ").map(name); out.push({ title: "Nemesis", about: "Takes out the same person again and again", who: by, detail: `of ${victim}, ${times(often)}` }); }
      give("Carried", "Won with the lowest score of the team", count((m) => (m.teams ? top(m).filter((p) => { const mates = m.end.filter((o) => o !== p && o.team === p.team); return p.place === 1 && mates.length > 0 && mates.every((o) => o.score > p.score); }) : [])), 2);
      give("Moral victory", "Had the highest score of all, and lost", count((m) => top(m).filter((p) => p.place > 1 && m.end.every((o) => o === p || o.score < p.score))), 2);
      give("Always almost", "Came second", count((m) => (new Set(m.end.map((p) => (m.teams ? p.team : p))).size > 2 ? top(m).filter((p) => p.place === 2) : [])), 2);
      give("Humbled by toasters", "Finished below every bot, with at least 3 of them", count((m) => { const bots = m.end.filter((p) => p.bot); return bots.length < 3 ? [] : top(m).filter((p) => bots.every((b) => b.place < p.place)); }), 2);
      give("Taking part is what counts", "Most matches without a single win", new Map([...this.totals(q)].filter(([, t]) => !t.wins).map(([id, t]) => [id, t.matches])), 5, (n) => `${n} matches`);
      give("Lucky charm", "Teammates win more often with them than without", this.charm(matches), 0.05, (n) => `+${Math.round(n * 100)}% wins`);
      give("Rage quit", "Left in the middle of a match. The first time of an evening is free", count((m) => m.quit), 2);
      const stops = new Map<string, number>();
      for (const s of this.db.prepare("SELECT player, game, mode, ended FROM stopped").all()) if ((!q.game || s.game === q.game) && (!q.mode || s.mode === q.mode) && this.during(q.period, eveningOf(Date.parse(String(s.ended))))) more(stops, String(s.player));
      give("Pulled the plug", "Ended a match before it was decided", stops, 2);
      return out;
    });
  }
  /** How much more of their matches the teammates of somebody win than they do in other teams. */
  private charm(matches: Past[]): Map<string, number> {
    const all = new Map<string, [won: number, n: number]>(), add = (key: string, won: number) => { const t = all.get(key) ?? [0, 0]; t[0] += won; t[1]++; all.set(key, t); };
    const mates = new Map<string, Set<string>>();
    for (const m of matches) if (m.teams) for (const p of m.people) {
      const won = Number(p.place === 1);
      add(`${m.game} ${p.id}`, won);
      for (const o of m.people) if (o !== p && o.team === p.team && !o.left && !p.left) { add(`${m.game} ${p.id} ${o.id}`, won); mates.set(o.id, (mates.get(o.id) ?? new Set()).add(`${m.game} ${p.id}`)); }
    }
    const out = new Map<string, number>();
    for (const [id, who] of mates) {
      let sum = 0, n = 0;
      for (const mate of who) {
        const [won, w] = all.get(`${mate} ${id}`)!, [wonAll, a] = all.get(mate)!;
        // Without a match in another team there is nothing to compare with.
        if (a > w) { sum += won - (w * (wonAll - won)) / (a - w); n += w; }
      }
      if (n >= 10) out.set(id, sum / n);
    }
    return out;
  }
  private you(q: BoardQuery, me: string): Boards["you"] {
    const by = new Map<string, number>(), victim = new Map<string, number>(), person = this.people();
    if (me) for (const m of this.pick(q)) for (const b of m.beaten) { if (b.victim === me) more(by, b.by, b.times); if (b.by === me) more(victim, b.victim, b.times); }
    const most = (all: Map<string, number>) => { const [id, n] = [...all].reduce((a, b) => (b[1] > a[1] ? b : a), ["", 0]); return n > 1 ? `${person(id, "").name}, ${times(n)}` : undefined; };
    return { nemesis: most(by), victim: most(victim) };
  }

  /** What everybody is called now. */
  private people(): (id: string, me: string) => { name: string; color: number; me: boolean } {
    const get = this.db.prepare("SELECT name, color FROM players WHERE id = ?");
    return (id, me) => { const p = get.get(id); return { name: String(p?.name ?? "Player"), color: Number(p?.color ?? 0), me: id === me }; };
  }
  show(q: BoardQuery, me: string, games: Record<string, StatInfo>): Boards {
    this.load();
    const info = games[q.game], person = this.people(), played = new Set(this.pick({ ...q, mode: "" }).map((m) => m.mode));
    return {
      modes: q.game ? [...played].map((id) => ({ id, name: info?.modes[id] ?? id })) : [],
      ranking: this.ranking(q).map(({ id, ...r }) => ({ ...person(id, me), ...r })),
      stats: this.stats(q, me, info), awards: this.awards(q), you: this.you(q, me),
    };
  }
}

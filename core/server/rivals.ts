import type { DatabaseSync } from "node:sqlite";
import type { Rival, RivalHit, RivalNews, RivalScore, Rivals } from "../shared/rivals.ts";
import { isPlayerId } from "./player.ts";
import { eveningOf, RULES } from "./ranking.ts";

const score = (): RivalScore => ({ hits: [0, 0], wins: [0, 0], ties: 0 });

/** Tonight's duels are about what happened between two people, even in a round with special rules.
 * The order matters for revenge, so the final counts in the leaderboard alone would not do. */
export class Rivalries {
  constructor(private db: DatabaseSync) {
    db.exec(`
      CREATE TABLE IF NOT EXISTS rival_hits (id INTEGER PRIMARY KEY, evening TEXT NOT NULL, game TEXT NOT NULL, mode TEXT NOT NULL, what TEXT NOT NULL, player TEXT NOT NULL, victim TEXT NOT NULL) STRICT;
      CREATE INDEX IF NOT EXISTS rival_hits_by ON rival_hits (evening, player, victim);
      CREATE INDEX IF NOT EXISTS rival_hits_for ON rival_hits (evening, victim, player);
      -- Friends in the game that asked for this round can still have different places in it.
      CREATE TABLE IF NOT EXISTS rival_allies (match INTEGER NOT NULL REFERENCES matches, player TEXT NOT NULL, ally TEXT NOT NULL, PRIMARY KEY (match, player, ally)) STRICT, WITHOUT ROWID;`);
  }

  allies(match: number, groups: string[][]): void {
    const add = this.db.prepare("INSERT OR IGNORE INTO rival_allies VALUES (?, ?, ?)");
    for (const group of groups) for (const a of group) for (const b of group) if (a !== b && isPlayerId(a) && isPlayerId(b)) add.run(match, a, b);
  }

  /** No client can submit a hit. Only the room that saw it gets an answer. */
  hit({ game, mode, what, by, id, room }: RivalHit & { room: string }): RivalNews | undefined {
    if (by === id || !isPlayerId(by) || !isPlayerId(id)) return;
    const night = eveningOf(Date.now());
    const previous = this.db.prepare(`SELECT game, mode FROM rival_hits WHERE evening = ?
      AND ((player = ? AND victim = ?) OR (player = ? AND victim = ?)) ORDER BY id DESC LIMIT 1`).get(night, by, id, id, by);
    this.db.prepare("INSERT INTO rival_hits (evening, game, mode, what, player, victim) VALUES (?, ?, ?, ?, ?, ?)")
      .run(night, game, mode, what, by, id);
    if (!previous) return;
    const other = this.db.prepare("SELECT COUNT(*) AS n, MAX(id) AS last FROM rival_hits WHERE evening = ? AND player = ? AND victim = ?").get(night, id, by)!;
    const mine = this.db.prepare("SELECT COUNT(*) AS n, SUM(id > ?) AS run FROM rival_hits WHERE evening = ? AND player = ? AND victim = ?").get(other.last ?? 0, night, by, id)!;
    const run = Number(mine.run);
    // Every reversal, the first two milestones and then only multiples of five.
    if (run > 3 && run % 5) return;
    return {
      k: "rival", game, mode, room, by, id, run, score: Number(mine.n), against: Number(other.n), nemesis: this.nemesis(id, night) === by,
      previous: { game: String(previous.game), mode: String(previous.mode) },
    };
  }

  /** The opponent who got you most often, at least twice. A tie goes to the most recent. */
  private nemesis(me: string, night: string): string | undefined {
    const r = this.db.prepare(`SELECT player FROM rival_hits WHERE evening = ? AND victim = ? GROUP BY player
      HAVING COUNT(*) >= 2 ORDER BY COUNT(*) DESC, MAX(id) DESC LIMIT 1`).get(night, me);
    return r && String(r.player);
  }

  show(me: string): Rivals {
    const night = eveningOf(Date.now()), nemesis = this.nemesis(me, night);
    const lookup = this.db.prepare("SELECT name, color, skin FROM players WHERE id = ?");
    const person = (id: string) => {
      const row = lookup.get(id);
      return { name: String(row?.name ?? "Player"), color: Number(row?.color ?? 0), skin: String(row?.skin ?? "") };
    };
    const people = new Map<string, Rival>();
    const pair = (id: string, game: string, mode: string) => {
      let p = people.get(id);
      if (!p) {
        p = { ...score(), who: person(id), nemesis: id === nemesis, run: [0, 0], best: [0, 0], revenge: [0, 0], games: [] };
        people.set(id, p);
      }
      let g = p.games.find((o) => o.game === game && o.mode === mode);
      if (!g) { g = { ...score(), game, mode, what: "" }; p.games.push(g); }
      return { p, g };
    };
    for (const hit of this.db.prepare(`SELECT player, victim, game, mode, what FROM rival_hits
      WHERE evening = ? AND (player = ? OR victim = ?) ORDER BY id`).all(night, me, me)) {
      const side = hit.player === me ? 0 : 1, other = 1 - side;
      const { p, g } = pair(String(side ? hit.player : hit.victim), String(hit.game), String(hit.mode));
      g.what = String(hit.what);
      p.last = { game: g.game, mode: g.mode };
      p.hits[side]++; g.hits[side]++;
      if (p.run[other]) p.revenge[side]++;
      p.run[other] = 0;
      p.best[side] = Math.max(p.best[side], ++p.run[side]);
    }
    // Compare places only for two people who finished on opposite sides and arrived in the first half.
    const start = new Date(`${night}T00:00:00`);
    start.setHours(RULES.dawn);
    const end = new Date(start);
    end.setDate(end.getDate() + 1);
    for (const r of this.db.prepare(`SELECT m.game, m.mode, b.player, a.place AS mine, b.place AS theirs
      FROM results a JOIN matches m ON a.match = m.id JOIN results b ON b.match = m.id
      LEFT JOIN took ta ON ta.match = m.id AND ta.player = a.player
      LEFT JOIN took tb ON tb.match = m.id AND tb.player = b.player
      WHERE m.ended >= ? AND m.ended < ? AND a.player = ? AND b.player <> a.player AND NOT a.bot AND NOT b.bot AND (NOT m.teams OR a.team <> b.team)
        AND COALESCE(ta.came, 0) <= ? AND COALESCE(tb.came, 0) <= ?
        AND NOT EXISTS (SELECT 1 FROM rival_allies WHERE match = m.id AND player = a.player AND ally = b.player)
      ORDER BY m.id DESC`).iterate(start.toISOString(), end.toISOString(), me, RULES.late, RULES.late)) {
      const { p, g } = pair(String(r.player), String(r.game), String(r.mode));
      if (r.mine === r.theirs) { p.ties++; g.ties++; }
      else { const side = Number(r.mine) < Number(r.theirs) ? 0 : 1; p.wins[side]++; g.wins[side]++; }
    }
    const total = (p: Rival) => p.hits[0] + p.hits[1] + p.wins[0] + p.wins[1] + p.ties;
    return { me: person(me), list: [...people.values()].sort((a, b) => +b.nemesis - +a.nemesis || total(b) - total(a) || a.who.name.localeCompare(b.who.name)) };
  }
}

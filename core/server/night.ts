import type { DatabaseSync } from "node:sqlite";
import type { Night, NightPlayer } from "../shared/night.ts";
import type { StatInfo } from "../shared/stats.ts";
import { gameKey } from "./games.ts";
import { isPlayerId } from "./player.ts";
import { eveningOf, RULES } from "./ranking.ts";

type Tallies = Map<string, Map<number, NonNullable<NightPlayer["stat"]>>>;

/** All finished games, including rounds with special rules and games against bots. */
export function nightOf(db: DatabaseSync, games: Record<string, StatInfo>, now: number): Night {
  const date = eveningOf(now), start = new Date(`${date}T00:00:00`);
  start.setHours(RULES.dawn);
  const end = new Date(start);
  end.setDate(end.getDate() + 1);
  const night: Night = { date, games: [], people: [] };
  const crew = db.prepare(`
    SELECT r.*, p.skin, p.color FROM (
      SELECT player, name, team, place, falls, bot FROM results WHERE match = ?
      UNION ALL SELECT player, name, team, 0, 0, 0 FROM took WHERE match = ? AND gone > 0 AND stayed > 0
    ) r LEFT JOIN players p ON p.id = r.player`);
  const stats = db.prepare("SELECT player, stat, amount FROM stats WHERE match = ?");
  const beaten = db.prepare("SELECT player, victim, times FROM beaten WHERE match = ?");
  const allies = db.prepare("SELECT player, ally FROM rival_allies WHERE match = ?");
  const promises = db.prepare("SELECT attackers, defenders, cost FROM broken_pacts WHERE match = ?");
  const pacts = new Map<string, NonNullable<Night["pact"]>>();
  const indexes = new Map<string, number>(), last = new Map<number, { game: string; place: number }>();
  const teammates = new Map<string, string>(), hits = new Map<string, NonNullable<Night["betrayal"]>>();
  const feats: Tallies = new Map(), toasters: Tallies = new Map(), kos: Tallies = new Map(), falls: Tallies = new Map();
  const note = (list: Tallies, i: number, game: string, key: string, label: string, n: number, unit = "", highest = false) => {
    if (!(n > 0)) return;
    const id = `${game}/${key}`;
    let all = list.get(id);
    if (!all) list.set(id, all = new Map());
    const before = all.get(i)?.value ?? 0;
    all.set(i, { game, label, value: highest ? Math.max(before, n) : before + n, unit });
  };

  const matches = db.prepare("SELECT id, game, mode, teams FROM matches WHERE ended >= ? AND ended < ? ORDER BY ended, id").all(start.toISOString(), end.toISOString());
  for (const m of matches) {
    const room = String(m.game), game = gameKey(room, String(m.mode)), info = games[room];
    const present = new Map<number, number>();
    const rows = crew.all(m.id, m.id), bots = rows.filter((r) => r.bot).map((r) => Number(r.place));
    for (const r of rows) {
      const id = String(r.player);
      if (r.bot || !isPlayerId(id)) continue;
      let i = indexes.get(id);
      if (i === undefined) {
        i = night.people.length;
        indexes.set(id, i);
        night.people.push({ name: "", skin: String(r.skin ?? "rookie"), color: Number(r.color ?? 0), matches: 0, wins: 0 });
      }
      const person = night.people[i], place = Number(r.place);
      person.name = String(r.name);
      person.matches++;
      present.set(i, Number(r.team));
      note(falls, i, game, "falls", "Tumbles", Number(r.falls));
      if (!place) continue; // Someone who left still belongs in the picture.
      if (bots.length >= 3 && bots.every((b) => b < place)) note(toasters, i, game, "lost", "Beaten by every bot", 1);
      else if (place === 1 && bots.some((b) => b > 1)) note(toasters, i, game, "passed", "Bots left in the dust", bots.filter((b) => b > 1).length);
      if (!person.best || place <= person.best.place) person.best = { game, place };
      if (place === 1) {
        person.wins++;
        // Compare placements between consecutive finishes, including a shared first place.
        const prev = last.get(i);
        if (prev && prev.place > (night.comeback?.place ?? 1)) night.comeback = { player: i, from: prev.game, place: prev.place, to: game };
      }
      last.set(i, { game, place });
    }
    if (!present.size) continue;
    const tally = night.games.find((g) => g.game === game);
    if (tally) tally.matches++;
    else night.games.push({ game, matches: 1 });
    for (const s of stats.all(m.id)) {
      const i = indexes.get(String(s.player));
      if (i === undefined || !present.has(i)) continue;
      const key = String(s.stat), stat = info?.list.find((x) => x.id === key);
      if (stat) note(feats, i, game, key, stat.name, Number(s.amount), stat.unit, stat.highest);
      else if (key === "ko" && info?.ko) note(kos, i, game, key, info.ko, Number(s.amount));
    }

    // A broken promise belongs to the two sides. Do not blame an individual for a team order.
    for (const r of promises.all(m.id)) {
      const side = (ids: string) => {
        const crew = ids.split(" ").map((id) => indexes.get(id));
        return crew.every((i): i is number => i !== undefined && present.has(i)) ? crew : [];
      };
      const by = side(String(r.attackers)), against = side(String(r.defenders));
      if (!by.length || !against.length) continue;
      const key = `${game}/${by}/${against}`, pact = pacts.get(key) ?? { by, against, game, cost: 0, times: 0 };
      pact.times++;
      pact.cost += Number(r.cost);
      pacts.set(key, pact);
      if (!night.pact || pact.cost > night.pact.cost || (pact.cost === night.pact.cost && pact.times > night.pact.times)) night.pact = pact;
    }

    // A War pair can play a round with separate places and no numbered teams.
    const partners = new Set<string>();
    for (const r of allies.all(m.id)) {
      const player = indexes.get(String(r.player)), ally = indexes.get(String(r.ally));
      if (player !== undefined && ally !== undefined && present.has(player) && present.has(ally)) partners.add(`${player}/${ally}`);
    }
    // Only a recorded hit against an earlier teammate counts, never just beating them on points.
    for (const b of beaten.all(m.id)) {
      const player = indexes.get(String(b.player)), victim = indexes.get(String(b.victim));
      if (player === undefined || victim === undefined || !present.has(player) || !present.has(victim)) continue;
      const pair = `${player}/${victim}`, together = teammates.get(pair);
      if (!together || partners.has(pair) || (m.teams && present.get(player) === present.get(victim))) continue;
      const key = `${pair}/${game}`, hit = hits.get(key) ?? { player, victim, together, game, kind: info?.ko ?? "Hits", times: 0 };
      hit.times += Number(b.times);
      hits.set(key, hit);
      if (hit.times > (night.betrayal?.times ?? 0)) night.betrayal = hit;
    }
    for (const pair of partners) teammates.set(pair, game);
    if (m.teams) for (const [i, team] of present) for (const [j, other] of present) {
      if (i !== j && team > 0 && team === other) teammates.set(`${i}/${j}`, game);
    }
  }

  // Prefer a feat unique to this game. Within each group, show the least common one.
  for (const list of [feats, toasters, kos, falls]) {
    for (const all of [...list.values()].sort((a, b) => a.size - b.size)) {
      for (const [i, stat] of all) night.people[i].stat ??= stat;
    }
  }
  return night;
}

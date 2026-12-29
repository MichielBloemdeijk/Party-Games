import type { DatabaseSync } from "node:sqlite";
import { openGames } from "./games.ts";

/** An achievement across all games. The front door looks for these after every match, because only that sees all games. */
interface Across {
  name: string; about: string;
  /** How much is needed. */
  goal: number;
  /** One number: how far :player is, right after match :match. */
  sql: string;
}

const HERE = "FROM results me JOIN results o USING (match) WHERE me.match = :match AND me.player = :player";

/** The keys are saved for every player, so never change those. */
export const ACROSS: Record<string, Across> = {
  tour: {
    name: "World tour", about: "Finish a match in every game", goal: openGames.length,
    sql: `SELECT COUNT(DISTINCT game) FROM results JOIN matches ON matches.id = match WHERE player = :player AND NOT bot AND game IN (${openGames.map((g) => `'${g}'`).join()}) AND match <= :match`,
  },
  butterfly: {
    name: "Social butterfly", about: "Be in a team with 8 different people", goal: 8,
    sql: "SELECT COUNT(DISTINCT o.player) FROM results me JOIN results o USING (match, team) WHERE me.player = :player AND NOT me.bot AND NOT o.bot AND o.player <> :player AND team > 0 AND match <= :match",
  },
  house: { name: "Full house", about: "Finish a match with 10 or more people", goal: 1, sql: `SELECT SUM(o.bot = 0) >= 10 ${HERE}` },
  toasters: { name: "Humbled by toasters", about: "Finish below every bot, with at least 3 of them", goal: 1, sql: `SELECT SUM(o.bot) >= 3 AND SUM(o.bot AND o.place >= me.place) = 0 ${HERE}` },
  onemore: {
    name: "One more, then bed", about: "Finish 10 matches in one evening", goal: 1,
    sql: "SELECT COUNT(*) >= 10 FROM results JOIN matches ON matches.id = match, (SELECT ended AS now FROM matches WHERE id = :match) WHERE player = :player AND NOT bot AND julianday(ended) BETWEEN julianday(now) - 0.25 AND julianday(now)",
  },
  night: { name: "Night shift", about: "Finish a match between 2 and 5 at night", goal: 1, sql: "SELECT CAST(strftime('%H', ended, 'localtime') AS INTEGER) BETWEEN 2 AND 4 FROM matches WHERE id = :match AND :player <> ''" },
};

/** How far somebody is with each of them. */
export const measure = (db: DatabaseSync, player: string, match: number): [id: string, a: Across, times: number][] =>
  Object.entries(ACROSS).map(([id, a]) => [id, a, Number(Object.values(db.prepare(a.sql).get({ player, match }) ?? {})[0] ?? 0)]);

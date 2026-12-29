// npx tsx phone/try-books.ts : the same made-up evenings for the database of the server and for the books of the phones. Every answer must be the same.
import { History } from "../core/server/history.ts";
import { playerId } from "../core/server/player.ts";
import { rngFrom } from "../core/shared/random.ts";
import type { Report } from "../core/shared/result.ts";
import { PERIODS } from "../core/shared/stats.ts";
import { mix, type Book } from "./book.ts";
import { Books } from "./books.ts";
let failed = 0;
const same = (what: string, a: unknown, b: unknown) => { const x = JSON.stringify(a), y = JSON.stringify(b); if (x === y) return; if (failed++ < 5) { let k = 0; while (x[k] === y[k]) k++; console.log("DIFF", what, "\n  server", x.slice(Math.max(0, k - 80), k + 80), "\n  books ", y.slice(Math.max(0, k - 80), k + 80)); } };
const RealDate = Date; let now = RealDate.parse("2026-10-03T18:00:00Z");
globalThis.Date = class extends RealDate { constructor(...a: any[]) { super(...(a.length ? a : [now]) as [number]); } static override now() { return now; } } as DateConstructor;
const warn = console.warn; console.warn = (...a) => { failed++; warn(...a); };
for (let seed = 1; seed <= 4; seed++) {
  const rng = rngFrom(seed), int = (n: number) => Math.floor(rng() * n), pick = <T>(l: readonly T[]) => l[int(l.length)];
  const codes = Array.from({ length: 7 }, (_, i) => `AAAA${i + 2}-BBBB${seed + 1}`), ids = codes.map(playerId), phones = codes.map((): Book => ({ name: "", skin: "", color: 0, classes: {}, has: {}, matches: [], knows: [] }));
  const server = new History(":memory:"); let books: Books; const told: unknown[] = []; server.onCollection = (n) => { told.push(n); };
  const connect = () => { books = new Books((_l, code, news) => { const i = codes.indexOf(code); phones[i] = mix(phones[i], JSON.parse(JSON.stringify(news))); }); codes.forEach((c, i) => books.meet(i, c, JSON.parse(JSON.stringify(phones[i])))); };
  connect();
  const send = (r: Report) => { told.length = 0; const a = server.report(r), b = books.report(r), sort = (l: unknown[]) => l.map((x) => JSON.stringify(x)).sort(); same(`news of ${r.k}`, a, b.filter((n) => n.k !== "collection")); same(`collection after ${r.k}`, sort(told), sort(b.filter((n) => n.k === "collection"))); }, games = ["splat", "crumble", "race"], names = ["Ann", "Bob", "Cat", "Dan", "Eve", "Fay", "Gus"];
  ids.forEach((id, i) => { for (const game of games) send({ k: "player", id, game, name: names[i], skin: "rookie", cls: "x", color: i, collection: game === "race" }); });
  for (let n = 0; n < 220; n++) {
    now += 60_000 * (3 + int(12)) + (int(14) ? 0 : 20 * 3600_000);
    const game = pick(games);
    if (!int(6)) send({ k: "progress", game, list: [{ player: pick(ids), name: "?", color: 1, id: pick(["a", "b"]), title: "T", about: "A", times: 1 + int(3), goal: 8 }] });
    if (!int(15)) send({ k: "stopped", game, mode: "m1", player: pick(ids) });
    if (!int(15)) send({ k: "learned", game, player: pick(ids), name: "?", kind: pick(["k1", "k2"]) });
    const teams = !int(2), who = ids.map((id, i) => ({ id, name: names[i] })).filter(() => int(3)), bots = Array.from({ length: int(5) }, (_, i) => ({ id: `bot${i}`, name: `Bot ${i}` })), seat = !int(6) && ids.find((id) => !who.some((w) => w.id === id)), all = [...who, ...bots, ...(seat ? [{ id: seat, name: "Stand-in" }] : [])];
    if (all.length < 2) continue;
    const score = all.map(() => int(30)), team = all.map((_, i) => (teams ? 1 + (i % 2) : 0)), sum = (i: number) => (teams ? score.reduce((a, s, j) => a + (team[j] === team[i] ? s : 0), 0) : score[i]);
    const players = all.map((p, i) => ({ ...p, bot: p.id.startsWith("bot") || p.id === seat, team: team[i], place: 1 + new Set(all.map((_, j) => sum(j)).filter((s) => s > sum(i))).size, score: score[i], wins: int(3), falls: int(5), came: int(8) ? 0 : rng() })), quit = !int(10) && ids.find((id) => id !== seat && !who.some((w) => w.id === id));
    send({ k: "match", game, tuned: !int(20), result: { mode: pick(["m1", "m2"]), level: "l", seconds: 60 + int(500), teams, players, left: quit ? [{ id: quit, name: "?", team: teams ? 1 : 0, came: 0, stayed: rng(), out: !int(2) }] : [] },
      tally: { fair: pick([2, 2, 2, 1, 0] as const), stats: Object.fromEntries(who.map((w) => [w.id, { ko: int(9), out: int(9), streak: int(4), far: int(90) }])), beaten: who.length > 1 && who[0].id !== who[1].id ? [[who[0].id, who[1].id, 1 + int(4)]] : [] } });
    // Now and then somebody else hosts, who only knows what the phones brought along. Only the server knows who stopped matches before that, so then nothing is compared about it.
  }
  const info = Object.fromEntries(games.map((g) => [g, { ko: "KOs", out: "Outs", modes: { m1: "One", m2: "Two" }, list: [{ id: "far", name: "Far", highest: true, unit: " m" }] }])), earn = Object.fromEntries(games.map((g) => [g, ["a", "b"].map((id) => ({ id, title: id, about: id, goal: 8 }))]));
  const everything = (what: string, awards: boolean) => { for (const me of ids) { const sort = (l: any) => { for (const g of Object.values(l) as any[]) for (const a of g) a.who.sort(); return l; }; same(`${what} listing`, sort(server.listing(me, earn)), sort(books.listing(me, earn))); for (const g of games) same(`${what} practised`, server.practised(me, g).sort(), books.knows(me, g).sort());
    for (const game of ["", ...games]) for (const mode of ["", "m1"]) for (const period of PERIODS) { const a = server.boards({ game, mode, period }, me, info), b = books.boards({ game, mode, period }, me, info); if (!awards) { a.awards = []; b.awards = []; } same(`${what} boards ${game} ${mode} ${period}`, a, b); } } };
  everything("same host", true);
  connect(); everything("another host", false);
  console.log(`evenings ${seed}: ${phones.map((p) => p.matches.length).join(" ")} matches, ${(JSON.stringify(phones[0]).length / 1024).toFixed(0)} kB for one phone, ${failed} differences`);
}
process.exit(failed ? 1 : 0);

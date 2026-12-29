// What the front door of the server keeps in its database, but here everybody has their own on their own phone: a book.
// Whoever hosts reads the books of the people who are here, writes in them, and gives every page back what is new.
import type { Listing, Progress, Standing } from "../core/shared/achievements.ts";
import type { News, PlayerResult, Report, SavedPlayer } from "../core/shared/result.ts";
import type { BoardQuery, Boards, StatInfo } from "../core/shared/stats.ts";
import { ACROSS } from "../core/server/across.ts";
import { Leaderboards } from "../core/server/boards.ts";
import { tables } from "../core/server/games.ts";
import type { Earnable } from "../core/server/history.ts";
import { isPlayerId, playerId } from "../core/server/player.ts";
import { MATCHES, mix, type Book, type Played } from "./book.ts";

const text = (v: unknown, most = 40): string => (typeof v === "string" ? v.slice(0, most) : ""), number = (v: unknown): number => (typeof v === "number" && Number.isFinite(v) ? v : 0);
const thing = (v: unknown): Record<string, any> => (v !== null && typeof v === "object" && !Array.isArray(v) ? v as Record<string, any> : {});
/** A book comes from the phone of somebody else, so only what looks right gets in. */
function clean(v: unknown): Book {
  const b = thing(v), has: Book["has"] = {};
  for (const [k, a] of Object.entries(thing(b.has)).slice(0, 2000)) { const { times, earned } = thing(a); if (/^[\w-]*\/[\w-]+$/.test(k)) has[k] = { times: Math.max(0, Math.round(number(times))), earned: text(earned) }; }
  const matches = (Array.isArray(b.matches) ? b.matches : []).filter((m) => { const r = thing(m?.result); return text(m?.uid) && text(m?.game) && Number.isFinite(Date.parse(m?.ended)) && Array.isArray(r.players) && r.players.length <= 64 && r.players.every((p: unknown) => typeof thing(p).id === "string" && typeof thing(p).name === "string" && typeof thing(p).place === "number"); }) as Played[];
  return { name: text(b.name, 14), skin: text(b.skin), color: number(b.color), classes: Object.fromEntries(Object.entries(thing(b.classes)).slice(0, 50).map(([k, c]) => [text(k), text(c)])), has, matches: matches.slice(-MATCHES), knows: (Array.isArray(b.knows) ? b.knows : []).map((k: unknown) => text(k)).filter(Boolean).slice(0, 200) };
}
const empty = (): Book => ({ name: "", skin: "", color: 0, classes: {}, has: {}, matches: [], knows: [] });

/** A bot that keeps the seat of somebody has their id, but only the person earns something. */
const counts = (p: { id: string; bot?: boolean }): boolean => !p.bot && isPlayerId(p.id);

type Row = Record<string, unknown>;
/** The leaderboards of the server ask a database. These are the few questions that they ask, answered from the books. Whoever is not here is nobody in particular. */
function asked(matches: Played[], here: Map<string, Book>, stopped: Row[]) {
  const id = (p: string): string | null => (here.has(p) ? p : null), rows: Record<string, Row[]> = { matches: [], results: [], took: [], stats: [], beaten: [] };
  matches.forEach(({ game, ended, tuned, result: m, tally }, i) => {
    const match = i + 1;
    rows.matches.push({ id: match, game, mode: m.mode, level: m.level, ended, seconds: m.seconds, teams: Number(m.teams), tuned: Number(tuned), fair: tally?.fair ?? null });
    for (const p of m.players) { rows.results.push({ match, ...p, player: p.bot ? null : id(p.id), bot: Number(p.bot) }); if (!p.bot && id(p.id) && p.came !== undefined) rows.took.push({ match, player: p.id, name: p.name, team: p.team, came: p.came, stayed: 1 - p.came, gone: 0 }); }
    for (const p of m.left ?? []) if (id(p.id)) rows.took.push({ match, player: p.id, name: p.name, team: p.team, came: p.came, stayed: p.stayed, gone: p.out ? 2 : 1 });
    for (const [player, all] of Object.entries(tally?.stats ?? {})) if (id(player)) for (const [stat, amount] of Object.entries(all)) rows.stats.push({ match, player, stat, amount });
    for (const [player, victim, times] of tally?.beaten ?? []) if (id(player) && id(victim)) rows.beaten.push({ match, player, victim, times });
  });
  return { exec: () => {}, prepare: (sql: string) => {
    if (/^SELECT 1 FROM pragma_table_info/.test(sql)) return { get: () => ({ 1: 1 }) };
    const table = /^SELECT \* FROM (\w+) WHERE (id|match) > \?/.exec(sql);
    if (table) return { all: (after: number) => rows[table[1]].filter((r) => (r[table[2]] as number) > after) };
    if (/FROM stopped$/.test(sql)) return { all: () => stopped };
    if (/^SELECT name, color FROM players/.test(sql)) return { get: (p: string) => here.get(p) };
    throw new Error(`The books have no answer to: ${sql}`);
  } };
}

export class Books {
  private books = new Map<string, Book>();
  /** Which connection somebody has, and their code, with which their own page finds the book again. */
  private at = new Map<string, { link: number; code: string }>();
  private stopped: Row[] = [];
  private boards_: Leaderboards | null = null;
  /** Sends something to write down to the page of somebody. */
  private give: (link: number, code: string, news: Partial<Book>) => void;
  constructor(give: Books["give"]) { this.give = give; }

  /** Somebody comes in with their book. We may know more, when they were gone for a moment. */
  meet(link: number, code: unknown, book: unknown): void {
    if (typeof code !== "string" || !code) return;
    const id = playerId(code), known = this.books.get(id), theirs = clean(book), all = known ? mix(theirs, known) : theirs;
    // Matches that somebody lost, with a new icon or phone, are also in the books of the others who were there.
    const lost = [...this.books.values()].flatMap((b) => b.matches).filter((m) => !all.matches.some((n) => n.uid === m.uid) && m.result.players.some((p) => !p.bot && p.id === id)), full = lost.length ? mix(all, { matches: lost }) : all;
    this.books.set(id, full); this.at.set(id, { link, code }); this.boards_ = null;
    if (!known && !lost.length) return;
    const has = Object.fromEntries(Object.entries(all.has).filter(([k, a]) => theirs.has[k]?.times !== a.times || theirs.has[k].earned !== a.earned)), had = new Set(theirs.matches.map((m) => m.uid));
    this.give(link, code, { ...full, has, matches: full.matches.filter((m) => !had.has(m.uid)) });
  }
  gone(link: number): void { for (const [id, a] of this.at) if (a.link === link) this.at.delete(id); this.boards_ = null; }
  private of(id: string): Book { let b = this.books.get(id); if (!b) this.books.set(id, b = empty()); return b; }
  private write(id: string, news: Partial<Book>): void { this.books.set(id, mix(this.of(id), news)); const a = this.at.get(id); if (a) this.give(a.link, a.code, news); }
  private here(): Map<string, Book> { return new Map([...this.at.keys()].map((id) => [id, this.of(id)])); }
  private matches(): Played[] { const all = new Map<string, Played>(); for (const b of this.here().values()) for (const m of b.matches) all.set(m.uid, m); return [...all.values()].sort((a, b) => Date.parse(a.ended) - Date.parse(b.ended)); }
  private leaderboards(): Leaderboards { return this.boards_ ??= new Leaderboards(asked(this.matches(), this.here(), this.stopped) as any); }

  /** What a game reports, and what that is news for. The same as History.report() of the server. */
  report(r: Report): News[] {
    if (r.k === "player") {
      this.write(r.id, { name: r.name, skin: r.skin, color: r.color, classes: { [r.game]: r.cls } });
      const game = tables[r.game] ?? r.game;
      return [{ k: "standing", game: r.game, player: r.id, list: this.standing(r.id, r.game) }, { k: "knows", game, player: r.id, kinds: this.knows(r.id, game) }, ...(r.collection ? this.collect(r.id, r.game) : [])];
    }
    if (r.k === "learned") { this.write(r.player, { knows: [...new Set([...this.of(r.player).knows, `${r.game}/${r.kind}`])] }); return []; }
    if (r.k === "stopped") { this.stopped.push({ player: r.player, game: r.game, mode: r.mode, ended: new Date().toISOString() }); this.boards_ = null; return []; }
    // Duels between two people are not kept here yet.
    if (r.k === "rival") return [];
    if (r.k === "progress") return this.earned(r.game, this.count(r.game, r.list, (old, more) => old + more));
    const before = this.leaderboards().places(r.game), played: Played = { uid: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`, game: r.game, ended: new Date().toISOString(), tuned: r.tuned, result: r.result, tally: r.tally };
    for (const id of new Set([...r.result.players, ...r.result.left ?? []].filter(counts).map((p) => p.id))) this.write(id, { matches: [played] });
    this.boards_ = null;
    const list = r.result.players.filter(counts).flatMap((p) => measure(p, played, this.of(p.id).matches).filter(([, n]) => n > 0)
      .map(([id, times]): Progress => ({ player: p.id, name: p.name, color: this.of(p.id).color, id, title: ACROSS[id].name, about: ACROSS[id].about, times, goal: ACROSS[id].goal })));
    const news = this.earned(r.game, this.count("", list, Math.max)), now = this.leaderboards().places(r.game);
    const up = r.result.players.filter(counts).map((p) => ({ player: p.id, place: now.get(p.id) ?? 0, before: before.get(p.id) ?? 0 })).filter((p) => p.place && (!p.before || p.place < p.before));
    return up.length ? [...news, { k: "ranked", game: r.game, list: up }] : news;
  }
  /** The permanent games that want to know everything that somebody has. */
  private collectors = new Set<string>();
  private collect(player: string, game: string): News[] {
    this.collectors.add(game);
    const list = Object.entries(this.of(player).has).filter(([, a]) => a.earned).map(([k, a]) => ({ at: a.earned, game: k.slice(0, k.indexOf("/")), id: k.slice(k.indexOf("/") + 1) }));
    const order = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);
    return [{ k: "collection", game, player, list: list.sort((a, b) => order(a.at, b.at) || order(a.game, b.game) || order(a.id, b.id)).map(({ game, id }) => ({ game, id })) }];
  }
  private earned(game: string, list: Progress[]): News[] {
    return list.length ? [{ k: "earned", game, list }, ...[...new Set(list.map((p) => p.player))].flatMap((id) => [...this.collectors].flatMap((g) => this.collect(id, g)))] : [];
  }
  /** Returns what somebody has now and did not have before. */
  private count(game: string, list: Progress[], add: (old: number, more: number) => number): Progress[] {
    return list.filter((p) => {
      if (!isPlayerId(p.player)) return false;
      const key = `${game}/${p.id}`, old = this.of(p.player).has[key] ?? { times: 0, earned: "" }, times = add(old.times, p.times), fresh = !old.earned && times >= p.goal;
      if (times !== old.times || fresh) this.write(p.player, { has: { [key]: { times, earned: old.earned || (fresh ? new Date().toISOString() : "") } } });
      return fresh;
    });
  }
  private standing(id: string, game: string): Standing {
    return Object.fromEntries(Object.entries(this.books.get(id)?.has ?? {}).filter(([k]) => k.startsWith(`${game}/`)).map(([k, a]) => [k.slice(game.length + 1), { times: a.times, earned: !!a.earned }]));
  }
  knows(id: string, game: string): string[] { return (this.books.get(id)?.knows ?? []).filter((k) => k.startsWith(`${game}/`)).map((k) => k.slice(game.length + 1)); }
  /** Somebody wants to practise this game again. */
  again(id: string, game: string): News { this.write(id, { knows: this.of(id).knows.filter((k) => !k.startsWith(`${game}/`)) }); return { k: "knows", game, player: id, kinds: [], all: true }; }

  /** Everything that can be earned, how far this player is, and who of the people here has it. */
  listing(me: string, games: Record<string, Earnable[]>): Listing {
    const here = [...this.here().values()], all = { ...games, "": Object.entries(ACROSS).map(([id, a]) => ({ id, title: a.name, about: a.about, goal: a.goal })) };
    return Object.fromEntries(Object.entries(all).map(([game, list]) => {
      const mine = this.standing(me, game);
      return [game, list.map(({ id, ...a }) => ({ ...a, ...(mine[id] ?? { times: 0, earned: false }), who: here.filter((b) => b.has[`${game}/${id}`]?.earned).map((b) => b.name) }))];
    }));
  }
  boards(q: BoardQuery, me: string, games: Record<string, StatInfo>): Boards { return this.leaderboards().show(q, me, games); }
  find(id: string): SavedPlayer | null { const b = this.books.get(id); return b?.name ? { name: b.name, skin: b.skin, color: b.color, classes: b.classes } : null; }
  /** The last matches of everybody here, newest first. */
  results(most: number) { return this.matches().slice(-most).reverse().map(({ game, ended, tuned, result: m }, id) => ({ id, game, mode: m.mode, level: m.level, ended, seconds: m.seconds, teams: m.teams, tuned, players: m.players })); }
}

/** How far somebody is with the achievements across all games, right after a match. The same as the questions in core/server/across.ts. */
function measure(me: PlayerResult, now: Played, mine: Played[]): [id: keyof typeof ACROSS, times: number][] {
  const here = now.result.players, bots = here.filter((p) => p.bot), at = Date.parse(now.ended), hour = new Date(at).getHours();
  const played = mine.map((m) => ({ ...m, self: m.result.players.find((p) => !p.bot && p.id === me.id) })).filter((m) => m.self), mates = new Set<string>();
  for (const m of played) if (m.self!.team > 0) for (const p of m.result.players) if (counts(p) && p.id !== me.id && p.team === m.self!.team) mates.add(p.id);
  return [
    ["tour", new Set(played.map((m) => m.game)).size], ["butterfly", mates.size], ["house", Number(here.length - bots.length >= 10)],
    ["toasters", Number(bots.length >= 3 && bots.every((p) => p.place < me.place))], ["onemore", Number(played.filter((m) => { const ago = at - Date.parse(m.ended); return ago >= 0 && ago <= 6 * 3600_000; }).length >= 10)],
    ["night", Number(hour >= 2 && hour < 5)],
  ];
}

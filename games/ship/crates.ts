import type { Pile, Prize } from "../../core/shared/loot.ts";
import { ART, BAG_ART, START_ART } from "./art.ts";
import { FIRST, PARTS, PART_IDS, SMALL, isPart, partOf, type PartId } from "./parts.ts";
import type { ShipState } from "./schema.ts";
import type { Rules } from "./spec.ts";

/** What somebody has besides a ship. It is kept with the ship. */
export interface Person { album: number[]; gold: string[]; small: string[]; stack: Bag[]; perks: number; box: number }
/** What stays of everybody together. */
export interface Ledger {
  /** Stars for the next party, see evening.ts. */
  eve?: number;
  session: number; found: Record<string, { by: string; session: number }>; shared: string[];
  /** `owed` are bags and `kept` boxes that somebody still has to open. `offer` is what they can pick from now out of the first one, and `dry` is how often they got no box since the last one. */
  people: Record<string, { crates: number; owed: number; kept?: Crate[]; offer?: PartId[]; dry?: number }>;
  /** All the chapters and matches of other games that were counted. */
  heard: string[];
  /** Matches since the last session. */
  matches?: number;
  /** Only in files from before everybody had a pile of their own: what still had to be handed out. */
  waiting?: string[][]; now?: { ranking: string[]; n: number };
  /** Who came last in the newest chapter. The fridge has a cake for them. */
  last?: string;
  /** What everybody in a chapter is called, also who never had a ship. */
  names?: Record<string, string>;
}
export interface Crate { group: Group; pick: boolean }
export type Bag = "stickers" | "thing" | "gold";
export type Group = "handy" | "strange";
/** Every four bags of somebody are these, in another order. So the odds are 50, 25 and 25 percent. */
export const STACK: readonly Bag[] = ["stickers", "stickers", "thing", "gold"];
/** What a chapter of the war brings: bags for everybody, and boxes together. */
export const BAGS = 2, PER_BAG = 3, CRATES = 4, OPTIONS = 3;
/** A match brings a bag, and one more for every so many seconds. A shorter one than `least` brings nothing. */
export const MATCH = { least: 30, more: 600, most: 3 };
/** Whoever gets no box so many times in a row gets one anyway. */
export const DRY = 4;
/** After so many matches a new session begins: everybody may use what was found before. */
export const SESSION = 4;
/** More bags than this don't fit in a pile. */
const PILE = 60;
/** Which kind each box of a chapter has, and who it is for. */
export const PLAN: readonly { for: "winner" | "few"; group: Group }[] = [{ for: "winner", group: "handy" }, { for: "few", group: "strange" }, { for: "few", group: "handy" }, { for: "few", group: "strange" }];

export const newPerson = (): Person => ({ album: [...START_ART], gold: [], small: [], stack: [], perks: 0, box: 0 });
export const newLedger = (): Ledger => ({ session: 0, found: {}, shared: [], people: {}, heard: [] });

const HANDY: readonly PartId[] = ["trampoline", "plunger", "balloon", "blower"];
/** Is this a part that comes out of a crate, and out of which kind? */
export function groupOf(part: PartId, rules: Rules): Group | null {
  const rare = partOf(part).rare;
  return rare ?? (rules.start === "common" || FIRST.includes(part) ? null : HANDY.includes(part) ? "handy" : "strange");
}
export function shuffle<T>(rng: () => number, list: readonly T[]): T[] {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

export interface LootHost {
  readonly rng: () => number; readonly rules: Rules; readonly state: ShipState;
  person(id: string): Person;
  /** Call when somebody got something, so that it is saved and shown. */
  changed(id: string): void;
  thing(id: string, kind: string): void;
  /** Somebody got a part out of a box. */
  found(id: string, part: PartId): void;
}
/** Bags and loot boxes: who gets what. The odds are fair, nobody gets anything twice, and it never gives an advantage. */
export class Loot {
  ledger: Ledger = newLedger();
  private host: LootHost;
  constructor(host: LootHost) { this.host = host; }

  private entry(id: string) { return (this.ledger.people[id] ??= { crates: 0, owed: 0 }); }
  /** How many boxes somebody ever got. */
  cratesOf(id: string): number { return this.ledger.people[id]?.crates ?? 0; }
  /** Has somebody ever opened a box? */
  hasOpened(id: string): boolean { return this.cratesOf(id) > this.pile(id).boxes || Object.values(this.ledger.found).some((f) => f.by === id); }
  /** Is this part gold for somebody? */
  private golden(id: string, part: PartId): boolean { return this.host.person(id).gold.includes(part) || this.ledger.found[part]?.by === id; }
  /** What somebody can open now. */
  pile(id: string): Pile { const e = this.ledger.people[id]; return { bags: e?.owed ?? 0, boxes: e?.kept?.length ?? 0, next: DRY - (e?.dry ?? 0) }; }
  mayUse(id: string, part: PartId): boolean {
    return !groupOf(part, this.host.rules) || this.ledger.shared.includes(part) || this.golden(id, part) || (this.host.rules.shareNow && !!this.ledger.found[part]);
  }
  /** Copies the ledger to what everybody can see. */
  sync(): void {
    const s = this.host.state, L = this.ledger;
    s.session = L.session;
    s.shared.splice(0, s.shared.length, ...L.shared);
    for (const k of [...s.found.keys()]) if (!L.found[k]) s.found.delete(k);
    for (const [k, f] of Object.entries(L.found)) s.found.set(k, f.by);
  }

  // ---------------------------------------------------------------- bags

  /** Opens one bag for somebody. */
  bag(id: string): Prize {
    const h = this.host, p = h.person(id), prize: Prize = { kind: "none", what: "" };
    if (!p.stack.length) p.stack = shuffle(h.rng, STACK);
    const arts = BAG_ART.filter((a) => !p.album.includes(a)), small = SMALL.filter((t) => !p.small.includes(t)), dull = PART_IDS.filter((q) => !this.golden(id, q) && this.mayUse(id, q));
    const full = { stickers: arts.length, thing: small.length, gold: dull.length };
    // Whoever has everything of one kind gets something else, so nothing comes twice.
    const want = p.stack.pop()!, kind = full[want] ? want : STACK.find((k) => full[k]) ?? "none" as const;
    prize.kind = kind;
    if (kind === "stickers") { const got = shuffle(h.rng, arts).slice(0, PER_BAG); p.album.push(...got); prize.what = got.join(); }
    if (kind === "thing") { const got = small[Math.floor(h.rng() * small.length)]; p.small.push(got); prize.what = got; h.thing(id, got); }
    if (kind === "gold") { const got = dull[Math.floor(h.rng() * dull.length)]; p.gold.push(got); prize.what = got; }
    h.changed(id);
    return prize;
  }

  // ---------------------------------------------------------------- who gets what

  private isNew(id: string): boolean {
    const L = this.ledger;
    if (L.heard.includes(id)) return false;
    L.heard = [...L.heard, id].slice(-100);
    return true;
  }
  /** Everybody may use what was found before this session. */
  private session(): void {
    const L = this.ledger;
    L.session++; L.matches = 0;
    L.shared.push(...Object.entries(L.found).filter(([k, f]) => f.session < L.session && !L.shared.includes(k)).map(([k]) => k));
    this.sync();
  }
  bags(id: string, n: number): void { const e = this.entry(id); e.owed = Math.min(PILE, e.owed + n); }
  private box(id: string, group: Group, pick: boolean): void { const e = this.entry(id); e.crates++; e.dry = 0; (e.kept ??= []).push({ group, pick }); }
  /** Nobody goes without a box for ever. */
  private patience(id: string): void { const e = this.entry(id); if ((e.dry = (e.dry ?? 0) + 1) >= DRY) this.box(id, this.either(), false); }
  private either(): Group { return this.host.rng() < 0.5 ? "handy" : "strange"; }

  /**
   * A match of any game is over: a bag or more for everybody who played, and a box for whoever won.
   * `of` is the game. One that comes with chapters has its bags and boxes there. False when this match was here before, or brings nothing.
   */
  match(id: string, of: string, seconds: number, players: readonly { id: string; won: boolean }[]): boolean {
    const L = this.ledger;
    if (seconds < MATCH.least || !players.length || L.heard.some((h) => h.startsWith(`${of}:`)) || !this.isNew(id)) return false;
    if ((L.matches = (L.matches ?? 0) + 1) >= SESSION) this.session();
    const n = Math.min(MATCH.most, 1 + Math.floor(seconds / MATCH.more));
    for (const p of players) {
      this.bags(p.id, n);
      if (p.won) this.box(p.id, this.either(), true); else this.patience(p.id);
    }
    return true;
  }
  /** Another game had a chapter: bags and boxes for everybody in it, best first, whether they are here or not. False when this chapter was here before. */
  chapter(id: string, ranking: readonly string[]): boolean {
    if (!ranking.length || !this.isNew(id)) return false;
    this.deal(ranking);
    return true;
  }
  private deal(ranking: readonly string[], from = 0): void {
    const got = new Set<string>();
    if (!from) { this.session(); for (const id of ranking) { this.entry(id); this.bags(id, BAGS); } }
    for (const plan of PLAN.slice(from)) {
      // Nobody gets more than two while others have fewer.
      const count = (id: string) => this.cratesOf(id), least = Math.min(...ranking.map(count)), able = ranking.filter((id) => count(id) < 2 || count(id) === least);
      const low = Math.min(...able.map(count)), id = plan.for === "winner" ? able[0] : shuffle(this.host.rng, able.filter((q) => count(q) === low))[0];
      this.box(id, plan.group, plan.for === "winner"); got.add(id);
    }
    if (!from) for (const id of ranking) if (!got.has(id)) this.patience(id);
  }
  /** Hands out what an older file still kept for a show. */
  settle(): void {
    const L = this.ledger;
    if (L.now) this.deal(L.now.ranking, L.now.n);
    for (const ranking of L.waiting ?? []) if (ranking.length) this.deal(ranking);
    delete L.now; delete L.waiting;
  }

  // ---------------------------------------------------------------- opening

  /** What nobody found yet of a kind. */
  left(group: Group): PartId[] { return PART_IDS.filter((p) => groupOf(p, this.host.rules) === group && !this.ledger.found[p] && !this.ledger.shared.includes(p)); }
  /** One of those for everybody, at the end of a party. */
  gift(): PartId | undefined { const all = [...this.left("strange"), ...this.left("handy")], part = all[Math.floor(this.host.rng() * all.length)]; if (part) { this.ledger.shared.push(part); this.sync(); } return part; }

  /** Which parts a box can have for somebody: first what nobody has, then what they don't have in gold themselves. */
  private inside(id: string, group: Group): PartId[] {
    const wants = (p: PartId) => !this.golden(id, p), free = (g: Group) => this.left(g).filter(wants), other = group === "handy" ? "strange" : "handy";
    return [free(group), free(other), PART_IDS.filter((p) => groupOf(p, this.host.rules) && wants(p))].find((l) => l.length) ?? [];
  }
  /** Opens everything that somebody has, all at once. Boxes where they can pick stay until they did, one after the other. */
  open(id: string): Prize[] {
    const e = this.entry(id), out: Prize[] = [], kept = e.kept ?? [];
    for (; e.owed > 0; e.owed--) out.push(this.bag(id));
    e.kept = kept.filter((c) => c.pick);
    for (const c of kept) if (!c.pick) out.push(this.give(id, shuffle(this.host.rng, this.inside(id, c.group))[0]));
    out.push(...this.offer(id));
    this.host.changed(id);
    return out;
  }
  /** What somebody can pick from now, out of the first of their boxes. */
  offered(id: string): PartId[] { return this.ledger.people[id]?.offer ?? []; }
  /** Puts parts to pick from in the next box. When there is nothing to choose, they get what is in it. */
  private offer(id: string): Prize[] {
    const e = this.entry(id), out: Prize[] = [];
    while (!e.offer && e.kept?.length) {
      const options = shuffle(this.host.rng, this.inside(id, e.kept[0].group)).slice(0, OPTIONS);
      if (options.length > 1) e.offer = options; else { e.kept.shift(); out.push(this.give(id, options[0])); }
    }
    return out;
  }
  /** Takes one of the parts that somebody can pick from. */
  pick(id: string, n: unknown): Prize[] {
    const e = this.ledger.people[id], part = e?.offer?.[n as number];
    if (!e || !part) return [];
    delete e.offer; e.kept!.shift();
    return [this.give(id, part), ...this.offer(id)];
  }
  /** Gives somebody a part, in gold. Whoever has them all gets a bag. */
  private give(id: string, part: PartId | undefined): Prize {
    if (!part || this.golden(id, part)) return this.bag(id);
    // Whoever finds it first shares it later. Anybody else has it in gold for themselves.
    if (this.ledger.found[part]) this.host.person(id).gold.push(part);
    else this.ledger.found[part] = { by: id, session: this.ledger.session };
    this.sync();
    this.host.changed(id);
    this.host.found(id, part);
    return { kind: "part", what: part };
  }
}
/** The name of what is in a prize. */
export function nameOf(p: { kind: string; what: string }): string {
  if (p.kind === "stickers") return p.what.split(",").map((n) => ART[Number(n)]).join(", ");
  return isPart(p.what) ? PARTS[p.what].name : p.what;
}

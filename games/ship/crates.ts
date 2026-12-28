import { ART, BAG_ART, START_ART } from "./art.ts";
import { FIRST, PARTS, PART_IDS, SMALL, isPart, partOf, type PartId } from "./parts.ts";
import { Prize, type ShipState } from "./schema.ts";
import type { Rules } from "./spec.ts";

/** What somebody has besides a ship. It is kept with the ship. */
export interface Person { album: number[]; gold: string[]; small: string[]; stack: Bag[]; perks: number; box: number }
/** What stays of everybody together. */
export interface Ledger {
  /** Stars for the next party, see evening.ts. */
  eve?: number;
  session: number; found: Record<string, { by: string; session: number }>; shared: string[];
  /** `owed` are bags and `kept` crates that somebody still has to open. */
  people: Record<string, { crates: number; owed: number; kept?: Crate[] }>;
  /** Chapters of another game that nobody was here for yet, best first, and all the chapters that were ever asked for. */
  waiting: string[][]; heard: string[];
  /** The opening that is going on, and how many of its crates are done, for when the server stops halfway. */
  now?: { ranking: string[]; n: number };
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
export const BAGS = 2, PER_BAG = 3, CRATES = 4, OPTIONS = 3;
/** How long the bags and every crate are on the screen. */
export const SHOW = 10;
/** How long the first one here waits for the others, before the crates of a chapter open. */
export const GATHER = 12;
/** So many bags at most open at once. The others stay for the next time. */
const HAND = 8;
/** Which kind each crate of a session has, and who it is for. */
export const PLAN: readonly { for: "winner" | "few"; group: Group }[] = [{ for: "winner", group: "handy" }, { for: "few", group: "strange" }, { for: "few", group: "handy" }, { for: "few", group: "strange" }];

export const newPerson = (): Person => ({ album: [...START_ART], gold: [], small: [], stack: [], perks: 0, box: 0 });
export const newLedger = (): Ledger => ({ session: 0, found: {}, shared: [], people: {}, waiting: [], heard: [] });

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
  /** Who gets things now. Bots don't. */
  here(): string[];
  /** Call when somebody got something, so that it is saved and shown. */
  changed(id: string): void;
  thing(id: string, kind: string): void;
}
/** Bags and crates: who gets what. The odds are fair, nobody gets anything twice, and it never gives an advantage. */
export class Loot {
  ledger: Ledger = newLedger();
  private host: LootHost;
  private ranking: string[] = [];
  /** Seconds since somebody is here for what waits. */
  private since = 0;
  constructor(host: LootHost) { this.host = host; }

  private entry(id: string) { return (this.ledger.people[id] ??= { crates: 0, owed: 0 }); }
  cratesOf(id: string): number { return this.ledger.people[id]?.crates ?? 0; }
  mayUse(id: string, part: PartId): boolean {
    return !groupOf(part, this.host.rules) || this.ledger.shared.includes(part) || this.ledger.found[part]?.by === id || (this.host.rules.shareNow && !!this.ledger.found[part]);
  }
  /** Copies the ledger to what everybody can see. */
  sync(): void {
    const s = this.host.state, L = this.ledger;
    s.session = L.session;
    s.shared.splice(0, s.shared.length, ...L.shared);
    for (const k of [...s.found.keys()]) if (!L.found[k]) s.found.delete(k);
    for (const [k, f] of Object.entries(L.found)) s.found.set(k, f.by);
    for (const [id, p] of s.players) p.crates = this.cratesOf(id);
  }

  // ---------------------------------------------------------------- bags

  /** Opens one bag for somebody. */
  bag(id: string): Prize {
    const h = this.host, p = h.person(id), prize = new Prize();
    prize.id = id;
    if (!p.stack.length) p.stack = shuffle(h.rng, STACK);
    const arts = BAG_ART.filter((a) => !p.album.includes(a)), small = SMALL.filter((t) => !p.small.includes(t)), dull = PART_IDS.filter((q) => !p.gold.includes(q) && this.mayUse(id, q));
    const full = { stickers: arts.length, thing: small.length, gold: dull.length };
    // Whoever has everything of one kind gets something else, so nothing comes twice.
    const want = p.stack.pop()!, kind = full[want] ? want : STACK.find((k) => full[k]) ?? "none";
    prize.kind = kind;
    if (kind === "stickers") { const got = shuffle(h.rng, arts).slice(0, PER_BAG); p.album.push(...got); prize.what = got.join(); }
    if (kind === "thing") { const got = small[Math.floor(h.rng() * small.length)]; p.small.push(got); prize.what = got; h.thing(id, got); }
    if (kind === "gold") { const got = dull[Math.floor(h.rng() * dull.length)]; p.gold.push(got); prize.what = got; }
    h.changed(id);
    return prize;
  }
  /** Bags that somebody missed, opened when they come in. */
  missed(id: string): Prize[] {
    const e = this.ledger.people[id];
    if (!e?.owed) return [];
    const n = Math.min(HAND, e.owed), list = Array.from({ length: n }, () => this.bag(id));
    e.owed -= n;
    return list;
  }

  // ---------------------------------------------------------------- crates

  /**
   * Hands out the bags and crates of one session, and starts the show for it. `ranking` is who did best, best first.
   * With `all` everybody in it takes part, also whoever is not here: what they get is kept until they come. Otherwise it is for who is here.
   */
  award(ranking: string[], all = false): boolean {
    const { host: h, ledger: L } = this, here = h.here(), s = h.state.show;
    if (s.step || !here.length) return false;
    L.session++;
    // Everybody may use what was found before the last session.
    L.shared.push(...Object.entries(L.found).filter(([k, f]) => f.session < L.session && !L.shared.includes(k)).map(([k]) => k));
    this.ranking = [...ranking.filter((id) => all || here.includes(id)), ...shuffle(h.rng, here.filter((id) => !ranking.includes(id)))];
    for (const id of this.ranking) this.entry(id);
    for (const [id, e] of Object.entries(L.people)) if (!here.includes(id)) e.owed = Math.min(60, e.owed + BAGS);
    s.prizes.splice(0, s.prizes.length, ...here.flatMap((id) => Array.from({ length: BAGS }, () => this.bag(id))));
    s.step = "bags"; s.left = SHOW; s.n = 0; s.who = "";
    L.now = { ranking: this.ranking, n: 0 };
    this.sync();
    return true;
  }
  /** Another game had a chapter. It opens once, as soon as somebody of it is here. False when this chapter was here before. */
  chapter(id: string, ranking: string[]): boolean {
    const L = this.ledger;
    if (L.heard.includes(id)) return false;
    L.heard = [...L.heard, id].slice(-100);
    L.waiting.push(ranking);
    return true;
  }
  /** Who may get the next crate: nobody gets more than two while others have fewer. */
  private able(): string[] {
    const least = Math.min(...this.ranking.map((id) => this.cratesOf(id)));
    return this.ranking.filter((id) => this.cratesOf(id) < 2 || this.cratesOf(id) === least);
  }
  /** What is still in the crates of a kind. */
  left(group: Group): PartId[] { return PART_IDS.filter((p) => groupOf(p, this.host.rules) === group && !this.ledger.found[p] && !this.ledger.shared.includes(p)); }
  /** One of those for everybody, at the end of a party. */
  gift(): PartId | undefined { const all = [...this.left("strange"), ...this.left("handy")], part = all[Math.floor(this.host.rng() * all.length)]; if (part) { this.ledger.shared.push(part); this.sync(); } return part; }

  /** Goes on with crate `n` of this session. Whoever is not here keeps theirs, and the show goes on with the next one. */
  private next(n: number): boolean {
    const L = this.ledger;
    for (; n <= CRATES && this.ranking.length; n++) {
      const plan = PLAN[n - 1], rank = this.able(), few = shuffle(this.host.rng, rank.filter((id) => this.cratesOf(id) === Math.min(...rank.map((q) => this.cratesOf(q))))), id = plan.for === "winner" ? rank[0] : few[0], e = this.entry(id);
      e.crates++;
      (e.kept ??= []).push({ group: plan.group, pick: plan.for === "winner" });
      if (L.now) L.now.n = n;
      if (this.open(id, n)) return true;
    }
    delete L.now;
    return this.rest();
  }
  /** Shows a crate that somebody has, if they are here. `n` is 0 for one that waited for them. */
  private open(id: string, n: number): boolean {
    const h = this.host, s = h.state.show, c = this.entry(id).kept?.[0];
    if (!c || !h.here().includes(id)) return false;
    s.who = id; s.step = "crate"; s.left = SHOW; s.n = n;
    s.prizes.splice(0, s.prizes.length);
    const options = shuffle(h.rng, this.left(c.group).length ? this.left(c.group) : this.left(c.group === "handy" ? "strange" : "handy")).slice(0, c.pick ? OPTIONS : 1);
    s.options.splice(0, s.options.length, ...options);
    if (options.length < 2) this.take(id, options[0], true);
    this.sync();
    return true;
  }
  /** Gives somebody a part. An empty crate holds gold paint. */
  private take(id: string, part: string | undefined, crate = false): void {
    if (crate) this.entry(id).kept!.shift();
    const prize = new Prize(), s = this.host.state.show;
    prize.id = id;
    if (part && isPart(part)) {
      this.ledger.found[part] = { by: id, session: this.ledger.session };
      Object.assign(prize, { kind: "part", what: part, gold: true });
    } else {
      const p = this.host.person(id), dull = PART_IDS.filter((q) => !p.gold.includes(q) && this.mayUse(id, q)), got = dull[Math.floor(this.host.rng() * dull.length)];
      if (got) p.gold.push(got);
      Object.assign(prize, { kind: got ? "gold" : "none", what: got ?? "" });
    }
    s.prizes.push(prize);
    this.host.changed(id);
  }
  /** The winner picks one of the three. */
  pick(id: string, n: number): boolean {
    const s = this.host.state.show, part = s.options[n];
    if (s.step !== "crate" || s.who !== id || s.prizes.length || !part) return false;
    this.take(id, part, true);
    s.options.splice(0, s.options.length, part);
    s.left = Math.max(s.left, 3);
    this.sync();
    return true;
  }
  /** Everybody without a crate gets one, at the fourth opening. */
  private rest(): boolean {
    const here = this.host.here(), all = this.ledger.session === 4 ? [...new Set([...this.ranking, ...here])].filter((id) => !this.cratesOf(id)) : [], none = all.filter((id) => here.includes(id)), s = this.host.state.show;
    for (const id of all) if (!none.includes(id)) { const e = this.entry(id); e.crates++; (e.kept ??= []).push({ group: "strange", pick: false }); }
    if (!none.length) return false;
    s.step = "rest"; s.left = SHOW; s.who = "";
    s.prizes.splice(0, s.prizes.length);
    s.options.splice(0, s.options.length);
    for (const id of none) {
      this.entry(id).crates++;
      const all = [...this.left("handy"), ...this.left("strange")];
      this.take(id, all[Math.floor(this.host.rng() * all.length)]);
    }
    this.sync();
    return true;
  }
  /** Begins what waits for the people who are here: a chapter, or a crate that somebody missed. */
  private start(dt: number): boolean {
    const { ledger: L } = this, here = this.host.here(), all = L.now?.ranking ?? L.waiting[0], late = all ? "" : here.find((id) => L.people[id]?.kept?.length);
    if (all ? !all.some((id) => here.includes(id)) : !late) { this.since = 0; return false; }
    this.since += dt;
    if (this.since < (!all || all.every((id) => here.includes(id)) ? 2 : GATHER)) return false;
    this.since = 0;
    if (late) return this.open(late, 0);
    // The server stopped halfway.
    if (L.now) { this.ranking = L.now.ranking; this.next(L.now.n + 1); return true; }
    L.waiting.shift();
    return this.award(all!, true);
  }
  /** Returns true when the next part of the show begins. */
  tick(dt: number): boolean {
    const s = this.host.state.show;
    if (!s.step) return this.start(dt);
    s.left = Math.max(0, s.left - dt);
    if (s.step === "crate" && !s.prizes.length) {
      // Whoever takes too long gets one of the three by chance, and whoever left opens it when they are back.
      if (!this.host.here().includes(s.who)) s.left = 0;
      else if (s.left < 3) this.pick(s.who, Math.floor(this.host.rng() * s.options.length));
    }
    if (s.left > 0) return false;
    const more = s.step === "rest" || (s.step === "crate" && !s.n) ? false : this.next(s.step === "bags" ? 1 : s.n + 1);
    if (!more) { s.step = ""; s.who = ""; s.prizes.splice(0, s.prizes.length); s.options.splice(0, s.options.length); }
    return true;
  }
}
/** The name of what is in a prize. */
export function nameOf(p: { kind: string; what: string }): string {
  if (p.kind === "stickers") return p.what.split(",").map((n) => ART[Number(n)]).join(", ");
  return isPart(p.what) ? PARTS[p.what].name : p.what;
}

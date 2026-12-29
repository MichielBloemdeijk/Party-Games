/** The game where everybody has a ship. Long games never import it, and go on without it: this file is all they know. */
export const SHIP = "ship";
const KINDS = ["energy", "minerals", "science"] as const;
export type Goods = (typeof KINDS)[number];
/** A chapter that the ship still has to hear about, with everybody who took part, best first. It brings them bags and loot boxes. */
export interface Told { id: string; ranking: string[] }
/** What a ship is good for: which of its qualities bring which resource. In the order that decides when two are the same. */
const GOOD_FOR: Record<Goods, readonly string[]> = { energy: ["speed", "attack"], minerals: ["defence", "supply"], science: ["mood"] };
export const WHY: Record<Goods, string> = { energy: "it is fast and fierce", minerals: "it is sturdy and full of stuff", science: "it is such a sight" };
/** From how many points on a ship brings two. */
const TWO = 4;

export interface Harbour {
  /** The chapter that this is about. */
  id: string;
  /** Per side what a ship brought and whose it is, or null. */
  gifts: ({ by: string; kind: Goods; n: number } | null)[];
  /** Per person the paint of their ship, at most two colours. */
  paint: Record<string, string[]>;
}
export interface About { gift: { kind: Goods; n: number; points: number } | null; paint: string[] }

/** Makes something of what the ship answers, which can be anything. Null means that it is not there. */
export function readShips(answer: unknown): Record<string, About> | null {
  const ships = (answer as { ships?: unknown } | null)?.ships;
  if (typeof ships !== "object" || ships === null) return null;
  return Object.fromEntries(Object.entries(ships as Record<string, unknown>).map(([id, s]) => {
    const { perks, paint } = (s ?? {}) as { perks?: Record<string, unknown>; paint?: unknown }, value = (k: string) => { const v = Number(perks?.[k]); return v > 0 ? Math.min(5, v) : 0; };
    const points = KINDS.map((kind) => GOOD_FOR[kind].reduce((n, k) => n + value(k), 0)), most = Math.max(...points);
    return [id, {
      gift: most > 0 ? { kind: KINDS[points.indexOf(most)], n: most >= TWO ? 2 : 1, points: most } : null,
      paint: (Array.isArray(paint) ? paint : []).filter((c) => /^#[0-9a-f]{6}$/i.test(String(c))).slice(0, 2) as string[],
    }];
  }));
}

/** For the museum in the ship: what everybody is called, and who wrote which law. */
export interface Museum { who: (id: string) => { name: string; color: number; bot: boolean } | undefined; laws: { by: string; title: string }[] }

/** Tells the ship about every chapter, and hears what the ships bring. It never holds up the game. */
export class ShipTalk {
  /** Chapters that the ship has not answered to yet, oldest first, and what it said about the last one. */
  told: Told[] = [];
  now: Harbour | null = null;
  /** Seconds until the next try. */
  private again = 0;
  private readonly say?: (to: string, id: string, what: unknown) => void;
  private readonly museum: () => Museum;
  constructor(say: ((to: string, id: string, what: unknown) => void) | undefined, museum: () => Museum) { this.say = say; this.museum = museum; }
  /** For another game, or the one from a file. */
  reset(told: Told[] = [], now: Harbour | null = null): void { this.told = told; this.now = now; this.again = 0; }

  /** Everybody in this chapter gets bags, and there are loot boxes, with the best of the chapter first. Use an `id` that stays the same after a restart. */
  chapter(id: string, ranking: string[]): void {
    this.now = null; this.again = 0;
    if (ranking.length && this.say) this.told = [...this.told, { id, ranking }].slice(-12);
  }
  /** Keeps trying, because the ship may be starting. */
  tick(dt: number): void {
    this.again -= dt;
    const next = this.told[0];
    if (!next || this.again > 0) return;
    this.again = 5;
    const { who, laws } = this.museum();
    this.say?.(SHIP, next.id, {
      k: "chapter", ranking: next.ranking,
      names: Object.fromEntries(next.ranking.flatMap((id) => (who(id) ? [[id, who(id)!.name]] : []))),
      laws: laws.flatMap(({ by, title }) => { const p = who(by); return p && !p.bot ? [{ by, name: p.name, color: p.color, title }] : []; }),
    });
  }
  /** An answer came in. `give` brings something to a side, and says whether that was allowed. True when something changed. */
  heard(from: string, id: string, answer: unknown, sides: readonly string[][], give: (side: number, kind: Goods, n: number) => boolean): boolean {
    const about = from === SHIP && this.told[0]?.id === id ? readShips(answer) : null;
    if (!about) return false;
    this.told.shift(); this.again = 0;
    // An older chapter only had to bring its loot boxes.
    if (this.told.length) return true;
    this.now = {
      id, paint: Object.fromEntries(Object.entries(about).map(([p, x]) => [p, x.paint])),
      gifts: sides.map((people, i) => {
        // One ship per side, the one that has most to give.
        const best = people.filter((p) => about[p]?.gift).sort((a, b) => about[b].gift!.points - about[a].gift!.points)[0], g = best && about[best].gift!;
        return g && give(i, g.kind, g.n) ? { by: best, kind: g.kind, n: g.n } : null;
      }),
    };
    return true;
  }
}

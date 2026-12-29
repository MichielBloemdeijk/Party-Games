import type { Badge } from "../../core/shared/result.ts";
import { BAG_ART, FOUND_ART } from "./art.ts";
import { isPart } from "./parts.ts";
import type { Home } from "./schema.ts";

/** These keys stay in saves. A display is a choice of one per kind, separate from the pieces of a ship. */
export const SHOWCASE = {
  nova: { kind: "trophy", name: "Rising star", goal: 1, won: "First achievement unlocked.", how: "Earn your first achievement." },
  orbit: { kind: "trophy", name: "Grand orbit", goal: 3, won: "Earned achievements in 3 different games.", how: "Earn achievements in 3 different games." },
  rocket: { kind: "trophy", name: "Victory launch", goal: 1, won: "Won the last battle of a War.", how: "Win the last battle of a War." },
  chest: { kind: "chair", name: "Treasure seat", goal: 1, won: "Found a ship part in a crate.", how: "Find a ship part in your own crate." },
  pearl: { kind: "chair", name: "Pearl shell", goal: 5, won: "Earned 5 different achievements.", how: "Earn 5 different achievements." },
  throne: { kind: "chair", name: "Royal velvet", goal: 1, won: "Won a War.", how: "Win a War." },
  bee: { kind: "pal", name: "Bumble", goal: 3, won: "Collected 3 different stickers from bags or ship events.", how: "Collect 3 different stickers from bags or ship events." },
  ray: { kind: "pal", name: "Ripple", goal: 2, won: "Found stickers at 2 different outposts.", how: "Find stickers at 2 different outposts, like the car wash or campfire." },
  toast: { kind: "pal", name: "Crumbs", goal: 1, won: "Finished below every bot in a match with at least 3 bots.", how: "Earn “Humbled by toasters”. Finish below every bot in a match with at least 3 bots." },
  suns: { kind: "lights", name: "Golden hour", goal: 1, won: "Collected gold paint.", how: "Get gold paint from a bag or an empty crate." },
  moons: { kind: "lights", name: "Little worlds", goal: 1, won: "Took a planet in a War.", how: "Take a planet in a War." },
  midnight: { kind: "lights", name: "After party", goal: 1, won: "Finished 10 matches in one evening.", how: "Earn “One more, then bed”. Finish 10 matches in one evening." },
} as const;
export type Award = keyof typeof SHOWCASE;
export type Kind = (typeof SHOWCASE)[Award]["kind"];
export const AWARDS = Object.keys(SHOWCASE) as Award[];
export const isAward = (v: unknown): v is Award => typeof v === "string" && Object.hasOwn(SHOWCASE, v);
export type Progress = Partial<Record<Award, number>>;
export const earned = (p: Progress, id: Award) => (p[id] ?? 0) >= SHOWCASE[id].goal;

/** Save only bounded counts, even when a card makes room for a newer one. */
export function credit(p: Progress, gains: Progress): boolean {
  let changed = false;
  for (const id of AWARDS) {
    const n = gains[id];
    if (typeof n === "number" && Number.isInteger(n) && n > (p[id] ?? 0) && !earned(p, id)) {
      p[id] = Math.min(n, SHOWCASE[id].goal);
      changed = true;
    }
  }
  return changed;
}

export function fromBadges(badges: Badge[]): Progress {
  const count = new Set(badges.map((b) => b.game + "/" + b.id)).size;
  const across = new Set(badges.filter((b) => !b.game).map((b) => b.id));
  return { nova: count, pearl: count, orbit: new Set(badges.map((b) => b.game).filter(Boolean)).size,
    toast: Number(across.has("toasters")), midnight: Number(across.has("onemore")) };
}

export function fromAlbum(album: number[], gold: string[], found: boolean): Progress {
  const stickers = new Set(album);
  return { bee: BAG_ART.filter((a) => stickers.has(a)).length, ray: FOUND_ART.filter((a) => stickers.has(a)).length,
    chest: Number(found), suns: Number(gold.some(isPart)) };
}

export function fromWar(h: Home): Progress {
  const won = new Set([...h.words.keys()].map((k) => h.pieces.get(k)?.what));
  return { rocket: Number(won.has("rocketcup")), throne: Number(won.has("cup")), moons: Number(won.has("colony")) };
}

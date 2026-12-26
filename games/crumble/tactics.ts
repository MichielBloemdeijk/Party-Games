import type { ClassDef, Content, WeaponDef } from "./spec.ts";

/** How a class is played best. Worked out from its weapons, so that classes from the console get fitting tactics too. */
export interface Tactics {
  /** The distance at which the first weapon works best, and the furthest at which shooting makes sense. */
  range: number; reach: number;
  /** Closer than this, their own explosion hurts them. 0 = no explosion. */
  blast: number;
  /** How much of the fighting is done by dashing into people. 1 is normal. */
  ram: number;
  /** Shoots through barriers, so standing behind one costs nothing. */
  bunker: boolean;
  /** Has a weapon for far away, so should get away from anybody who comes close. */
  shy: boolean;
}

/**
 * Simulated matches showed that shooters do equally well from about 2.5 to 7 units away, and worse from further,
 * because the arena is small and the edge is behind them.
 */
const FAR = 7;
/** From here on, part of the pellets or shots misses because of the spread. */
const tight = (w: WeaponDef) => (w.spread > 0 ? 1.2 / w.spread : Infinity);
/** A target can hardly step aside within this distance. */
const quick = (w: WeaponDef) => w.speed * 0.2;

export function tacticsOf(content: Content, c: ClassDef): Tactics {
  const w = content.weapons[c.primary], blast = w.blastRadius > 0 ? w.blastRadius + 0.7 : 0;
  const range = Math.max(blast ? blast + 0.8 : 2, Math.min(w.range * 0.7, tight(w), quick(w), FAR));
  return {
    range, blast, reach: Math.max(range, Math.min(w.range, tight(w) * 2.5)),
    ram: Math.min(3, c.dashKnock / Math.max(0.5, c.dashCooldown)),
    bunker: w.passWalls, shy: range > 6,
  };
}

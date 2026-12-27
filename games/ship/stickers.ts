import { Sticker, type Ship } from "./schema.ts";
import type { Rules } from "./spec.ts";

export type StickerData = Pick<Sticker, "to" | "art" | "size" | "turn" | "x" | "y" | "z" | "nx" | "ny" | "nz">;
const FIELDS = ["to", "art", "size", "turn", "x", "y", "z", "nx", "ny", "nz"] as const;
/** Whatever stickers go on: a ship or a planet. */
export type Wall = Pick<Ship, "stickers" | "authors">;
/** The number that a person has in the stickers of this ship. */
export function authorOf(ship: Wall, id: string): number {
  const i = [...ship.authors].indexOf(id);
  return i >= 0 ? i : ship.authors.push(id) - 1;
}
const whole = (v: unknown, lo: number, hi: number): number => (typeof v === "number" && v >= lo && v <= hi ? Math.round(v) : NaN);
/** Checks what somebody sent. Returns null when anything is wrong with it. */
export function readSticker(o: Record<string, unknown>): StickerData | null {
  const s: StickerData = {
    to: whole(o.to, 1, 65535), art: whole(o.art, 1, 65535), size: whole(o.size, 8, 600), turn: whole(o.turn, 0, 255),
    x: whole(o.x, -4000, 4000), y: whole(o.y, -4000, 4000), z: whole(o.z, -3000, 5600), nx: whole(o.nx, -127, 127), ny: whole(o.ny, -127, 127), nz: whole(o.nz, -127, 127),
  };
  return Object.values(s).some(Number.isNaN) || Math.hypot(s.nx, s.ny, s.nz) < 60 ? null : s;
}

/**
 * Sticks one, and lets the oldest fall off when there are too many. A guest can only push out what other guests stuck.
 * Returns the id, or "" when there is no place.
 */
export function stick(ship: Wall, owner: string, by: string, s: StickerData, id: string, rules: Rules): string {
  const guest = by !== owner, own = authorOf(ship, owner), all = [...ship.stickers].sort((a, b) => Number(a[0]) - Number(b[0])), gone = new Set<string>();
  const left = () => all.filter(([k]) => !gone.has(k)), foreign = (l: typeof all) => l.filter(([, q]) => q.by !== own);
  /** Drops the oldest one that this person may push out. */
  const drop = (l: typeof all): boolean => { const old = (guest ? foreign(l) : l)[0]; if (old) gone.add(old[0]); return !!old; };
  if (guest && foreign(all).length >= rules.guestStickers && !drop(foreign(all))) return "";
  if (left().filter(([, q]) => q.to === s.to).length >= rules.roomStickers && !drop(left().filter(([, q]) => q.to === s.to))) return "";
  if (left().length >= rules.shipStickers && !drop(left())) return "";
  for (const k of gone) ship.stickers.delete(k);
  const q = new Sticker();
  for (const f of FIELDS) q[f] = s[f];
  q.by = authorOf(ship, by);
  ship.stickers.set(id, q);
  return id;
}
/** Takes off everything that guests stuck. Returns how many. */
export function clean(ship: Wall, owner: string): number {
  const own = authorOf(ship, owner), gone = [...ship.stickers].filter(([, s]) => s.by !== own).map(([id]) => id);
  for (const id of gone) ship.stickers.delete(id);
  return gone.length;
}
export const plain = (s: Sticker): StickerData => Object.fromEntries(FIELDS.map((f) => [f, s[f]])) as unknown as StickerData;

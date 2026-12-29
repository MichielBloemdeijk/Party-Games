import type { SavedPlayer } from "./result.ts";

export const PIN = /^\d{4}$/;
/** Wrong PINs in a row before somebody has to wait, and for how many seconds. Every wrong PIN after that doubles it. */
export const TRIES = 5, WAIT = 30, LONGEST_WAIT = 900;

/** What a page asks at the front door. `code` is who this device is now. `make` says that the PIN is a new one for this name. */
export interface LoginAsk { name: string; pin: string; code: string; make?: boolean }
export type LoginAnswer =
  /** You are in. From now on `code` is who this device is. `fresh`: nobody had this name, so keep how you look. */
  | { k: "in"; code: string; player: SavedPlayer; fresh: boolean }
  /** Nobody chose a PIN for this name. Whoever played as this before has this many matches and achievements waiting. */
  | { k: "new"; matches: number; earned: number }
  /** `wait`: so many seconds before the next try. */
  | { k: "wrong"; wait: number };

/** Names are typed on phones, so capitals and extra spaces do not matter. */
export const nameKey = (name: string): string => cleanName(name).normalize("NFKC").toLowerCase().replace(/\s+/g, " ");
/** What is left of a name that somebody typed. The same in all games. */
export const cleanName = (n: unknown): string => (typeof n === "string" ? n.replace(/[^\p{L}\p{N} _.-]/gu, "").trim().slice(0, 14).trim() : "");

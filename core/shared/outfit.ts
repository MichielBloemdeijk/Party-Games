import { SKIN_FIELDS, type SkinDef } from "./common.ts";

/**
 * An outfit that somebody put together from parts, as a short text that fits where the name of a skin goes:
 * `mix-` and then shape, face, hat, suit, cape and shine as one letter each, and the colour of the hat and the cape.
 */
const PARTS = [SKIN_FIELDS.shape, SKIN_FIELDS.face, SKIN_FIELDS.hat, SKIN_FIELDS.suit].map((f) => f.options as readonly string[]);
const MIX = /^mix-([a-z])([a-z])([a-z])([a-z])([ab])([ab])-([0-9a-f]{6})$/;
const letter = (n: number) => String.fromCharCode(97 + Math.max(0, n)), read = new Map<string, SkinDef>();

export const mixOf = (s: SkinDef): string => `mix-${[s.shape, s.face, s.hat, s.suit].map((v, i) => letter(PARTS[i].indexOf(v))).join("")}${letter(+s.cape)}${letter(+s.metal)}-${s.accent.replace("#", "").toLowerCase()}`;
/** The outfit behind such a text, or null when it is none. */
export function mixed(id: string): SkinDef | null {
  const old = read.get(id); if (old) return old;
  const m = MIX.exec(id); if (!m) return null;
  const [shape, face, hat, suit] = PARTS.map((all, i) => all[m[i + 1].charCodeAt(0) - 97]);
  if (!shape || !face || !hat || !suit) return null;
  const def = { name: "Your own", shape, face, hat, accent: `#${m[7]}`, suit, cape: m[5] === "b", metal: m[6] === "b" } as SkinDef;
  if (read.size > 500) read.clear();
  read.set(id, def); return def;
}
/** Looks up what a list does not have. It sits behind the list, so that games can still copy the list itself. */
const behind = new Proxy({}, { get: (t, k) => (typeof k === "string" ? mixed(k) : null) ?? Reflect.get(t, k) });
/** The skins of a game, which also know every outfit that somebody made. Lists of all skins stay the same. */
export const withMixes = <T extends Record<string, SkinDef>>(skins: T): T => Object.assign(Object.create(behind), skins);

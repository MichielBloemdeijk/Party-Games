import { anyway, type Field } from "./fields.ts";
import type { Store, Value } from "./store.ts";

type Entries = Record<string, Record<string, Record<string, Value>>>;
/** A setting that makes a match too different from a normal one. */
export interface Odd { group: string; id: string; key: string; value: Value; normal: Value }

/** Everybody plays on the same map against the same bots, so these never matter. */
const FREE = ["levels", "bots", "skins", "view"];

const free = (f: Field, value: Value, normal: Value) => value === normal || f.fair === anyway || f.type === "text" || f.type === "color";
function fits(f: Field, value: Value, normal: Value): boolean {
  if (free(f, value, normal)) return true;
  if (f.fair) return f.fair(value, normal);
  if (typeof value !== "number" || typeof normal !== "number") return false;
  return value >= Math.min(normal / 2, normal * 2) && value <= Math.max(normal / 2, normal * 2);
}

/**
 * Compares the settings with the built-in ones. A match counts for the leaderboards when nothing is odd. It is `exact` when nothing at all was
 * changed that matters. Something people made themselves is compared with the built-in entry that looks most like it.
 */
export function compare(store: Store<any>, normal: object, content: object, mode: string): { odd: Odd[]; exact: boolean } {
  const base = normal as Entries, odd: Odd[] = [];
  let exact = true;
  for (const [group, entries] of Object.entries(content as Entries)) {
    if (FREE.includes(group)) continue;
    const fields = Object.entries(store.fieldsOf(group));
    for (const [id, e] of Object.entries(entries)) {
      if (group === "modes" && id !== mode) continue;
      const against = (b: Record<string, Value>) => fields.filter(([k, f]) => !fits(f, e[k], b[k])).map(([key]) => ({ group, id, key, value: e[key], normal: b[key] }));
      const own = Object.hasOwn(base[group], id);
      odd.push(...(own ? against(base[group][id]) : Object.values(base[group]).map(against).reduce((a, b) => (b.length < a.length ? b : a))));
      exact &&= own && fields.every(([k, f]) => free(f, e[k], base[group][id][k]));
    }
  }
  return { odd, exact };
}

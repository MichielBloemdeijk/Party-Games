import type { Field } from "./fields.ts";

export type Value = number | boolean | string;
export type ContentOp =
  | { op: "set"; group: string; id: string; key: string; value: Value }
  | { op: "clone"; group: string; id: string; newId: string; name: string }
  | { op: "delete"; group: string; id: string }
  | { op: "reset"; group: string; id: string; key?: string };

type Loose = Record<string, Record<string, Record<string, Value>>>;
const loose = (c: unknown) => c as Loose;

/** Everything a game needs to edit, check and save its settings. `C` is that game's content type. */
export interface Store<C> {
  /** Groups with exactly one entry, called "main". */
  singles: readonly string[];
  fieldsOf(group: string): Record<string, Field>;
  defaultContent(): C;
  applyOp(c: C, op: ContentOp): string | null;
  diffContent(c: C): Loose;
  loadContent(saved: unknown): C;
}

/** Builds the store for one game from its settings (spec) and its built-in entries (library). */
export function createStore<C>(SPEC: Record<string, Record<string, Field>>, library: object, SINGLES: readonly string[]): Store<C> {
  const LIBRARY = library as Loose;
  const fieldsOf = (group: string) => SPEC[group];
  const isGroup = (g: unknown): g is string => typeof g === "string" && Object.hasOwn(SPEC, g);

  /** May a new entry be called this? Names such as "constructor" exist in every object, so a deleted entry would seem to be there still. */
  const isName = (id: unknown): id is string => typeof id === "string" && /^[a-z0-9-]{1,24}$/.test(id) && !(id in {});

  function builtIn(group: string, id: string): Record<string, Value> | null {
    const lib = LIBRARY[group];
    if (!Object.hasOwn(lib, id)) return null;
    return { ...blank(group), ...lib[id] };
  }
  function blank(group: string): Record<string, Value> {
    return Object.fromEntries(Object.entries(fieldsOf(group)).map(([k, f]) => [k, f.def]));
  }

  function defaultContent(): C {
    const out: Loose = {};
    for (const g of Object.keys(SPEC)) {
      out[g] = {};
      for (const id of Object.keys(LIBRARY[g])) out[g][id] = builtIn(g, id)!;
    }
    return out as unknown as C;
  }

  /** Cleans one value, or returns undefined if it can't be used. */
  function clean(c: C, f: Field, v: unknown): Value | undefined {
    switch (f.type) {
      case "num": return typeof v === "number" && Number.isFinite(v) ? Math.min(f.max, Math.max(f.min, v)) : undefined;
      case "bool": return typeof v === "boolean" ? v : undefined;
      case "color": return typeof v === "string" && /^#[0-9a-f]{6}$/i.test(v) ? v : undefined;
      case "pick": return typeof v === "string" && f.options.includes(v) ? v : undefined;
      case "text": return typeof v === "string" ? v.slice(0, f.long ? 2000 : 32) : undefined;
      case "ref":
        if (typeof v !== "string") return undefined;
        return (v === "" && f.optional) || Object.hasOwn(loose(c)[f.group], v) ? v : undefined;
    }
  }

  /** Applies one untrusted edit. Returns an error message, or null when it worked. */
  function applyOp(c: C, op: ContentOp): string | null {
    if (!op || !isGroup(op.group) || typeof op.id !== "string") return "Unknown setting";
    const group = op.group, entries = loose(c)[group], fields = fieldsOf(group);
    if (!Object.hasOwn(entries, op.id)) return `There is no ${group} entry "${op.id}"`;
    const entry = entries[op.id];

    switch (op.op) {
      case "set": {
        if (typeof op.key !== "string" || !Object.hasOwn(fields, op.key)) return "Unknown setting";
        const v = clean(c, fields[op.key], op.value);
        if (v === undefined) return `That value doesn't work for ${op.key}`;
        entry[op.key] = v;
        return null;
      }
      case "clone": {
        if (SINGLES.includes(group)) return "This group can't have more entries";
        if (!isName(op.newId)) return "Use a short name with letters or numbers";
        if (Object.hasOwn(entries, op.newId)) return "That name is already taken";
        if (Object.keys(entries).length >= 60) return "Too many entries";
        entries[op.newId] = { ...entry, name: String(op.name ?? op.newId).slice(0, 32) };
        return null;
      }
      case "delete": {
        if (SINGLES.includes(group)) return "This entry is required";
        if (Object.hasOwn(LIBRARY[group], op.id)) return "Built-in entries can't be deleted";
        for (const g of Object.keys(SPEC)) {
          for (const [k, f] of Object.entries(fieldsOf(g))) {
            if (f.type !== "ref" || f.group !== group) continue;
            const user = Object.values(loose(c)[g]).find((e) => e[k] === op.id);
            if (user) return `Still used by ${user.name}`;
          }
        }
        delete entries[op.id];
        return null;
      }
      case "reset": {
        const base = builtIn(group, op.id);
        if (!base) return "Custom entries have no original to reset to";
        if (op.key === undefined) Object.assign(entry, base);
        else if (Object.hasOwn(fields, op.key)) entry[op.key] = base[op.key];
        else return "Unknown setting";
        return null;
      }
      default: return "Unknown action";
    }
  }

  /** What to save: changed values of built-in entries, and custom entries in full. */
  function diffContent(c: C): Loose {
    const out: Loose = {};
    for (const g of Object.keys(SPEC)) {
      for (const [id, entry] of Object.entries(loose(c)[g])) {
        const base = builtIn(g, id);
        const changed = base ? Object.entries(entry).filter(([k, v]) => v !== base[k]) : Object.entries(entry);
        if (changed.length) (out[g] ??= {})[id] = Object.fromEntries(changed);
      }
    }
    return out;
  }

  /** Restores a saved diff. Anything that no longer fits the spec is dropped. */
  function loadContent(saved: unknown): C {
    const c = defaultContent();
    if (!saved || typeof saved !== "object") return c;
    const groups = Object.entries(saved as Loose).filter(([g, e]) => isGroup(g) && e && typeof e === "object") as [string, Loose[string]][];
    // Create custom entries first so that references between them resolve.
    for (const [g, entries] of groups) {
      for (const id of Object.keys(entries)) {
        if (!Object.hasOwn(loose(c)[g], id) && !SINGLES.includes(g) && isName(id)) loose(c)[g][id] = blank(g);
      }
    }
    for (const [g, entries] of groups) {
      for (const [id, values] of Object.entries(entries)) {
        for (const [key, value] of Object.entries(values ?? {})) applyOp(c, { op: "set", group: g, id, key, value });
      }
    }
    return c;
  }

  return { singles: SINGLES, fieldsOf, defaultContent, applyOp, diffContent, loadContent };
}

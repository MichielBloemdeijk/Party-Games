// Takes the place of @colyseus/schema in simulated matches, see plain.ts. The same fields and the same starting values,
// but without the bookkeeping for players on other computers, which takes up to half of the time.
// It only has what the rules use. Anything else fails at once, instead of quietly playing differently.

class PlainMap<V> extends Map<string, V> {
  /** The real one turns every key into text as well. */
  override set(key: string, v: V): this { return super.set(typeof key === "string" ? key : String(key), v); }
  toJSON(): Record<string, V> { return Object.fromEntries(this); }
  clone(): PlainMap<V> { const out = new PlainMap<V>(); for (const [k, v] of this) out.set(k, copy(v)); return out; }
}
class PlainArray<V> extends Array<V> {
  /** filter, map and so on give a normal list. */
  static override get [Symbol.species](): ArrayConstructor { return Array; }
  clear(): void { this.length = 0; }
  toJSON(): V[] { return Array.from(this); }
  clone(): PlainArray<V> { return listOf(Array.from(this, copy)); }
}
/** Not with new PlainArray(...list), because a list with one number would become that many empty places. */
const listOf = <V>(from: Iterable<V>): PlainArray<V> => { const out = new PlainArray<V>(); for (const v of from) out.push(v); return out; };
const copy = <V>(v: V): V => (typeof v === "object" && v !== null && "clone" in v ? (v as { clone(): V }).clone() : v);

const VALUES = ["string", "boolean", "number", "int8", "uint8", "int16", "uint16", "int32", "uint32", "float32", "float64"];
type New = new () => unknown;
class Field {
  start: unknown = undefined;
  readonly kind: "value" | "ref" | "map" | "array"; readonly of?: New;
  constructor(kind: Field["kind"], of?: New) { this.kind = kind; this.of = of; }
  default(v: unknown): this { this.start = v; return this; }
  optional(): this { return this; }
}
export const t = {
  ...Object.fromEntries(VALUES.map((k) => [k, () => new Field("value")])),
  ref: (of: New) => new Field("ref", of), map: () => new Field("map"), array: () => new Field("array"),
};

const TOOLS = {
  map: <V>(v?: Map<string, V> | Record<string, V>) => { const out = new PlainMap<V>(); if (v) for (const [k, x] of v instanceof Map ? v : Object.entries(v)) out.set(k, x); return out; },
  array: listOf, copy,
  isMap: (v: unknown) => v instanceof PlainMap, isArray: (v: unknown) => v instanceof PlainArray,
};

/**
 * Makes a class with these fields. It is written out as code, because then every field is simply set in the constructor,
 * and that makes reading them as fast as in any other class.
 */
export function schema(fields: Record<string, Field>, name = "Plain"): New {
  const names = Object.keys(fields), wrong = names.find((k) => !(fields[k] instanceof Field) || !/^[A-Za-z_]\w*$/.test(k));
  if (wrong !== undefined || !/^\w+$/.test(name)) throw Error(`plain-schema.ts does not know this kind of field: ${name}.${wrong}`);
  const values = names.filter((k) => fields[k].kind === "value" || fields[k].kind === "ref"), lists = names.filter((k) => !values.includes(k));
  const code = `return class ${name} {
    ${lists.map((k) => { const { kind } = fields[k], is = kind === "map" ? "isMap" : "isArray"; return `#${k} = T.${kind}(${kind === "array" ? "[]" : ""});
    get ${k}() { return this.#${k}; }
    set ${k}(v) { this.#${k} = v == null || T.${is}(v) ? v : T.${kind}(v); }`; }).join("\n    ")}
    constructor(from) {
      ${values.map((k) => `this.${k} = ${fields[k].kind === "ref" ? `new F.${k}.of()` : `F.${k}.start`};`).join("\n      ")}
      if (from) Object.assign(this, from);
    }
    assign(from) { return Object.assign(this, from); }
    clone() { const out = new ${name}(); for (const k of N) out[k] = T.copy(this[k]); return out; }
    toJSON() { const out = {}; for (const k of N) if (this[k] !== undefined && this[k] !== null) out[k] = this[k]; return JSON.parse(JSON.stringify(out)); }
  }`;
  return new Function("T", "F", "N", code)(TOOLS, fields, names) as New;
}
export { PlainMap as MapSchema, PlainArray as ArraySchema };
/** Games set the size of its buffer. Nothing is ever sent here. */
export class Encoder { static BUFFER_SIZE = 0; }

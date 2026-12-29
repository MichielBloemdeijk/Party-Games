import { ArraySchema, MapSchema, Schema } from "@colyseus/schema";

/**
 * A running game as text, and back. It copies everything that can be reached from the simulation, so the games don't have to do anything for it.
 * Functions cannot be copied: a new simulation has its own, in the same places. A function in a place that a new one does not have is reported in `odd`.
 */
export interface Kept { root: unknown; nodes: Node[]; odd: string[]; land?: Record<string, number> }
type Node =
  | { k: "o"; c?: string; p: [string, unknown][] } | { k: "a"; v: unknown[]; p?: [string, unknown][] } | { k: "m"; v: [unknown, unknown][] } | { k: "s"; v: unknown[] }
  | { k: "t"; c: string; v: string } | { k: "S"; c: string; p: [string, unknown][]; own: [string, unknown][] } | { k: "M"; v: [string, unknown][] } | { k: "A"; v: unknown[] } | { k: "f" } | { k: "w" }
  /** A part of the landscape, see `Land`. */
  | { k: "l"; at: string };
const TYPED: Record<string, any> = { Uint8Array, Int8Array, Uint16Array, Int16Array, Uint32Array, Int32Array, Float32Array, Float64Array, Uint8ClampedArray };

/** Every class by its name, see stand-ins/names.js. */
const named = (globalThis as { partyClasses?: Map<string, object[]> }).partyClasses ?? new Map<string, object[]>();
/** Two classes can have the same name, so what they can do is part of what we call them. */
const looks = new WeakMap<object, string>();
const look = (p: object): string => { let l = looks.get(p); if (l === undefined) looks.set(p, l = `${(p.constructor as { name: string }).name}(${Object.getOwnPropertyNames(p).filter((k) => k !== "constructor").sort().join()})`); return l; };
const nameOf = (o: object): string => { const p = Object.getPrototypeOf(o) as object | null; return p ? look(p) : ""; };
const classOf = (name: string): object | undefined => named.get(name.slice(0, name.indexOf("(")))?.find((p) => look(p) === name);
const fieldsOf = (s: Schema): string[] => { const m = (s.constructor as any)[Symbol.metadata] ?? {}, out: string[] = []; for (let i = 0; m[i]; i++) out.push(m[i].name); return out; };
const b64 = (b: Uint8Array): string => { let s = ""; for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode(...b.subarray(i, i + 8192)); return btoa(s); };
const unb64 = (t: string): Uint8Array<ArrayBuffer> => Uint8Array.from(atob(t), (c) => c.charCodeAt(0));

/**
 * Big things that are the same in every match on a level, such as the roads. A game makes them once and never changes them, so every simulation has the very same object.
 * They don't have to be kept: we only write down which part of it something is.
 */
export interface Land { names: Map<object, string>; parts: Map<string, object>; sizes: Record<string, number> }
interface Sim { content: unknown; state: { mode: string; level: string } }
/** Finds them by starting a match in another simulation. */
export function landOf(def: { create(o: any): any }, content: unknown, mode: string, level: string): Record<string, object> {
  try {
    const twin = def.create({ content, emit: () => {}, tell: () => {}, rounds: {} });
    twin.setBots(0); twin.setMode(mode); twin.setLevel(level); twin.toLobby(); twin.startMatch();
    return Object.fromEntries(Object.entries(twin).filter(([k, v]) => v !== null && typeof v === "object" && k !== "content" && k !== "state")) as Record<string, object>;
  } catch { return {}; }
}
const walked = new WeakMap<object, object[]>();
/** Everything inside, always in the same order. */
function inside(root: object): object[] {
  const had = walked.get(root); if (had) return had;
  const seen = new Set<object>([root]);
  for (const o of seen) {
    const next: unknown[] = o instanceof Map ? [...o].flat() : o instanceof Set ? [...o] : ArrayBuffer.isView(o) ? [] : Object.keys(o).filter((k) => !Object.getOwnPropertyDescriptor(o, k)!.get).map((k) => (o as Record<string, unknown>)[k]);
    for (const v of next) if (v !== null && typeof v === "object") seen.add(v);
  }
  const all = [...seen]; walked.set(root, all); return all;
}
/** `only`: the names that somebody wrote down. Without it, what this simulation shares with the other one. */
export function share(twin: Record<string, object>, sim: Sim | null, only?: Record<string, number>): Land {
  const names = new Map<object, string>(), parts = new Map<string, object>(), sizes: Record<string, number> = {};
  for (const [k, root] of Object.entries(twin)) {
    if (only ? !(k in only) : (sim as unknown as Record<string, unknown>)[k] !== root) continue;
    const all = inside(root); sizes[k] = all.length;
    if (only && only[k] !== all.length) throw new Error(`The ${k} is not what it was`);
    all.forEach((o, i) => { if (!names.has(o)) names.set(o, `${k} ${i}`); parts.set(`${k} ${i}`, o); });
  }
  return { names, parts, sizes };
}

/** `skip` are objects that belong to the outside, such as what the room gave to the game. */
export function keep(root: object, skip: (path: string, v: object) => boolean = () => false, land?: Land): Kept {
  const used: Record<string, number> = {};
  const nodes: Node[] = [], ids = new Map<object, number>(), odd: string[] = [], todo: (() => void)[] = [];
  const put = (v: unknown, path: string): unknown => {
    if (typeof v === "number") return Number.isFinite(v) && !Object.is(v, -0) ? v : { n: Object.is(v, -0) ? "-0" : String(v) };
    if (v === null || typeof v === "string" || typeof v === "boolean") return v;
    if (v === undefined) return { u: 1 };
    if (typeof v === "bigint" || typeof v === "symbol") { odd.push(`${path}: ${typeof v}`); return { u: 1 }; }
    const o = v as object, had = ids.get(o);
    if (had !== undefined) return { r: had };
    const id = nodes.length; ids.set(o, id); nodes.push({ k: "f" });
    if (typeof v === "function" || skip(path, o)) return { r: id };
    const part = land?.names.get(o);
    if (part) { const k = part.split(" ")[0]; used[k] ??= land!.sizes[k]; nodes[id] = { k: "l", at: part }; return { r: id }; }
    todo.push(() => { nodes[id] = node(o, path); });
    return { r: id };
  };
  // Something that is worked out when you ask for it is a function too.
  const props = (o: object, path: string): [string, unknown][] => Object.keys(o).filter((k) => !Object.getOwnPropertyDescriptor(o, k)!.get).map((k) => [k, put((o as Record<string, unknown>)[k], `${path}.${k}`)]);
  const node = (o: object, path: string): Node => {
    if (o instanceof MapSchema) return { k: "M", v: [...o.entries()].map(([k, v]) => [String(k), put(v, `${path}[${String(k)}]`)]) };
    if (o instanceof ArraySchema) return { k: "A", v: [...o].map((v, i) => put(v, `${path}[${i}]`)) };
    if (o instanceof Schema) { const f = fieldsOf(o); return { k: "S", c: nameOf(o), p: f.map((k) => [k, put((o as any)[k], `${path}.${k}`)]), own: Object.keys(o).filter((k) => !f.includes(k) && !k.startsWith("~") && !k.startsWith("$")).map((k) => [k, put((o as any)[k], `${path}.${k}`)]) }; }
    if (Array.isArray(o)) { const v = Array.from(o, (x, i) => put(x, `${path}[${i}]`)), more = Object.keys(o).filter((k) => !/^\d+$/.test(k)); return more.length ? { k: "a", v, p: more.map((k) => [k, put((o as any)[k], `${path}.${k}`)]) } : { k: "a", v }; }
    if (o instanceof Map) return { k: "m", v: [...o].map(([k, v], i) => [put(k, `${path}<key ${i}>`), put(v, `${path}<${typeof k === "object" ? i : String(k)}>`)]) };
    if (o instanceof Set) return { k: "s", v: [...o].map((v, i) => put(v, `${path}<${i}>`)) };
    if (ArrayBuffer.isView(o)) return { k: "t", c: o.constructor.name, v: b64(new Uint8Array(o.buffer, o.byteOffset, o.byteLength)) };
    if (o instanceof WeakMap || o instanceof WeakSet) return { k: "w" };
    const p = Object.getPrototypeOf(o);
    return p === Object.prototype || p === null ? { k: "o", p: props(o, path) } : { k: "o", c: nameOf(o), p: props(o, path) };
  };
  const first = put(root, "sim");
  while (todo.length) todo.pop()!();
  return { root: first, nodes, odd, land: used };
}

/** Something with functions of its own, which may hold on to the object that they are in. */
const alive = (o: object): boolean => Object.keys(o).some((k) => { const d = Object.getOwnPropertyDescriptor(o, k)!; return !!d.get || typeof d.value === "function"; });
/**
 * Puts what was kept into a new simulation. Objects with a class or with functions are filled again, because the room and those functions hold on to them.
 * Plain data always becomes a new object: the one that is there can belong to everybody, like the track of a race or the walls of a level.
 */
export function fill(root: object, kept: Kept, land?: Land): string[] {
  const made = new Array<unknown>(kept.nodes.length), done = new Set<number>(), bad: string[] = [], used = new Set<object>();
  const get = (v: unknown, now: unknown, path: string): unknown => {
    if (v === null || typeof v !== "object") return v;
    const x = v as { n?: string; u?: 1; r?: number };
    if (x.n) return x.n === "-0" ? -0 : Number(x.n);
    if (x.r === undefined) return undefined;
    if (!done.has(x.r)) { done.add(x.r); build(x.r, kept.nodes[x.r], now, path); }
    return made[x.r];
  };
  const reuse = (now: unknown, ok: (o: object) => boolean): object | null => { if (now === null || typeof now !== "object" || used.has(now) || (now !== root && !ok(now))) return null; used.add(now); return now; };
  const build = (id: number, n: Node, now: unknown, path: string): void => {
    switch (n.k) {
      case "f": {
        // Something made during the match, such as a bot, can hold on to what the simulation has itself, such as its dice.
        const name = path.slice(path.lastIndexOf(".") + 1), own = root as Record<string, unknown>;
        made[id] = now ?? (typeof own[name] === "function" ? (...a: unknown[]) => (own[name] as (...a: unknown[]) => unknown)(...a) : undefined);
        if (made[id] === undefined) bad.push(path);
        return;
      }
      case "w": made[id] = now; return;
      case "l": made[id] = land?.parts.get(n.at); if (!made[id]) bad.push(`${path}: no class for ${n.at}`); return;
      case "t": { made[id] = new TYPED[n.c](unb64(n.v).buffer); return; }
      case "a": { const before = Array.isArray(now) ? now : [], a: unknown[] = []; made[id] = a; const v = n.v.map((x, i) => get(x, before[i], `${path}[${i}]`)); for (const x of v) a.push(x); for (const [k, x] of n.p ?? []) (a as any)[k] = get(x, (a as any)[k], `${path}.${k}`); return; }
      case "m": { const before: Map<unknown, unknown> = now instanceof Map ? now : new Map(), m = new Map<unknown, unknown>(), keys = [...before.keys()]; made[id] = m; const v = n.v.map(([k, x], i) => { const key = get(k, typeof k === "object" ? keys[i] : undefined, `${path}<key ${i}>`); return [key, get(x, before.get(key), `${path}<${String(key)}>`)] as const; }); for (const [k, x] of v) m.set(k, x); return; }
      case "s": { const s = new Set<unknown>(), before = now instanceof Set ? [...now] : []; made[id] = s; const v = n.v.map((x, i) => get(x, before[i], `${path}<${i}>`)); for (const x of v) s.add(x); return; }
      case "M": {
        const m = (reuse(now, (o) => o instanceof MapSchema) ?? new MapSchema()) as MapSchema<unknown>, before = new Map([...m.entries()]); made[id] = m;
        const v = n.v.map(([k, x]) => [k, get(x, undefined, `${path}[${k}]`)] as const);
        for (const k of before.keys()) m.delete(k);
        for (const [k, x] of v) m.set(k, x as any);
        return;
      }
      case "A": { const a = (reuse(now, (o) => o instanceof ArraySchema) ?? new ArraySchema()) as ArraySchema<unknown>; made[id] = a; const v = n.v.map((x, i) => get(x, undefined, `${path}[${i}]`)); if (a.length) a.splice(0, a.length); for (const x of v) a.push(x as any); return; }
      case "S": {
        const proto = classOf(n.c), old = reuse(now, (o) => o instanceof Schema && nameOf(o) === n.c);
        if (!old && !proto) { bad.push(`${path}: no class ${n.c}`); return; }
        const s = (old ?? new (proto as { constructor: new () => object }).constructor()) as any; made[id] = s;
        for (const [k, x] of [...n.p, ...n.own]) { const v = get(x, s[k], `${path}.${k}`); if (s[k] !== v) s[k] = v; }
        return;
      }
      case "o": {
        const proto = n.c ? classOf(n.c) : Object.prototype, old = reuse(now, (o) => { const p = Object.getPrototypeOf(o); return n.c ? !!p && look(p) === n.c : (p === Object.prototype || p === null) && alive(o); });
        if (!old && !proto) { bad.push(`${path}: no class ${n.c}`); return; }
        const o = (old ?? Object.create(proto!)) as Record<string, unknown>; made[id] = o;
        const have = new Set(n.p.map(([k]) => k));
        for (const k of Object.keys(o)) if (!have.has(k) && !Object.getOwnPropertyDescriptor(o, k)!.get) delete o[k];
        // The order counts too, for whoever walks over them.
        const now_ = Object.keys(o).filter((k) => have.has(k));
        if (now_.some((k, i) => k !== n.p[i][0])) { const was = { ...o }; for (const k of now_) delete o[k]; for (const [k] of n.p) if (k in was) o[k] = was[k]; }
        for (const [k, x] of n.p) { const v = get(x, old ? o[k] : (now as Record<string, unknown> | undefined)?.[k], `${path}.${k}`); if (!(k in o) || !Object.is(o[k], v)) { try { o[k] = v; } catch { bad.push(`${path}.${k} cannot be set`); } } }
      }
    }
  };
  get(kept.root, root, "sim");
  return bad;
}

import { rngFrom } from "../../core/shared/random.ts";
import { plainPiece, readPiece } from "./build.ts";
import type { Homes as Berths } from "./flight.ts";
import { SPRINGY } from "./garden.ts";
import { TALL, cross, dot, land, plus, unit, type Vec } from "./move.ts";
import { UNIT, ballsOf, partNeeded, pieceOf, placed, rotate, spun, turnOf, type Use } from "./pieces.ts";
import { PLACES, dirOf, heightOf, type PlaceDef } from "./places.ts";
import { both, towards } from "./pose.ts";
import type { Keep } from "./saves.ts";
import { Home, Note, Piece, type Fx, type Placing, type Player, type ShipState } from "./schema.ts";
import { SHOWCASE, credit, earned, fromWar, isAward, type Progress } from "./showcase.ts";
import type { Rules } from "./spec.ts";
import { clean, plain, readSticker, stick, type StickerData } from "./stickers.ts";

// Everybody has a planet of their own, next to their ship. It is never empty, it is kept for ever, and wars leave things on it.
// The browser uses the first half of this file too: where it is, what you bump into and what you can use.

/** `Player.on`, `Ship.at` and `Ship.goes` have this number and up for home planets. */
export const HOME = 100;
/** So many planets fit around space. People who are here always have theirs. */
export const HOMES = 24;
/** The number that a sticker on the ground has instead of a piece. */
export const GROUND = 65535;
export const RADIUS = 10;
/** Things that somebody can put down, on top of what came out of wars. */
export const MOST = 110;
const FROM_WARS = 48, NOTES = 16, NOTES_EACH = 3, BACK = 20, REACH = 3.4, SEATS = 8;
export const NOTE_LENGTH = 80;

/** Something on a home that you can use. `at` and `up` say where to look. */
export interface HomeUse { at: Vec; up: number; label: string; says: string[]; does: Use["does"]; piece: number; n: number }
export interface HomePlace extends PlaceDef { id: string; on: number; can: HomeUse[] }

/** In a wide bow around all other places, and not over the row of ships that wait. */
export function spotOf(slot: number): { x: number; y: number } {
  const a = ((slot % 2 ? -1 : 1) * (Math.floor(slot / 2) + 0.5) * 290 * Math.PI) / 180 / HOMES;
  return { x: Math.round(Math.sin(a) * 168), y: Math.round(75 + Math.cos(a) * 168) };
}
/** The number of a text, always the same. */
export function seedOf(text: string): number { let h = 2166136261; for (const c of text) h = Math.imul(h ^ c.codePointAt(0)!, 16777619); return ((h ^ (h >>> 15)) >>> 0) % 60000; }
/** Where the middle of a home is when you walk around on it, and how far its ground is from there. */
const shape = (seed: number) => ({ r: RADIUS, seed: seed % 97 }) as PlaceDef;
/** A place on the ground, in a direction and so many metres from the middle of the first view. `a` = 0 is where people arrive. */
const MIDDLE: Vec = dirOf(1, 0.4);
function around(a: number, far: number, from: Vec = MIDDLE): Vec {
  const side = unit(cross(from, [0, 0, 1])), other = cross(from, side), k = far / RADIUS, v = plus([side[0] * Math.cos(a), side[1] * Math.cos(a), side[2] * Math.cos(a)], other, Math.sin(a));
  return unit(plus([from[0] * Math.cos(k), from[1] * Math.cos(k), from[2] * Math.cos(k)], v, Math.sin(k)));
}
/** How a piece stands straight up in this direction. It looks towards `to`. */
export function upright(u: Vec, to: Vec): [number, number, number, number] {
  const q = towards(u), f = rotate(q, [0, 1, 0]), d = plus(to, u, -dot(to, u));
  return both(q, spun(Math.atan2(dot(cross(f, d), u), dot(f, d))));
}
/** How much room a piece takes on the ground. */
function wide(what: string): number { return what === "pond" ? 2.3 : what === "mushroom" ? 1.1 : Math.max(0.5, ...pieceOf(what).solids.map(([x, y, r]) => Math.hypot(x, y) + r)); }

const places = new WeakMap<Home, { key: string; place: HomePlace }>();
/** What there is to walk on, bump into and use on a home. Made again when something changed. */
export function placeOf(id: string, h: Home): HomePlace {
  const key = `${h.rev},${h.slot},${h.name},${h.pieces.size}`, old = places.get(h);
  if (old?.key === key && (!id || id === old.place.id)) return old.place;
  const base = shape(h.seed), name = h.name ? `the planet of ${h.name}` : "a planet", place: HomePlace = { ...base, ...spotOf(h.slot), id, on: HOME + h.slot, name, hello: `Welcome to ${name}.`, ground: "#7fb069", look: MIDDLE, solids: [], uses: [], can: [], pads: [] };
  const high = (v: Vec) => Math.hypot(...v) - heightOf(place, ...unit(v));
  for (const [k, p] of h.pieces) {
    const def = pieceOf(p.what), mid = unit([p.x, p.y, p.z]), up = dot(rotate(turnOf(p), [0, 0, 1]), mid), size = p.size / 100;
    if (up > 0.85) for (const [x, y, r, top, low = 0] of def.solids) {
      const a = placed(p, [x, y, low]);
      if (high(a) < TALL) place.solids.push({ at: unit(a), r: r * size, h: high(placed(p, [x, y, top])), ...(p.what === "campfire" ? { hot: true } : {}) });
    } else for (const [c, r] of ballsOf(p)) if (high(c) - r < TALL && high(c) + r > 0.1) place.solids.push({ at: unit(c), r, h: high(c) + r });
    if (up > 0.7 && SPRINGY.includes(p.what)) place.pads!.push(mid);
    if (p.what === "campfire") place.look = mid;
    def.uses?.forEach((u, n) => {
      if (!WORKS.has(u.does)) return;
      const at = placed(p, [u.x, u.y, u.z]);
      place.can.push({ at: unit(at), up: high(at), label: u.does === "sit" ? "Sit down" : u.label, says: [...(u.says ?? [])], does: u.does, piece: Number(k), n });
    });
  }
  places.set(h, { key, place });
  return place;
}
/** What still does something when it stands on a planet. */
const WORKS = new Set<Use["does"]>(["show", "toggle", "pet", "dance", "sit", "launch", "boost", "rest", "warm", "sing", "splash", "tickle", "raise", "mail", "read", "cheer", "cuckoo"]);
/** The home that somebody with this `on` walks on. */
export function homeAt(state: ShipState, on: number): HomePlace | undefined {
  if (on >= HOME) for (const [id, h] of state.homes) if (h.slot === on - HOME) return placeOf(id, h);
  return undefined;
}
export const placeAt = (state: ShipState, on: number): PlaceDef | undefined => PLACES[on - 1] ?? homeAt(state, on);
/** All homes by their number, for ships that fly there. */
export function berths(state: ShipState): Berths { const all = new Map<number, PlaceDef>(); for (const [id, h] of state.homes) all.set(HOME + h.slot, placeOf(id, h)); return all; }

// ---------------------------------------------------------------- how it begins

interface Stand { what: string; u: Vec; to: Vec; size?: number; color?: number }
function stand(s: Stand, ground: PlaceDef): Piece {
  const p = new Piece(), l = heightOf(ground, ...s.u) * 1000, q = upright(s.u, s.to).map((v) => Math.round(v * UNIT));
  return Object.assign(p, { what: s.what, x: Math.round(s.u[0] * l), y: Math.round(s.u[1] * l), z: Math.round(s.u[2] * l), qx: q[0], qy: q[1], qz: q[2], qw: q[3], size: s.size ?? 100, color: s.color ?? 0 });
}
export const apart = (a: Vec, b: Vec) => Math.acos(Math.max(-1, Math.min(1, dot(a, b)))) * RADIUS;
/** What grows on a planet. Everybody has one of these. */
const KINDS: string[][] = [["tree", "tree", "tree", "bush", "flowers"], ["pine", "pine", "rocks", "bush", "pine"], ["palm", "palm", "flowers", "rocks", "bush"], ["cactus", "rocks", "cactus", "flowers", "palm"], ["tree", "mushroom", "pine", "flowers", "mushroom"]];
/** A planet that looks like somebody lives there, before its owner did anything. The same for the same seed. */
export function plant(seed: number): Piece[] {
  const rng = rngFrom(seed + 1), ground = shape(seed), side = rng() < 0.5 ? 1 : -1, list: Stand[] = [], put = (what: string, a: number, far: number, o: Partial<Stand> = {}) => { list.push({ what, u: around(a * side, far), to: MIDDLE, ...o }); };
  const j = (v: number, by = 0.12) => v + (rng() * 2 - 1) * by;
  // From where you land you see it all: the fire, the hut and the flag on one side, one big tree and the pond on the other.
  const grows = KINDS[Math.floor(rng() * KINDS.length)], big = grows[0] === "cactus" ? "palm" : grows[0];
  put("campfire", 0, 0, { to: around(0, 5) });
  put("gardenbench", j(1.75), 2.9); put("gardenbench", j(-1.75), 2.9);
  put("hut", j(2.2, 0.06), 4.7); put("flagpole", j(2.95, 0.05), 3.3); put(big, j(-2.35, 0.06), 4.9, { size: 165 }); put("mailbox", j(0.62), 5.2, { to: around(0, 9) });
  put("pond", j(-1.12, 0.05), 5.5); put("nose", j(1.5), j(9.5, 0.6));
  put("lantern", 0.42, 3.4); put("lantern", -0.42, 3.4);
  put("mushroom", j(-0.75), j(9, 0.6)); put("mushroom", j(-2.1), j(10.5, 0.8), { size: 130 });
  for (let n = 0, tries = 0; n < 22 && tries < 400; tries++) {
    const what = grows[Math.floor(rng() * grows.length)], u = dirOf(Math.asin(rng() * 2 - 1), rng() * Math.PI * 2);
    // The view of whoever lands stays open.
    if (apart(u, MIDDLE) < 5.5 || (apart(u, around(0, 7)) < 4.5) || list.some((s) => apart(s.u, u) < wide(s.what) + wide(what) + 0.7)) continue;
    list.push({ what, u, to: dirOf(0, rng() * 6), size: Math.round(80 + rng() * 55) });
    n++;
  }
  return list.map((s) => stand(s, ground));
}
/** A free place for something that a war left, as close to the fire as possible, so that it stands in rows around it. */
function room(h: Home, what: string, from: number): Vec {
  const fire = placeOf("", h).look, all = [...h.pieces.values()].map((p) => ({ u: unit([p.x, p.y, p.z]), r: wide(p.what) * (p.size / 100) })), need = wide(what) + 0.35;
  for (let far = from; far < 30; far += 1.15) {
    const n = Math.max(1, Math.floor((Math.sin(Math.min(far / RADIUS, 3)) * RADIUS * Math.PI * 2) / 1.3));
    for (let i = 0; i < n; i++) {
      // From the back to both sides, so you see it over the fire when you arrive.
      const a = Math.PI + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * ((Math.PI * 2) / n), u = around(a, far, fire);
      if (far < 9 && Math.abs(Math.atan2(Math.sin(a), Math.cos(a))) < 0.7) continue;
      if (all.every((q) => apart(q.u, u) > q.r + need)) return u;
    }
  }
  return around(Math.PI, 12, fire);
}

/** A bench by the fire for the planet's display. With no bench left, find a clear patch of grass. */
export function displayBench(h: Home): Piece {
  const seat = [...h.pieces.values()].find((p) => p.what === "gardenbench");
  return seat ?? stand({ what: "gardenbench", u: room(h, "gardenbench", 3), to: placeOf("", h).look }, shape(h.seed));
}

// ---------------------------------------------------------------- what a war tells

/** Something that happened in a war, for the planet of everybody in `who`. `n` is a name that is never used again, so telling it twice does no harm. */
export interface News { n: string; k: "law" | "planet" | "war" | "battle" | "prize"; who: string[]; title: string; text: string; icon?: string }
const MARK: Record<News["k"], { what: string; from: number; new: string }> = {
  law: { what: "sign", from: 6.4, new: "a sign for your law" }, planet: { what: "colony", from: 6.4, new: "a flag for" }, war: { what: "cup", from: 4.2, new: "a cup:" }, battle: { what: "rocketcup", from: 4.2, new: "a cup:" }, prize: { what: "prize", from: 5.2, new: "a prize:" },
};
const text = (v: unknown, long: number): string => (typeof v === "string" ? v.replace(/[\u0000-\u001f]+/g, " ").trim().slice(0, long) : "");
function readNews(o: unknown): News | null {
  const q = o as Partial<News> | null;
  if (!q || typeof q !== "object" || typeof q.k !== "string" || !Object.hasOwn(MARK, q.k) || !Array.isArray(q.who)) return null;
  const n = text(q.n, 80), title = text(q.title, 40), who = q.who.filter((p) => typeof p === "string" && p !== "" && p.length < 80).slice(0, 16);
  return n && title && who.length ? { n, k: q.k as News["k"], who, title, text: text(q.text, 120), icon: text(q.icon, 8) } : null;
}

// ---------------------------------------------------------------- on the server

type SavedPiece = Placing & { id: number; on?: boolean; words?: string };
interface Snap { pieces: SavedPiece[]; stickers: (StickerData & { id?: string; who: string })[] }
interface SavedHome extends Snap { progress: Progress; display: string[]; v: 1; name: string; color: number; seed: number; next: number; names: Record<string, string>; flag: [by: string, name: string, color: number, art: number]; notes: { by: string; text: string; art: number }[]; unread: boolean; heard: string[]; fresh: number }
interface Index { v: 1; n: number; list: Record<string, { name: string; color: number; seen: number }> }
/** What everybody does not have to see. */
interface Yard { progress: Progress; next: number; heard: string[]; /** New things from wars since the owner was here. */ fresh: number; before: Snap[]; stuck: Map<string, string[]>; bot: boolean; names: Record<string, string>; used: Map<number, number>; sang: Map<string, number> }

export interface HomeHost {
  readonly state: ShipState; readonly rules: Rules; readonly rng: () => number; readonly store?: Keep;
  say(id: string, text: string): void; emit(fx: Fx): void;
  owns(id: string, art: unknown): boolean; mayUse(id: string, part: string): boolean;
  /** Out of any glove, and with empty hands. */
  loosen(id: string, p: Player): void;
  person(id: string): boolean;
  album(id: string): void;
  /** What a cuckoo clock shouts. */
  cuckoo(): string;
  /** Seconds since the start. */
  readonly time: number;
}
const isObject = (o: unknown): o is Record<string, unknown> => typeof o === "object" && o !== null && !Array.isArray(o);
const FIXED = ["x", "y", "z", "vx", "vy", "vz", "fx", "fy", "fz"] as const;

export class Homes {
  private host: HomeHost;
  private yards = new Map<string, Yard>();
  private index: Index = { v: 1, n: 0, list: {} };
  private beat = 0;
  /** Nobody looks yet, so there is nothing to grow. */
  private awake = false;
  private map: Berths = new Map();
  private mapKey = "";

  constructor(host: HomeHost) {
    this.host = host;
    const saved = host.store?.read("homes");
    if (isObject(saved) && isObject(saved.list)) for (const [id, q] of Object.entries(saved.list)) if (isObject(q)) { this.index.list[id] = { name: text(q.name, 24), color: Number(q.color) || 0, seen: Number(q.seen) || 0 }; this.index.n = Math.max(this.index.n, this.index.list[id].seen); }
  }
  private get homes() { return this.host.state.homes; }
  /** For ships. */
  get berths(): Berths {
    let key = "";
    for (const [id, h] of this.homes) key += `${id}${h.slot},${h.rev},${h.name};`;
    if (key !== this.mapKey) { this.mapKey = key; this.map = berths(this.host.state); }
    return this.map;
  }

  // ---------------------------------------------------------------- which ones there are

  /** Somebody's screen is ready: from now on there are planets, theirs first. */
  wake(id: string): void {
    this.get(id);
    if (this.awake) return;
    this.awake = true;
    for (const [k] of this.host.state.players) this.get(k);
    for (const k of Object.keys(this.index.list).sort((a, b) => this.index.list[b].seen - this.index.list[a].seen).slice(0, HOMES)) this.get(k, false);
  }
  /** The planet of somebody. It is read or made when it is not there yet. `push` lets it take the place of one that nobody needs now. */
  private get(id: string, push = true): Home | null {
    const old = this.homes.get(id);
    if (old) return old;
    const { state, store } = this.host, p = state.players.get(id), bot = !!p?.bot;
    if (!p && !this.index.list[id]) return null;
    const slots = new Set([...this.homes.values()].map((h) => h.slot));
    let slot = 0;
    while (slots.has(slot)) slot++;
    if (slot >= HOMES) {
      const idle = push ? [...this.homes.keys()].filter((k) => !state.players.has(k) && !this.busy(k)).sort((a, b) => (this.index.list[a]?.seen ?? 0) - (this.index.list[b]?.seen ?? 0))[0] : undefined;
      if (!idle) return null;
      slot = this.homes.get(idle)!.slot;
      this.close(idle);
    }
    const h = new Home(), saved = bot ? null : this.read(store?.read(`home-${id}`)), y: Yard = { progress: {}, next: 1, heard: [], fresh: 0, before: [], stuck: new Map(), bot, names: {}, used: new Map(), sang: new Map() };
    Object.assign(h, { slot, seed: saved?.seed ?? seedOf(id), name: p?.name || saved?.name || this.index.list[id]?.name || "", color: p?.color ?? saved?.color ?? this.index.list[id]?.color ?? 0 });
    this.yards.set(id, y);
    if (saved) this.fill(id, h, y, saved); else for (const q of plant(h.seed)) h.pieces.set(String(y.next++), q);
    credit(y.progress, fromWar(h));
    h.rev = 1;
    this.homes.set(id, h);
    return h;
  }
  /** Is anybody there, or on the way? */
  private busy(id: string): boolean {
    const on = HOME + (this.homes.get(id)?.slot ?? -1);
    return [...this.host.state.players.values()].some((p) => p.on === on) || [...this.host.state.ships.values()].some((s) => s.at === on || s.goes === on);
  }
  private close(id: string): void { this.flush(id); this.homes.delete(id); this.yards.delete(id); }
  private note(id: string, name: string, color: number, seen: boolean): void {
    const q = this.index.list[id];
    if (q && q.name === name && q.color === color && !seen) return;
    this.index.list[id] = { name: name || q?.name || "", color, seen: seen ? ++this.index.n : q?.seen ?? 0 };
    // A war has a few people, and so has this list. The files of the rest stay.
    const all = Object.keys(this.index.list);
    if (all.length > 60) delete this.index.list[all.sort((a, b) => this.index.list[a].seen - this.index.list[b].seen)[0]];
    this.host.store?.write("homes", () => this.index);
  }
  /** Somebody comes in, or changed their name or colour. */
  tick(dt: number): void {
    if ((this.beat -= dt) > 0 || !this.awake) return;
    this.beat = 0.5;
    for (const [id, p] of this.host.state.players) {
      const fresh = !this.homes.has(id), h = this.get(id);
      if (!h) continue;
      if (!p.bot) {
        this.note(id, p.name, p.color, fresh || !this.index.list[id]?.seen);
        if (h.name !== p.name || h.color !== p.color) this.save(id);
      }
      if (h.name !== p.name) h.name = p.name;
      if (h.color !== p.color) h.color = p.color;
    }
    for (const id of [...this.homes.keys()]) if (this.yards.get(id)!.bot && !this.host.state.players.has(id) && !this.busy(id)) this.close(id);
  }
  /** Two lines for whoever has just come in: what is new on their planet. */
  greet(id: string): void {
    const y = this.yards.get(id), h = this.homes.get(id);
    if (!y || !h || y.bot) return;
    if (y.fresh) this.host.say(id, `${y.fresh === 1 ? "Something" : `${y.fresh} things`} from the war ${y.fresh === 1 ? "is" : "are"} new on your planet.`);
    else if (h.unread) this.host.say(id, "There is mail on your planet.");
  }

  /** The owner alone receives these counts. Visitors see the chosen models, even when the owner is away. */
  awards(id: string, gains: Progress): Progress {
    const y = this.yards.get(id);
    if (!y || y.bot) return {};
    if (credit(y.progress, gains)) this.save(id);
    return { ...y.progress };
  }
  private display(id: string, award: unknown, on: unknown): boolean {
    const h = this.homes.get(id), y = this.yards.get(id);
    if (!h || !y || !isAward(award) || typeof on !== "boolean" || !earned(y.progress, award)) return false;
    const { kind } = SHOWCASE[award];
    if (on) h.display.set(kind, award);
    else if (h.display.get(kind) === award) h.display.delete(kind);
    else return false;
    this.save(id);
    return true;
  }

  // ---------------------------------------------------------------- keeping

  private snap(h: Home): Snap {
    const who = [...h.authors];
    return { pieces: [...h.pieces].map(([k, p]) => ({ ...plainPiece(p), id: Number(k), ...(p.on ? {} : { on: false }), ...(h.words.has(k) ? { words: h.words.get(k)! } : {}) })), stickers: [...h.stickers].sort((a, b) => Number(a[0]) - Number(b[0])).map(([k, s]) => ({ ...plain(s), id: k, who: who[s.by] })) };
  }
  private pack(id: string): SavedHome {
    const h = this.homes.get(id)!, y = this.yards.get(id)!, s = this.snap(h), names: Record<string, string> = {};
    for (const q of [...s.stickers.map((k) => k.who), ...[...h.notes].map((k) => k.by)]) names[q] = this.host.state.names.get(q) ?? y.names[q] ?? "";
    return { progress: y.progress, display: [...h.display.values()], v: 1, name: h.name, color: h.color, seed: h.seed, next: y.next, ...s, names, flag: [h.flagBy, h.flagName, h.flagColor, h.flagArt], notes: [...h.notes].map((q) => ({ by: q.by, text: q.text, art: q.art })), unread: h.unread, heard: y.heard, fresh: y.fresh };
  }
  private last = new Map<string, SavedHome>();
  private save(id: string): void { if (this.yards.get(id)?.bot === false) this.host.store?.write(`home-${id}`, () => (this.homes.has(id) ? this.pack(id) : this.last.get(id))); }
  private flush(id: string): void { if (this.host.store && this.yards.get(id)?.bot === false) { this.last.set(id, this.pack(id)); this.save(id); } }
  /** Checks a saved planet. Whatever is wrong with it is left out. */
  private read(o: unknown): SavedHome | null {
    if (!isObject(o) || !Array.isArray(o.pieces)) return null;
    const list = <T>(v: unknown, f: (q: Record<string, unknown>) => T | null, most: number): T[] => (Array.isArray(v) ? v : []).slice(0, most).flatMap((q) => { const r = isObject(q) ? f(q) : null; return r ? [r] : []; }), whole = (v: unknown, most = 65534) => (Number.isInteger(v) && (v as number) >= 0 && (v as number) <= most ? (v as number) : 0), flag = Array.isArray(o.flag) ? o.flag : [];
    const pieces = list(o.pieces, (q) => { const p = readPiece({ ...q, out: false }, undefined, true); return p && whole(q.id) ? { ...p, id: q.id as number, ...(q.on === false ? { on: false } : {}), ...(typeof q.words === "string" ? { words: q.words.slice(0, 240) } : {}) } : null; }, MOST + FROM_WARS + 10);
    const progress: Progress = {};
    if (isObject(o.progress)) credit(progress, o.progress);
    return {
      progress, display: Array.isArray(o.display) ? o.display.filter(isAward) : [],
      v: 1, name: text(o.name, 24), color: whole(o.color, 99), seed: whole(o.seed), next: Math.max(whole(o.next), 1 + Math.max(0, ...pieces.map((p) => p.id))), pieces,
      stickers: list(o.stickers, (q) => { const s = readMark(q); return s && typeof q.who === "string" ? { ...s, who: q.who } : null; }, 500), names: isObject(o.names) ? (o.names as Record<string, string>) : {},
      flag: [text(flag[0], 80), text(flag[1], 24), whole(flag[2], 99), whole(flag[3])], notes: list(o.notes, (q) => (typeof q.by === "string" ? { by: q.by, text: text(q.text, NOTE_LENGTH), art: whole(q.art) } : null), NOTES), unread: o.unread === true,
      heard: (Array.isArray(o.heard) ? o.heard : []).filter((k): k is string => typeof k === "string").slice(-600), fresh: whole(o.fresh, 99),
    };
  }
  private fill(id: string, h: Home, y: Yard, s: SavedHome): void {
    const { names } = this.host.state;
    Object.assign(y, { next: s.next, heard: s.heard, fresh: s.fresh, names: s.names });
    for (const [k, name] of Object.entries(s.names)) if (typeof name === "string" && name && !names.has(k)) names.set(k, name);
    for (const { id: k, words, on, ...q } of s.pieces) { h.pieces.set(String(k), Object.assign(new Piece(), q, { on: on !== false })); if (words !== undefined) h.words.set(String(k), words); }
    for (const { who, ...q } of s.stickers) if (q.to === GROUND || h.pieces.has(String(q.to))) this.put(id, h, y, who, q);
    [h.flagBy, h.flagName, h.flagColor, h.flagArt] = s.flag;
    for (const q of s.notes) h.notes.push(Object.assign(new Note(), q));
    h.unread = s.unread;
    y.progress = s.progress;
    for (const key of s.display) if (isAward(key) && earned(y.progress, key)) h.display.set(SHOWCASE[key].kind, key);
  }
  /** Sticks a sticker, and gives it a number. */
  private put(owner: string, h: Home, y: Yard, who: string, s: StickerData): string { return stick(h, owner, who, s, String(y.next++), this.host.rules); }

  // ---------------------------------------------------------------- wars

  /** What a war has to tell. Returns null when it makes no sense. */
  hear(what: Record<string, unknown>): { ok: true } | null {
    if (what.k !== "news" || !Array.isArray(what.list)) return null;
    if (isObject(what.names)) for (const [id, name] of Object.entries(what.names).slice(0, 16)) if (id && id.length < 80 && !this.host.state.players.get(id)?.bot) { this.note(id, text(name, 24), this.index.list[id]?.color ?? seedOf(id) % 12, false); if (this.awake) this.get(id, false); }
    for (const q of what.list.slice(0, 60)) {
      const news = readNews(q);
      for (const id of news?.who ?? []) if (!this.host.state.players.get(id)?.bot) this.mark(id, news!);
    }
    return { ok: true };
  }
  /** Puts something from a war on a planet. */
  private mark(id: string, news: News): void {
    if (!this.index.list[id] && !this.host.state.players.has(id)) this.note(id, "", seedOf(id) % 12, false);
    const h = this.get(id), y = this.yards.get(id), m = MARK[news.k];
    if (!h || !y || y.heard.includes(news.n)) return;
    y.heard.push(news.n);
    if (y.heard.length > 600) y.heard.shift();
    const same = news.k === "planet" ? [...h.words].find(([k, w]) => h.pieces.get(k)?.what === m.what && w.split("\n")[0] === news.title) : undefined;
    if (same) { const n = Number(same[1].split("\n")[2]) || 1; h.words.set(same[0], [news.title, news.text, n + 1].join("\n")); }
    else {
      const marks = () => [...h.pieces].filter(([, p]) => pieceOf(p.what).war);
      while (marks().length >= FROM_WARS) {
        // Flags are the first to make room, cups the last.
        const all = marks(), old = (["colony", "sign", "prize"].map((w) => all.find(([, p]) => p.what === w)).find((q) => q) ?? all[0])[0];
        this.gone(h, old);
      }
      const u = room(h, m.what, m.from), key = String(y.next++);
      h.pieces.set(key, stand({ what: m.what, u, to: placeOf(id, h).look }, shape(h.seed)));
      h.words.set(key, [news.title, news.text, news.icon ?? ""].join("\n"));
    }
    y.fresh = Math.min(99, y.fresh + 1);
    if (credit(y.progress, fromWar(h)) && this.host.person(id)) this.host.album(id);
    this.changed(id);
    if (this.host.person(id)) this.host.say(id, `New on your planet: ${m.new} ${news.k === "law" || news.k === "prize" ? `"${news.title}"` : news.title}.`);
  }
  private gone(h: Home, key: string): void { h.pieces.delete(key); h.words.delete(key); for (const [k, s] of [...h.stickers]) if (String(s.to) === key) h.stickers.delete(k); }
  /** After every change: the browsers look again, nobody sits on air, and it is saved. */
  private changed(id: string): void {
    const h = this.homes.get(id)!, on = HOME + h.slot;
    h.rev = (h.rev + 1) % 65535;
    for (const p of this.host.state.players.values()) if (p.on === on && p.seat && !h.pieces.has(String(p.seat))) this.up(p, h);
    this.save(id);
  }

  // ---------------------------------------------------------------- orders

  /** Goes to the planet of somebody. */
  visit(id: string, to: string): boolean {
    const p = this.host.state.players.get(id), h = this.get(to);
    if (!p?.alive || !h) { this.host.say(id, "That planet is not here."); return false; }
    this.host.loosen(id, p);
    // Your own ship waits for you, wherever you came from.
    if (this.host.state.ships.has(id)) p.ship = id;
    this.arrive(id, p, HOME + h.slot);
    this.host.emit({ k: "came", id, ship: "" });
    return true;
  }
  /** Puts somebody on the ground, close to the fire. */
  arrive(id: string, p: Player, on: number): void {
    const place = homeAt(this.host.state, on)!, y = this.yards.get(place.id)!, h = this.homes.get(place.id)!;
    this.host.loosen(id, p);
    land(p, place, this.host.rng() * 0.7 - 0.35);
    Object.assign(p, { on, dance: false, tumble: false, seat: 0 });
    this.fix(p);
    if (place.id !== id) { this.host.say(id, `${place.name[0].toUpperCase()}${place.name.slice(1)}. ${this.guests(on, id)}`); this.host.say(place.id, `${p.name} is on your planet.`); return; }
    this.host.say(id, y.fresh ? `Your planet. ${y.fresh === 1 ? "One thing is" : `${y.fresh} things are`} new here.` : h.unread ? "Your planet. There is something in the mailbox." : h.flagBy && h.flagBy !== id ? `Your planet. But that is the flag of ${h.flagName || "somebody"}!` : "Your planet. Nobody can ever take this one.");
    if (y.fresh) { y.fresh = 0; this.save(id); }
  }
  private guests(on: number, me: string): string { const all = [...this.host.state.players].filter(([k, p]) => k !== me && p.on === on).map(([, p]) => p.name); return all.length ? `${all.slice(0, 3).join(", ")} ${all.length > 1 ? "are" : "is"} here too.` : "Leave a note in the mailbox."; }
  private fix(p: Player): void { for (const f of FIXED) p[f] = Math.fround(p[f]); }

  /** Everything that somebody does with a planet. Null means that this is about a ship. */
  order(id: string, p: Player, o: Record<string, unknown>): boolean | null {
    if (o.k === "display") return p.alive && !p.bot && this.display(id, o.award, o.on);
    if (o.k === "mine") { this.wake(id); this.greet(id); return null; }
    if (o.k === "planet") return typeof o.id === "string" && !!p.alive && this.visit(id, o.id);
    const place = homeAt(this.host.state, p.on);
    if (!place || !p.alive) return null;
    const h = this.homes.get(place.id)!, y = this.yards.get(place.id)!, mine = place.id === id, no = (t: string) => { this.host.say(id, t); return false; };
    switch (o.k) {
      case "put": case "set": case "drop": case "back":
        if (!mine) return no("You can only build on your own planet. Stickers work everywhere.");
        return this.build(id, h, y, o);
      case "stick": {
        const s = readMark(o), q = s && h.pieces.get(String(s.to));
        if (!s || (!q && s.to !== GROUND) || !this.host.owns(id, s.art) || p.held) return false;
        const at: Vec = q ? placed(q, [s.x / 1000, s.y / 1000, s.z / 1000]) : [s.x / 1000, s.y / 1000, s.z / 1000];
        if (Math.hypot(at[0] - p.x, at[1] - p.y, at[2] - p.z) > (mine ? RADIUS * 3 : 11)) return false;
        const got = this.put(place.id, h, y, id, s);
        if (!got) return no("There are only stickers of the owner here. You can't push those out.");
        this.host.state.names.set(id, p.name);
        const all = y.stuck.get(id) ?? [];
        y.stuck.set(id, [...all, got].slice(-BACK));
        this.save(place.id);
        this.host.emit({ k: "home", on: p.on, piece: s.to, n: 0, id, v: 0, does: "stick" });
        return true;
      }
      case "undo": {
        const all = y.stuck.get(id) ?? [], k = all.pop();
        if (!k) return no("Nothing to take off.");
        h.stickers.delete(k);
        this.save(place.id);
        return true;
      }
      case "clean": {
        if (!mine) return false;
        const n = clean(h, id);
        this.save(id);
        this.host.say(id, n ? `${n} ${n === 1 ? "sticker is" : "stickers are"} gone.` : "There are no stickers from guests.");
        return true;
      }
      case "use": return !p.held && Number.isInteger(o.id) && Number.isInteger(o.n) && this.use(id, p, place, h, y, o.id as number, o.n as number);
      case "stand": return this.up(p, h);
      case "note": return this.write(id, p, place, h, o);
      case "readMail": return mine && this.readMail(id, h);
      case "tear": { if (!mine || !Number.isInteger(o.n) || !h.notes[o.n as number]) return false; h.notes.splice(o.n as number, 1); this.save(id); return true; }
      case "grab": case "touch": case "go": case "land": case "out": case "claim": case "paint": return false;
    }
    return null;
  }
  private build(id: string, h: Home, y: Yard, o: Record<string, unknown>): boolean {
    const no = (t: string) => { this.host.say(id, t); return false; }, before = this.snap(h);
    if (o.k === "back") {
      const s = y.before.pop();
      if (!s) return no("Nothing to undo.");
      const had = new Set(h.pieces.keys());
      for (const [k, p] of [...h.pieces]) if (!pieceOf(p.what).war && !s.pieces.some((q) => String(q.id) === k)) this.gone(h, k);
      for (const { id: k, words: _, on, ...q } of s.pieces) if (h.pieces.has(String(k)) || !pieceOf(q.what).war) h.pieces.set(String(k), Object.assign(new Piece(), q, { on: on !== false }));
      for (const { who, id: k, ...q } of s.stickers) if (!h.stickers.has(k!) && !had.has(String(q.to)) && h.pieces.has(String(q.to))) this.put(id, h, y, who, q);
      this.changed(id);
      return true;
    }
    const now = o.k === "put" ? undefined : h.pieces.get(String(o.id));
    if (o.k !== "put" && !now) return false;
    if (o.k === "drop") {
      if (pieceOf(now!.what).war) return no("That is a memory. You can move it, but it stays.");
      this.gone(h, String(o.id));
    } else {
      const want = readPiece({ ...o, out: false }, now && plainPiece(now), true), need = want && partNeeded(want.what), l = want ? Math.hypot(want.x, want.y, want.z) / 1000 : 0;
      if (!want || l < RADIUS - 2 || l > RADIUS + 9) return false;
      if ((!now || now.what !== want.what) && (pieceOf(want.what).war || (now && pieceOf(now.what).war))) return no("You only get that in a war.");
      if (need && (!now || now.what !== want.what) && !this.host.mayUse(id, need)) return no("You don't have this part yet. It comes out of a crate.");
      if (!now && [...h.pieces.values()].filter((p) => !pieceOf(p.what).war).length >= MOST) return no(`A planet has ${MOST} things at most.`);
      const key = now ? String(o.id) : String(y.next++), q = now ?? new Piece();
      Object.assign(q, want);
      if (!now) { h.pieces.set(key, q); this.host.emit({ k: "home", on: HOME + h.slot, piece: Number(key), n: 0, id, v: 0, does: "put" }); }
    }
    y.before.push(before);
    if (y.before.length > BACK) y.before.shift();
    this.changed(id);
    return true;
  }
  private readMail(id: string, h: Home): boolean {
    if (h.unread) { h.unread = false; this.save(id); }
    return true;
  }
  private write(id: string, p: Player, place: HomePlace, h: Home, o: Record<string, unknown>): boolean {
    const t = text(o.text, NOTE_LENGTH), art = Number.isInteger(o.art) && this.host.owns(id, o.art) ? (o.art as number) : 0;
    if ((!t && !art) || !place.can.some((u) => u.does === "mail")) return false;
    const own = [...h.notes].map((q, i) => [q.by, i] as const).filter(([by]) => by === id);
    if (own.length >= NOTES_EACH) h.notes.splice(own[0][1], 1); else if (h.notes.length >= NOTES) h.notes.splice(0, 1);
    h.notes.push(Object.assign(new Note(), { by: id, text: t, art }));
    this.host.state.names.set(id, p.name);
    if (id !== place.id) { h.unread = true; this.host.say(place.id, `${p.name} put something in your mailbox.`); }
    this.save(place.id);
    this.host.emit({ k: "home", on: p.on, piece: 0, n: 0, id, v: 0, does: "posted" });
    return true;
  }

  // ---------------------------------------------------------------- using things

  private here(on: number): [string, Player][] { return [...this.host.state.players].filter(([, q]) => q.alive && q.on === on); }
  /** Where the seats of a fire are, or of anything else to sit on. */
  private seat(p: Player, h: Home, key: number): { u: Vec; to: Vec; high: number } | null {
    const q = h.pieces.get(String(key))!, others = [...this.host.state.players.values()].filter((k) => k !== p && k.on === HOME + h.slot && k.seat === key), ground = shape(h.seed);
    if (q.what !== "campfire") {
      if (others.length) return null;
      const at = placed(q, [0, 0.05, 0]), u = unit(at);
      return { u, to: rotate(turnOf(q), [0, 1, 0]), high: Math.max(0, Math.hypot(...at) - heightOf(ground, ...u)) + (q.what === "gardenbench" || q.what === "stool" ? 0.12 : 0) * (q.size / 100) };
    }
    const mid = unit([q.x, q.y, q.z]), far = Math.max(1.35, 1.55 * (q.size / 100)), me = unit([p.x, p.y, p.z]), all = Array.from({ length: SEATS }, (_, i) => around((i * Math.PI * 2) / SEATS, far, mid)).filter((u) => others.every((k) => apart(unit([k.x, k.y, k.z]), u) > 0.7)).sort((a, b) => apart(a, me) - apart(b, me));
    return all[0] ? { u: all[0], to: plus(mid, all[0], -1), high: 0 } : null;
  }
  private sit(p: Player, u: Vec, to: Vec, high: number, h: Home, seat: number): void {
    const l = heightOf(shape(h.seed), ...u) + high, f = unit(plus(to, u, -dot(to, u)));
    Object.assign(p, { seat, x: u[0] * l, y: u[1] * l, z: u[2] * l, fx: f[0], fy: f[1], fz: f[2], vx: 0, vy: 0, vz: 0, aim: 0, pitch: -0.15, ground: true, tumble: false, dance: false });
    this.fix(p);
  }
  private up(p: Player, h: Home): boolean {
    if (!p.seat) return false;
    const u = unit([p.x, p.y, p.z]), f: Vec = [p.fx, p.fy, p.fz], fire = h.pieces.get(String(p.seat))?.what === "campfire";
    // One step back from the fire, or forward from a bench.
    this.sit(p, unit(plus(u, f, (fire ? -0.6 : 0.9) / RADIUS)), f, 0, h, 0);
    return true;
  }
  /** Through the air, and rolling when they come down. */
  private hurl(q: Player, high: number, vx: number, vy: number, h: Home): void {
    if (q.seat) this.up(q, h);
    Object.assign(q, { vx: Math.fround(vx), vy: Math.fround(vy), vz: Math.fround(high), ground: false, tumble: true, dance: false });
  }
  private use(id: string, p: Player, place: HomePlace, h: Home, y: Yard, key: number, n: number): boolean {
    const u = place.can.find((q) => q.piece === key && q.n === n), piece = h.pieces.get(String(key));
    if (!u || !piece || apart(unit([p.x, p.y, p.z]), u.at) > REACH + (piece.size > 100 ? piece.size / 100 - 1 : 0) * 1.5) return false;
    const { rng, time } = this.host, times = y.used.get(key) ?? 0, all = this.here(p.on), say = (t: string) => { for (const [k] of all) this.host.say(k, t); };
    let v = times;
    y.used.set(key, times + 1);
    switch (u.does) {
      case "sit": case "rest": case "warm": {
        if (p.seat === key) return this.up(p, h);
        const s = this.seat(p, h, key);
        if (!s) { this.host.say(id, u.does === "warm" ? "The fire is full. Tell somebody to stand up." : "Somebody sits there already."); return false; }
        this.host.loosen(id, p);
        this.sit(p, s.u, s.to, s.high, h, key);
        v = all.filter(([, q]) => q.seat === key).length;
        break;
      }
      case "sing": {
        // Whoever sings along within a few seconds is in the choir.
        y.sang.set(id, time);
        const choir = [...y.sang.values()].filter((t) => time - t < 5).length;
        v = choir;
        if (choir === 3) say("A choir! The whole planet can hear you.");
        break;
      }
      case "splash":
        for (const [k, q] of all) {
          const at = unit([q.x, q.y, q.z]), far = apart(at, u.at);
          if (far > 4 || (k !== id && q.calm)) continue;
          const away = far > 0.2 ? unit(plus(at, u.at, -1)) : unit([rng() - 0.5, rng() - 0.5, rng() - 0.5]), f: Vec = [q.fx, q.fy, q.fz], s = cross(at, f);
          this.host.loosen(k, q);
          this.hurl(q, 3.2 + rng(), dot(away, f) * 5, dot(away, s) * 5, h);
        }
        break;
      case "tickle":
        v = times % 3;
        if (v < 2) break;
        for (const [k, q] of all) { if (q.calm && k !== id) continue; const a = rng() * Math.PI * 2; this.host.loosen(k, q); this.hurl(q, 6 + rng() * 2.5, Math.cos(a) * 6, Math.sin(a) * 6, h); }
        say(`${p.name} made the planet sneeze!`);
        break;
      case "launch": case "boost": this.host.loosen(id, p); this.hurl(p, 8.5, 11, 0, h); break;
      case "raise": {
        const mine = place.id === id, art = this.host.state.ships.get(id)?.hull[0] ?? 0;
        Object.assign(h, mine ? { flagBy: "", flagName: "", flagColor: 0 } : { flagBy: id, flagName: p.name, flagColor: p.color }, { flagArt: art });
        for (const [, q] of all) if (!q.seat) q.dance = true;
        this.save(place.id);
        say(mine ? `${p.name} raises the flag of this planet. As it should be.` : `${p.name} raises their own flag here. How rude.`);
        if (!mine && !all.some(([k]) => k === place.id)) this.host.say(place.id, `${p.name} raised their flag on your planet!`);
        break;
      }
      case "cuckoo": say(this.host.cuckoo()); break;
      case "cheer": for (const [, q] of all) if (!q.seat) q.dance = true; break;
      case "dance": for (const [, q] of all) if (!q.seat) q.dance = true; break;
      case "toggle": piece.on = !piece.on; v = piece.on ? 0 : 1; this.save(place.id); break;
      case "pet": if (times % 4 === 3) this.hurl(p, 3, -5, 0, h); break;
      case "mail": if (place.id === id) this.readMail(id, h); break;
    }
    this.host.emit({ k: "home", on: p.on, piece: key, n, id, v, does: u.does });
    return true;
  }
}
/** Like `readSticker`, but the ground of a planet is larger than a wall. */
function readMark(o: Record<string, unknown>): StickerData | null {
  if (o.to !== GROUND) return readSticker(o);
  const at = [o.x, o.y, o.z].map(Number), l = Math.hypot(...at) / 1000, s = readSticker({ ...o, x: 0, y: 0, z: 0 });
  return s && l > RADIUS - 1 && l < RADIUS + 1 ? { ...s, x: Math.round(at[0]), y: Math.round(at[1]), z: Math.round(at[2]) } : null;
}

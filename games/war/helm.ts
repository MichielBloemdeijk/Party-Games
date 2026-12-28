/**
 * People can fly over the map in a small ship of their own. That is only for fun and to look around: it is no part of the rules and
 * it is never saved. Everybody sends where they are about ten times a second, as a few whole numbers, and gets one list of everybody back.
 */
export const HELM = {
  /** Seconds between two lists, and after how long without news somebody is gone. */ every: 0.1, quiet: 3,
  /** Steps per unit of space, and per whole turn. */ fine: 20, turn: 256,
} as const;
/** How the small ship flies. */
export const FLIGHT = {
  /** Units per second: a planet is about five wide, and the map about a hundred. */ speed: 17, boost: 46, lane: 1.55,
  /** How fast it gets going, slows down by itself, and brakes. */ go: 2.4, glide: 0.75, brake: 3.6,
  /** Turns per second in radians, normally and with the boost. How much it drifts: lower is more. */ turn: 2.5, fast: 1.55, grip: 3.4,
  bank: 1.0, /** How close something must be before it opens up. */ near: 9.5, edge: 70, /** The map is wider than it is deep. */ wide: 1.3,
  /** A card stays, unless something else is this much closer for this long. And it never changes just after a tap. */ closer: 0.75, patience: 0.6, calm: 2,
  /** Without hands the ship circles what is close, this far from its middle in sizes, and this fast. */ orbit: 2.45, circle: 4.5,
} as const;
/** What somebody does, as bits. */
export const DOES = { boost: 1, honk: 2, wave: 4, roll: 8, /** Has the star that everybody wants. */ star: 16 } as const;
/** Tails and horns, bought with stardust that you caught. Only for the eye and the ear. */
export const TRAILS = [{ name: "Plain", price: 0 }, { name: "Rainbow", price: 60 }, { name: "Stars", price: 150 }, { name: "Fire", price: 300 }] as const;
export const HORNS = [{ name: "Horn", price: 0 }, { name: "Duck", price: 40 }, { name: "Trumpet", price: 100 }, { name: "Steamboat", price: 200 }] as const;
/** Which tail and horn somebody has, in the bits after DOES. */
export const style = (trail: number, horn: number): number => (trail & 3) << 5 | (horn & 3) << 7, trailOf = (does: number): number => does >> 5 & 3, hornOf = (does: number): number => does >> 7 & 3;
/** x, y, z, yaw, pitch, bank and DOES. */
export type Flyer = [number, number, number, number, number, number, number];
export interface Pose { x: number; y: number; z: number; yaw: number; pitch: number; bank: number; does: number }

const whole = (v: number, most: number) => Math.max(-most, Math.min(most, Math.round(v))), part = (a: number) => Math.round((a / (Math.PI * 2)) * HELM.turn), angle = (n: number) => (n / HELM.turn) * Math.PI * 2;
const LIMIT = [4000, 1500, 4000, 255, 127, 127, 511];
export const pack = (p: Pose): Flyer => [whole(p.x * HELM.fine, LIMIT[0]), whole(p.y * HELM.fine, LIMIT[1]), whole(p.z * HELM.fine, LIMIT[2]), ((part(p.yaw) % HELM.turn) + HELM.turn) % HELM.turn, whole(part(p.pitch), 127), whole(part(Math.atan2(Math.sin(p.bank), Math.cos(p.bank))), 127), p.does & 511];
export const unpack = (f: readonly number[]): Pose => ({ x: f[0] / HELM.fine, y: f[1] / HELM.fine, z: f[2] / HELM.fine, yaw: angle(f[3]), pitch: angle(f[4]), bank: angle(f[5]), does: f[6] });
/** Anybody can send anything, so only seven sensible numbers go on to the others. */
export const good = (v: unknown): v is Flyer => Array.isArray(v) && v.length === 7 && v.every((n, i) => Number.isInteger(n) && Math.abs(n) <= LIMIT[i]) && v[3] >= 0 && v[6] >= 0;

/** Who flies now. Only the last place of everybody counts. */
export class Helm {
  private all = new Map<string, { at: Flyer; age: number }>();
  private wait = 0;
  private told = false;
  /** Somebody is somewhere, or stops with null. */
  set(id: string, at: unknown): boolean {
    if (at === null) return this.all.delete(id);
    if (!good(at)) return false;
    // A honk between two lists may not get lost.
    const old = this.all.get(id), next: Flyer = [...at];
    if (old && this.wait > 0) next[6] |= old.at[6] & (DOES.honk | DOES.wave | DOES.roll) & (old.age === 0 ? 15 : 0);
    this.all.set(id, { at: next, age: 0 });
    return true;
  }
  clear(): void { this.all.clear(); }
  /** One list of eight numbers for each: which person, and where. Null when there is nothing to tell. `index` numbers the people. */
  tick(dt: number, index: (id: string) => number): number[] | null {
    this.wait -= dt;
    if (this.wait > 0) return null;
    this.wait = HELM.every;
    const out: number[] = [];
    for (const [id, f] of this.all) { const i = index(id); if (i < 0 || (f.age += HELM.every) > HELM.quiet) { this.all.delete(id); continue; } out.push(i, ...f.at); }
    if (!out.length && !this.told) return null;
    this.told = out.length > 0;
    return out;
  }
}
/** The list back into people. */
export function* flyers(list: readonly number[]): Generator<[index: number, pose: Pose]> { for (let i = 0; i + 8 <= list.length; i += 8) yield [list[i], unpack(list.slice(i + 1, i + 8))]; }

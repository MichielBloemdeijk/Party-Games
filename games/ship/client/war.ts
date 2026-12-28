import type { Profile } from "../../../core/shared/match.ts";
import { toShip, type ToWar, type WarMap } from "../../../core/shared/bridge.ts";
import type { Home } from "../schema.ts";

// What the bridge knows about the war around it. The ship is a page on top of the page of the war, and this is all that they say to each other.

export interface Won { what: string; text: string }
export const war = {
  /** The war around this page, or null when there is none. */
  map: null as WarMap | null,
  /** Another number whenever something changed. */
  stamp: 0,
  /** Is this page open on top of another one? */
  framed: parent !== window,
  /** What the owner of this ship won, for the shelves on the bridge. */
  won: [] as Won[], wonKey: "",
  /** Whose ship it is, for the screen when there is no war. */
  home: undefined as Home | undefined, owner: "", color: "#4cc9f0",
  /** Everybody with a planet, for that same screen, and whether they play now. */
  folk: [] as { name: string; color: string; here: boolean; you: boolean }[], folkKey: "",
  /** Who stands in front of the mirror: their colour and outfit. */
  you: { color: "#4cc9f0", skin: null as unknown, key: "", worn: [] as unknown },
  /** Set while you look at the war on its own screen, and nothing here has to be drawn. */
  away: false,
};
export type Side = WarMap["sides"][number];
/** Is there still something for you to do? */
export const calls = (): boolean => !!war.map?.busy;
export function tell(k: Exclude<ToWar["k"], "mirror">): void { if (war.framed) parent.postMessage({ bridge: "ship", k } satisfies ToWar, location.origin); }
/** Only edits at the mirror travel back to the war. */
export function mirror(p: Pick<Profile, "name" | "skin" | "color">): void {
  if (!war.framed) return;
  const profile: Pick<Profile, "name" | "skin" | "color"> = {};
  if (p.name !== undefined) profile.name = p.name;
  if (p.skin !== undefined) profile.skin = p.skin;
  if (p.color !== undefined) profile.color = p.color;
  parent.postMessage({ bridge: "ship", k: "mirror", profile } satisfies ToWar, location.origin);
}
export function hear(map: WarMap | null): void { war.map = map; war.stamp++; }
addEventListener("message", (e) => { if (e.origin === location.origin && (e.source === parent || e.source === window) && toShip(e.data)) hear(e.data.map); });

/** Is this page to be seen? A page that is hidden by the one around it does not know that by itself, so it asks its own frame. */
export function seen(): boolean {
  if (document.hidden) return false;
  if (!war.framed) return true;
  try { const f = frameElement as HTMLElement | null; return !f || (f.checkVisibility?.({ opacityProperty: true, visibilityProperty: true } as never) ?? true) && f.clientWidth > 0; } catch { return true; }
}

/** The map, made to fit a circle of size 1 around the middle. Homes come after the planets. */
export interface Spot { x: number; y: number; r: number; side: number; home: boolean; name: string; kind: string; dark: boolean; game: string }
export function spots(m: WarMap): { list: Spot[]; at: (n: number) => Spot | undefined } {
  const all = [...m.planets, ...m.sides], xs = all.map((p) => p.x), ys = all.map((p) => p.y), cx = (Math.min(...xs) + Math.max(...xs)) / 2, cy = (Math.min(...ys) + Math.max(...ys)) / 2, k = 1 / Math.max(0.001, ...all.map((p) => Math.hypot(p.x - cx, p.y - cy)));
  const list: Spot[] = [...m.planets.map((p) => ({ x: (p.x - cx) * k, y: (p.y - cy) * k, r: 1, side: p.owner, home: false, name: p.name, kind: p.kind, dark: p.dark, game: p.game })), ...m.sides.map((s, i) => ({ x: (s.x - cx) * k, y: (s.y - cy) * k, r: 1.5, side: i, home: true, name: s.name, kind: "", dark: false, game: "" }))];
  return { list, at: (n) => list[n >= 0 ? n : m.planets.length - 1 - n] };
}
/** A war that never was, for looking at the bridge without one. Only for tests and in the console. */
export function pretend(turn = 3, busy = true): WarMap {
  const names = ["Tuna", "Old Boot", "Kettle", "Mossy", "Pickle", "Sir Dust", "Waffle", "Lint", "Biscuit", "Drizzle", "Noodle", "Plum"], kinds = ["energy", "minerals", "science"];
  const sides = [["Reds", "#ff5a5a"], ["Blues", "#4c8dff"], ["Greens", "#4fd07a"], ["Golds", "#ffc83d"]].map(([name, color], i) => ({ name, color, stars: [4, 6, 2, 3][i], x: Math.cos(i * 1.57 + 0.7) * 100, y: Math.sin(i * 1.57 + 0.7) * 100, fleets: [[0, 4], [1, -2], [2], [3, 7]][i] }));
  return { chapter: 2, chapters: 5, turn, turns: 6, title: "The Soup Wars", line: "Your turn. Two fleets can still move.", you: 0, busy, sides,
    planets: names.map((name, i) => ({ name, x: Math.cos(i * 2.4) * (22 + i * 6), y: Math.sin(i * 2.4) * (22 + i * 6), kind: kinds[i % 3], owner: [0, 1, 2, 3, 0, -1, 1, 3, -1, -1, 0, 1][i], game: ["blast", "fuse", "", "ship"][i % 4], dark: i === 9 })),
    lanes: [[0, 1], [1, 2], [0, 2], [2, 3], [3, 4], [4, 0], [5, 0], [5, 2], [6, 1], [6, 3], [7, 4], [7, 2], [8, 3], [8, 0], [9, 4], [9, 1], [10, 5], [10, 2], [11, 6], [11, 3], [-1, 8], [-1, 5], [-2, 10], [-2, 7], [-3, 9], [-3, 4], [-4, 11], [-4, 6]] };
}

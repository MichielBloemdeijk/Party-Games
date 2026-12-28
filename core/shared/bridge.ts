/**
 * What the page of a war and the ship that is open on top of it tell each other. They are two pages in one browser, so this goes with
 * `postMessage` and never over the network. Neither needs the other: a ship without a war shows its own screen saver.
 */
export interface WarMap {
  chapter: number; chapters: number; turn: number; turns: number;
  /** What is going on, as a title and a line below it. */
  title: string; line: string;
  /** Your side, or -1. `busy`: you can still do something this turn. */
  you: number; busy: boolean;
  /** `fleets`: above which planet each one is, and homes are -1 - side. */
  sides: { name: string; color: string; stars: number; x: number; y: number; fleets: number[] }[];
  /** `owner` is a side or -1. `kind` is "energy", "minerals", "science", or "" in a war without resources. */
  planets: { name: string; x: number; y: number; kind: string; owner: number; game: string; dark: boolean }[];
  /** Pairs of planets that are next to each other. Homes are -1 - side. */
  lanes: [number, number][];
}
/** From the war to the ship, every time something changes. */
export type ToShip = { bridge: "war"; map: WarMap };
/** From the ship to the war: I am here, open the map, or let me fly over it. */
export type ToWar = { bridge: "ship"; k: "hello" | "map" | "helm" };
const from = (v: unknown, who: string): boolean => typeof v === "object" && v !== null && (v as { bridge?: unknown }).bridge === who;
export const toShip = (v: unknown): v is ToShip => from(v, "war");
export const toWar = (v: unknown): v is ToWar => from(v, "ship");

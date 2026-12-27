import type { Overview } from "../shared/game.ts";
import type { RoundModes } from "../shared/round.ts";

/** Every game in this project, by the name of its folder, which is also the name of its room and page. */
const folder = (path: string) => path.split("/").at(-2)!;
const infos = import.meta.glob<{ name: string; about: string; /** The game that all others are part of. It comes first. */ main?: boolean; /** Three looks that fit it best. See core/shared/looks.ts. */ looks?: string[]; rounds?: RoundModes }>("../../games/*/game.json", { eager: true, import: "default" });
const covers = import.meta.glob<string>("../../games/*/cover.jpg", { eager: true, import: "default", query: "?url" });
export const GAMES = Object.fromEntries(Object.entries(infos).sort(([, a], [, b]) => Number(!!b.main) - Number(!!a.main)).map(([path, info]) => [folder(path), { ...info, href: `/${folder(path)}${location.search}`, image: covers[path.replace("game.json", "cover.jpg")] ?? "" }]));

/** What is going on in every game right now, or null when the server does not answer. */
export async function overview(): Promise<Overview | null> {
  try { return await (await fetch("/games", { signal: AbortSignal.timeout(3000) })).json(); }
  catch { return null; }
}
export const count = (n: number): string => `${n} ${n === 1 ? "player" : "players"}`;

/** One tap from the first page. A fragment stays out of game links and server requests. */
export const joinNow = window === parent && location.hash === "#join" && !new URLSearchParams(location.search).has("watch");

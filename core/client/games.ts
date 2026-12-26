import type { Overview } from "../shared/game.ts";

/** Every game in this project, by the name of its folder, which is also the name of its room and page. */
const folder = (path: string) => path.split("/").at(-2)!;
const infos = import.meta.glob<{ name: string; about: string }>("../../games/*/game.json", { eager: true, import: "default" });
const covers = import.meta.glob<string>("../../games/*/cover.jpg", { eager: true, import: "default", query: "?url" });
export const GAMES = Object.fromEntries(Object.entries(infos).map(([path, info]) => [folder(path), { ...info, href: `/${folder(path)}`, image: covers[path.replace("game.json", "cover.jpg")] ?? "" }]));

/** What is going on in every game right now, or null when the server does not answer. */
export async function overview(): Promise<Overview | null> {
  // In development the page and the game server use different ports.
  const base = import.meta.env.DEV ? `http://${location.hostname}:${import.meta.env.VITE_GAME_PORT ?? 2567}` : "";
  try { return await (await fetch(`${base}/games`, { signal: AbortSignal.timeout(3000) })).json(); }
  catch { return null; }
}
export const count = (n: number): string => `${n} ${n === 1 ? "player" : "players"}`;

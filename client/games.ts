import type { GameInfo } from "../server/room.ts";

/** Every game on this server. The id is the name of its room. */
export const GAMES = {
  game: { name: "Crumble", href: "/crumble", image: "/games/crumble.jpg", about: "Top-down brawl on a floor that breaks. Knock the others off." },
  paintball: { name: "Splat", href: "/paintball", image: "/games/splat.jpg", about: "3D paintball shooter. Splat the others before they splat you." },
  flare: { name: "Flare", href: "/flare", image: "/games/flare.jpg", about: "Galactic strategy where everybody moves at once. Conquer star systems over hyperspace lanes." },
} as const;
export type GameId = keyof typeof GAMES;
export interface Overview { joinUrl: string; games: Partial<Record<GameId, GameInfo>> }

/** What is going on in every game right now, or null when the server does not answer. */
export async function overview(): Promise<Overview | null> {
  // In development the page and the game server use different ports.
  const base = import.meta.env.DEV ? `http://${location.hostname}:2567` : "";
  try { return await (await fetch(`${base}/games`, { signal: AbortSignal.timeout(3000) })).json(); }
  catch { return null; }
}
export const count = (n: number): string => `${n} ${n === 1 ? "player" : "players"}`;

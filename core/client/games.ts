import type { Overview } from "../shared/game.ts";
import type { RoundModes } from "../shared/round.ts";

/** Every game in this project, by the name of its folder, which is also the name of its room and page. */
const folder = (path: string) => path.split("/").at(-2)!;
const infos = import.meta.glob<{ name: string; about: string; /** The game that all others are part of. It comes first. */ main?: boolean; /** Nobody finds it in the menu, see core/server/games.ts. */ hidden?: boolean; /** Every round of it is a little game of its own, and stands in the menu like one. */ collection?: boolean; rounds?: RoundModes; /** Modes that are one card on the screen: the same with and without teams, or short and long. See choose.ts. */ families?: { name?: string; teams?: string[]; long?: Record<string, string> }[]; /** More rooms of the same game. See GameDef in core/shared/game.ts. */ tables?: Record<string, { name: string; about: string }> }>("../../games/*/game.json", { eager: true, import: "default" });
const covers = import.meta.glob<string>("../../games/*/*.jpg", { eager: true, import: "default", query: "?url" });
const stills = import.meta.glob<string>("../../games/*/{rounds,places}/*.jpg", { eager: true, import: "default", query: "?url" });
/** A picture from the middle of a round, or of a place, when the game has one. */
export const stillOf = (game: string, kind: "rounds" | "places", id: string): string | undefined => stills[`../../games/${game}/${kind}/${id}.jpg`];
type GameCard = Omit<(typeof infos)[string], "tables"> & { href: string; /** Where friends find it, without anything that is only for you. */ path: string; image: string; /** It is another room of the game before it. */ table?: boolean };
function address(id: string, table = ""): string {
  const q = new URLSearchParams(location.search);
  // These say something about the game you are in, and not about the next one.
  q.delete("table"); q.delete("play");
  if (table) q.set("table", table);
  return `/${id}${q.size ? `?${q}` : ""}`;
}
/** All games, and right after a game its tables, by the name of their room. */
export const GAMES: Record<string, GameCard> = Object.fromEntries(Object.entries(infos).sort(([, a], [, b]) => Number(!!b.main) - Number(!!a.main)).flatMap(([path, { tables = {}, ...info }]) => {
  const id = folder(path), image = (name: string) => covers[path.replace("game.json", `${name}.jpg`)] ?? "";
  // The picture of a table has its name.
  return [[id, { ...info, href: address(id), path: `/${id}`, image: image("cover") }], ...Object.entries(tables).map(([t, about]) => [`${id}-${t}`, { ...info, main: false, rounds: undefined, families: undefined, table: true, ...about, href: address(id, t), path: `/${id}?table=${t}`, image: image(t) }])] as [string, GameCard][];
}));

/** These have a large button of their own in the main menu. */
export const OWN = ["party", "war", "ship"];
/** The big games that you can play by themselves. In the main menu each has a machine, and the little games take their turn on those. */
export const MACHINES = Object.keys(GAMES).filter((id) => !OWN.includes(id) && !GAMES[id].hidden && !GAMES[id].collection);

/** Every round of these is a little game of its own. */
export const smallGames = (): string[] => Object.keys(GAMES).filter((id) => GAMES[id].collection && !GAMES[id].hidden);
export const isSmall = (game: string): boolean => !!GAMES[game]?.collection;

/** The picture of a round like "crumble/korace". */
export const roundImage = (game: string): string => { const [id, mode] = game.split("/"); return stillOf(id, "rounds", mode) ?? GAMES[id]?.image ?? ""; };

/** What is going on in every game right now, or null when the server does not answer. */
export async function overview(): Promise<Overview | null> {
  try { return await (await fetch("/games", { signal: AbortSignal.timeout(3000) })).json(); }
  catch { return null; }
}
export const count = (n: number): string => `${n} ${n === 1 ? "player" : "players"}`;

/** One tap from the first page. A fragment stays out of game links and server requests. */
export const joinNow = window === parent && location.hash === "#join" && !new URLSearchParams(location.search).has("watch");

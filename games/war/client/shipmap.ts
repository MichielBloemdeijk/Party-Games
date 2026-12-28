import type { WarMap } from "../../../core/shared/bridge.ts";
import { homeAt } from "../map.ts";
import { planetName } from "../spec.ts";
import type { Seen } from "../schema.ts";

const LINES: Record<string, [string, string]> = {
  wait: ["Waiting", "The war goes on when more people are back"], bell: ["The bell!", "Everybody goes on their way"], play: ["A game", "The others are still playing"], result: ["Who won?", "Come and see on the map"],
  chapter: ["End of the chapter", "Time to look around"], twist: ["Something happens", "Look at the map"], finale: ["The last battle", "Your ships need you"], over: ["The war is over", "Come and see who won"],
};
/** The map for the ship that is open on top of it. `you` is a side or -1. */
export function mapForShip(seen: Seen, you: number, planet: number, colors: string[], nameOf: (game: string) => string): WarMap {
  const w = seen.war, [title, line] = seen.stage === "choose" ? (planet < 0 ? ["Your turn", "Where do you go?"] : [`You go to ${planetName(planet)}`, "The bell brings you back"]) : LINES[seen.stage] ?? ["War", ""];
  return {
    chapter: w.chapter, chapters: w.rules.chapters, turn: w.turn, turns: w.rules.turns, title, line, you, busy: seen.stage === "choose" && you >= 0 && planet < 0,
    sides: w.sides.map((s, i) => ({ name: s.people.map((id) => seen.people[id].name).join(" & "), color: colors[i], stars: s.stars, x: homeAt(s.seat, w.sides.length).x, y: homeAt(s.seat, w.sides.length).y, fleets: s.fleets })),
    planets: w.planets.map((p, i) => ({ name: planetName(i), x: p.x, y: p.y, kind: w.rules.economy ? p.kind : "", owner: p.owner, game: nameOf(p.game), dark: !!p.dark })),
    lanes: [...w.planets.flatMap((p, i) => p.next.filter((j) => j > i).map((j) => [i, j] as [number, number])), ...w.sides.flatMap((s, i) => s.home.map((j) => [-1 - i, j] as [number, number]))],
  };
}

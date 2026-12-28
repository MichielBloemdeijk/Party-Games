import { STEP, type Story } from "../story.ts";
import type { Seen } from "../schema.ts";
import { planetName } from "../spec.ts";

/** A pick can stay private aboard. A returning player with a seat must rejoin the game. */
export function canWaitAboard(s: Seen, me: string, clock: number): boolean {
  if (!s.here.includes(me) || s.people[me].bot) return false;
  if (s.stage === "choose") return clock < 0 && s.chosen.includes(me);
  return s.stage === "play" && !!s.round?.invited && !s.round.invited.includes(me);
}

/** Settlement moves the campaign clock forward before the result is shown. */
export function finishedTurn({ war, last }: Pick<Seen, "war" | "last">) {
  if (!last?.gains) return { chapter: war.chapter, turn: war.turn - 1 };
  return { chapter: war.phase === "finale" ? war.chapter : war.chapter - 1, turn: war.rules.turns };
}

/** Report the actual owner, even when a fleet or a fort changed the outcome. */
export function planetResult({ war, last }: Pick<Seen, "war" | "last">, me: string, side: number, name: (side: number) => string): string {
  const i = last?.choices[me];
  if (!last || i === undefined || side < 0) return "";
  const planet = planetName(i), owner = war.planets[i].owner, change = last.falls.find((f) => f.planet === i);
  if (owner < 0) return "";
  if (!change) return `${name(owner)} kept ${planet}`;
  if (change.from < 0) return `${name(owner)} claimed ${planet}`;
  return `${name(owner)} took ${planet} from ${change.from === side ? "you" : name(change.from)}`;
}

/** A player who left after voting no longer counts towards the total. */
export const readyCount = (s: Seen): number => s.go.filter((id) => s.here.includes(id) && !s.people[id]?.bot).length;

/** Titles come from the server, including tie breaks. Partners stand together. */
export function champions({ emperor, standing }: Pick<Seen["war"], "emperor" | "standing">, battle: boolean) {
  const stars = { side: emperor, titles: ["stars" as const] }, crowns = { side: standing, titles: ["battle" as const] };
  if (battle) return [crowns];
  return emperor === standing ? [{ side: emperor, titles: [...stars.titles, ...crowns.titles] }] : [stars, crowns];
}

/** Only compare scores we actually recorded. The battle graph samples every ten seconds. */
export function comeback(war: Pick<Seen["war"], "emperor" | "standing">, story: Pick<Story, "stars" | "crowns" | "acts" | "games">, battle: boolean) {
  const turn = story.games.filter((g) => g.turn > 0);
  const last = turn.findIndex((g) => g.chapter === turn.at(-1)?.chapter);
  const act = Math.ceil(((story.acts.at(-1) ?? 0) - 0.001) / STEP);
  const rank = (scores: number[] | undefined, side: number) => {
    if (!scores || scores.filter((v) => v === scores[side]).length !== 1) return 1;
    return scores.filter((v) => v > scores[side]).length + 1;
  };
  const stars = battle || last <= 0 ? 1 : rank(story.stars[last], war.emperor);
  const crowns = act <= 0 || act >= story.crowns.length - 1 ? 1 : rank(story.crowns[act], war.standing);
  if (stars <= 1 && crowns <= 1) return null;
  return stars > crowns ? { side: war.emperor, from: stars, during: "chapter" } : { side: war.standing, from: crowns, during: "act" };
}

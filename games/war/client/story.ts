import { gameName } from "../../../core/client/long.ts";
import { StoryView, type Tale } from "../../../core/client/story.ts";
import { prizes } from "../story.ts";
import type { Now } from "./hud.ts";

/** How everybody did in a war. It is there once the war is over. */
export const warStory = (again: () => void): StoryView => new StoryView({ again: "New war", back: "Back to the map", stars: "Stars during the war", lands: "Planets", map: "Planets of everybody" }, again);

export function taleOf(n: Now): Tale | null {
  const s = n.seen.story, { sides, emperor, standing } = n.seen.war;
  if (!s || n.seen.stage !== "over") return null;
  const of = (id: string) => s.counts[s.ids.indexOf(id)];
  return {
    story: s, people: n.seen.people, sides: sides.map((x, i) => ({ people: x.people, stars: x.stars, color: n.colors[i] })), lands: s.planets, winners: [emperor, standing], me: n.me, side: n.side, watch: n.watch,
    turns: s.games.filter((g) => g.turn).map((g) => ({ chapter: g.chapter, turn: g.turn, text: gameName(g.game) })),
    prizes: (who) => prizes(s, who, (id) => s.hoard[sides.findIndex((x) => x.people.includes(id))] ?? 0, gameName),
    counted: [["Planets taken", (id) => of(id)?.taken ?? 0], ["Planets lost", (id) => of(id)?.lost ?? 0], ["Laws", (id) => of(id)?.laws ?? 0], ["Falls", (id) => of(id)?.falls ?? 0]],
  };
}

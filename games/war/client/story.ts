import { gameName } from "../../../core/client/long.ts";
import { StoryView, type Tale } from "../../../core/client/story.ts";
import { battlePrizes, prizes } from "../story.ts";
import { sizeOf } from "../finale.ts";
import type { Now } from "./hud.ts";

/** After a battle without a war there is less to tell. */
export const battleStory = (again: () => void): StoryView => new StoryView({ again: "Another battle", back: "Winners", stars: "", lands: "", map: "", tabs: ["battle", "prizes", "games", "numbers"] }, again);
/** How everybody did in a war. It is there once the war is over. */
export const warStory = (again: () => void): StoryView => new StoryView({ again: "New war", back: "Winners", stars: "Stars during the war", lands: "Planets", map: "Planets of everybody" }, again);

/** With only a few people at the table the bots get prizes too, or the page would be nearly empty. */
const CROWD = 5;
export function taleOf(n: Now, face: (id: string) => HTMLElement): Tale | null {
  const s = n.seen.story, { sides, emperor, standing } = n.seen.war;
  if (!s || n.seen.stage !== "over") return null;
  const everybody = (who: string[]) => (who.length < CROWD ? Object.keys(n.seen.people) : who);
  const of = (id: string) => s.counts[s.ids.indexOf(id)], f = n.front;
  if (n.battle && f) {
    const sideOf = (id: string) => sides.findIndex((x) => x.people.includes(id));
    return {
      story: s, people: n.seen.people, sides: sides.map((x, i) => ({ people: x.people, stars: f.crowns[i], color: n.colors[i] })), lands: [], turns: [], winners: [f.winner], me: n.me, side: n.side, watch: n.watch, face,
      prizes: (who) => battlePrizes(s, everybody(who), f, sideOf, gameName),
      counted: [["Planets at the end", (id) => f.nodes.filter((v) => !v.gone && !v.home && v.owner === sideOf(id)).length], ["Ships at the end", (id) => Math.round(f.nodes.reduce((a, v) => a + sizeOf(v.armies[sideOf(id)]), 0))], ["Times sent", (id) => of(id)?.sent ?? 0]],
    };
  }
  return {
    story: s, people: n.seen.people, sides: sides.map((x, i) => ({ people: x.people, stars: x.stars, color: n.colors[i] })), lands: s.planets, winners: [emperor, standing], me: n.me, side: n.side, watch: n.watch, face,
    turns: s.games.filter((g) => g.turn).map((g) => ({ chapter: g.chapter, turn: g.turn, text: gameName(g.game) })),
    prizes: (who) => prizes(s, everybody(who), (id) => s.hoard[sides.findIndex((x) => x.people.includes(id))] ?? 0, gameName),
    counted: [["Planets taken", (id) => of(id)?.taken ?? 0], ["Planets lost", (id) => of(id)?.lost ?? 0], ["Laws", (id) => of(id)?.laws ?? 0], ["Falls", (id) => of(id)?.falls ?? 0]],
  };
}

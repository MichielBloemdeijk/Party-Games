import { expect, test } from "vitest";
import { behindBy, between, champions, comeback, legsOf, standings, turning } from "../client/recap.ts";
import { newStory } from "../story.ts";

test("the two winning sides get equal billing, even if they won on different scores", () => {
  const war = { emperor: 2, standing: 1 };
  expect(champions(war, false)).toEqual([{ side: 2, titles: ["stars"] }, { side: 1, titles: ["battle"] }]);
  expect(champions({ ...war, standing: 2 }, false)).toEqual([{ side: 2, titles: ["stars", "battle"] }]);
  expect(champions(war, true)).toEqual([{ side: 1, titles: ["battle"] }]);
});

test("the headline compares the last chapter and last act without counting the games between acts as turns", () => {
  const war = { emperor: 0, standing: 1 }, story = newStory(["Jo", "Pip", "Bo"]);
  story.games = [[1, 1], [1, 2], [2, 1], [2, 2], [2, 0]].map(([chapter, turn]) => ({ chapter, turn, game: "race", places: [1, 2, 3], big: false }));
  story.stars = [[0, 0, 0], [1, 2, 2], [1, 4, 3], [3, 4, 3], [8, 7, 5]];
  story.acts = [0, 20.00000000001];
  story.crowns = [[0, 0, 0], [3, 4, 1], [8, 7, 5], [12, 14, 8]];
  expect(comeback(war, story, false)).toEqual({ side: 0, from: 3, during: "chapter" });
  expect(comeback(war, story, true)).toEqual({ side: 1, from: 2, during: "act" });
});

test("no invented comebacks for tied scores, missing history or a partial last sample", () => {
  const war = { emperor: 0, standing: 1 }, story = newStory([]);
  expect(comeback(war, story, false)).toBeNull();
  story.acts = [0, 10];
  story.crowns = [[0, 0, 0], [9, 3, 3], [14, 16, 8]];
  expect(comeback(war, story, true)).toBeNull();
  story.acts = [0, 13];
  expect(comeback(war, story, true)).toBeNull();
});

test("the order at the end is the one that counts for the scores: both champions are first", () => {
  const sides = [10, 30, 20, 20].map((stars) => ({ stars })) as never, crowns = [9, 2, 4, 5];
  const war = standings({ sides, emperor: 1, standing: 0 }, crowns, false);
  expect(war.map((r) => [r.side, r.place])).toEqual([[1, 1], [0, 1], [2, 3], [3, 3]]);
  const battle = standings({ sides, emperor: 1, standing: 0 }, crowns, true);
  expect(battle.map((r) => [r.side, r.place, r.score])).toEqual([[0, 1, 9], [3, 2, 5], [2, 3, 4], [1, 4, 2]]);
  const name = (i: number) => "abcd"[i];
  expect([0, 3, 2].map((i) => behindBy(battle, i, true, name))).toEqual(["", "4 crowns behind a", "1 crown behind d"]);
  expect(behindBy(war, 2, false, name)).toBe("");
});

test("what is said about the lead is what the graph shows", () => {
  const acts = [0, 20, 40], lead = (...ahead: number[]) => ({ acts, crowns: [[0, 0], ...ahead.map((d, i) => [10 + i + d, 10 + i])] });
  expect(turning(lead(1, 1, 1, 1, 1, 1), 0)).toBe("ahead from start to finish");
  expect(turning(lead(-1, -1, 1, 1, 1, 1, 1), 0)).toBe("in front since act 2");
  expect(turning(lead(-1, -1, -1, -1, -1, -1, 1), 0)).toBe("took the lead in the last 10 seconds");
  expect(turning(lead(1, 1, 1, 1, 0), 0)).toBe("");
  expect(turning({ acts, crowns: [[0, 0], [1, 0]] }, 0)).toBe("");
});

test("the race goes through every moment that was kept, and skips what is too short", () => {
  const story = newStory(["Jo", "Pip"]);
  story.stars = [[0, 0], [1, 2], [4, 3], [6, 6]]; story.crowns = [[0, 0], [2, 1]]; story.acts = [0];
  story.games = [[1, 1], [1, 2], [2, 1]].map(([chapter, turn]) => ({ chapter, turn, game: "race", places: [1, 2], big: false }));
  expect(legsOf(story, true)).toEqual([]);
  expect(legsOf(story, false).map((l) => [l.kind, l.parts])).toEqual([["star", [{ at: 0, text: "Chapter 1" }, { at: 2, text: "Chapter 2" }]]]);
  expect([0, 1.5, 3, 9].map((t) => between(story.stars, t))).toEqual([[0, 0], [2.5, 2.5], [6, 6], [6, 6]]);
});

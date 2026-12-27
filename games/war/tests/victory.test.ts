import { expect, test } from "vitest";
import { champions, comeback } from "../client/recap.ts";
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

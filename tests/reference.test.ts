import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import { allGames } from "../core/server/games.ts";
import { difference, replay, type Reference } from "../core/shared/reference.ts";

// Did you change the rules on purpose? Then run `npm run record` and commit the new recordings.
test.each(allGames)("%s still plays its reference match the same way", async (id) => {
  const def = (await import(`../games/${id}/game.ts`)).default, ref = JSON.parse(readFileSync(`games/${id}/tests/reference.json`, "utf8")) as Reference;
  const got = JSON.parse(JSON.stringify(replay(def, ref)));
  expect(difference(ref.states, got.states, "states")).toBeNull();
  expect(difference(ref.effects, got.effects, "effects")).toBeNull();
  expect(ref.effects.length).toBeGreaterThan(30);
});

import { expect, test } from "vitest";
import { playMatch, TRICKS, type Trick } from "../arena.ts";
import { defaultContent } from "../library.ts";

const content = defaultContent();
for (const m of Object.values(content.modes)) m.countdown = 0;
/** Matches for a trick. Most tricks are so bad that fewer are enough to know. Always whole rounds, in which the trick sits in every seat once. */
const SEATS = 6, ALL = 24;
const hopeless = (n: number, wins: number, place: number) => (n < 12 ? wins === 0 && place >= 4 : wins <= n / 12 && place >= 3.2);

test.each(Object.keys(content.modes))("%s cannot be won with a simple trick", (mode) => {
  for (const plays of Object.keys(TRICKS) as Trick[]) {
    let wins = 0, places = 0, n = 0;
    while (n < ALL && (n === 0 || n % SEATS || !hopeless(n, wins, places / n))) {
      const how = Array.from({ length: SEATS }, () => ({ plays: "clever", skill: "normal" })); how[n % SEATS] = { plays, skill: "normal" };
      const p = playMatch(content, mode, "normal", 500 + n, how).places[n % SEATS];
      places += p; n++; if (p === 1) wins++;
    }
    // Fair would be one win in six, and place 3.5.
    expect(wins / n, `${plays} wins too often`).toBeLessThan(0.35);
    expect(places / n, `${plays} does too well`).toBeGreaterThan(2.4);
  }
}, 60_000);

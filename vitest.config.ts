import { join } from "node:path";
import { defineConfig } from "vitest/config";

const all = ["games/*/tests/**/*.test.ts", "core/tests/**/*.test.ts", "tests/**/*.test.ts"];
/** With a server or a browser, or against the clock. */
const live = [...["achievements", "earned", "film", "journeys", "leaderboards", "login", "loot", "pad", "pad-breach", "pad-crumble", "pad-flare", "pad-golf", "pad-minigames", "pad-more", "pad-party", "pad-scroll", "pad-ship", "pad-splat", "pad-tabs", "pad-war", "pages", "plan", "practice", "processes", "rounds", "server", "split-menu", "tooltips"].map((f) => `tests/${f}.test.ts`), "games/breach/tests/screen.test.ts", "games/ship/tests/phone.test.ts"];
/** Without those, but with the real network library. These check that the lighter one is just as good, or don't play at all. */
const real = ["arena", "boundaries", "files", "graphics", "models", "plain", "reference"].map((f) => `tests/${f}.test.ts`);

// This live test touches the Flare rules, which causes every open Vite page to reload.
const restart = ["tests/processes.test.ts"];

export default defineConfig({
  test: {
    // Other people, games and agents use this computer too.
    maxWorkers: 6, maxConcurrency: 4,
    // Long enough for a computer that is busy with something else.
    testTimeout: 20_000, hookTimeout: 60_000, expect: { poll: { timeout: 10_000 } },
    // The rules come first: most mistakes show there within a minute. They use the whole processor, which the tests against the clock can't stand.
    // Those get fewer workers, because their servers and browsers are processes too: together that is about as much.
    projects: [
      // Without the bookkeeping that sends changes to players, a match takes little more than half of the time. tests/plain.test.ts checks that it goes exactly the same.
      { extends: true, resolve: { alias: { "@colyseus/schema": join(import.meta.dirname, "core/arena/plain-schema.ts") } }, test: { name: "rules", include: all, exclude: [...live, ...real], sequence: { groupOrder: 0 } } },
      { extends: true, test: { name: "real", include: real, sequence: { groupOrder: 0 } } },
      { extends: true, test: { name: "live", include: live, exclude: restart, maxWorkers: 3, sequence: { groupOrder: 1 } } },
      { extends: true, test: { name: "restart", include: restart, sequence: { groupOrder: 2 } } },
    ],
  },
});

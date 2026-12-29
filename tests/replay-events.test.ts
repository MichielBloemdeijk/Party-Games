import { expect, test } from "vitest";
import { highlight as breach } from "../games/breach/client/highlight.ts";
import { BreachState } from "../games/breach/schema.ts";
import { highlight as crumble } from "../games/crumble/client/highlight.ts";
import { highlight as elastic } from "../games/elastic/client/highlight.ts";
import { highlight as heist } from "../games/heist/client/highlight.ts";
import { highlight as mini } from "../games/minigames/client/highlight.ts";
import { highlight as race } from "../games/race/client/highlight.ts";
import { highlight as ship } from "../games/ship/client/highlight.ts";
import { ShipState } from "../games/ship/schema.ts";
import { Pilot } from "../games/ship/derbySchema.ts";
import { highlight as splat } from "../games/splat/client/highlight.ts";
import { PaintState, Player } from "../games/splat/schema.ts";
import { highlight as truck } from "../games/truck/client/highlight.ts";
import { highlight as bus } from "../games/walk/client/highlight.ts";

const p = { id: "blue", x: 4, y: 0 }, pair = { ...p, by: "red" };

test("a Splat long shot needs a live shooter, a real shot and at least 40 metres", () => {
  const state = new PaintState(), player = new Player();
  state.players.set("red", player);
  const event = { k: "out", ...pair, z: 1, w: "marker" } as const;
  player.alive = true; player.x = 43;
  expect(splat(event, state)?.rank).toBe(1);
  player.x++;
  expect(splat(event, state)?.rank).toBe(3);
  expect(splat({ ...event, w: "sentry" }, state)?.rank).toBe(1);
  player.alive = false;
  expect(splat(event, state)?.rank).toBe(1);
});

test("derby highlights use the pilot instead of a character walking aboard ship", () => {
  const state = new ShipState(), pilot = new Pilot(), event = { k: "bare", ...pair } as const;
  state.pilots.set(p.id, pilot);
  expect(ship(event, state)).toBeUndefined();
  state.derby = "scrap";
  expect(ship(event, state)?.at).toBe(pilot);
});

test("a knock, a whole group going over and missing the bus stop make different highlights", () => {
  const cave = new BreachState(); cave.safe = 0.1;
  expect(breach({ k: "ko", ...pair }, cave)?.by).toBe("red");
  expect(breach({ k: "ko", ...p, by: "" }, cave)).toBeUndefined();
  expect(crumble({ k: "fall", ...p, by: "" })?.rank).toBe(3);
  expect(elastic({ k: "out", ...pair })!.rank).toBeGreaterThan(elastic({ k: "fall", ...p })!.rank);
  expect(bus({ k: "out", ...pair, n: 2, points: 2, took: "gold", way: -1, drove: false, crown: false })?.by).toBe("gold");
  expect(mini({ k: "out", ...pair, how: "up", left: 0, a: 1 })?.rank).toBe(2);
  expect(heist({ k: "caught", ...p, n: 0, a: 0 })?.rank).toBe(2);
});

test("road highlights ignore routine scrapes", () => {
  expect(race({ k: "wall", ...p, p: 0.1 })).toBeUndefined();
  expect(race({ k: "fall", ...p })?.rank).toBe(3);
  expect(truck({ k: "crash", ...pair, n: 1 })).toBeUndefined();
  expect(truck({ k: "splash", ...pair, n: 0 })?.rank).toBe(3);
});

test("a broken tile needs a player, and a stolen seat needs a completed pull", () => {
  const fall = { k: "do", what: "fall", ...p, n: 0, a: 0 } as const;
  expect(mini(fall)?.rank).toBe(2);
  expect(mini({ ...fall, what: "drop" })?.rank).toBe(2);
  expect(mini({ ...fall, id: "" })).toBeUndefined();
  expect(heist({ k: "pull", ...p, n: 1, a: 0 })?.id).toBe(p.id);
  expect(heist({ k: "tug", ...p, n: 1, a: 0 })).toBeUndefined();
});

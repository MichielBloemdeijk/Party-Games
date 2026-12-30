import { expect, test } from "vitest";
import { pushed } from "../../../core/client/pad.ts";
import { MAX_PLAYERS, TICK_RATE } from "../../../core/shared/config.ts";
import { rngFrom } from "../../../core/shared/random.ts";
import { junkOf } from "../course.ts";
import { IDLE } from "../schema.ts";
import { ShipSim } from "../sim.ts";

const DT = 1 / TICK_RATE;

function yard(people: number, bots = 0) {
  const sim = new ShipSim({ rng: rngFrom(127) });
  sim.setBots(bots);
  sim.toLobby();
  for (let n = 0; n < people; n++) sim.addPlayer(`p${n}`, `Racer ${n}`);
  // The same loaner follows its pilot from Toilet Race into Scrapyard.
  sim.setMode("race");
  sim.startMatch();
  sim.toLobby();
  sim.setMode("scrap");
  sim.content.modes.scrap.timeLimit = 14;
  sim.content.modes.scrap.countdown = 0;
  return sim;
}

// 107 used to put the centre inside a rock. In 179 the ship clipped one as it turned.
test.each([46, 107, 136, 179])("a diagonal stick gets a pilot clear in yard %i after a race", (course) => {
  const sim = yard(1, 2);
  Object.assign(sim.derby.host, { course });
  sim.startMatch();
  const p = sim.derby.pilot("p0"), x = p.x, y = p.y;
  sim.tick(DT);
  const from = [p.x, p.y];
  for (let i = 0; i < TICK_RATE / 2; i++) sim.tick(DT);
  const drift = Math.hypot(p.x - x, p.y - y);
  const stick = pushed(0.7, -0.7)!;
  // The derby camera maps screen right to negative x and up to positive y.
  const input = { ...IDLE, mx: Math.fround(-stick.x), my: Math.fround(-stick.y) };
  let far = 0;
  for (let i = 0; i < 10 * TICK_RATE && far <= 4; i++) {
    sim.apply("p0", input, DT);
    sim.tick(DT);
    far = Math.hypot(p.x - from[0], p.y - from[1]);
  }
  expect(far).toBeGreaterThan(4);
  expect(drift).toBeLessThan(0.01);
});

test.each(Array.from({ length: MAX_PLAYERS }, (_, i) => i + 1))("all yards leave room to turn and move off with %i seats", (count) => {
  const { derby, state } = yard(count);
  for (let course = 0; course < 200; course++) {
    Object.assign(derby.host, { course });
    derby.begin();
    const obstacles = junkOf(course);
    let margin = Infinity;
    for (const id of state.players.keys()) {
      derby.join(id);
      const { x, y } = derby.pilot(id), r = derby.flies.get(id)!.reach;
      margin = Math.min(margin, state.yard - Math.hypot(x, y) - r);
      for (const o of obstacles) margin = Math.min(margin, Math.hypot(x - o.x, y - o.y) - r - o.r);
      obstacles.push({ x, y, r });
    }
    expect(margin, `yard ${course}`).toBeGreaterThan(4);
  }
});

test("rejoining a full yard keeps the remaining pilots in place", () => {
  const sim = yard(MAX_PLAYERS);
  Object.assign(sim.derby.host, { course: 46 });
  sim.startMatch();
  sim.tick(DT);
  const { derby, state } = sim;
  // The returning pilot would otherwise take the last pilot's spot.
  derby.leave("p0");
  const waiting = [...state.pilots].map(([id, p]) => ({ id, x: p.x, y: p.y }));
  derby.join("p0");
  const p = derby.pilot("p0"), r = derby.flies.get("p0")!.reach;
  for (const q of waiting) {
    expect(derby.pilot(q.id)).toMatchObject({ x: q.x, y: q.y });
    expect(Math.hypot(p.x - q.x, p.y - q.y)).toBeGreaterThan(r + derby.flies.get(q.id)!.reach);
  }
});

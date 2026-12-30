import { expect, it } from "vitest";
import { rngFrom } from "../../../core/shared/random.ts";
import { goalTable, nearTap, points, serveReach, spout } from "../cheers.ts";
import { TABLE, TAP, cheersGuide, cheersTiebreak } from "../client/stages/cheers-guide.ts";
import { lessonOf } from "../practice.ts";
import { IDLE } from "../schema.ts";
import { PartySim } from "../sim.ts";

function practice(level = "normal", giant = false) {
  const room = new PartySim({ rng: rngFrom(7) });
  if (giant) Object.assign(room.content.world.main, { size: 2, radius: 1 });
  room.toLobby(); room.addPlayer("me", "Pilot"); room.addPlayer("other", "Crew");
  room.setMode("cheers"); room.setLevel(level); room.startMatch();
  const play = lessonOf(room.state, room.content, "me", () => {});
  const s = play.sim.state, C = play.sim.content.cheers.main, me = s.players.get("me")!;
  return { play, s, C, me, guide: (lesson = false) => cheersGuide(s, "me", C, lesson) };
}

it("points to the nearest tap and asks you to keep pouring until the glass is full", () => {
  const { s, C, me, play, guide } = practice();
  const tap = nearTap(s, me, C)!;
  expect(guide().destination).toEqual({ ...spout(tap), r: C.tapRange, color: TAP });
  expect(guide(true).plate).toMatch(/pour/i);
  for (let i = 0; i < 12; i++) play.step({ ...IDLE, a: true }, 1 / 60);
  expect(me.meter).toBeGreaterThan(0);
  expect(guide().hint).toMatch(/pour/i);
  expect(guide().destination?.color).toBe(TAP);
  expect(guide(true).plate).toContain("%");
});

it.each([1, 2, 3])("shows the right destination and price for %i mugs, even after a small spill", (size) => {
  const { s, C, me, guide } = practice();
  C.maxMugs = 3;
  me.x = me.y = 0;
  me.tag = 5; me.tray = size; me.meter = size - 1 + C.minimum;
  const table = goalTable(s, me)!;
  for (const hold of ["ready", "steady"]) {
    me.hold = hold;
    expect(guide().table).toBe(table.n);
    expect(guide().destination).toEqual({ x: table.x, y: table.y, r: serveReach(table, C), color: TABLE });
    expect(guide().hint.toLowerCase()).toContain(`table ${table.n}`);
    expect(guide().hint).toContain(`+${points(size, C)}`);
  }
});

it("keeps the previous order highlighted while pouring the next mug", () => {
  const { s, C, me, guide } = practice();
  C.maxMugs = 3;
  me.tray = 1; me.meter = 1.5; me.hold = "top";
  expect(guide().table).toBe(goalTable(s, me, 1)!.n);
  expect(guide().plate).toContain("50%");
  me.tray = me.meter = 2;
  expect(guide().table).toBe(goalTable(s, me, 2)!.n);
});

it("draws the serving ring outside a giant player's collision radius", () => {
  const { s, me, guide, play } = practice("small", true);
  me.tray = me.meter = 1;
  expect(guide().destination?.r).toBeGreaterThanOrEqual(goalTable(s, me)!.r + play.sim.radius);
});

it("sends a player without a usable drink back to the bar", () => {
  const { C, me, guide } = practice();
  me.x = me.y = 0;
  me.meter = C.minimum - 0.01;
  expect(guide().destination?.color).toBe(TAP);
  expect(guide().hint).toMatch(/refill/i);
});

it("hides the order when spectating or after the round", () => {
  const { s, me, guide } = practice();
  me.alive = false;
  expect(guide().destination).toBeUndefined();
  me.alive = true; me.inGame = false;
  expect(guide().destination).toBeUndefined();
  me.inGame = true; s.clock = 0;
  expect(guide().destination).toBeUndefined();
  s.clock = 2; s.phase = "results";
  expect(guide()).toMatchObject({ plate: "", hint: "" });
  expect(guide().destination).toBeUndefined();
  s.phase = "playing"; s.players.delete("me");
  expect(guide().destination).toBeUndefined();
});

it("only shows delivered volume when it breaks a tie in points", () => {
  const { s, C, me } = practice(), other = [...s.players.values()].find((p) => p.bot)!;
  s.phase = "results";
  me.score = C.double; me.vz = 153;
  other.score = C.single; other.vz = 100;
  expect(cheersTiebreak(s, me)).toBeUndefined();
  other.score = C.double; other.vz = 182;
  expect(cheersTiebreak(s, me)).toBe("1.53 mugs");
  expect(cheersTiebreak(s, other)).toBe("1.82 mugs");
  other.inGame = false;
  expect(cheersTiebreak(s, me)).toBeUndefined();
  other.inGame = true; other.vz = me.vz;
  expect(cheersTiebreak(s, me)).toBeUndefined();
});

it.each(["small", "normal", "big"])("a player can follow the arrows to complete %s practice after reading", (level) => {
  const { play, guide, me, s, C } = practice(level), dt = 1 / 60;
  for (let i = 0; i < 3 * 60; i++) play.step(IDLE, dt);
  expect(guide(true).destination?.color).toBe(TAP);
  for (let i = 0; i < 8 * 60 && !play.got; i++) {
    const { destination: to, plate } = guide(true);
    if (!to) throw new Error("Missing practice arrow");
    if (to.color === TABLE) expect(plate.toLowerCase()).toContain(`table ${goalTable(s, me)!.n}`);
    const dx = to.x - me.x, dy = to.y - me.y, d = Math.max(0.1, Math.hypot(dx, dy));
    play.step({ ...IDLE, mx: dx / d, my: dy / d, a: to.color === TAP }, dt);
  }
  expect(me.score).toBe(C.single);
  expect(play.got).toBe(true);
  expect(guide().destination?.color).toBe(TAP);
});

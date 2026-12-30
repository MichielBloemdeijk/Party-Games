import { expect, it } from "vitest";
import { rngFrom } from "../../../core/shared/random.ts";
import { CENTRE, TAP, cheersGuide, pointLabel } from "../client/stages/cheers-guide.ts";
import { defaultContent } from "../library.ts";
import { lessonOf } from "../practice.ts";
import { spout, toastPoints, toastZone } from "../rules/cheers.ts";
import { IDLE, PartyState, Player, Thing } from "../schema.ts";
import { PartySim } from "../sim.ts";

function garden() {
  const C = defaultContent().cheers.main;
  const s = new PartyState();
  s.phase = "playing"; s.clock = C.first; s.r = 7;
  const me = Object.assign(new Player(), { alive: true, inGame: true, x: 4, y: 0 });
  const tap = Object.assign(new Thing(), { kind: "tap", n: 1, x: 8, y: 0, r: 0.95, a: Math.PI });
  s.players.set("me", me); s.things.set("open", tap);
  return { s, C, me, tap, guide: (practice = false) => cheersGuide(s, "me", C, practice) };
}

it("points to the nearest open spout and explains an occupied one in practice", () => {
  const { s, C, tap, me, guide } = garden();
  s.things.set("far", Object.assign(new Thing(), { kind: "tap", n: 1, x: -8 }));
  s.things.set("closed", Object.assign(new Thing(), { kind: "tap", n: 0, x: me.x }));
  const at = spout(tap);
  expect(guide().destination).toEqual({ x: at.x, y: at.y, r: at.r * C.tapRange, color: TAP });
  tap.owner = "other";
  expect(guide(true).plate).toMatch(/bump/i);
  tap.owner = "";
  s.players.set("other", Object.assign(new Player(), { x: at.x, y: at.y, alive: true, inGame: true, meter: 1 }));
  expect(guide(true).plate).toMatch(/bump/i);
  me.hold = "covered";
  expect(guide(true).plate).toMatch(/release/i);
});

it("guides even a covered sip to the scoring ring and previews what it will earn", () => {
  const { s, C, me, guide } = garden();
  me.hold = "covered";
  for (const meter of [0.002, 0.5, 1]) for (const last of [false, true]) {
    me.meter = meter; s.beat = last ? C.toasts - 1 : 0;
    expect(guide().destination).toEqual({ ...toastZone(s, C), color: CENTRE });
    expect(guide().hint).toContain(` ${toastPoints(C, meter, last)} pt`);
    expect(guide(true).plate).toMatch(/centre/i);
  }
  me.meter = 0;
  expect(guide().destination?.color).toBe(TAP);
  s.clock = -1;
  expect(guide().destination).toBeUndefined();
});

it("offers Clink for an exposed rival even with an empty glass, never from the safe zone", () => {
  const { s, me, guide } = garden();
  const other = Object.assign(new Player(), { alive: true, inGame: true, x: 3, meter: 0.8 });
  s.players.set("other", other);
  expect(guide().rival).toBe(other);
  other.hold = "covered";
  expect(guide().rival).toBeUndefined();
  other.hold = ""; me.dashCd = 0.5;
  expect(guide().rival).toBeUndefined();
  me.dashCd = 0; me.x = 1;
  expect(guide().rival).toBeUndefined();
});

it.each(["small", "normal", "big"])("a player can follow the arrows to complete %s practice after reading", (level) => {
  const room = new PartySim({ rng: rngFrom(7) });
  room.toLobby(); room.addPlayer("me", "Pilot"); room.addPlayer("other", "Crew");
  room.setMode("cheers"); room.setLevel(level); room.startMatch();
  const play = lessonOf(room.state, room.content, "me", () => {});
  const s = play.sim.state, C = play.sim.content.cheers.main, me = s.players.get("me")!;
  const guide = () => cheersGuide(s, "me", C, true);
  const dt = 1 / 60;
  for (let i = 0; i < 3 * 60; i++) play.step(IDLE, dt);
  expect(guide().destination?.color).toBe(TAP);
  for (let i = 0; i < 5 * 60 && !play.got; i++) {
    const { destination: to, plate } = guide();
    if (!to) throw new Error("Missing practice arrow");
    if (to.color === CENTRE && me.meter < 1) { play.step(IDLE, dt); continue; }
    if (me.meter === 1) expect(plate).toContain(pointLabel(C.full));
    const dx = to.x - me.x, dy = to.y - me.y, d = Math.max(0.1, Math.hypot(dx, dy));
    play.step({ ...IDLE, mx: dx / d, my: dy / d }, dt);
  }
  expect(me.score).toBe(C.full);
  expect(play.got).toBe(true);
  expect(guide().destination?.color).toBe(TAP);
});

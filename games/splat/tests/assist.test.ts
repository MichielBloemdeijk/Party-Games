import { expect, test } from "vitest";
import { rngFrom } from "../../../core/shared/random.ts";
import { touchAim } from "../client/assist.ts";
import { Looker } from "../client/controls.ts";
import { bunkerSolid } from "../move.ts";
import type { Player } from "../schema.ts";
import { PaintSim } from "../sim.ts";
import { makeSolid, type Solid } from "../solids.ts";
import { TOUCH_AIM } from "../spec.ts";

function setup() {
  const sim = new PaintSim({ rng: rngFrom(1) });
  sim.toLobby();
  const me = sim.addPlayer("me", "Me"), other = sim.addPlayer("them", "Them");
  sim.content.modes.splatrace.countdown = 0;
  sim.setMode("splatrace"); sim.startMatch();
  Object.assign(me, { x: 0, y: 0, z: 0, aim: 0 });
  Object.assign(other, { x: 10, y: 0, z: 0, shield: 0 });
  me.a.weapon = "marker";
  const look = new Looker(), walls: Solid[] = [];
  const aim = (dt = 1 / 60, shoulder: { x: number; y: number; z: number } | null = null) =>
    touchAim(sim.state, sim.content, "me", (_id: string, p: Player) => p, walls, look, shoulder, dt);
  return { sim, me, other, look, walls, aim };
}

test("the gun fires only while the crosshair is on a rival in range, even with aim assist off", () => {
  const { aim, look, other, sim } = setup();
  expect(aim(0)).toEqual({ yaw: 0, pitch: 0 });
  look.yaw = 0.1;
  expect(aim()).toBeNull();
  expect(look.yaw).toBe(0.1);
  look.yaw = 0;
  other.x = sim.content.weapons.marker.range + 1;
  expect(aim()).toBeNull();
  other.x = 10; other.duck = 1;
  expect(aim()).toBeNull();
  look.pitch = -0.07;
  expect(aim()).not.toBeNull();
});

test("a near miss gets a small bounded nudge and cannot shoot until the aim crosses the body", () => {
  const { aim, other, look, sim } = setup();
  other.y = sim.content.world.main.playerRadius + 0.08;
  expect(aim(0)).toBeNull();
  expect(look.yaw).toBe(0);
  expect(aim()).toBeNull();
  expect(look.yaw).toBeGreaterThan(0);
  expect(look.yaw).toBeLessThanOrEqual(TOUCH_AIM.speed / 60 + 1e-8);
  for (let i = 0; i < 5; i++) aim();
  expect(aim()).not.toBeNull();
  expect(look.pitch).toBe(0);
  look.yaw = 0; look.zoom = 4;
  expect(aim()).toBeNull();
  expect(look.yaw).toBe(0);
});

test("walls, placed bunkers and the cover between a shoulder camera and the gun stop auto shoot", () => {
  const { aim, other, look, walls } = setup();
  walls.push(bunkerSolid({ x: 5, y: 0, z: 0, a: 0, tall: 2, len: 2 }));
  expect(aim()).toBeNull();
  other.y = 0.5;
  expect(aim()).toBeNull();
  expect(look.yaw).toBe(0);
  walls.length = 0;
  const offset = { x: 0, y: 0.55, z: 0 };
  expect(aim(0, offset)?.yaw).toBeGreaterThan(0);
  walls.push(makeSolid({ x: 1, y: 0, z1: 2, d: 0.5 }));
  expect(aim(0, offset)).toBeNull();
});

test("do not target teammates, protected or hidden players, or an enemy behind them", () => {
  const { sim, aim, me, other } = setup();
  sim.state.mode = "teamsplat";
  me.team = other.team = 1;
  const behind = sim.addPlayer("back", "Back");
  Object.assign(behind, { x: 12, y: 0, z: 0, team: 2, inGame: true, alive: true, shield: 0 });
  expect(aim()).toBeNull();
  other.team = 2;
  for (const key of ["shield", "barrel", "mirror"] as const) {
    other[key] = 1;
    expect(aim()).toBeNull();
    other[key] = 0;
  }
  other.alive = false;
  expect(aim()).not.toBeNull();
  behind.inGame = false;
  expect(aim()).toBeNull();
});

test("auto shoot stays off outside play, while blinded, disguised, out or steering, and for special weapons", () => {
  const { aim, sim, me } = setup();
  for (const key of ["blind", "barrel", "ride"] as const) {
    me[key] = 1;
    expect(aim()).toBeNull();
    me[key] = 0;
  }
  for (const weapon of ["paintcan", "bow", "roller", "grenade"]) {
    me.a.weapon = weapon;
    expect(aim()).toBeNull();
  }
  me.a.weapon = "marker";
  me.alive = false;
  expect(aim()).toBeNull();
  me.alive = true;
  sim.state.phase = "countdown";
  expect(aim()).toBeNull();
});

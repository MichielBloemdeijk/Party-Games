import { Group, Mesh, PerspectiveCamera, Vector3 } from "three";
import { describe, expect, test } from "vitest";
import { courseOf, pointAt } from "../course.ts";
import { Pilot } from "../derbySchema.ts";
import { Player, Room, Ship, ShipState } from "../schema.ts";
import { ChaseCamera, eligible, label, onScreen, subject } from "../client/television.ts";

describe("Ship on the big screen", () => {
  test("a private ship cannot be picked by the camera or by an event", () => {
    const s = new ShipState(), owner = new Player(), ship = new Ship();
    owner.inGame = true;
    s.players.set("a", owner); s.ships.set("a", ship); ship.rooms.set("1", new Room());
    const flight = { k: "left", ship: "a" } as const;
    expect(subject(flight, s)).toBe("a");
    expect(subject({ k: "home", id: "a", on: 100, piece: 1, does: "mail", n: 0, v: 0 }, s)).toBeUndefined();
    owner.calm = true;
    expect(onScreen(owner, "a", s)).toBe(false);
    expect(subject(flight, s)).toBeUndefined();
    owner.calm = false; owner.inGame = false;
    expect(onScreen(owner, "a", s)).toBe(false);
  });

  test("auto follows a moving pilot and waits for the finish, while a parked ship can still be pinned", () => {
    const s = new ShipState(), pilot = new Pilot(), who = new Player();
    s.derby = "race"; s.phase = "playing";
    s.pilots.set("parked", new Pilot()); s.pilots.set("moving", pilot);
    pilot.vx = 30;
    expect(eligible(who, "parked", s)).toBe(false);
    expect(onScreen(who, "parked", s)).toBe(true);
    expect(eligible(who, "moving", s)).toBe(true);
    pilot.done = 50; s.timer = 51;
    expect(eligible(who, "moving", s)).toBe(true);
    s.timer = 53;
    expect(eligible(who, "moving", s)).toBe(false);
    expect(eligible(who, "parked", s)).toBe(true);
  });

  test("the board switches from progress to finishing time, and from hits to final points", () => {
    const s = new ShipState(), p = new Pilot(), who = new Player();
    s.pilots.set("a", p); s.derby = "race"; p.far = courseOf(0).long / 2;
    expect(label(who, "a", s)).toBe("50%");
    p.done = 59.98;
    expect(label(who, "a", s)).toBe("1:00.0");
    s.derby = "scrap"; p.hits = 3; p.points = 6;
    expect(label(who, "a", s)).toBe("3");
    s.phase = "results";
    expect(label(who, "a", s)).toBe("6");
  });

  test.each([16 / 9, 360 / 740])("the ship stays in frame on bends and after a cut at aspect %f", aspect => {
    const s = new ShipState(), cam = new PerspectiveCamera(42, 1, 1, 900), chase = new ChaseCamera();
    s.derby = "race"; chase.focus = "a";
    const p = new Pilot(), obj = new Group(), ships = new Map([["a", { obj, reach: 10, circle: new Mesh() }]]);
    s.pilots.set("a", p);
    const course = courseOf(0), seen = new Vector3();
    let far = 0;
    for (let i = 0; i < 900; i++) {
      p.far = i * 2 + (i >= 350 ? 900 : 0);
      const q = pointAt(course, p.far);
      p.vx = 40 * Math.sin(q.a); p.vy = 40 * Math.cos(q.a);
      obj.position.set(q.x, 0, q.y);
      chase.frame(s, ships, cam, 0.05, aspect, false);
      seen.copy(obj.position).project(cam);
      far = Math.max(far, Math.abs(seen.x), Math.abs(seen.y));
    }
    expect(far).toBeLessThan(0.65);
  });
});

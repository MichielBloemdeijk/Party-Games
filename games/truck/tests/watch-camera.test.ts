import { PerspectiveCamera, Vector3 } from "three";
import { afterEach, expect, test, vi } from "vitest";
import { RoadCamera } from "../client/watch-camera.ts";
import { TRAILER } from "../country.ts";
import { boxAt } from "../drive.ts";
import { C, DT, onMain } from "./game.ts";

afterEach(() => vi.unstubAllGlobals());

const options = { tow: true, gas: 1, near: 1, fov: 62, tall: 1 };
function screen(width: number, height: number) {
  vi.stubGlobal("innerWidth", width);
  vi.stubGlobal("innerHeight", height);
  return new PerspectiveCamera(62, width / height, 0.5, 1600);
}

test.each([[1280, 720], [360, 740], [740, 360]])("the TV keeps the driver beside the load and the tail in frame at %i by %i", (w, h) => {
  const tv = new RoadCamera(false), camera = screen(w, h), s = onMain({ v: 22, tow: "giraffe" });
  for (let i = 0; i < 180; i++) tv.update(camera, C, s, options, DT);
  camera.updateMatrixWorld();
  const project = (at: number, up: number) => {
    const p = boxAt(s, at);
    return new Vector3(p.x, C.height(p.x, p.y) + up, p.y).project(camera);
  };
  const face = project(1.8, 3.8), load = project(-4.5, 4.8), tail = project(-TRAILER.back, 0.6);
  for (const point of [face, load, tail]) {
    expect(Math.abs(point.x)).toBeLessThan(0.9);
    expect(Math.abs(point.y)).toBeLessThan(0.9);
    expect(point.z).toBeLessThan(1);
  }
  expect(Math.abs(face.x - load.x)).toBeGreaterThan(0.1);
});

test("the camera rises in the right yard and cuts straight to a new driver", () => {
  const tv = new RoadCamera(false), camera = screen(1280, 720);
  const road = onMain({ tow: "giraffe" }), depot = C.depots[0], yard = { ...road, x: depot.x, y: depot.y };
  tv.depot = depot.n;
  for (let i = 0; i < 120; i++) tv.update(camera, C, yard, options, DT);
  expect(tv.above).toBeGreaterThan(0.9);
  tv.cut();
  tv.update(camera, C, road, options, DT);
  expect(tv.above).toBe(0);
  expect(Math.hypot(camera.position.x - road.x, camera.position.z - road.y)).toBeLessThan(28);
});

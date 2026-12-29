import { PerspectiveCamera, Vector3 } from "three";
import { expect, test } from "vitest";
import { Chase } from "../client/chase.ts";
import { buildField } from "../level.ts";
import { castRay, makeSolid, type Solid } from "../solids.ts";

const p = { x: 0, y: 0, z: 1.07, aim: 0, pitch: 0 };
function follow(aspect: number, field = { hx: 8, hy: 5 }) {
  const shot = new Chase(), cam = new PerspectiveCamera(55, aspect, 0.05, 420);
  return (at: typeof p, solids: Solid[], id = "a", air = false) => {
    cam.fov = shot.move(cam, field, solids, id, at, air, 1 / 60, false);
    cam.updateProjectionMatrix(); cam.updateMatrixWorld();
    const seen = new Vector3(at.x, at.z, at.y).project(cam);
    expect(Math.max(Math.abs(seen.x), Math.abs(seen.y))).toBeLessThan(0.5);
    const { x, y: z, z: y } = cam.position;
    if (!air) {
      expect(Math.abs(x)).toBeLessThan(field.hx);
      expect(Math.abs(y)).toBeLessThan(field.hy);
    }
    expect(castRay(solids, at.x, at.y, at.z, x - at.x, y - at.y, z - at.z, 0.1)).toBeNull();
    return cam.position.clone();
  };
}

test.each([16 / 9, 0.5])("TV keeps a shooter in frame through a door under a low roof at aspect %s", (aspect) => {
  const field = buildField({ map: "........\n..wwww..\n..w,,d..\n..wwww..\n........", mirror: false });
  const frame = follow(aspect, field);
  for (let n = 0; n < 80; n++) {
    const x = n * 0.1 - 1.2;
    const at = frame({ ...p, x, aim: Math.sin(n * 0.05) * 1.8 }, field.solids);
    if (x < 2) expect(at.y).toBeLessThan(2.2);
  }
});

test("TV turns across the angle seam, moves clear of new cover and cuts to a flying reward", () => {
  const frame = follow(16 / 9);
  const a = frame({ ...p, aim: Math.PI - 0.02 }, []), b = frame({ ...p, aim: -Math.PI + 0.02 }, []);
  expect(a.distanceTo(b)).toBeLessThan(0.1);
  const bunker = makeSolid({ x: 1, w: 0.4, d: 2, z1: 2.4 });
  const moved = frame({ ...p, aim: Math.PI }, [bunker]);
  expect(moved.distanceTo(new Vector3(0, p.z, 0))).toBeGreaterThan(1.65);
  const flight = frame({ ...p, x: -7.5, z: 18, pitch: -1 }, [bunker], "air", true);
  expect(flight.y).toBeGreaterThan(18);
});

test("a narrow phone can still see the shooter at the end of a blind passage", () => {
  const frame = follow(0.5);
  const passage = [
    makeSolid({ y: 1.1, w: 12, d: 1, z1: 3 }),
    makeSolid({ y: -1.1, w: 12, d: 1, z1: 3 }),
    makeSolid({ x: -1.1, w: 1, d: 3, z1: 3 }),
  ];
  const camera = frame({ ...p, pitch: 0.16 }, passage);
  expect(camera.x).toBeGreaterThan(2);
});

test("turning around a corner keeps the camera clear between two good angles", () => {
  const frame = follow(16 / 9);
  const post = makeSolid({ x: -1.24, y: 0.17, w: 0.1, d: 0.06, z1: 2.4 });
  frame(p, [post]);
  const next = frame({ ...p, aim: 1.55 }, [post]);
  expect(next.distanceTo(new Vector3(0, p.z, 0))).toBeGreaterThan(1.65);
});

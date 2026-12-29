import { PerspectiveCamera, Vector3 } from "three";
import { expect, it } from "vitest";
import { BandShot } from "../client/shot.ts";

const playing = { phase: "playing", timer: 12 };

it.each([16 / 9, 390 / 844, 844 / 390])("frames a whole band at aspect %f, including a partner below the rim", (aspect) => {
  const camera = new PerspectiveCamera(48, aspect, 0.1, 200);
  const trio = [{ x: 9, y: 1 }, { x: 16, y: 3 }, { x: 11, y: 8 }];
  for (const n of [2, 3]) for (const rescue of [true, false]) {
    const shot = new BandShot(), band = trio.slice(0, n);
    for (let frame = 0; frame < 440; frame++) {
      shot.update(playing, band, rescue, aspect, 1 / 60);
      if (frame % 60) continue;
      const { x, y, height, back, lift, turn } = shot;
      camera.position.set(x + Math.sin(turn) * back, height, y + Math.cos(turn) * back);
      camera.lookAt(x, lift, y); camera.updateMatrixWorld();
      for (const p of band) for (const h of [rescue ? -1.3 : 0, 2]) {
        const v = new Vector3(p.x, h, p.y).project(camera);
        expect(Math.max(Math.abs(v.x), Math.abs(v.y))).toBeLessThan(0.95);
      }
    }
  }
});

it("eases across the court and lowers the camera to catch a rescue", () => {
  const shot = new BandShot(), first = [{ x: 7, y: 3 }, { x: 11, y: 3 }];
  const next = first.map((p) => ({ x: -p.x, y: p.y }));
  shot.update(playing, first, false, 1, 1 / 60);
  const { x, height } = shot;
  shot.update(playing, next, true, 1, 1 / 60);
  expect(shot.x).toBeGreaterThan(0);
  expect(shot.x).toBeLessThan(x);
  for (let i = 0; i < 120; i++) shot.update(playing, next, true, 1, 1 / 60);
  expect(shot.x).toBeCloseTo(-x);
  expect(shot.height).toBeLessThan(height);
});

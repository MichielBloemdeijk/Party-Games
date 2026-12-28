import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { covered, frame, hang, lookFrom, RAYS, sunSpot } from "../client/stages/noon.ts";
import { EAST, WEST } from "../rules/shade.ts";

const SCREENS = [[1920, 1080], [1280, 720], [2560, 1080], [1024, 768], [844, 390], [780, 390], [390, 780], [360, 800]];

describe("the sun of Shade", () => {
  it("never stands in front of anybody, wherever they are and wherever it is", () => {
    const v = new THREE.Vector3(), at = new THREE.Vector3(); let looked = 0;
    for (const [w, h] of SCREENS) for (const full of [5, 7.6, 11]) for (const part of [1, 0.8, 0.6]) for (const me of [{ x: 0, y: 0 }, { x: -1, y: -0.2 }, { x: 0.6, y: 0.75 }, { x: 0.1, y: -0.95 }]) {
      const R = full * part, A = w / h, camera = lookFrom(frame(R, full, A, { x: me.x * R, y: me.y * R }), A);
      for (let k = 0; k <= 8; k++) {
        const turn = EAST + ((WEST - EAST) * k) / 8, [bar, right] = covered(w, h, turn), s = sunSpot(camera, R, turn, 0.48, bar, right, { x: 0, y: 0, r: 0 });
        // Where it really is drawn, and how big it is there with all its rays.
        const size = hang(camera, s, camera.position.y * 0.45, at), mid = at.clone().project(camera), side = at.clone().add(v.set(size, 0, 0).applyQuaternion(camera.quaternion)).project(camera), r = (side.x - mid.x) * A;
        for (let i = 0; i < 48; i++) for (const d of [1, 0.9, 0.6, 0.2]) for (const high of [0, 1, 2]) {
          const a = (i / 48) * Math.PI * 2, p = new THREE.Vector3(Math.cos(a) * R * d, high, Math.sin(a) * R * d).project(camera); looked++;
          if (Math.hypot((p.x - mid.x) * A, p.y - mid.y) < r) expect.fail(`${w}x${h}, arena ${R.toFixed(1)}, sun ${k}: it covers somebody at ${Math.round((a * 180) / Math.PI)} degrees`);
        }
      }
    }
    expect(looked).toBeGreaterThan(1e5);
  });
  it("shows its face, and is not tiny when it stands still", () => {
    for (const [w, h] of SCREENS) for (const part of [1, 0.6]) for (const turn of [EAST + 0.1, WEST - 0.1]) {
      const A = w / h, R = 7.6 * part, camera = lookFrom(frame(R, 7.6, A, { x: 0, y: 0 }), A), [bar, right] = covered(w, h, turn), s = sunSpot(camera, R, turn, 0.4, bar, right, { x: 0, y: 0, r: 0 });
      expect(s.y + s.r / RAYS, `${w}x${h}`).toBeLessThanOrEqual(1); expect(Math.abs(s.x) + s.r / RAYS, `${w}x${h}`).toBeLessThanOrEqual(A + 0.01); expect(s.r, `${w}x${h}`).toBeGreaterThan(0.14);
    }
  });
  it("sees the whole beach when that fits, also upright when the sea has come closer", () => {
    for (const [w, h] of SCREENS) for (const part of w < h ? [0.6] : [1, 0.6]) {
      const A = w / h, R = 7.6 * part, camera = lookFrom(frame(R, 7.6, A, { x: 0, y: 0 }), A);
      for (let i = 0; i < 24; i++) { const p = new THREE.Vector3(Math.cos(i) * R, 0, Math.sin(i) * R).project(camera); expect(Math.abs(p.x), `${w}x${h}`).toBeLessThan(1); expect(Math.abs(p.y), `${w}x${h}`).toBeLessThan(1); }
    }
  });
});

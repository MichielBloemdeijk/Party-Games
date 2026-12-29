import * as THREE from "three";
import { expect, test } from "vitest";
import { Face, type Expression } from "../core/client/face.ts";
import { SKIN_FIELDS } from "../core/shared/common.ts";

const moods: Expression[] = ["joy", "surprise", "victory", "sad", "wink", "focus", "blink", "calm"];
const positions = (face: Face) => face.geometry.getAttribute("position") as THREE.BufferAttribute;

test.each(SKIN_FIELDS.face.options)("%s keeps every expression on the curved glass and returns to its own eyes", (look) => {
  const radius = 0.46 * 0.82, front = 0.22, face = new Face(look, radius, front);
  const p = positions(face), original = p.array.slice(), seen = new Set<string>(), index = face.geometry.index!.array;
  for (const mood of moods) {
    face.update(mood === "sad" ? 0.22 : 0.14, mood);
    seen.add(p.array.join());
    let clearance = Infinity;
    // A wide triangle can disappear in the middle even if all three corners are clear.
    for (let i = 0; i < index.length; i += 3) {
      const a = index[i], b = index[i + 1], c = index[i + 2];
      const x = (p.getX(a) + p.getX(b) + p.getX(c)) / 3, y = (p.getY(a) + p.getY(b) + p.getY(c)) / 3;
      const glass = front + 0.32 * Math.sqrt(1 - (x / radius) ** 2 - ((y - 0.42) / 0.31) ** 2);
      clearance = Math.min(clearance, (p.getZ(a) + p.getZ(b) + p.getZ(c)) / 3 - glass);
    }
    expect(clearance).toBeGreaterThan(0);
  }
  expect(seen.size).toBe(moods.length);
  expect(p.array).toEqual(original);
});

test("a reaction blends from the last frame and leaves a still face alone", () => {
  const face = new Face("eyes", 0.41, 0.24), p = positions(face), start = p.array.slice(), version = p.version;
  face.update(0.3, "calm"); face.update(0, "sad");
  expect(p.version).toBe(version);
  face.update(0.05, "surprise");
  const halfway = p.array.slice();
  expect(halfway).not.toEqual(start);
  face.update(0.00001, "joy");
  expect(Math.max(...p.array.map((x, i) => Math.abs(x - halfway[i])))).toBeLessThan(0.0001);
  face.update(0.15, "joy");
  expect(p.array).not.toEqual(halfway);
  const last = p.version;
  face.update(0.2, "joy");
  expect(p.version).toBe(last);
});

test("after welding, the face moves in bone space without changing the hat or the suit", () => {
  const face = new Face("cyclops", 0.41, 0.24), plain = new Face("cyclops", 0.41, 0.24);
  const n = positions(face).count, start = 10, p = new THREE.BufferAttribute(new Float32Array((start + n + 4) * 3).fill(7), 3);
  const mesh = new THREE.BufferGeometry().setAttribute("position", p), transform = new THREE.Matrix4().makeRotationY(0.7).setPosition(0, 1.4, 0.2);
  face.bind(mesh, start, transform);
  expect(Face.of(mesh)).toBe(face);
  transform.identity();
  face.update(0.25, "victory"); plain.update(0.25, "victory");
  expect(p.updateRanges).toEqual([{ start: start * 3, count: n * 3 }]);
  expect(p.array.slice(0, start * 3).every((v) => v === 7)).toBe(true);
  expect(p.array.slice((start + n) * 3).every((v) => v === 7)).toBe(true);
  const expected = new THREE.Vector3().fromBufferAttribute(positions(plain), 0).applyAxisAngle(new THREE.Vector3(0, 1, 0), 0.7).add(new THREE.Vector3(0, 1.4, 0.2));
  expect(expected.distanceTo(new THREE.Vector3().fromBufferAttribute(p, start))).toBeLessThan(0.0001);
});

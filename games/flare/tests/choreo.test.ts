import { expect, test } from "vitest";
import { BEATS, TAN, box, corners, lens, pose, stage, type Box, type Party, type V3 } from "../client/choreo.ts";

/** Every kind of battle: all strengths against each other, who wins, a draw, planets without a fleet, and three at once. */
const party = (by: number, strength: number, left: number, station = false, back = false): Party => ({ by, strength, left, station, back }), all: [string, Party[]][] = [];
for (let a = 1; a <= 4; a++) {
  for (let b = 1; b <= 4; b++) all.push([`${a} beats ${b}`, [party(1, a, a), party(2, b, 0)]], [`${a} and ${b} both turn back`, [party(1, a, a - 1, false, a > 1), party(2, b, b - 1, false, b > 1)]], [`${a} is sent back by ${b}`, [party(1, a, a, false, true), party(2, b, b)]]);
  all.push([`${a} against planets`, [party(1, a, a), party(2, 1, 0, true)]], [`planets beat ${a}`, [party(1, a, 0), party(2, 3, 3, true)]], [`three with ${a}`, [party(1, a, a), party(2, 2, 0), party(3, 1, 0)]]);
}

const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
/** Do two turned boxes touch? They do not when there is any direction in which they lie next to each other. */
function touch(a: Box, b: Box): boolean {
  const d: V3 = [b.mid[0] - a.mid[0], b.mid[1] - a.mid[1], b.mid[2] - a.mid[2]], ways = [...a.ways, ...b.ways, ...a.ways.flatMap((p) => b.ways.map((q) => cross(p, q)))], reach = (x: Box, w: V3) => x.ways.reduce((n, v, k) => n + Math.abs(dot(v, w)) * x.half[k], 0);
  return ways.every((w) => dot(w, w) < 1e-6 || Math.abs(dot(d, w)) < reach(a, w) + reach(b, w));
}

test("ships of two sides never touch each other in a battle", () => {
  for (const [name, parties] of all) for (const aspect of [16 / 9, 0.5]) {
    const s = stage(parties, aspect);
    for (let t = 0.45; t < 3.4; t += 0.04) {
      const boxes = s.actors.map((x) => { const q = pose(s, x, t); return { x, q, b: box(x, q) }; }).filter((k) => k.q.on);
      for (const p of boxes) for (const q of boxes) if (p.x.side < q.x.side && touch(p.b, q.b)) throw new Error(`${name} at ${aspect.toFixed(1)}: ${p.x.side}.${p.x.lead ? "lead" : p.x.n} touches ${q.x.side}.${q.x.lead ? "lead" : q.x.n} after ${t.toFixed(2)} s`);
    }
    // At least the length of the largest ship between the two flagships.
    const [a, b] = s.at; expect(Math.hypot(...a.map((v, k) => v - b[k])) - (s.long[0] + s.long[1]) / 2, name).toBeGreaterThanOrEqual(Math.max(s.long[0], s.long[1]) - 0.001);
  }
});

test("both sides stay in the picture until the last blow", () => {
  for (const [name, parties] of all) for (const aspect of [16 / 9, 2, 0.5, 0.46]) {
    const s = stage(parties, aspect);
    for (let t = 0.5; t < BEATS.kill; t += 0.1) {
      const c = lens(s, t, 3.4, 1), sin = Math.sin(c.turn), cos = Math.cos(c.turn);
      for (const x of s.actors.filter((k) => k.lead)) {
        for (const [px, py, pz] of corners(box(x, pose(s, x, t)))) {
          const v: V3 = [px - c.x, py - c.y, pz], w = c.far - (v[2] * cos + v[0] * sin), X = (v[0] * cos - v[2] * sin) / (w * TAN * aspect), Y = v[1] / (w * TAN);
          expect(Math.abs(X), `${name} at ${aspect.toFixed(2)}: to the side after ${t.toFixed(1)}`).toBeLessThan(0.99);
          expect(Math.abs(Y), `${name} at ${aspect.toFixed(2)}: up or down after ${t.toFixed(1)}`).toBeLessThan(0.8);
        }
      }
    }
  }
});

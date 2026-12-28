import { expect, test } from "vitest";
import { HULL, KILL, boxes, cast, clockOf, lens, onScreen, pose, stage, trail, type Box, type Kind, type Party, type V3 } from "../client/choreo.ts";

/** Every kind of battle: all strengths against each other, who wins, a draw, planets without a fleet, and three at once. */
const party = (by: number, strength: number, left: number, station = false, back = false): Party => ({ by, strength, left, station, back }), all: [string, Party[]][] = [];
for (let a = 1; a <= 4; a++) {
  for (let b = 1; b <= 4; b++) all.push([`${a} beats ${b}`, [party(1, a, a), party(2, b, 0)]], [`${a} and ${b} both turn back`, [party(1, a, a - 1, false, a > 1), party(2, b, b - 1, false, b > 1)]], [`${a} is sent back by ${b}`, [party(1, a, a, false, true), party(2, b, b)]]);
  all.push([`${a} against planets`, [party(1, a, a), party(2, 1, 0, true)]], [`planets beat ${a}`, [party(1, a, 0), party(2, 3, 3, true)]], [`planets send ${a} back`, [party(1, a, a, false, true), party(2, 3, 3, true)]], [`three with ${a}`, [party(1, a, a), party(2, 2, 0), party(3, 1, 0)]]);
}
const each = (f: (name: string, s: ReturnType<typeof stage>) => void, aspects = [16 / 9], seeds = [0, 1, 2, 3]) => { for (const [name, parties] of all) for (const seed of seeds) for (const aspect of aspects) { const s = stage(parties, aspect, 5, seed); f(`${s.kind} ${name}, ${seed}, ${aspect.toFixed(2)}`, s); } };

const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
/** Do two turned boxes touch? They do not when there is any direction in which they lie next to each other. */
function touch(a: Box, b: Box): boolean {
  const d: V3 = [b.mid[0] - a.mid[0], b.mid[1] - a.mid[1], b.mid[2] - a.mid[2]], ways = [...a.ways, ...b.ways, ...a.ways.flatMap((p) => b.ways.map((q) => cross(p, q)))], reach = (x: Box, w: V3) => x.ways.reduce((n, v, k) => n + Math.abs(dot(v, w)) * x.half[k], 0);
  return ways.every((w) => dot(w, w) < 1e-6 || Math.abs(dot(d, w)) < reach(a, w) + reach(b, w));
}

test("no ship ever touches another one, also not one of its own side", { timeout: 60000 }, () => {
  each((name, s) => {
    for (let t = 0.35; t < s.end; t += 0.08) {
      const ships = s.actors.map((x, i) => { const q = pose(s, i, t); return { x, q, b: boxes(x, q) }; }).filter((k) => k.q.on && !k.q.stretch);
      ships.forEach((p, i) => { for (const q of ships.slice(i + 1)) if (Math.hypot(p.q.x - q.q.x, p.q.y - q.q.y, p.q.z - q.q.z) < 6 && p.b.some((u) => q.b.some((v) => touch(u, v)))) throw new Error(`${name}: ${p.x.side}.${p.x.lead ? "lead" : p.x.n} touches ${q.x.side}.${q.x.lead ? "lead" : q.x.n} after ${t.toFixed(2)} s`); });
    }
  });
});

test("the camera has what matters in the picture, and never sits inside something", { timeout: 60000 }, () => {
  each((name, s) => {
    s.cuts.forEach((c, n) => {
      for (let t = c.from; t < Math.min(c.to, s.end); t += 0.1) {
        const l = lens(s, t, n), away = Math.hypot(...l.eye.map((v, k) => v - s.star.at[k])); expect(away, `${name}: the camera is in the star`).toBeGreaterThan(s.star.r);
        const seen = c.hold.filter((i) => t < s.actors[i].dies && t < KILL + (s.parties[s.actors[i].side].back ? 0.2 : 0.6));
        for (const i of seen) { const q = pose(s, i, t); if (q.stretch) continue; const p = onScreen(l, [q.x, q.y, q.z], s.cuts.length ? Number(name.split(", ")[2]) : 1); expect(p.far, `${name}, shot ${n}: behind the camera at ${t.toFixed(1)}`).toBeGreaterThan(0.3); expect(Math.abs(p.x), `${name}, shot ${n}: to the side at ${t.toFixed(1)}`).toBeLessThan(1.3); expect(Math.abs(p.y), `${name}, shot ${n}: up or down at ${t.toFixed(1)}`).toBeLessThan(1); }
        s.actors.forEach((a, i) => { const q = pose(s, i, t); if (q.on && !q.stretch && a.kind) { const d = Math.hypot(q.x - l.eye[0], q.y - l.eye[1], q.z - l.eye[2]); expect(d, `${name}, shot ${n}: the camera is in ship ${i} at ${t.toFixed(1)}`).toBeGreaterThan(HULL[a.kind][0] * a.size * 0.8); } });
      }
    });
  }, [16 / 9, 0.5], [0, 1]);
});

test("battles differ, and take as long as they should", { timeout: 60000 }, () => {
  const kinds = new Set<Kind>(); each((_, s) => kinds.add(s.kind)); expect(kinds.size).toBe(7);
  for (const long of [1.6, 3, 5]) { const s = stage(all[0][1], 1.8, long, 1); expect(clockOf(s, long)).toBeCloseTo(s.end, 0); expect(clockOf(s, 0)).toBe(s.start); expect(s.start).toBeLessThan(KILL - 0.4); expect(s.cuts.length).toBe(long < 2 ? 1 : long < 4 ? 2 : 3); }
  const s = stage(all[0][1], 1.8, 5, 1); expect(trail(s, 0, 2, 0.5)[0]).toBeLessThan(pose(s, 0, 2).x);
});

test("neither fleet wins when they meet halfway and both stars stay put", () => {
  const sides = [1, 2].map((by) => ({ by, from: by, strength: 2, left: 1, why: [] }));
  const fight = { at: 2, between: 1, holder: 0, winner: 2, sides, guard: 0, wall: 0, why: [], shield: false, capital: false, score: 0 };
  expect(stage(cast(fight, 1), 1.8).draw).toBe(true);
  expect(stage(cast({ ...fight, winner: 1 }, 2), 1.8).draw).toBe(false);
});

test("a crowded battle keeps the winner, viewer and defender on stage", () => {
  const sides = [1, 2, 3, 4].map((by) => ({ by, from: by, strength: by, left: by, why: [] }));
  const fight = { at: 5, between: -1, holder: 5, winner: 4, sides, guard: 1, wall: 1, why: [], shield: false, capital: false, score: 0 };
  const crew = cast(fight, 2);
  expect(crew.map((p) => p.by)).toEqual([4, 2, 5]);
  expect(stage(crew, 0.5).draw).toBe(false);
});

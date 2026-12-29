import { expect, test } from "vitest";
import { Tape, playAt } from "../core/client/replay-tape.ts";

const moment = (time: number, score = 2) => ({ time, score, title: "Liftoff!", who: "Comet" });
const take = () => ({});

test("a highlight includes the approach and the aftermath, then plays at half speed on an uneven clock", () => {
  const film = new Tape<number>(20);
  let picked = 0;
  for (let t = 0; t <= 5000; t += 33) {
    if (t === 3300) film.mark(moment(t));
    if (film.record(t, () => t)) picked++;
  }
  expect(picked).toBe(1);
  const clip = film.clip!, start = clip.shots[0].time, last = clip.shots.at(-1)!.time;
  expect(clip.time - start).toBeGreaterThan(1700);
  expect(last - clip.time).toBeGreaterThanOrEqual(550);
  const at = playAt(clip, 1600)!;
  expect(at.a + at.mix * (at.b - at.a)).toBeCloseTo(start + 800);
  expect(playAt(clip, (last - start) * 2)).toBeNull();
});

test("the strongest moment in a pile-up wins, and a later routine hit cannot erase it", () => {
  const film = new Tape<object>(14);
  for (let t = 0; t < 9000; t += 20) {
    if (t === 2000 || t === 6000) film.mark(moment(t, 1));
    if (t === 2100 || t === 2300) film.mark(moment(t, 3));
    film.record(t, take);
  }
  expect(film.clip?.time).toBe(2100);
});

test("a hidden tab or rotation can break a recording without breaking an earlier highlight", () => {
  const film = new Tape<object>(20);
  for (let t = 0; t < 2000; t += 50) {
    if (t === 200 || t === 1000 || t === 1800) film.mark(moment(t));
    film.record(t, take);
  }
  expect(film.finishing).toBe(true);
  film.record(8000, take);
  expect(film.finishing).toBe(false);
  film.mark(moment(8100, 3));
  expect(film.finishing).toBe(false);
  film.interrupt();
  expect(film.clip?.time).toBe(1000);
});

test("a long game recycles at most two windows and frees every target exactly once", () => {
  for (const fps of [14, 18, 20]) {
    const film = new Tape<{ t: number }>(fps), made = new Set<object>(), dropped: object[] = [];
    for (let t = 0; t < 300_000; t += 10) {
      if (t % 1300 === 0 || t % 3100 === 0) film.mark(moment(t));
      if (t % 24900 === 0) film.interrupt();
      film.record(t, old => {
        const picture = old ?? { t };
        picture.t = t; made.add(picture); return picture;
      });
      if (film.clip && t % 1000 === 0) expect(film.clip.shots.every(s => s.time === s.picture.t)).toBe(true);
    }
    expect(made.size).toBeLessThanOrEqual(2 * (Math.ceil(fps * 2.4) + 1));
    film.clear(p => dropped.push(p));
    expect(film.clip).toBeNull();
    expect(dropped.length).toBe(made.size);
    expect(new Set(dropped)).toEqual(made);
  }
});

test("the TV can show a fresh highlight, and results keep just that clip", () => {
  const film = new Tape<object>(20), made = new Set<object>();
  for (let t = 0; t < 11_000; t += 50) {
    if (t === 2000) film.mark(moment(t, 3));
    if (t === 6000) film.mark(moment(t, 2), true);
    film.record(t, reuse => { const p = reuse ?? {}; made.add(p); return p; });
  }
  expect(film.clip?.time).toBe(6000);
  film.finish(p => made.delete(p));
  expect(made.size).toBe(film.clip?.shots.length);
  expect(film.clip?.shots.every(s => made.has(s.picture))).toBe(true);
});

import { describe, expect, test } from "vitest";
import { rngFrom } from "../../../core/shared/random.ts";
import { put, speedOf, stepCar, type Happened } from "../drive.ts";
import { ITEM_LIST } from "../items.ts";
import { defaultContent } from "../library.ts";
import { lineOf } from "../line.ts";
import { IDLE, type Command, Player, type Fx } from "../schema.ts";
import { RaceSim } from "../sim.ts";
import { POINTS, pointsFor } from "../spec.ts";
import { ahead, along, groundAt, heightAt, spot, trackOf, turn } from "../track.ts";
import { TRACKS } from "../tracks/index.ts";

const DT = 1 / 60, GAS: Command = { ...IDLE, gas: true, help: false };

/** A race with people who only do what the test says. */
function race(ids: string[], { level = "harbour", mode = "quick", seed = 1, bots = 0, go = true } = {}) {
  const seen: Fx[] = [], sim = new RaceSim({ emit: (f) => { seen.push(f); }, rng: rngFrom(seed) }), s = sim.state;
  for (const m of Object.values(sim.content.modes)) m.countdown = 0;
  sim.setMode(mode); sim.setLevel(level); sim.setBots(0); sim.toLobby();
  for (const id of ids) sim.addPlayer(id, id);
  sim.setBots(bots); sim.startMatch();
  const cmds: Record<string, Partial<Command>> = {}, p = (id: string) => s.players.get(id)!;
  const run = (seconds: number, until?: () => boolean) => { let t = 0; for (; t < seconds && !until?.(); t += DT) { for (const id of ids) sim.apply(id, { ...GAS, ...cmds[id] }, DT); sim.tick(DT); } return t; };
  /** Puts somebody somewhere on the lap, with this many metres driven. */
  const at = (id: string, far: number, lat: number, speed = 0) => { put(p(id), sim.track, far, lat, speed); const r = sim.ranks.run(id); r.far = far; r.last = p(id).s; r.sector = Math.max(0, Math.floor((far / sim.track.length) * 3)); };
  if (go) run(9, () => sim.racing);
  return { sim, s, p, cmds, run, at, seen, of: <K extends Fx["k"]>(k: K) => seen.filter((f) => f.k === k) as Extract<Fx, { k: K }>[] };
}
/** One car alone on a road, without a race. */
function car(level: keyof typeof TRACKS, s: number, lat = 0, speed = 0) {
  const track = trackOf(TRACKS[level]), content = defaultContent(), p = new Player(), heard: Happened[] = [];
  const road = { track, rules: content.drive.main, car: content.classes.comet, frozen: false, draft: 0, wing: false, slow: 1, help: 0, use: 1 };
  Object.assign(p, { power: 50, surge: 0, safe: 0, ghost: 0, held: false, bog: 0 });
  put(p, track, s, lat, speed);
  /** A wide road without walls, to turn as long as you want. */
  const open = () => { const main = structuredClone(track.paths[0]); main.half.fill(400); road.track = { ...track, paths: [main], cuts: [], pads: [], surges: [] }; };
  return { p, track, road, heard, open, R: road.rules, run: (seconds: number, cmd: Partial<Command> = {}) => { for (let t = 0; t < seconds; t += DT) stepCar(p, { ...GAS, ...cmd }, road, DT, (h) => heard.push(h)); } };
}

test("the TV follows a close final lap without getting stuck on a parked car", () => {
  const { sim, s, p } = race(["ann", "bob"]);
  const first = p(sim.ranks.list[0]), second = p(sim.ranks.list[1]);
  first.lap = s.laps; first.far = sim.ranks.goal - 900; second.gap = 0.6;
  expect(sim.tvCue()).toBe("action");
  first.far = sim.ranks.goal - 100; first.vx = 30; first.vy = 0;
  expect(sim.tvCue()).toBe("finish");
  first.vx = 0; second.gap = 5;
  expect(sim.tvCue()).toBeUndefined();
  s.stage = "table";
  expect(sim.tvCue()).toBe("break");
});

describe("the tracks", () => {
  test.each(Object.keys(TRACKS) as (keyof typeof TRACKS)[])("%s is a road that you can drive", (id) => {
    const t = trackOf(TRACKS[id]), main = t.paths[0], line = lineOf(t, defaultContent().drive.main);
    expect(t.length).toBeGreaterThan(1500);
    // Room behind the line for twelve cars, straight and without a hole.
    for (let k = 0; k < 13; k++) { const s = t.length - 7 - k * 6.5; expect(Math.abs(along(main, main.bend, s)), `bend at the grid, ${s}`).toBeLessThan(0.004); expect(groundAt(main, s, 0)).toBe("road"); }
    for (const p of t.paths) for (let i = 0; i < p.n; i++) {
      expect(Number.isFinite(p.x[i] + p.y[i] + p.z[i] + p.a[i] + p.half[i])).toBe(true);
      // The inside of a corner never folds over itself.
      expect(Math.abs(p.bend[i]) * (p.half[i] + 1), `corner too tight on path ${t.paths.indexOf(p)} at ${i * p.step}`).toBeLessThan(1);
    }
    // The ideal line stays on the road.
    for (let i = 0; i < main.n; i++) expect(Math.abs(line.lat[i])).toBeLessThanOrEqual(main.half[i]);
    for (const [n, c] of t.cuts.entries()) { const long = ((c.to - c.from) % t.length + t.length) % t.length; expect(t.paths[n + 1].length, `${c.name} is shorter`).toBeLessThan(long); }
    for (const b of t.boxes) expect(Math.abs(b.z - heightAt(t.paths[b.path], b.s, 0))).toBeLessThan(2.5);
  });
});

describe("the car", () => {
  test("gets to its top speed and not further", () => {
    const c = car("harbour", 0);
    c.run(1); expect(speedOf(c.p)).toBeGreaterThan(15);
    c.run(3.2); expect(speedOf(c.p)).toBeGreaterThan(c.R.top * 0.93); expect(speedOf(c.p)).toBeLessThan(c.R.top * 1.02);
  });
  test("boost is faster and empties the battery, and an empty car still drives", () => {
    const a = car("harbour", 0, 0, 45), b = car("harbour", 0, 0, 45);
    a.run(1.5); b.run(1.5, { boost: true });
    expect(speedOf(b.p)).toBeGreaterThan(speedOf(a.p) + 6);
    expect(b.p.power).toBeCloseTo(50 - 1.5 * b.R.boostUse, 0);
    b.p.power = 0; b.run(1, { boost: true });
    expect(b.p.boosting).toBe(false); expect(speedOf(b.p)).toBeGreaterThan(b.R.top * 0.8);
  });
  test("skimming a wall costs little and turns you along, and driving straight into it still hurts", () => {
    const left = (angle: number) => { const c = car("harbour", 60, 0, 48), a = c.p.aim; c.p.aim += angle; c.p.vx = Math.cos(c.p.aim) * 48; c.p.vy = Math.sin(c.p.aim) * 48; for (let t = 0; t < 2 && !c.heard.some((h) => h.k === "wall"); t += DT) c.run(DT, { gas: true }); return { speed: speedOf(c.p), off: Math.abs(turn(c.p.aim - a)) }; };
    const skim = left(0.3), hard = left(1); expect(skim.speed).toBeGreaterThan(41); expect(skim.off).toBeLessThan(0.1); expect(hard.speed).toBeLessThan(35);
  });
  test("whoever only holds left and right, with the help on, does not bounce from wall to wall", () => {
    for (const level of Object.keys(TRACKS) as (keyof typeof TRACKS)[]) {
      const c = car(level, 0, 0, 0); let key = 0, walls = 0;
      // Somebody who looks four times per second, and only knows left, right and nothing.
      for (let n = 0; n < 85 / DT; n++) {
        if (n % 15 === 0) { const w = spot(c.track.paths[c.p.path], c.p.s + 12 + speedOf(c.p) * 0.22), off = turn(Math.atan2(w.y - c.p.y, w.x - c.p.x) - c.p.aim); key = Math.abs(off) > 0.09 ? Math.sign(off) : 0; }
        stepCar(c.p, { ...GAS, help: true, steer: key }, c.road, DT, (h) => { if (h.k === "wall") walls++; });
      }
      expect(walls, level).toBeLessThan(5);
    }
  });
  test("a longer drift gives a better stage, more battery and a longer push", () => {
    const pays = [0.3, 0.7, 1].map((seconds) => {
      const c = car("harbour", 0, -4, 40); c.p.power = 20;
      c.open();
      c.run(seconds, { drift: true, steer: 1 }); const angle = Math.abs(Math.sin(c.p.aim - Math.atan2(c.p.vy, c.p.vx))); c.run(DT);
      return { n: c.heard.find((h) => h.k === "drift"), power: c.p.power, kick: c.p.kick, angle };
    });
    expect(pays.map((x) => (x.n as { n: number }).n)).toEqual([0, 1, 2]);
    expect(pays[0].power).toBeLessThan(20); expect(pays[1].power).toBeGreaterThan(25); expect(pays[2].power).toBeGreaterThan(pays[1].power + 5);
    expect([pays[0].kick, pays[1].kick < pays[2].kick]).toEqual([0, true]);
    // It really goes sideways.
    expect(pays[2].angle).toBeGreaterThan(0.12);
  });
  test("after a drift the car comes straight by itself, with the help on", () => {
    const after = (help: boolean) => { const c = car("harbour", 0, -4, 40); c.open(); c.run(0.8, { drift: true, steer: 1, help }); c.run(0.45, { help }); return Math.abs(turn(c.p.aim - spot(c.track.paths[0], c.p.s).a)); };
    expect(after(true)).toBeLessThan(0.25); expect(after(false)).toBeGreaterThan(after(true) * 2);
  });
  test("a boost right after a drift with sparks pushes for free, and holding the key does not", () => {
    const snaps = (wait: number, seconds: number, held = false) => { const c = car("harbour", 0, -4, 40); c.open(); c.p.power = 50; c.run(seconds, { drift: true, steer: 1, boost: held }); c.run(wait, { boost: held }); c.run(0.1, { boost: true }); return c.heard.filter((h) => h.k === "snap").map((h) => (h as { n: number }).n); };
    expect(snaps(0.05, 1)).toEqual([2]); expect(snaps(0.05, 0.7)).toEqual([1]);
    expect(snaps(0.05, 0.3)).toEqual([]); expect(snaps(0.8, 1)).toEqual([]); expect(snaps(0.05, 1, true)).toEqual([]);
  });
  test("a full battery pushes harder than the last bit of it", () => {
    const gain = (power: number) => { const c = car("harbour", 0, 0, 40); c.open(); c.run(6); const from = speedOf(c.p); c.p.power = power; c.run(0.4, { boost: true }); return speedOf(c.p) - from; };
    expect(gain(100)).toBeGreaterThan(gain(20) * 1.5); expect(gain(20)).toBeGreaterThan(0.5);
  });
  test("a boost behind somebody costs less", () => {
    const cost = (draft: number) => { const c = car("harbour", 0, 0, 45); c.open(); c.road.draft = draft; c.p.power = 80; c.run(1, { boost: true }); return 80 - c.p.power; };
    expect(cost(1)).toBeLessThan(cost(0) * 0.65);
  });
  test("a drift turns tighter than the tyres do", () => {
    const turned = (cmd: Partial<Command>) => { const c = car("harbour", 0, 0, 46), from = c.p.aim; c.open(); c.run(0.8, cmd); return c.p.aim - from; };
    expect(turned({ steer: 1, drift: true })).toBeGreaterThan(turned({ steer: 1 }) * 1.25);
  });
  test("a wall turns you along and never stops you", () => {
    for (const steer of [0.3, 1]) {
      const c = car("harbour", 20, 5, 48); c.run(2.5, { steer });
      expect(c.heard.some((h) => h.k === "wall")).toBe(true);
      expect(speedOf(c.p)).toBeGreaterThan(8);
      expect(groundAt(c.track.paths[c.p.path], c.p.s, c.p.lat)).not.toBe("drop");
    }
  });
  test("straight into a wall costs speed, and a good part of it stays", () => {
    const c = car("harbour", 20, 5, 45); c.p.aim += 1.3; c.p.vx = Math.cos(c.p.aim) * 45; c.p.vy = Math.sin(c.p.aim) * 45; let least = 99;
    for (let t = 0; t < 2; t += DT) { c.run(DT); least = Math.min(least, speedOf(c.p)); }
    expect(c.heard.some((h) => h.k === "wall")).toBe(true); expect(least).toBeGreaterThan(14); expect(least).toBeLessThan(30);
  });
  test("whoever keeps leaning on a wall, or holds the drift key when slow, still gets on", () => {
    // Slow, next to a wall, in the long bend of the funfair: with every wrong key held down.
    for (const help of [true, false]) for (const steer of [-0.8, -1]) for (const drift of [true, false]) for (const lat of [8, -8]) {
      const c = car("funfair", 400, lat, 12); let most = 0; c.open();
      for (let t = 0; t < 5; t += DT) { c.run(DT, { steer, drift, help }); if (t > 1) most = Math.max(most, 20 - speedOf(c.p)); }
      expect(most, `${help} ${steer} ${drift} ${lat}`).toBeLessThan(1);
    }
  });
  test("the push after a drift is also felt while you boost", () => {
    const top = (kick: number) => { const c = car("canyon", 0, 0, 50); c.open(); c.p.power = 100; c.p.kick = kick; c.run(0.8, { boost: true, help: true }); return speedOf(c.p); };
    expect(top(1)).toBeGreaterThan(top(0) + 1.5);
  });
  test("battery that does not fit becomes a longer push", () => {
    const push = (power: number) => { const c = car("harbour", 0, 0, 40); c.open(); c.p.power = power; c.run(0.1, { steer: 1, drift: true }); c.p.spark = 9; c.run(DT, { steer: 1 }); return c.p.kick; };
    expect(push(100)).toBeGreaterThan(push(40) + 0.2);
  });
  test("with help a key that is held too long does not turn you across the road, and without help it does", () => {
    const most = (help: boolean) => { const c = car("canyon", 0, 0, 48); c.open(); let far = 0; for (let t = 0; t < 1.6; t += DT) { c.run(DT, { steer: 1, help }); far = Math.max(far, Math.abs(turn(c.p.aim - spot(c.track.paths[0], c.p.s, { x: 0, y: 0, z: 0, a: 0 } as never).a))); } return far; };
    expect(most(true)).toBeLessThan(0.6); expect(most(false)).toBeGreaterThan(0.8);
  });
  test("with help and hands off you go slowly through a corner, and fast again after it", () => {
    for (const id of Object.keys(TRACKS) as (keyof typeof TRACKS)[]) {
      const c = car(id, 0), slow = new Set<number>(); let walls = 0, fast = 0;
      for (let t = 0; t < 40; t += DT) { stepCar(c.p, { ...GAS, help: true }, c.road, DT, (h) => { if (h.k === "wall") walls++; }); if (t > 3 && speedOf(c.p) < 36) slow.add(Math.round(t)); fast = Math.max(fast, speedOf(c.p)); }
      expect(slow.size, id).toBeGreaterThan(3); expect(fast, id).toBeGreaterThan(44); expect(walls, id).toBeLessThan(8);
    }
  });
  test("with help and hands off you get round every track", () => {
    for (const id of Object.keys(TRACKS) as (keyof typeof TRACKS)[]) {
      const c = car(id, 0); let far = 0, last = 0;
      for (let t = 0; t < 75; t += DT) { stepCar(c.p, { ...GAS, help: true }, c.road, DT); if (!c.p.path) { far += ahead(c.track, last, c.p.s); last = c.p.s; } }
      expect(far, id).toBeGreaterThan(c.track.length);
    }
  });
  test("whoever falls is back within a second and a half", () => {
    const c = car("funfair", trackOf(TRACKS.funfair).where(1), 0, 40); c.p.power = 70;
    c.run(1.2, { steer: -1 });
    let t = 0; while (!c.heard.some((h) => h.k === "fall") && t < 4) { c.run(DT, { steer: -1 }); t += DT; }
    expect(c.heard.some((h) => h.k === "fall")).toBe(true);
    let away = 0; while (c.p.back > 0) { c.run(DT); away += DT; }
    expect(away).toBeLessThan(1.5); expect(c.p.power).toBeGreaterThan(60); expect(speedOf(c.p)).toBeGreaterThan(20);
    expect(Math.abs(c.p.lat)).toBeLessThan(along(c.track.paths[0], c.track.paths[0].half, c.p.s));
  });
  test("the jump on Loop Island carries everybody who drives normally", () => {
    for (const v of [38, 44, 50, 62]) {
      const t = trackOf(TRACKS.funfair), j = t.jumps.find((x) => !x.path)!, c = car("funfair", j.s - 45, 0, v);
      c.run(2.6, { help: true });
      expect(c.heard.map((h) => h.k), `at ${v}`).not.toContain("fall"); expect(c.heard.map((h) => h.k)).toContain("land");
    }
  });
  test("the leap over the lake on Hot Lap carries a car that was just hit, and one at full boost", () => {
    for (const v of [30, 38, 50, 62]) {
      const t = trackOf(TRACKS.volcano), j = t.jumps.find((x) => !x.path)!, c = car("volcano", j.s - 20, 0, v);
      c.run(3, { help: true });
      expect(c.heard.map((h) => h.k), `at ${v}`).not.toContain("fall"); expect(c.p.air, `at ${v}`).toBe(0); expect(c.p.s, `at ${v}`).toBeGreaterThan(j.s + j.hole);
    }
  });
  test("every real leap ends in one landing that pays the trick, also when the car comes down softly", () => {
    const missed: string[] = [];
    for (const level of ["funfair", "canyon", "deep", "popup", "jungle"] as const) for (const [n, jump] of trackOf(TRACKS[level]).jumps.entries()) for (const v of [24, 30, 38, 46, 56]) {
      if (jump.path) continue;
      const c = car(level, jump.s - 20, 0, v);
      let high = 0, air = 0;
      for (let t = 0; t < 4 && !(c.p.air === 0 && (air > 0.4 || c.heard.some((h) => h.k === "land"))); t += DT) {
        stepCar(c.p, { ...GAS, help: true, drift: c.p.air > 0.1 }, c.road, DT, (h) => c.heard.push(h));
        air = Math.max(air, c.p.air); if (c.p.air) high = Math.max(high, c.p.z - heightAt(c.track.paths[0], c.p.s, c.p.lat));
      }
      // Only the leaps that are clearly one: long in the air, well above the road, and not into the hole.
      if (air <= 0.4 || high < 1 || c.heard.some((h) => h.k === "fall")) continue;
      const heard = c.heard.map((h) => h.k), lands = heard.filter((k) => k === "land").length;
      if (lands !== 1 || heard.filter((k) => k === "trick").length !== 1 || c.p.kick < c.R.kick2 - DT * 2) missed.push(`${level} leap ${n} at ${v}: ${heard.join()} air ${air.toFixed(2)} kick ${c.p.kick.toFixed(2)}`);
    }
    expect(missed).toEqual([]);
  });
});

describe("the race", () => {
  test("the lights go on one by one, and nobody moves before they go out", () => {
    const r = race(["ann", "bob"], { go: false }), from = r.p("ann").x;
    r.run(9, () => r.sim.racing);
    expect(r.of("light").map((f) => f.n)).toEqual([1, 2, 3, 4, 5]);
    expect(r.of("go")).toHaveLength(1); expect(r.p("ann").x).toBe(from);
  });
  test("boost right after the lights is a perfect start, before them a bad one", () => {
    const r = race(["ann", "bob", "cat"], { go: false });
    r.run(9, () => { if (r.s.lights === 5) r.cmds.bob = { boost: true }; return r.sim.racing; });
    r.run(0.1); r.cmds.ann = { boost: true }; r.run(0.1); r.cmds.ann = r.cmds.bob = {};
    const at = Object.fromEntries(r.of("start").map((f) => [f.id, f.t]));
    expect(at.ann).toBeGreaterThan(0); expect(at.ann).toBeLessThan(0.22); expect(at.bob).toBe(-1); expect(at.cat).toBeUndefined();
    r.run(1); const start = (id: string) => -7 - r.sim.grid.indexOf(id) * 6.5;
    const drove = (id: string) => r.p(id).far - start(id);
    expect(drove("ann")).toBeGreaterThan(drove("cat") + 1); expect(drove("bob")).toBeLessThan(drove("cat") - 1);
  });
  test("driving back over the line is no lap", () => {
    const r = race(["ann"]);
    r.at("ann", 3, 0, 20); r.run(DT); expect(r.p("ann").lap).toBe(1);
    // Turned round and over the line, and then forward again.
    put(r.p("ann"), r.sim.track, -4, 0, 20); r.run(DT); r.run(0.5);
    expect(r.p("ann").lap).toBe(1); expect(r.of("lap")).toHaveLength(0); expect(r.p("ann").far).toBeLessThan(40);
  });
  test("places, gaps and passing", () => {
    const r = race(["ann", "bob"]); r.run(3.2);
    r.at("ann", 200, 3, 48); r.at("bob", 190, -3, 48); r.run(0.3);
    expect([r.p("ann").place, r.p("bob").place]).toEqual([1, 2]);
    r.at("bob", 230, -3, 48); r.run(0.05);
    expect(r.of("pass").at(-1)).toMatchObject({ id: "bob", of: "ann", n: 1 });
    r.run(1); expect(r.p("ann").gap).toBeGreaterThan(0.2); expect(r.p("ann").gap).toBeLessThan(1.5); expect(r.p("bob").gap).toBe(0);
  });
  test("right behind somebody you are faster, and the battery fills", () => {
    const r = race(["ann", "bob"]); r.run(3.2);
    r.at("ann", 40, 0, 49); r.at("bob", 28, 0, 49); r.p("bob").power = 30; r.cmds.ann = r.cmds.bob = { help: true };
    r.run(1.2);
    expect(r.p("bob").draft).toBeGreaterThan(0.3); expect(r.p("ann").draft).toBe(0);
    expect(speedOf(r.p("bob"))).toBeGreaterThan(speedOf(r.p("ann")) + 0.8); expect(r.p("bob").power).toBeGreaterThan(30);
  });
  test("the wing only opens on the straight, close behind somebody", () => {
    const r = race(["ann", "bob"]); r.run(6.5);
    const w = r.sim.track.wings[0], L = r.sim.track.length;
    r.at("ann", L + w.from + 40, 3, 50); r.at("bob", L + w.from + 15, -3, 50); r.run(0.4);
    expect([r.p("ann").wing, r.p("bob").wing]).toEqual([false, true]);
    r.at("ann", L + w.to + 60, 3, 50); r.at("bob", L + w.to + 40, -3, 50); r.run(DT * 2);
    expect(r.p("bob").wing).toBe(false);
  });
  test("a boost into somebody's side throws them aside and takes battery, and not again right away", () => {
    const after = (boost: boolean) => {
      const r = race(["ann", "bob"]); r.run(3.2); r.at("ann", 60, -1.6, 46); r.at("bob", 60.5, 1, 46); for (const id of ["ann", "bob"]) r.p(id).power = 50;
      r.cmds.ann = { boost, steer: 0.6 }; const from = r.p("bob").lat; r.run(0.5); return { r, moved: r.p("bob").lat - from };
    };
    const soft = after(false), hard = after(true); expect(soft.r.of("shove")).toHaveLength(0); expect(hard.r.of("shove")).toMatchObject([{ id: "bob", by: "ann" }]);
    expect(hard.moved).toBeGreaterThan(soft.moved + 1); expect(hard.r.p("bob").power).toBeLessThan(38); expect(speedOf(hard.r.p("bob"))).toBeGreaterThan(35); expect(hard.r.p("bob").spin).toBe(0);
    hard.r.at("ann", 160, -1.6, 46); hard.r.at("bob", 160.5, 1, 46); hard.r.run(0.5); expect(hard.r.of("shove")).toHaveLength(1);
  });
  test("small batteries lie on the straights, give a little and come back", () => {
    for (const d of Object.values(TRACKS)) { const t = trackOf(d); expect(t.cells.length).toBeGreaterThan(12); for (const c of t.cells) expect(groundAt(t.paths[0], c.s, c.lat)).toBe("road"); }
    const r = race(["ann"]); r.run(3.2); const c = r.sim.track.cells[0]; r.at("ann", c.s - 4, c.lat, 40); r.p("ann").power = 20; r.run(0.12);
    expect(r.of("cell")).toMatchObject([{ id: "ann", i: 0 }]); expect(r.p("ann").power).toBeGreaterThan(24); expect(r.s.cells[0]).toBe("1"); r.run(r.sim.rules.cellBack + 0.1); expect(r.s.cells[0]).toBe("0");
  });
  test("the last lap is for everybody at once: a boost is cheaper then, and a race of one lap has it too", () => {
    const r = race(["ann", "bob"]), L = r.sim.track.length, used = () => { r.p("bob").power = 90; r.cmds.bob = { boost: true, help: true }; r.sim.rules.cell = 0; r.run(1); return 90 - r.p("bob").power; };
    r.run(3.2); r.at("bob", 30, 0, 46); const before = used(); r.at("ann", (r.s.laps - 1) * L - 10, 0, 46); r.run(0.5); expect(r.s.final).toBe(true); expect(r.of("last")).toHaveLength(1); r.at("bob", 30, 0, 46); expect(used()).toBeLessThan(before * 0.75);
    const one = race(["ann"]); one.s.laps = 1; one.run(3.2); one.at("ann", L * 0.6, 0, 46); one.run(0.1); expect(one.s.final).toBe(false); one.at("ann", (L * 2) / 3 - 10, 0, 46); one.run(0.5); expect(one.s.final).toBe(true);
  });
  test("side by side is no pass until it lasts, and then it is one", () => {
    const after = (seconds: number) => { const r = race(["ann", "bob"]); r.run(3.2); r.at("ann", 100, -3, 40); r.at("bob", 101, 3, 40); r.run(1.5); const from = r.of("pass").length; r.at("bob", 200, 3, 40); r.at("ann", 200.8, -3, 40); r.run(seconds); if (seconds < 0.2) { r.at("ann", 199, -3, 40); r.run(0.2); } return r.of("pass").slice(from); };
    expect(after(0.1).filter((f) => (f as { id: string }).id === "ann")).toHaveLength(0); expect(after(0.6)).toMatchObject([{ id: "ann", of: "bob", n: 1 }]);
  });
  test("a bump moves cars apart, and the heavy one less", () => {
    const r = race(["ann", "bob"]); r.run(3.2);
    r.sim.setClass("ann", "badger"); r.sim.setClass("bob", "wasp"); r.p("ann").cls = "badger"; r.p("bob").cls = "wasp";
    r.at("ann", 60, 0.6, 40); r.at("bob", 60, -0.6, 40); r.run(0.25);
    expect(r.p("ann").lat - r.p("bob").lat).toBeGreaterThan(1.7);
    expect(Math.abs(r.p("bob").lat + 0.6)).toBeGreaterThan(Math.abs(r.p("ann").lat - 0.6));
  });
  test("the first one there starts the clock for the others, and nobody waits longer than that", () => {
    const r = race(["ann", "bob"]); r.run(1);
    const goal = r.sim.ranks.goal;
    r.at("ann", goal - 20, 0, 48); r.run(1);
    expect(r.of("finish")).toMatchObject([{ id: "ann", n: 1 }]); expect(r.s.stage).toBe("flag");
    const waited = r.run(60, () => r.s.phase !== "playing" || r.s.stage === "table");
    expect(waited).toBeLessThanOrEqual(r.sim.rules.finishTime + 0.1); expect(r.p("ann").place).toBe(1); expect(r.p("bob").place).toBe(2);
  });
});

describe("the boxes", () => {
  const give = (r: ReturnType<typeof race>, id: string, item: string) => { r.p(id).item = item; r.p(id).roll = 0; r.cmds[id] = { ...r.cmds[id], item: true }; r.run(DT); r.cmds[id] = { ...r.cmds[id], item: false }; };
  test("driving through one gives something after a moment, and the box comes back", () => {
    const r = race(["ann"]), box = r.sim.track.boxes[0]; r.run(1);
    r.at("ann", box.s - 6, 0, 40);
    const p = r.p("ann"); p.x = box.x - Math.cos(p.aim) * 6; p.y = box.y - Math.sin(p.aim) * 6;
    r.run(0.4); expect(r.of("box")).toHaveLength(1); expect(ITEM_LIST).toContain(p.item); expect(r.s.taken).toContain("1");
    r.run(1); expect(p.roll).toBe(0); r.run(4); expect(r.s.taken).not.toContain("1");
  });
  test("whoever is behind gets the strong things", () => {
    const r = race(["ann"], { seed: 5 }), count = (part: number, lonely = 0) => { const n: Record<string, number> = {}; for (let i = 0; i < 2000; i++) { const k = r.sim.items.draw(part, lonely); n[k] = (n[k] ?? 0) + 1; } return n; };
    r.run(21); const first = count(0), last = count(1);
    expect(first.safety ?? 0).toBe(0); expect(last.safety).toBeGreaterThan(150); expect(last.toy).toBeGreaterThan(first.toy * 1.5); expect(first.cone).toBeGreaterThan((last.cone ?? 0) * 4);
    // A Tow Drone is only for whoever is far behind.
    expect([first.tow, last.tow, count(0, 90).tow]).toEqual([undefined, undefined, undefined]); expect(count(1, 90).tow).toBeGreaterThan(500);
  });
  test("a cone costs about a second, and never two in a row", () => {
    const r = race(["ann", "bob"]); r.run(3.2);
    r.at("ann", 90, 0, 48); r.at("bob", 40, 0, 48); give(r, "ann", "cone"); r.cmds.ann = r.cmds.bob = { help: true };
    const free = race(["ann", "bob"]); free.run(3.2); free.at("ann", 90, 0, 48); free.at("bob", 40, 0, 48); free.cmds.bob = { help: true };
    r.run(4); free.run(4);
    expect(r.of("hit")).toMatchObject([{ id: "bob", by: "ann", item: "cone" }]);
    const lost = (free.p("bob").far - r.p("bob").far) / 48;
    expect(lost).toBeGreaterThan(0.4); expect(lost).toBeLessThan(1.6);
    r.p("bob").safe = 1; expect(r.sim.items.hit("bob", "ann", "cone")).toBe(false);
  });
  test("a toy car finds whoever is in front, and an airbag takes the hit", () => {
    for (const bag of [false, true]) {
      const r = race(["ann", "bob"]); r.run(3.2); r.at("ann", 75, 3, 46); r.at("bob", 20, -3, 46); r.cmds.ann = r.cmds.bob = { help: true };
      r.run(0.1); if (bag) give(r, "ann", "bag"); give(r, "bob", "toy"); r.run(5);
      expect(r.of(bag ? "saved" : "hit")).toMatchObject([{ id: "ann", by: "bob", item: "toy" }]); expect(r.of(bag ? "hit" : "saved")).toHaveLength(0);
    }
  });
  test("every item has an answer: a cone or a full battery stops a toy car, and behind the safety car you fill up", () => {
    for (const answer of ["", "cone", "boost"]) {
      const r = race(["ann", "bob"]); r.run(3.2); r.at("ann", 75, 3, 46); r.at("bob", 20, -3, 46); r.cmds.ann = r.cmds.bob = { help: true }; r.p("ann").power = 100;
      r.run(0.1); give(r, "bob", "toy");
      // Ann sees it coming.
      const toy = () => [...r.s.things.values()].find((o) => o.kind === "toy"); r.run(4, () => !!toy() && Math.hypot(toy()!.x - r.p("ann").x, toy()!.y - r.p("ann").y) < 16);
      if (answer === "cone") give(r, "ann", "cone"); r.cmds.ann = { help: true, boost: answer === "boost" }; r.run(6);
      expect(r.of("hit").length, answer || "nothing").toBe(answer ? 0 : 1); expect(r.of("stopped").length).toBe(answer === "cone" ? 1 : 0); expect(toy()).toBeUndefined();
    }
    const r = race(["ann", "bob"]); r.run(3.2); r.at("ann", 300, 0, 48); r.at("bob", 30, 0, 48); r.p("ann").power = r.p("bob").power = 20; r.sim.rules.cell = 0; r.run(0.1); give(r, "bob", "safety"); r.run(4);
    expect(r.p("ann").power).toBeGreaterThan(38); expect(r.p("bob").power).toBeLessThan(20);
  });
  test("behind the safety car the leader is slower, and so is whoever is close, but not whoever is far", () => {
    const r = race(["ann", "bob", "cat"]); r.run(3.2); r.at("ann", 300, 0, 48); r.at("bob", 285, 3, 48); r.at("cat", 30, 0, 48); r.run(0.1);
    give(r, "cat", "safety"); r.run(1);
    expect(r.s.safetyFor).toBe("ann"); expect(r.p("ann").slow).toBeLessThan(0.75); expect(r.p("bob").slow).toBeLessThan(0.85); expect(r.p("cat").slow).toBe(1);
    r.run(5); expect(r.p("ann").slow).toBe(1);
  });
  test("double trouble: two cones side by side, and two toy cars for two people", () => {
    const r = race(["ann", "bob", "cat"], { mode: "double" }); r.run(3.2); r.at("ann", 300, 0, 48); r.at("bob", 270, 3, 48); r.at("cat", 200, 0, 48); r.run(0.1);
    give(r, "ann", "cone"); r.run(0.1); give(r, "cat", "toy"); r.run(0.1);
    const all = [...r.s.things.values()], [a, b] = all.filter((o) => o.kind === "cone"); expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThan(4);
    expect(all.filter((o) => o.kind === "toy").map((o) => o.target).sort()).toEqual(["ann", "bob"]);
  });
  test.each([0, 3])("double trouble: dropping cones during the warning catches both toys in a duel, offset %i", (lat) => {
    for (const defend of [false, true]) {
      const r = race(["ann", "bob"], { mode: "double" });
      r.at("ann", 90, lat, 46); r.at("bob", 35, -lat, 46);
      r.cmds.ann = r.cmds.bob = { help: true }; r.run(DT);
      give(r, "bob", "toy"); r.run(0.35);
      expect([...r.s.things.values()].filter((o) => o.kind === "toy").map((o) => o.target)).toEqual(["ann", "ann"]);
      if (defend) give(r, "ann", "cone");
      r.run(5);
      expect(r.of("stopped").map((f) => f.id)).toEqual(defend ? ["ann", "ann"] : []);
      expect(r.of("hit").filter((f) => f.id === "ann")).toHaveLength(defend ? 0 : 1);
      expect([...r.s.things.values()].some((o) => o.kind === "toy" || o.kind === "cone")).toBe(false);
    }
  });
  test("double trouble: dropping cones before the warning still leaves a gap", () => {
    const r = race(["ann", "bob"], { mode: "double" });
    r.at("ann", 150, 0, 46); r.at("bob", 35, 0, 46);
    r.cmds.ann = r.cmds.bob = { help: true }; r.run(DT);
    give(r, "bob", "toy"); give(r, "ann", "cone");
    const [a, b] = [...r.s.things.values()].filter((o) => o.kind === "cone");
    expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThan(4);
  });
  test("there is never a second Safety Car while people hold two", () => {
    const r = race(["ann", "bob", "cat"]); r.run(3.2); r.at("ann", 300, 0, 48); r.at("bob", 200, 3, 48); r.at("cat", 150, 0, 48); r.run(0.1);
    r.p("bob").item = r.p("cat").item = "safety"; r.p("bob").roll = r.p("cat").roll = 0; r.sim.items.use("bob", r.p("bob"));
    expect(r.of("safety")).toHaveLength(1); expect(r.p("cat").item).not.toBe("safety"); expect(ITEM_LIST).toContain(r.p("cat").item);
  });
  test("whoever is alone gets golden batteries right in front of them, and nobody else does", () => {
    const r = race(["ann", "bob"]); r.sim.content.world.main.catchUp = 0; r.cmds.ann = r.cmds.bob = { help: true }; r.run(3.2); r.at("ann", 400, 0, 48); r.at("bob", 60, 0, 46); r.p("bob").power = 10;
    r.run(9, () => r.of("alone").length > 0);
    expect(r.of("alone").map((f) => f.id)).toEqual(["bob"]); expect([...r.s.things.values()].filter((o) => o.kind === "gold")).toHaveLength(3);
    const [gold] = r.s.things.values(); r.p("bob").x = gold.x; r.p("bob").y = gold.y; r.run(DT); expect(r.of("gold")[0]?.id).toBe("bob"); expect(r.p("bob").kick).toBeGreaterThan(0); expect(r.p("bob").power).toBeGreaterThan(20);
  });
  test("a Tow Drone brings the last one into the middle of the others", () => {
    const r = race(["ann", "bob", "cat", "dan"]); for (const id of ["ann", "bob", "cat", "dan"]) r.cmds[id] = { help: true }; r.run(3.2);
    r.at("ann", 320, 0, 46); r.at("bob", 300, 3, 46); r.at("cat", 285, -3, 46); r.at("dan", 60, 0, 46); r.run(0.1); r.p("dan").item = "tow"; r.p("dan").roll = 0; r.sim.items.use("dan", r.p("dan"));
    r.run(8, () => !(r.p("dan").tow > 0)); expect(r.p("dan").place).toBeLessThan(4);
  });
  test("without items the boxes are gone", () => {
    const r = race(["ann"], { mode: "pure" }); expect(r.s.taken).not.toContain("0");
  });
});

describe("who comes and goes", () => {
  const WHEN = { countdown: 0, lights: 0.4, race: 5, late: 40, flag: 0, table: 0 };
  test.each(Object.keys(WHEN) as (keyof typeof WHEN)[])("somebody who leaves never stops the game: %s", (when) => {
    // The first one, one in the middle and the last one, with a Toy Car and a Safety Car after them. For good, or only to the menu.
    for (const who of [0, 3, -1]) for (const all of [true, false]) {
      const r = race(["ann", "bob", "cat", "dan"], { bots: 4, mode: "grandprix", seed: 3 + who, go: false }); r.sim.content.items.main.towTime = 2;
      for (const id of ["ann", "bob", "cat", "dan"]) r.cmds[id] = { help: true };
      if (when === "countdown") r.s.phase = "countdown", r.s.timer = 2; else if (when === "lights") r.run(WHEN[when]); else r.run(9, () => r.sim.racing);
      if (when === "race" || when === "late") r.run(WHEN[when]);
      if (when === "flag" || when === "table") { const ids = r.sim.ranks.list; ids.forEach((id, i) => r.at(id, r.sim.ranks.goal - 12 - i * 60, 0, 45)); r.run(40, () => (when === "flag" ? r.s.stage === "flag" : r.s.stage === "table")); expect(r.s.stage).toBe(when); }
      const list = r.sim.ranks.list, gone = list.at(who)!;
      if (r.sim.racing) for (const [id, item] of [[list[1], "toy"], [list[4], "toy"], [list[5], "safety"], [list[6], "tow"]]) if (id !== gone) { const p = r.p(id); p.item = item; p.roll = 0; r.sim.items.use(id, p); }
      if (all) r.sim.removePlayer(gone); else r.sim.leaveMatch(gone);
      r.run(12);
      expect(r.sim.ranks.list).not.toContain(gone); expect(r.s.safetyFor).not.toBe(gone);
      expect([...r.s.players.values()].filter((p) => p.inGame).map((p) => p.place).sort()).toEqual([1, 2, 3, 4, 5, 6, 7]);
    }
  });
  test("whoever comes in halfway has no fastest lap for half a lap", () => {
    const r = race(["ann", "bob"], { bots: 2 }); r.cmds.ann = r.cmds.bob = { help: true }; r.run(60);
    r.sim.addPlayer("cat", "cat"); r.sim.enter("cat"); const from = r.p("cat").far; expect(from).toBeLessThan(r.p("bob").far);
    r.at("cat", Math.ceil(from / r.sim.track.length) * r.sim.track.length - 60, 0, 45); r.cmds.cat = { help: true };
    for (let t = 0; t < 3; t += DT) { r.sim.apply("cat", { ...GAS, help: true }, DT); r.run(DT); }
    expect(r.s.recordBy).not.toBe("cat"); expect(r.p("cat").best).toBe(0); expect(r.of("lap").filter((f) => f.id === "cat")).toHaveLength(0);
    expect(r.of("sector").filter((f) => f.id === "cat")).toHaveLength(0);
  });
  test("sitting out is no shortcut, and whoever finished stays finished", () => {
    const r = race(["ann", "bob"], { bots: 3 }); r.cmds.ann = r.cmds.bob = { help: true }; r.run(12);
    r.at("ann", 50, 0, 20); r.sim.leaveMatch("ann"); r.run(3); r.sim.enter("ann"); expect(r.p("ann").far).toBeCloseTo(50, 0); expect(r.sim.ranks.list.at(-1)).not.toBe(undefined);
    r.at("bob", r.sim.ranks.goal - 5, 0, 48); r.run(0.5); const { time } = r.p("bob"); expect(time).toBeGreaterThan(0);
    r.sim.leaveMatch("bob"); r.run(1); r.sim.enter("bob"); r.run(0.2); expect(r.p("bob").time).toBe(time); expect(r.p("bob").place).toBe(1);
  });
  test("a page that says nothing drives on by itself, and nobody can hit it", () => {
    const r = race(["ann", "bob"]); r.run(4); const from = r.p("ann").far; r.cmds.ann = { gas: false }; r.run(8);
    expect(r.p("ann").far - from).toBeGreaterThan(150); expect(r.p("ann").ghost).toBeGreaterThan(0); r.cmds.ann = {}; r.run(1); expect(r.p("ann").ghost).toBe(0);
  });
  test("driving the wrong way is over soon, also with taps on the brake", () => {
    const r = race(["ann", "bob"]); r.run(4); const p = r.p("ann"); r.at("ann", 200, 0, 20); p.aim += Math.PI; p.vx *= -1; p.vy *= -1;
    let t = 0; for (; t < 9 && !r.of("back").length; t += DT) { r.cmds.ann = { brake: Math.floor(t * 60) % 60 < 6 }; r.run(DT); if (p.lost > 0.6) expect(p.ghost).toBeGreaterThan(0); }
    expect(t).toBeLessThan(3); expect(Math.cos(p.aim - r.sim.track.paths[0].a[Math.round(p.s / r.sim.track.paths[0].step)])).toBeGreaterThan(0.8);
  });
  test("a tow drone brings somebody to the next car and lets go", () => {
    for (const level of Object.keys(TRACKS)) for (const far of [150, 700, 1300]) {
      const r = race(["ann", "bob"], { level }); r.run(4); r.at("ann", far + 130, 0, 46); r.at("bob", far, 3, 40); r.cmds.ann = r.cmds.bob = { help: true }; r.run(0.05);
      const p = r.p("bob"); Object.assign(p, { item: "tow", roll: 0 }); r.sim.items.use("bob", p); r.run(0.5); expect(p.tow, `${level} ${far}`).toBeGreaterThan(0); // Some tracks have boxes right here.
      const t = r.run(6, () => p.tow <= 0); expect(t, level).toBeLessThan(3.4); const gap = r.p("ann").far - p.far; expect(gap, `${level} ${far}`).toBeGreaterThan(4); expect(gap).toBeLessThan(75);
      r.run(2); expect(p.back).toBe(0); expect(speedOf(p)).toBeGreaterThan(12); expect(r.of("fall").filter((f) => f.id === "bob")).toHaveLength(0);
    }
  });
  test("whoever is still driving at the end gets a time, in the right order", () => {
    const r = race(["ann", "bob", "cat"]); r.run(1); const goal = r.sim.ranks.goal; r.at("ann", goal - 20, 0, 48); r.at("bob", goal * 0.6, 0, 40); r.at("cat", goal * 0.5, 0, 40); r.cmds.bob = r.cmds.cat = { help: true };
    r.run(60, () => r.s.stage === "table" || r.s.phase === "results");
    expect([r.p("ann").came, r.p("bob").came, r.p("cat").came]).toEqual([1, -2, -3]); expect(r.p("bob").time).toBeGreaterThan(r.p("ann").time + 5); expect(r.p("cat").time).toBeGreaterThan(r.p("bob").time);
  });
});

describe("the computer players", () => {
  test("are not all the same, and stay the same driver in the next race", () => {
    const r = race([], { mode: "grandprix", bots: 6 }), self = () => [...r.sim.meta.values()].map((m) => m.brain!.self), before = self(), seen = new Set<string>();
    expect(Math.max(...before) - Math.min(...before)).toBeGreaterThan(0.5);
    r.run(400, () => { seen.add(r.s.track); return r.s.race === 1; });
    expect(r.s.race).toBe(1); expect(self()).toEqual(before);
  });
  test("do not drive in one row", () => {
    const r = race([], { bots: 8 }); let row = 0, all = 0;
    for (let i = 0; i < 60; i++) { r.run(1); const list = [...r.s.players.values()]; for (const a of list) { all++; if (list.some((b) => { const d = ahead(r.sim.track, a.s, b.s); return d > 3 && d < 11 && Math.abs(a.lat - b.lat) < 0.9; })) row++; } }
    expect(row / all).toBeLessThan(0.3);
  });
});

describe("the grand prix", () => {
  test("if every driver sits out at the final flag, a new arrival cannot start a second Quick Race", () => {
    const r = race(["ann", "bob"]);
    r.at("bob", r.sim.ranks.goal - 5, 3, 48); r.at("ann", r.sim.ranks.goal - 10, -3, 48);
    r.run(2); expect(r.s.stage).toBe("flag");
    r.sim.leaveMatch("ann"); r.sim.leaveMatch("bob");
    r.sim.addPlayer("cat", "cat"); r.sim.enter("cat");
    r.run(12);
    expect(r.s.phase).toBe("lobby"); expect(r.s.race).toBe(0);
    expect(r.p("cat").kos).toBe(0);
  });
  test("whoever comes in last sees that for a moment, before the points are there", () => {
    const r = race(["ann", "bob"], { mode: "grandprix" }), look = r.sim.content.world.main.lastLook;
    r.at("bob", r.sim.ranks.goal - 5, 3, 48); r.at("ann", r.sim.ranks.goal - 320, -3, 60);
    let i = 0; while (!r.p("ann").time && i++ < 900) r.run(1 / 60);
    expect(r.p("ann").time).toBeGreaterThan(0); expect(r.s.clock).toBeGreaterThan(4);
    r.run(look - 0.3); expect(r.s.stage).toBe("flag");
    r.run(0.8); expect(r.s.stage).not.toBe("flag");
  });
  test.each(["grandprix", "quick"])("joining after everyone has finished a %s cannot reopen the race", (mode) => {
    const r = race(["ann", "bob"], { mode });
    let results: string[] = [];
    r.sim.onResult = ({ players }) => { results = players.map((q) => q.id); };
    r.at("bob", r.sim.ranks.goal - 5, 3, 48); r.at("ann", r.sim.ranks.goal - 10, -3, 48);
    r.run(2);
    expect(r.s.stage).toBe("flag"); expect(r.sim.ranks.done).toEqual(["bob", "ann"]);
    r.sim.addPlayer("cat", "cat"); r.sim.enter("cat");
    r.run(3);
    expect(r.s.stage).toBe("table");
    expect([r.p("cat").came, r.p("cat").kos]).toEqual([0, 0]);
    if (mode === "quick") expect(results).toEqual(["bob", "ann"]);
    else {
      r.run(12, () => r.s.race === 1);
      expect(r.sim.grid).toEqual(["cat", "ann", "bob"]);
    }
  });
  test.each(["grandprix", "quick"])("joining at the %s results cannot change who finished where", (mode) => {
    const r = race(["ann", "bob"], { mode });
    r.at("bob", r.sim.ranks.goal - 5, 3, 48); r.at("ann", r.sim.ranks.goal - 35, -3, 48);
    r.run(8, () => r.s.stage === "table");
    const result = () => [r.p("ann").came, r.p("ann").place, r.p("ann").time, r.p("ann").kos];
    const before = result(); expect(before[0]).toBe(2);
    r.sim.leaveMatch("ann"); r.sim.enter("ann");
    r.sim.addPlayer("cat", "cat"); r.sim.enter("cat"); r.run(0.1);
    expect(result()).toEqual(before);
    expect([r.p("cat").came, r.p("cat").place, r.p("cat").kos]).toEqual([0, 0, 0]);
    if (mode === "grandprix") {
      r.run(12, () => r.s.race === 1);
      expect(r.sim.grid).toEqual(["cat", "ann", "bob"]);
      expect([r.p("cat").place, r.p("ann").time, r.p("ann").came]).toEqual([1, 0, 0]);
    }
  });
  test("a tie between races uses the best finishes, just like the next grid", () => {
    const r = race(["ann", "bob", "cat", "dan", "eve", "fay", "gus"], { mode: "grandprix" });
    const finish = (ids: string[]) => {
      ids.forEach((id, i) => r.at(id, r.sim.ranks.goal - 10 - 10 * i, 0, 48));
      r.run(8, () => r.s.stage === "table"); expect(r.s.stage).toBe("table");
    };
    finish(["ann", "bob", "cat", "dan", "eve", "fay", "gus"]);
    r.run(20, () => r.sim.racing);
    finish(["cat", "dan", "bob", "eve", "fay", "gus", "ann"]);
    // 1st + fastest lap + 7th = 2nd + 3rd. A win breaks the tie.
    expect(r.p("ann").kos).toBe(r.p("bob").kos);
    expect([r.p("ann").came, r.p("bob").came]).toEqual([7, 3]);
    expect(r.p("ann").place).toBeLessThan(r.p("bob").place);
    r.run(12, () => r.s.race === 2);
    expect(r.sim.grid.indexOf("ann")).toBeGreaterThan(r.sim.grid.indexOf("bob"));
  });
  test("four races on four tracks, points for everybody, under eleven minutes", () => {
    const r = race(["ann"], { mode: "grandprix", bots: 7 }), tracks: string[] = []; r.cmds.ann = { help: true };
    const points: number[] = []; let result: { place: number }[] | undefined;
    r.sim.onResult = (x) => { result = x.players; };
    const seconds = r.run(900, () => { if (r.sim.racing && tracks.length === r.s.race) tracks.push(r.s.track); if (r.s.stage === "table" && points.length === r.s.race) points.push([...r.s.players.values()].reduce((a, p) => a + pointsFor(Math.abs(p.came), r.s.recordBy === r.sim.ranks.list[Math.abs(p.came) - 1]), 0)); return r.s.phase === "results"; });
    expect(new Set(tracks).size).toBe(4); expect(seconds).toBeLessThan(660);
    const all = POINTS.slice(0, 8).reduce((a, b) => a + b, 0);
    for (const sum of points) { expect(sum).toBeGreaterThanOrEqual(all); expect(sum).toBeLessThanOrEqual(all + 1); }
    expect(result?.map((p) => p.place).sort((a, b) => a - b)).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    const list = [...r.s.players.values()].sort((a, b) => a.place - b.place).map((p) => p.kos); expect(list).toEqual([...list].sort((a, b) => b - a));
    // The last race keeps its own order, also when `place` is about all of them.
    const last = [...r.s.players.values()].sort((a, b) => Math.abs(a.came) - Math.abs(b.came)).map((p) => p.time); expect(last).toEqual([...last].sort((a, b) => a - b));
  }, 60000);
});

describe("computer players", () => {
  test("hard beats easy, and nobody of them gets lost", () => {
    const r = race([], { bots: 6 }), ids = [...r.s.players.keys()], skill = new Map(ids.map((id, i) => [r.p(id), i % 2 ? "hard" : "easy"]));
    r.sim.skillOf = (p) => r.sim.content.bots[skill.get(p) ?? "medium"];
    r.run(240, () => r.s.phase === "results" || r.s.stage === "table");
    const places = ids.map((id, i) => [i % 2, r.sim.ranks.list.indexOf(id)] as const);
    expect(places.filter(([hard]) => hard).map(([, n]) => n).sort()).toEqual([0, 1, 2]);
    expect(r.of("back").length).toBeLessThan(12);
  }, 60000);
});

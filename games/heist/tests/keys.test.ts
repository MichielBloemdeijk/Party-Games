import { expect, test } from "vitest";
import { rngFrom } from "../../../core/shared/random.ts";
import { Ground, doorAt } from "../ground.ts";
import { beamGap } from "../guards.ts";
import { keySpots } from "../keys.ts";
import { defaultContent } from "../library.ts";
import { DOOR, buildPlace, nodeOf, type Place } from "../place.ts";
import { IDLE, type Player } from "../schema.ts";
import { HeistSim } from "../sim.ts";

const content = defaultContent(), size = (kind: string) => content.loot[kind];

function check(place: Place, indoor = true): void {
  const keys = keySpots(place, size), g = new Ground(place);
  g.update((i) => place.doors[i].kind === DOOR.OPEN ? 0 : 100, () => false);
  expect(keys).toEqual(keySpots(place));
  expect(keys).toHaveLength(place.cars.length);
  keys.forEach(({ x, y }, i) => {
    if (indoor) expect(g.inside(x, y)).toBe(true);
    expect(g.clear(x, y, 0.65)).toBe(true);
    expect(g.way(g.dock(i))[nodeOf(place, { x, y })]).toBeLessThan(20);
    expect(place.cars.every((_, j) => g.gap(j, x, y) > 3)).toBe(true);
    expect(keys.every((q, j) => i === j || Math.hypot(q.x - x, q.y - y) > 2)).toBe(true);
    expect(place.lasers.every((l) => beamGap(l, x, y) >= 1)).toBe(true);
    expect(place.items.every((l) => Math.hypot(x - l.x, y - l.y) > Math.hypot(size(l.kind).long, size(l.kind).wide) / 2 + 0.6)).toBe(true);
  });
}

test("each crew can walk to a separate key before anyone opens a lock", () => {
  for (const level of Object.values(content.levels)) for (const crews of [1, 2, 3, 4]) {
    for (const seed of [1, 9, 21, 55]) check(buildPlace(level, rngFrom(seed), crews, size));
  }
});

test("even a crowded custom building with every lock shut leaves room for the keys", () => {
  const tight = { width: 16, height: 12, grow: 1, rooms: 16, locks: 1, lasers: 8 };
  check(buildPlace({ ...content.levels.museum, ...tight }, rngFrom(45), 3, size), false);
  check(buildPlace({ ...content.levels.hotel, ...tight }, rngFrom(305), 3, size), false);
});

const dt = 1 / 60;
function bank() {
  const c = defaultContent();
  c.modes.job.countdown = 0; c.levels.bank.locks = 1; c.levels.bank.guards = 0;
  const sim = new HeistSim({ content: c, rng: rngFrom(121) });
  sim.toLobby(); sim.setMode("job"); sim.setLevel("bank");
  for (const id of ["a", "b", "c", "d"]) sim.addPlayer(id, id);
  sim.startMatch();
  const s = sim.state, { doors } = sim.ground.place, key = s.cars[0];
  const [[, runner], [id, partner]] = sim.people().filter(([, p]) => p.team === 1);
  const [rivalId, rival] = sim.people().find(([, p]) => p.team === 2)!;
  function face(p: Player, kind: number): number {
    const n = doors.findIndex((d) => d.kind === kind), d = doors[n], at = doorAt(d);
    Object.assign(p, { x: at.x - (d.flat ? 0 : 1), y: at.y - (d.flat ? 1 : 0), aim: d.flat ? Math.PI / 2 : 0 });
    return n;
  }
  return { sim, s, key, runner, id, partner, rivalId, rival, face };
}

test("one pickup lets a teammate tap open both a normal door and the vault, without giving rivals a key", () => {
  const { sim, s, key, runner, id, partner, rivalId, rival, face } = bank();
  Object.assign(rival, { x: key.keyX, y: key.keyY }); sim.tick(dt);
  expect(s.cars.map((c) => c.hasKey)).toEqual([false, false]);
  Object.assign(runner, { x: key.keyX, y: key.keyY }); sim.tick(dt);
  expect(s.cars.map((c) => c.hasKey)).toEqual([true, false]);
  face(rival, DOOR.VAULT);
  expect(sim.offer(rivalId, rival).what).toBe("open");
  for (const kind of [DOOR.LOCKED, DOOR.VAULT]) {
    const n = face(partner, kind);
    expect(sim.offer(id, partner).what).toBe("unlock");
    sim.apply(id, { ...IDLE, a: true }, dt);
    sim.apply(id, IDLE, dt);
    if (kind === DOOR.VAULT) {
      expect(s.locks[n]).toBe(1);
      for (let t = 0; t <= sim.rules.vaultSwing; t += dt) sim.tick(dt);
    }
    expect(s.locks[n]).toBe(0);
  }
});

test("a crew can skip the key and still pick a lock by hand", () => {
  const { sim, s, key, id, partner, face } = bank();
  const n = face(partner, DOOR.LOCKED);
  expect(sim.offer(id, partner).what).toBe("open");
  sim.apply(id, { ...IDLE, a: true }, dt); sim.tick(dt);
  expect(s.locks[n]).toBeGreaterThan(0);
  for (let t = dt; t <= sim.rules.lockTime; t += dt) { sim.apply(id, { ...IDLE, a: true }, dt); sim.tick(dt); }
  expect(key.hasKey).toBe(false);
  expect(s.locks[n]).toBe(0);
});

test("collecting the key finishes a teammate's lock pick already in progress", () => {
  const { sim, s, key, runner, id, partner, face } = bank();
  const n = face(partner, DOOR.LOCKED);
  sim.apply(id, { ...IDLE, a: true }, dt);
  for (let i = 0; i < 10; i++) sim.tick(dt);
  expect(s.locks[n]).toBeGreaterThan(0);
  expect(s.locks[n]).toBeLessThan(100);
  Object.assign(runner, { x: key.keyX, y: key.keyY });
  sim.tick(dt); sim.tick(dt);
  expect(s.locks[n]).toBe(0);
});

test("walking over an unused stand after the last lock opened gives no invisible pickup", () => {
  const { sim, s, key, runner } = bank();
  for (let i = 0; i < s.locks.length; i++) s.locks[i] = 0;
  Object.assign(runner, { x: key.keyX, y: key.keyY });
  sim.tick(dt);
  expect(key.hasKey).toBe(false);
});

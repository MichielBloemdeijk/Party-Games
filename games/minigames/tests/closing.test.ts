import { describe, expect, it } from "vitest";
import { rngFrom } from "../../../core/shared/random.ts";
import { defaultContent } from "../library.ts";
import { TAPED } from "../rules/rocket.ts";
import { CALM, SCARED } from "../rules/sheep.ts";
import { IDLE, type Command, type Fx, type Player } from "../schema.ts";
import { PartySim } from "../sim.ts";

const DT = 1 / 60;
/** A round that has just started, with people who only do what the test says. */
function round(mode: string, n: number) {
  const content = defaultContent();
  for (const m of Object.values(content.modes)) m.countdown = 0;
  const events: Fx[] = [], sim = new PartySim({ content, rng: rngFrom(5), emit: (e) => events.push(e) });
  sim.toLobby(); sim.setMode(mode); sim.setBots(0);
  for (let i = 0; i < n; i++) sim.addPlayer(`f${i}`, `F${i}`);
  sim.startMatch();
  const people = [...sim.state.players.values()] as Player[];
  const run = (seconds: number, cmds: Partial<Command>[] = []) => { for (let t = 0; t < seconds; t += DT) { people.forEach((_, i) => sim.apply(`f${i}`, { ...IDLE, ...cmds[i] }, DT)); sim.tick(DT); } };
  run(0.1);
  const did = (what: string) => events.filter((e) => e.k === "do" && e.what === what).length;
  return { sim, s: sim.state, people, run, did, content };
}
/** Nobody can lose, so that only the clock counts. */
const safe = (people: Player[]) => { for (const p of people) { p.shield = 999; p.lives = 9; } };

describe("Rocket Night gets smaller", () => {
  it("a ring breaks off after a while, slowly, and nobody stands outside of it", () => {
    const { s, people, run, did, content } = round("rocket", 4), R = content.rocket.main, full = s.r;
    while (s.timer < R.crackEvery - 0.3) { safe(people); run(0.05); }
    expect(s.r).toBe(full); expect(did("crack")).toBe(0);
    while (s.timer < R.crackEvery + 0.8) { safe(people); run(0.05); }
    expect(did("crack")).toBe(1); expect(did("fall")).toBe(0); expect(s.r).toBeLessThan(full);
    people[0].x = s.r; people[0].y = 0; safe(people); run(R.crackTime);
    expect(did("fall")).toBe(1); expect(s.r).toBeCloseTo(full * (1 - (1 - R.least) / R.cracks), 3);
    expect(Math.hypot(people[0].x, people[0].y)).toBeLessThan(s.r);
  });
  it("breaks as soon as somebody is out for good, and always leaves room next to the chimneys", () => {
    const { s, people, run, did, content } = round("rocket", 6), full = s.r;
    run(0.6); expect(did("crack")).toBe(0);
    people[5].lives = 1; const find = () => [...s.things.values()].find((t) => t.kind === "rocket"); for (let i = 0; i < 100 && !find(); i++) run(0.1);
    const rocket = find()!;
    rocket.owner = "f5"; people[5].tag = TAPED; rocket.v = 0.01; run(3);
    expect(people[5].lives).toBe(0); expect(did("crack")).toBe(1);
    const least = full * content.rocket.main.least; for (const c of s.things.values()) if (c.kind === "chimney") expect(least - Math.hypot(c.x, c.y) - c.r).toBeGreaterThan(0.9);
  });
});

describe("Armed Sheep ends in a storm", () => {
  it("the fence closes in, everything stays inside, and all sheep shoot together", () => {
    const { s, people, run, did, content } = round("sheep", 4), C = content.sheep.main, full = s.r, flock = [...s.things.values()].filter((t) => t.kind === "sheep");
    s.timer = C.time - C.storm - 0.2; for (const p of people) p.lives = 9; run(0.1);
    expect(s.r).toBe(full); expect(did("close")).toBe(0);
    run(1.4); for (const t of flock) { t.n = CALM; t.v = 0; }
    let most = 0; for (let t = 0; t < 0.6; t += DT) { run(DT); most = Math.max(most, flock.filter((f) => f.n === SCARED).length); }
    expect(did("close")).toBe(1); expect(did("salvo")).toBe(1); expect(most).toBe(flock.length);
    for (let t = 0; t < 9; t += 0.1) { safe(people); run(0.1); }
    expect(s.r).toBeCloseTo(full * C.least, 1);
    for (const t of s.things.values()) expect(Math.hypot(t.x, t.y)).toBeLessThan(s.r);
    for (const p of people) expect(Math.hypot(p.x, p.y)).toBeLessThan(s.r);
  });
});

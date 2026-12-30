import { expect, it } from "vitest";
import { rngFrom } from "../../../core/shared/random.ts";
import { defaultContent } from "../library.ts";
import { FLYING } from "../rules/rocket.ts";
import { SCARED, shotLine } from "../rules/sheep.ts";
import { IDLE, type Fx } from "../schema.ts";
import { PartySim } from "../sim.ts";

const dt = 1 / 60;

function round(mode: "rocket" | "sheep" | "magnets") {
  const content = defaultContent(), events: Fx[] = [];
  content.modes[mode].countdown = 0;
  const sim = new PartySim({ content, rng: rngFrom(24), emit: (e) => events.push(e) });
  sim.toLobby(); sim.setMode(mode); sim.setBots(0);
  for (const id of ["a", "b", "c"]) sim.addPlayer(id, id);
  sim.startMatch(); sim.tick(dt);
  const s = sim.state, people = [...s.players.values()];
  for (const p of people) p.shield = 0;
  return { sim, s, events, people, content, things: (k: string) => [...s.things.values()].filter((t) => t.kind === k) };
}

it("Rocket Night lets a dash clear one flight even if the players are still touching", () => {
  const { sim, events, people: [a, b, c] } = round("rocket");
  sim.add("rocket", { owner: "a" });
  Object.assign(a, { tag: FLYING, meter: 1, x: 0, y: 0 });
  Object.assign(b, { dashCd: sim.W.dashCooldown, x: 0.9, y: 0 });
  Object.assign(c, { x: 4, y: 0 });
  sim.tick(dt); b.dashCd = 0; sim.tick(dt);
  expect(events.filter((f) => f.k === "do" && f.what === "slip")).toHaveLength(1);
  expect(b.alive).toBe(true);
  a.x = 3.1; sim.tick(dt);
  expect(c.alive).toBe(false);
});

it("Armed Sheep locks the gun even on the shouter, and the sight stops at cover", () => {
  const { sim, s, people: [a, b, c], content, things } = round("sheep"), C = content.sheep.main;
  const [gun, ...others] = things("sheep");
  for (const t of [...others, ...things("bale")]) Object.assign(t, { x: -4, y: -4 });
  Object.assign(gun, { x: 0, y: 0, a: 0, n: SCARED, v: dt, owner: "a", target: "a" });
  Object.assign(a, { x: 4, y: 2 }); Object.assign(b, { x: 5, y: 0 }); Object.assign(c, { x: 1.5, y: 0, shield: 1 });
  const sight = () => shotLine(s, gun, sim.radius, C.range, C.spread);
  expect(sight().hit).toBe("b");
  Object.assign(things("bale")[0], { x: 3, y: 0 });
  expect(sight()).toEqual({ hit: "", far: 3, wool: null });
  sim.tick(dt);
  expect(gun.a).toBe(0);
  expect(b.alive).toBe(true);
});

it("Armed Sheep keeps the opening shout ready while the flock eats", () => {
  const { sim, people: [a] } = round("sheep");
  sim.apply("a", { ...IDLE, a: true }, dt);
  expect(a.meter).toBe(0);
});

it("Magnets keeps charge near the core and makes a lightning pad usable right away", () => {
  const { sim, people: [a, b], things, content, events } = round("magnets");
  const M = content.magnets.main, pad = things("pad")[0];
  Object.assign(a, { x: M.coreSize + sim.radius, y: 0 });
  for (let i = 0; i < 10; i++) sim.tick(dt);
  expect(a.barrierCd).toBe(1);
  Object.assign(a, { x: pad.x, y: pad.y, meter: M.flipPause, barrierCd: 0 });
  sim.tick(dt);
  expect(a.barrierCd).toBeCloseTo(M.padMore); expect(a.meter).toBe(0);
  Object.assign(b, { x: pad.x + 1, y: pad.y, tag: 3 - a.tag });
  sim.apply("a", { ...IDLE, a: true }, dt); sim.tick(dt);
  expect(events).toContainEqual(expect.objectContaining({ k: "do", what: "flip", id: "a", a: M.padMore }));
  expect(a.barrierCd).toBeLessThan(0.1);
});

it("Magnets ignores a shielded flip and keeps the charge for when the shield ends", () => {
  const { sim, people: [a, b], events } = round("magnets");
  const original = a.tag;
  Object.assign(a, { x: 2, y: 0, shield: dt / 2 });
  Object.assign(b, { x: 3.2, y: 0, tag: 3 - original });
  sim.apply("a", { ...IDLE, a: true }, dt); sim.tick(dt);
  expect(a.tag).toBe(original); expect(a.barrierCd).toBe(1);
  sim.apply("a", IDLE, dt); sim.tick(dt);
  sim.apply("a", { ...IDLE, a: true }, dt); sim.tick(dt);
  expect(events).toContainEqual(expect.objectContaining({ k: "do", what: "sling", id: "b" }));
});

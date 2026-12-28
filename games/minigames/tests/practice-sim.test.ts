import { expect, it } from "vitest";
import { rngFrom } from "../../../core/shared/random.ts";
import { magnetTarget } from "../client/magnet-target.ts";
import { PracticeSim } from "../client/practice-sim.ts";
import { defaultContent } from "../library.ts";
import { FALLING, OPEN, openingHeight } from "../rules/chute.ts";
import { IDLE, type Fx } from "../schema.ts";
import { PartySim } from "../sim.ts";

const dt = 1 / 60, me = "local";
function countdown(mode: string) {
  const live = new PartySim({ rng: rngFrom(7) });
  live.toLobby();
  live.addPlayer(me, "Pilot");
  live.addPlayer("friend", "Crew");
  live.setProfile(me, { color: 6, skin: "mix-aaaaaa-abcdef" });
  live.setMode(mode);
  live.startMatch();
  return live;
}

it.each(Object.keys(defaultContent().modes))("%s accepts input immediately and leaves the countdown untouched", (mode) => {
  const live = countdown(mode), before = JSON.stringify(live.state), settings = structuredClone(live.content);
  const fx: Fx[] = [];
  const play = new PracticeSim(live.state, live.content, me, (f) => fx.push(f));
  const idle = new PracticeSim(live.state, live.content, me, () => {});
  expect(fx).toEqual([]);
  expect(play.state.phase).toBe("playing");
  expect(play.state.mode).toBe(mode);
  expect(play.state.players.has("friend")).toBe(false);
  expect([...play.state.players.values()].filter((p) => p.bot)).toHaveLength(mode === "magnets" ? 1 : 3);
  const self = () => play.state.players.get(me)!;
  expect(self()).toMatchObject({ color: 6, skin: "mix-aaaaaa-abcdef", name: "Pilot", bot: false });
  expect(self().a).not.toBe(live.state.players.get(me)!.a);
  expect(play.content.world.main).not.toBe(live.content.world.main);
  expect(play.state.toJSON()).toEqual(idle.state.toJSON());
  play.step({ ...IDLE, a: mode !== "rocket", b: mode === "rocket" }, dt);
  idle.step(IDLE, dt);
  expect(self().toJSON()).not.toEqual(idle.state.players.get(me)!.toJSON());

  for (let i = 1; i < 348; i++) {
    play.step({ mx: Math.cos(i * dt), my: Math.sin(i * dt), a: i % 60 < 30, b: i % 72 < 24 }, dt);
    if (!self().alive || play.state.phase !== "playing") throw new Error(`Practice stopped at step ${i}`);
  }
  for (const p of play.state.players.values()) expect(Number.isFinite(p.x + p.y + p.z + p.score)).toBe(true);
  expect(JSON.stringify(live.state)).toBe(before);
  expect(live.content).toEqual(settings);
});

it("gives a fresh try after losing a life or reaching results", () => {
  const live = countdown("rocket"), play = new PracticeSim(live.state, live.content, me, () => {});
  const initial = play.state.toJSON();
  const p = play.state.players.get(me)!;
  p.score = 27;
  p.alive = false;
  p.lives = 0;
  play.step(IDLE, dt);
  expect(play.state.toJSON()).toEqual(initial);
  play.state.phase = "results";
  play.state.timer = 3;
  play.step(IDLE, dt);
  expect(play.state.toJSON()).toEqual(initial);
});

it("reaches the red warning ring and lets the player open in time", () => {
  const live = countdown("chute"), play = new PracticeSim(live.state, live.content, me, () => {});
  const p = play.state.players.get(me)!, c = play.content.chute.main;
  expect(p.tag).toBe(FALLING);
  for (let i = 0; i < 215; i++) play.step(IDLE, dt);
  expect(p.z).toBeGreaterThan(openingHeight(c, 0));
  expect(p.z).toBeLessThanOrEqual(openingHeight(c, 0) + p.vz * c.openWarn);
  play.step({ ...IDLE, a: true }, dt);
  expect(p.tag).toBe(OPEN);
});

it("puts a high five within reach in Too Slow", () => {
  const live = countdown("tooslow"), fx: Fx[] = [];
  const play = new PracticeSim(live.state, live.content, me, (f) => fx.push(f));
  for (let i = 0; i < 150; i++) play.step({ ...IDLE, a: true }, dt);
  expect(fx.some((f) => f.k === "greet" && (f.id === me || f.other === me))).toBe(true);
});

it("keeps a custom round playable when the small-party floor would miss the spawn points", () => {
  const live = countdown("magnets");
  Object.assign(live.content.magnets.main, { arena: 3, few: 0.3 });
  live.content.modes.custom = { ...live.content.modes.magnets, name: "Small floor" };
  live.state.mode = "custom";
  live.state.level = "small";
  const play = new PracticeSim(live.state, live.content, me, () => {});
  expect(play.state.mode).toBe("custom");
  expect(play.state.level).toBe("small");
  expect(play.state.players.get(me)!.alive).toBe(true);
  expect(live.content.magnets.main.few).toBe(0.3);
});

it("gives time to read before the first knock-off in Magnets", () => {
  const live = countdown("magnets"), play = new PracticeSim(live.state, live.content, me, () => {});
  const p = play.state.players.get(me)!;
  for (let i = 0; i < 180; i++) play.step(IDLE, dt);
  expect(play.state.players.get(me)).toBe(p);
});

it("keeps a clear first flip available while reading and launches the marked rival", () => {
  const live = countdown("magnets"), events: Fx[] = [];
  const play = new PracticeSim(live.state, live.content, me, (fx) => events.push(fx));
  const target = () => magnetTarget(play.state, me, play.content.magnets.main.kickRange);
  const rival = target();
  expect(rival).toBeTruthy();
  for (let i = 0; i < 240; i++) play.step(IDLE, dt);
  expect(target()).toBe(rival);
  play.step({ ...IDLE, a: true }, dt);
  expect(events).toContainEqual(expect.objectContaining({ k: "do", what: "sling", id: rival }));
  expect(play.state.players.get(rival!)!.vx).toBeGreaterThan(0);
  expect(target()).toBeUndefined();
});

it("marks only a reachable, unshielded rival of the opposite colour at full charge", () => {
  const live = countdown("magnets"), play = new PracticeSim(live.state, live.content, me, () => {});
  const range = play.content.magnets.main.kickRange;
  const target = () => magnetTarget(play.state, me, range);
  const p = play.state.players.get(me)!, rival = play.state.players.get(target()!)!;
  p.barrierCd = 0.7;
  expect(target()).toBeUndefined();
  p.barrierCd = 1;
  rival.shield = 1;
  expect(target()).toBeUndefined();
  rival.shield = 0;
  rival.x = p.x + range + 0.1;
  expect(target()).toBeUndefined();
  rival.x = p.x + range;
  expect(target()).toBeTruthy();
  rival.tag = p.tag;
  expect(target()).toBeUndefined();
});

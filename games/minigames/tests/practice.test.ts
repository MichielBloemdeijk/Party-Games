import { expect, it } from "vitest";
import { LOOK } from "../../../core/shared/practice.ts";
import { rngFrom } from "../../../core/shared/random.ts";
import { human, newBrain, newHands } from "../bots.ts";
import { magnetTarget } from "../client/magnet-target.ts";
import { defaultContent } from "../library.ts";
import { lessonOf } from "../practice.ts";
import { spout } from "../rules/cheers.ts";
import { FALLING, OPEN, openingHeight } from "../rules/chute.ts";
import { CALL } from "../rules/lift.ts";
import { IDLE, type Command, type Fx } from "../schema.ts";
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
  const play = lessonOf(live.state, live.content, me, (f) => fx.push(f));
  const idle = lessonOf(live.state, live.content, me, () => {});
  expect(fx).toEqual([]);
  expect(play.sim.state.phase).toBe("playing");
  expect(play.sim.state.mode).toBe(mode);
  expect(play.sim.state.players.has("friend")).toBe(false);
  expect([...play.sim.state.players.values()].filter((p) => p.bot)).toHaveLength(3);
  const self = () => play.sim.state.players.get(me)!;
  expect(self()).toMatchObject({ color: 6, skin: "mix-aaaaaa-abcdef", name: "Pilot", bot: false });
  expect(self().a).not.toBe(live.state.players.get(me)!.a);
  expect(play.sim.content.world.main).not.toBe(live.content.world.main);
  expect(play.sim.state.toJSON()).toEqual(idle.sim.state.toJSON());
  play.step({ mx: 0.6, my: -0.4, a: mode !== "rocket", b: mode === "rocket" }, dt);
  idle.step(IDLE, dt);
  expect(self().toJSON()).not.toEqual(idle.sim.state.players.get(me)!.toJSON());

  for (let i = 1; i < 1500; i++) play.step({ mx: Math.cos(i * dt), my: Math.sin(i * dt), a: i % 60 < 30, b: i % 72 < 24 }, dt);
  expect(play.sim.state.phase).toBe("playing");
  for (const p of play.sim.state.players.values()) expect(Number.isFinite(p.x + p.y + p.z + p.score)).toBe(true);
  expect(JSON.stringify(live.state)).toBe(before);
  expect(live.content).toEqual(settings);
});

/** Somebody who gets it: the computer player at its best. Two of them do not do the one thing by themselves. */
function good(play: ReturnType<typeof lessonOf>) {
  const brain = newBrain(), hands = newHands(), rng = rngFrom(3), sim = play.sim, mode = sim.state.mode;
  return (time: number): Command => {
    const p = sim.state.players.get(me)!;
    // Up to the closest one of the other colour, and then the same colour.
    if (mode === "magnets") { const q = [...sim.state.players.values()].filter((o) => o.bot && o.alive).sort((a, b) => Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(b.x - p.x, b.y - p.y))[0], x = q.x - p.x, y = q.y - p.y, d = Math.hypot(x, y); return { mx: x / d, my: y / d, a: q.tag !== p.tag && d < 2.2, b: false }; }
    if (mode === "blanket") return { mx: 1, my: 0, a: Math.round(time * 60) % 22 < 4, b: false };
    if (mode === "chute") { const t = [...sim.state.things.values()].find((o) => o.kind === "target")!, x = t.x - p.x, y = t.y - p.y, d = Math.max(1, Math.hypot(x, y)); return { mx: x / d, my: y / d, a: p.z < openingHeight(sim.content.chute.main, 0) + 2, b: false }; }
    return human(hands, brain, { skill: 1, reaction: 0.1, delay: 0.1, slip: 0, wobble: 0 }, dt, rng, () => { if (p.alive) sim.mini.bot(me, p, brain, 1); });
  };
}
const MODES = Object.keys(defaultContent().modes);
it.each(MODES)("%s: whoever does it gets it soon, and whoever does nothing never does", (mode) => {
  const live = countdown(mode), idle = lessonOf(live.state, live.content, me, () => {}), play = lessonOf(live.state, live.content, me, () => {}), hands = good(play);
  for (let i = 0; i < 40 * 60; i++) idle.step(IDLE, dt);
  expect(idle.got).toBe(false);
  let i = 0; while (!play.got && i < 12 * 60) play.step(hands(i++ * dt), dt);
  expect(play.got).toBe(true);
});
it.each(MODES)("%s: first you can have a look", (mode) => {
  const live = countdown(mode), play = lessonOf(live.state, live.content, me, () => {}), s = play.sim.state, p = s.players.get(me)!;
  const others = [...s.players].filter(([id]) => id !== me).map(([, q]) => q), at = others.map((q) => [q.x, q.y]);
  // In bed, on the glass, in the air and in the photo everybody belongs together. On an office chair they are at the start.
  // In Magnets one rival starts close enough for a flip.
  if (!["blanket", "tiles", "chute", "photo", "chairs"].includes(mode)) for (const q of others) expect(Math.hypot(q.x - p.x, q.y - p.y)).toBeGreaterThan(mode === "magnets" ? 2 * play.sim.radius : 2.9);
  for (let i = 0; i < (LOOK - 0.1) * 60; i++) play.step(IDLE, dt);
  expect(p.alive).toBe(true); expect(play.tries).toBe(0);
  if (!["blanket", "tiles", "chute", "photo", "chairs"].includes(mode)) others.forEach((q, i) => expect(Math.hypot(q.x - at[i][0], q.y - at[i][1])).toBeLessThan(1));
});

it("begins again right after you fall, and keeps what you got", () => {
  const live = countdown("rocket"), play = lessonOf(live.state, live.content, me, () => {}), { sim } = play, first = JSON.stringify(sim.state);
  play.got = true;
  Object.assign(sim.state.players.get(me)!, { alive: false, lives: 0 });
  for (let i = 0; i < 36; i++) play.step(IDLE, dt);
  expect(play.tries).toBe(1); expect(play.got).toBe(true);
  // The same objects, so everything on the screen can stay.
  expect(play.sim).toBe(sim); expect(sim.state.players.get(me)!.alive).toBe(true);
  play.sim.state.phase = "results"; play.step(IDLE, dt);
  expect(play.tries).toBe(2); expect(JSON.parse(JSON.stringify(sim.state)).phase).toBe(JSON.parse(first).phase);
});

it("reaches the red warning ring and lets the player open in time", () => {
  const live = countdown("chute"), play = lessonOf(live.state, live.content, me, () => {});
  const p = play.sim.state.players.get(me)!, c = play.sim.content.chute.main;
  expect(p.tag).toBe(FALLING);
  for (let i = 0; i < 215; i++) play.step(IDLE, dt);
  expect(p.z).toBeGreaterThan(openingHeight(c, 0));
  expect(p.z).toBeLessThanOrEqual(openingHeight(c, 0) + p.vz * c.openWarn);
  play.step({ ...IDLE, a: true }, dt);
  expect(p.tag).toBe(OPEN);
});

it("keeps a custom round playable when the small-party floor would miss the spawn points", () => {
  const live = countdown("magnets");
  Object.assign(live.content.magnets.main, { arena: 3, few: 0.3 });
  live.content.modes.custom = { ...live.content.modes.magnets, name: "Small floor" };
  live.state.mode = "custom";
  live.state.level = "small";
  const play = lessonOf(live.state, live.content, me, () => {});
  expect(play.sim.state.mode).toBe("custom");
  expect(play.sim.state.level).toBe("small");
  const p = play.sim.state.players.get(me)!;
  expect(p.alive).toBe(true);
  expect(Math.hypot(p.x, p.y)).toBeGreaterThan(live.content.magnets.main.coreSize + play.sim.radius);
  expect(live.content.magnets.main.few).toBe(0.3);
});

it("Magnets only celebrates a throw by the person practising", () => {
  const live = countdown("magnets"), events: Fx[] = [];
  const play = lessonOf(live.state, live.content, me, (f) => events.push(f));
  const [[id, bot], [, rival]] = play.sim.up().filter(([key]) => key !== me);
  // Two bots are close together on the other side. The local flip changes colour but has no charge.
  Object.assign(bot, { x: -2.2, y: 0, tag: 1 });
  Object.assign(rival, { x: -3.4, y: 0, tag: 2 });
  play.sim.state.players.get(me)!.barrierCd = 0;
  play.sim.apply(id, { ...IDLE, a: true }, dt);
  play.step({ ...IDLE, a: true }, dt);
  expect(events).toContainEqual(expect.objectContaining({ k: "do", what: "sling" }));
  expect(play.got).toBe(false);
});

it.each(["small", "normal", "big"])("Magnets keeps a charged first flip in reach until you act on %s", (level) => {
  const live = countdown("magnets");
  live.state.level = level;
  const play = lessonOf(live.state, live.content, me, () => {}), { state, content } = play.sim;
  const target = () => magnetTarget(state, me, content.magnets.main.kickRange), rival = target();
  expect(rival).toBeDefined();
  for (const [, p] of play.sim.up()) for (const t of state.things.values()) {
    if (t.kind === "core" || t.kind === "bumper" || t.kind === "pad") expect(Math.hypot(p.x - t.x, p.y - t.y)).toBeGreaterThan(t.r + play.sim.radius);
  }
  for (let i = 0; i < 6 * 60; i++) play.step(IDLE, dt);
  expect(play.tries).toBe(0);
  expect(target()).toBe(rival);
  play.step({ ...IDLE, a: true }, dt);
  expect(play.got).toBe(true);
  for (let i = 0; i < 60; i++) play.step(IDLE, dt);
  expect(state.players.get(rival!)!.alive).toBe(false);
});

it.each(["small", "normal", "big"])("Cheers teaches a shove, a pour and a covered return on %s", (level) => {
  const live = countdown("cheers"), fx: Fx[] = [];
  live.state.level = level;
  const play = lessonOf(live.state, live.content, me, (f) => fx.push(f)), { state, radius } = play.sim;
  const p = state.players.get(me)!, tap = [...state.things.values()].find((t) => t.kind === "tap" && t.n)!;
  for (const t of state.things.values()) if (t.kind === "table") expect(Math.hypot(p.x - t.x, p.y - t.y)).toBeGreaterThan(t.r + radius);
  for (let i = 0; i < 1.5 * 60; i++) play.step(IDLE, dt);
  const holder = tap.owner, to = spout(tap);
  expect(state.players.get(holder)?.bot).toBe(true);
  for (let i = 0; i < 60 && tap.owner !== me; i++) {
    const x = to.x - p.x, y = to.y - p.y, d = Math.max(1, Math.hypot(x, y));
    play.step({ ...IDLE, mx: x / d, my: y / d }, dt);
  }
  expect(fx).toContainEqual(expect.objectContaining({ k: "do", what: "shoulder", id: holder }));
  expect(tap.owner).toBe(me);
  for (let i = 0; i < 60; i++) play.step(IDLE, dt);
  expect(p.meter).toBeGreaterThan(0);
  expect(play.got).toBe(false);
  for (let i = 0; i < 3 * 60 && !play.got; i++) {
    const d = Math.max(1, Math.hypot(p.x, p.y));
    play.step({ ...IDLE, b: true, mx: -p.x / d, my: -p.y / d }, dt);
  }
  expect(p.score).toBeGreaterThan(0);
  expect(p.meter).toBe(0);
  expect(play.got).toBe(true);
});

it.each(["small", "normal", "big"])("Armed Sheep starts clear of the bales with a shot at a rival on %s", (level) => {
  const live = countdown("sheep"), fx: Fx[] = [];
  live.state.level = level;
  const play = lessonOf(live.state, live.content, me, (f) => fx.push(f)), { state, radius } = play.sim;
  const p = state.players.get(me)!;
  for (const t of state.things.values()) if (t.kind === "bale") expect(Math.hypot(p.x - t.x, p.y - t.y)).toBeGreaterThan(t.r + radius);
  for (let i = 0; i < LOOK * 60; i++) play.step(IDLE, dt);
  play.step({ ...IDLE, a: true }, dt);
  for (let i = 0; i < 60; i++) play.step(IDLE, dt);
  expect(fx).toContainEqual(expect.objectContaining({ k: "out", by: me }));
  expect(play.got).toBe(true);
});

it("Armed Sheep does not award practice success for shooting only yourself", () => {
  const live = countdown("sheep"), fx: Fx[] = [];
  const play = lessonOf(live.state, live.content, me, (f) => fx.push(f));
  // Walk past the starting sheep and shout into its face.
  for (let i = 0; i < 54; i++) play.step({ ...IDLE, mx: 1 }, dt);
  play.step({ ...IDLE, a: true }, dt);
  for (let i = 0; i < 40; i++) play.step(IDLE, dt);
  expect(fx).toContainEqual(expect.objectContaining({ k: "do", what: "shot", id: me }));
  expect(fx).toContainEqual(expect.objectContaining({ k: "out", id: me }));
  expect(fx).not.toContainEqual(expect.objectContaining({ k: "out", by: me }));
  expect(play.got).toBe(false);
});

it("keeps a longer shout from moving the player outside the pasture", () => {
  const live = countdown("sheep");
  live.state.level = "small";
  live.content.sheep.main.shout = 8;
  const { sim } = lessonOf(live.state, live.content, me, () => {}), p = sim.state.players.get(me)!;
  expect(Math.hypot(p.x, p.y) + sim.radius).toBeLessThan(sim.state.r);
});

it("lets a straight run into the Cheers barrel settle inside the tap ring", () => {
  const live = countdown("cheers"), play = lessonOf(live.state, live.content, me, () => {});
  const tap = [...play.sim.state.things.values()].find((t) => t.kind === "tap" && t.n)!;
  for (let i = 0; i < 51; i++) play.step({ ...IDLE, mx: -Math.cos(tap.a), my: -Math.sin(tap.a) }, dt);
  for (let i = 0; i < 60; i++) play.step(IDLE, dt);
  expect(tap.owner).toBe(me);
});

it.each(["small", "normal", "big"])("Chairs teaches a burst and release while steering forward on %s", (level) => {
  const live = countdown("chairs");
  live.state.level = level;
  const start = () => lessonOf(live.state, live.content, me, () => {});
  const play = start(), p = play.sim.state.players.get(me)!, mx = Math.sign(Math.cos(p.aim));
  const straight = start(), wrong = start(), held = start(), turnBack = start();
  for (let i = 0; i < 6 * 60; i++) {
    play.step(IDLE, dt);
    straight.step({ ...IDLE, a: i < 3 * 60 }, dt);
    wrong.step({ ...IDLE, mx: -mx, a: i < 4 * 60 }, dt);
    held.step({ ...IDLE, mx, a: true }, dt);
    turnBack.step({ ...IDLE, mx: i < 60 ? mx : -mx, a: i < 60 }, dt);
  }
  expect(straight.got).toBe(false);
  expect(wrong.got).toBe(false);
  expect(held.got).toBe(false);
  expect(turnBack.got).toBe(false);
  expect(play.sim.state.timer).toBeLessThan(0.1);
  for (let i = 0; i < 60; i++) play.step({ ...IDLE, mx, a: true }, dt);
  expect(play.got).toBe(false);
  for (let i = 0; i < 30; i++) play.step({ ...IDLE, mx }, dt);
  expect(play.got).toBe(true);
});

it.each(["small", "normal", "big"])("One Too Many pays for riding, but a safety point outside does not pass practice on %s", (level) => {
  const live = countdown("lift");
  live.state.level = level;
  const outside = lessonOf(live.state, live.content, me, () => {}), play = lessonOf(live.state, live.content, me, () => {});
  const p = outside.sim.state.players.get(me)!;
  for (let i = 0; i < 40 * 60 && !p.score; i++) outside.step({ ...IDLE, my: 1 }, dt);
  expect(p.score).toBeGreaterThan(0);
  expect(p.tag).toBe(0);
  expect(outside.got).toBe(false);
  for (let i = 0; i < 6 * 60; i++) play.step(IDLE, dt);
  expect(play.sim.state.timer).toBeLessThan(0.1);
  for (let i = 0; i < 6 * 60 && !play.got; i++) play.step({ ...IDLE, my: -1 }, dt);
  expect(play.sim.state.players.get(me)!.tag).toBe(1);
  expect(play.got).toBe(true);
});

it.each([1, 2])("One Too Many only counts a jump that earns points with two riders and %i places", (places) => {
  const live = countdown("lift"), play = lessonOf(live.state, live.content, me, () => {}), s = play.sim.state;
  const lift = [...s.things.values()].find((t) => t.kind === "lift")!, other = [...s.players.values()].find((p) => p.bot)!;
  // Park one passenger to the side and board down the middle.
  play.sim.rest(10);
  lift.n = places;
  Object.assign(other, { x: lift.x + 1.5, y: lift.y });
  for (let i = 0; i < 4 * 60 && s.beat !== CALL; i++) play.step({ ...IDLE, my: -1 }, dt);
  expect(s.beat).toBe(CALL);
  expect([...s.players.values()].filter((p) => p.tag === 1)).toHaveLength(2);
  play.step({ ...IDLE, b: true }, dt);
  for (let i = 0; i < 2 * 60; i++) play.step(IDLE, dt);
  expect(s.players.get(me)!.tag).toBe(2);
  expect(play.got).toBe(places === 1);
});

it.each(["small", "normal", "big"])("Walkies keeps the opening throw lined up and recognises the dog it lures on %s", (level) => {
  const live = countdown("walkies"), fx: Fx[] = [];
  live.state.level = level;
  const play = lessonOf(live.state, live.content, me, (f) => fx.push(f));
  for (let i = 0; i < 6 * 60; i++) play.step(IDLE, dt);
  expect(play.sim.state.timer).toBeLessThan(0.1);
  play.step({ ...IDLE, a: true }, dt);
  expect(play.got).toBe(false);
  for (let i = 0; i < 90 && !play.got; i++) play.step(IDLE, dt);
  expect(fx).toContainEqual(expect.objectContaining({ k: "do", what: "leap" }));
  expect(play.got).toBe(true);
});

it("Walkies ignores a rival falling on their own after a missed throw", () => {
  const live = countdown("walkies"), fx: Fx[] = [];
  const play = lessonOf(live.state, live.content, me, (f) => fx.push(f));
  play.step({ ...IDLE, a: true, mx: 1 }, dt);
  for (let i = 0; i < 7 * 60; i++) play.step(IDLE, dt);
  expect(fx).toContainEqual(expect.objectContaining({ k: "do", what: "throw", id: me }));
  expect(fx.some((f) => f.k === "out" && f.id !== me && f.by !== me)).toBe(true);
  expect(play.sim.state.players.get(me)!.score).toBe(0);
  expect(play.got).toBe(false);
});

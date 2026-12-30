import { describe, expect, it } from "vitest";
import { rngFrom } from "../../../core/shared/random.ts";
import { newBrain } from "../bots.ts";
import { defaultContent } from "../library.ts";
import { IDLE, type Fx } from "../schema.ts";
import { PartySim } from "../sim.ts";

const DT = 1 / 60;

/** Skip to the first circle with the actual pairings, jump and hand timers. */
function duel(n = 2, finale = true) {
  const content = defaultContent(), T = content.tooslow.main, events: Fx[] = [];
  content.modes.tooslow.countdown = 0;
  const sim = new PartySim({ content, rng: rngFrom(8301), emit: (e) => events.push(e) }), s = sim.state;
  sim.toLobby(); sim.setMode("tooslow"); sim.setBots(0);
  const ids = Array.from({ length: n }, (_, i) => `f${i}`);
  for (const id of ids) sim.addPlayer(id, id);
  sim.startMatch(); sim.tick(DT);
  const players = ids.map((id) => s.players.get(id)!);
  const run = (seconds: number, ...raised: string[]) => {
    for (let frame = 0; frame < Math.round(seconds / DT); frame++) {
      for (const id of ids) sim.apply(id, { ...IDLE, a: raised.includes(id) }, DT);
      sim.tick(DT);
    }
  };
  if (finale) {
    const rounds = n <= 3 ? 3 : Math.ceil(n / (n > 8 ? 4 : 2));
    s.timer = T.time - rounds * (T.hop + T.turn);
    run(T.hop + 0.1);
  }
  const near = (a = "f0", b = "f1", x = 0) => {
    Object.assign(s.players.get(a)!, { x: x - 0.65, y: 0, aim: 0 });
    Object.assign(s.players.get(b)!, { x: x + 0.65, y: 0, aim: Math.PI });
  };
  return { sim, s, T, players, events, run, near };
}

describe("Too Slow finale", () => {
  it("gives a challenger time to grow their hand, then scores once against a hands-down leader", () => {
    const { T, players: [a, b], run, near, events } = duel();
    b.score = 3; near();
    run(T.grow - 0.1, "f0");
    expect([a.score, b.score]).toEqual([0, 3]);
    run(0.5, "f0");
    expect([a.score, b.score]).toEqual([(T.five + T.big) * 2, 3]);
    expect(events.filter((e) => e.k === "do" && e.what === "freeFive")).toHaveLength(1);
  });

  it("requires a tag within reach and in front of the player", () => {
    const { T, players: [a], run, near } = duel();
    run(T.grow + 0.1, "f0");
    expect(a.score).toBe(0);
    near(); a.aim = Math.PI;
    run(0.1, "f0"); expect(a.score).toBe(0);
    a.aim = 0;
    run(DT, "f0"); expect(a.score).toBe((T.five + T.big) * 2);
  });

  it("lets a late answer turn a tag into an ordinary high five", () => {
    const { T, players: [a, b], run, near, events } = duel();
    near(); run(T.grow - 0.05, "f0"); run(0.2, "f0", "f1");
    expect([a.score, b.score]).toEqual([T.five * 2, T.five * 2]);
    expect(events).toContainEqual(expect.objectContaining({ k: "greet", kind: "five" }));
  });

  it("still lets a timed pullback beat a full hand", () => {
    const { T, players: [a, b], run, near, events } = duel();
    run(T.grow + 0.1, "f0", "f1");
    near(); run(DT, "f0");
    expect([a.score, b.score]).toEqual([0, (T.trick + T.greed) * 2]);
    expect(events).toContainEqual(expect.objectContaining({ k: "greet", kind: "trick", id: "f1" }));
  });

  it("still slaps an exposed red nose immediately", () => {
    const { T, players: [a, b], run, near } = duel();
    b.meter = T.red; b.score = 5;
    near(); run(DT, "f0");
    expect([a.score, b.score, b.meter]).toEqual([T.slap * 2, 5 - T.ouch, 0]);
  });

  it("splits the bonus for the player taking two turns and leaves the other circle alone", () => {
    const { s, T, players, run, near } = duel(9);
    const spots = [...s.things.values()].filter((t) => t.kind === "spot");
    expect(spots).toHaveLength(2);
    for (const t of spots) near(t.owner, t.target, t.x);
    run(T.grow + 0.1, "f7");
    expect(players[7].score).toBe(T.five + T.big);
    expect(spots.filter((t) => t.z)).toHaveLength(1);
    expect(players.filter((p) => p.score)).toHaveLength(1);
  });

  it("keeps a bluffing bot's hand up if the other player has no hand to fool", () => {
    const { sim, players: [a], run, near } = duel();
    near(); run(0.5, "f0");
    const brain = newBrain(); brain.wait = 1;
    sim.mini.bot("f0", a, brain, 0.7);
    expect(brain.a).toBe(true);
  });

  it("never tags an ordinary hands-down player before the finale", () => {
    const { T, players: [a, b], run, near } = duel(2, false);
    run(T.grow + 0.1, "f0"); near(); run(DT, "f0");
    expect([a.score, b.score]).toEqual([0, 0]);
  });
});

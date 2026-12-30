import { describe, expect, it } from "vitest";
import { rngFrom } from "../../../core/shared/random.ts";
import { defaultContent } from "../library.ts";
import { IDLE, type Command } from "../schema.ts";
import { PartySim } from "../sim.ts";

const dt = 1 / 60;

/** Seats and pieces of blanket from left to right, regardless of the initial shuffle. */
function bed(n: number) {
  const content = defaultContent(), B = content.blanket.main;
  content.modes.blanket.countdown = 0;
  B.coverEnd = B.cover;
  const sim = new PartySim({ content, rng: rngFrom(41) });
  sim.toLobby(); sim.setMode("blanket"); sim.setBots(0);
  for (let i = 0; i < n; i++) sim.addPlayer(String(i), String(i));
  sim.startMatch(); sim.tick(dt);
  const seats = sim.up().sort(([, a], [, b]) => a.x - b.x);
  const covers = seats.map(([id]) => [...sim.state.things.values()].find((t) => t.owner === id && t.kind === "cover")!);
  function run(frames: number, command: (seat: number, frame: number) => Partial<Command>) {
    for (let frame = 0; frame < frames; frame++) {
      seats.forEach(([id], i) => sim.apply(id, { ...IDLE, ...command(i, frame) }, dt));
      sim.tick(dt);
    }
  }
  return { B, covers, run };
}

describe("One Blanket, the two ends of the bed", () => {
  it("lets a middle player resist two inward pulls from either direction, only if they pull too", () => {
    const middle = (side: number) => {
      const { B, covers, run } = bed(3);
      run(45, (i) => ({ a: i !== 1 || side !== 0, mx: i === 1 ? side : 1 - i }));
      expect(covers.reduce((sum, c) => sum + c.v, 0)).toBeCloseTo(3 * B.cover);
      return covers[1].v;
    };
    const left = middle(-1), right = middle(1);
    expect(left).toBeCloseTo(right);
    expect(left).toBeGreaterThan(0.45);
    expect(middle(0)).toBeLessThan(0.1);
  });

  it("rewards rhythm at the loose end while the far end stays put", () => {
    const gained = (period: number) => {
      const { B, covers, run } = bed(5);
      // The inside pair are evenly matched. Only the left one has a loose end next to them.
      run(48, (i, frame) => ({ a: (i === 1 || i === 2) && frame % period < 3, mx: i === 1 ? 1 : -1 }));
      expect(covers[4].v).toBeCloseTo(B.cover);
      expect(covers[1].v + covers[0].v).toBeCloseTo(2 * B.cover);
      return covers[1].v - B.cover;
    };
    expect(gained(22)).toBeGreaterThan(gained(6) + 0.1);
  });

  it("stops helping once a player's grip has slipped", () => {
    const { B, covers, run } = bed(5);
    B.slack = 0.5; B.slip = 0;
    run(75, (i, frame) => ({ a: (i === 1 || i === 2) && !frame, mx: i === 1 ? 1 : -1 }));
    const left = covers[0].v;
    expect(left).toBeLessThan(B.cover);
    run(60, () => ({}));
    expect(covers[0].v).toBeCloseTo(left);
  });

  it("leaves a two-player tug entirely to the players", () => {
    const duel = (edgeSlip: number) => {
      const { B, covers, run } = bed(2);
      B.edgeSlip = edgeSlip;
      run(105, (i, frame) => ({ a: frame % (i ? 6 : 22) < 3, mx: i ? -1 : 1 }));
      return covers.map((c) => c.v);
    };
    const [left, right] = duel(1);
    expect(left).toBeGreaterThan(right);
    expect([left, right]).toEqual(duel(0));
  });

  it("keeps the two starting ends from winning most nine-player rounds", () => {
    const content = defaultContent(), rounds = 16;
    content.modes.blanket.countdown = 0;
    let endWins = 0;
    for (let i = 0; i < rounds; i++) {
      const sim = new PartySim({ content, rng: rngFrom(14501 + i) });
      sim.toLobby(); sim.setMode("blanket"); sim.setLevel("normal"); sim.setBots(9); sim.setBotLevel("normal"); sim.startMatch();
      const seats = sim.up().map(([, p]) => p).sort((a, b) => a.x - b.x);
      expect(seats).toHaveLength(9);
      for (let t = 0; t < 95 && sim.state.phase === "playing"; t += dt) sim.tick(dt);
      const winners = seats.filter((p) => p.place === 1);
      expect(winners.length).toBeGreaterThan(0);
      endWins += winners.filter((p) => p === seats[0] || p === seats.at(-1)).length / winners.length;
    }
    // Two of nine would get 22% at parity. Leave room for unlucky streaks.
    expect(endWins).toBeLessThan(rounds / 2);
  });
});

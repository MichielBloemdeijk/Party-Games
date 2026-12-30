import { describe, expect, it } from "vitest";
import { rngFrom } from "../../../core/shared/random.ts";
import { SIDES, isFree } from "../deck.ts";
import { C } from "../parts.ts";
import { IDLE } from "../schema.ts";
import { ShipSim } from "../sim.ts";

const DT = 1 / 60;

function tour(count: number, target = 10) {
  const sim = new ShipSim({ rng: rngFrom(41) });
  sim.toLobby();
  sim.content.modes.tour.koTarget = target;
  sim.setMode("tour");
  for (let n = 0; n < count; n++) sim.addPlayer(String(n), `Player ${n}`);
  sim.startMatch();
  const player = (id: string) => sim.state.players.get(id)!;
  const visit = (id: string, ship: string) => expect(sim.order(id, { k: "visit", id: ship })).toBe(true);
  // Start one step before an open doorway. Only the normal movement command crosses it.
  function walk(id: string, x: number, y: number, before = 0.004) {
    const p = player(id), d = sim.deck(p.ship)!;
    for (const [dx, dy] of SIDES) for (const side of [0, 0.4, -0.4, 0.8, -0.8]) {
      const a = C * (x - dx / 2) + dy * side, b = C * (y - dy / 2) + dx * side;
      if (!isFree(d, a, b)) continue;
      Object.assign(p, { x: d.ox + a - before * dx, y: b - before * dy, vx: 0, vy: 0 });
      sim.apply(id, { ...IDLE, mx: dx, my: dy }, DT);
      return;
    }
    throw new Error(`No doorway into ${x},${y}`);
  }
  return { sim, s: sim.state, player, visit, walk };
}

describe("Grand Tour", () => {
  it("two starter ships can finish without scoring the arrival room", () => {
    const { sim, s, player, visit, walk } = tour(2);
    expect(s.tourGoal).toBe(6);
    expect(sim.content.modes.tour.koTarget).toBe(10);
    visit("0", "1");
    sim.tick(DT);
    expect(player("0").kos).toBe(0);
    for (const [x, y] of [[0, 1], [1, 1], [1, 0], [0, -1], [-1, 0], [0, 2]]) {
      walk("0", x, y);
      sim.tick(DT);
    }
    sim.tick(DT);
    expect(player("0").kos).toBe(6);
    expect(s.phase).toBe("results");
    expect(s.winner).toBe("Player 0 wins the match!");
  });

  it("no points for clicking through every ship, standing still, or walking at home", () => {
    const { sim, s, player, visit, walk } = tour(12);
    expect(s.tourGoal).toBe(10);
    walk("0", 0, 1);
    sim.tick(DT);
    for (let i = 1; i < 12; i++) {
      visit("0", String(i));
      for (let f = 0; f < 60; f++) {
        sim.apply("0", IDLE, DT);
        sim.tick(DT);
      }
    }
    expect(player("0").kos).toBe(0);
    expect(s.phase).toBe("playing");
  });

  it("counts the last step after releasing the stick at a doorway", () => {
    const { sim, player, visit, walk } = tour(2);
    visit("0", "1");
    walk("0", 0, 1, 0.014);
    sim.tick(DT);
    expect(player("0").kos).toBe(0);
    sim.apply("0", IDLE, DT);
    sim.tick(DT);
    expect(player("0").kos).toBe(1);
  });

  it("remembers a room across visits, counts another ship separately and clears scores next round", () => {
    const { sim, s, player, visit, walk } = tour(4, 2);
    expect(s.tourGoal).toBe(2);
    for (const ship of ["1", "1", "2"]) {
      visit("0", ship);
      walk("0", 0, 1);
      sim.tick(DT);
      expect(player("0").kos).toBe(ship === "1" ? 1 : 2);
    }
    sim.tick(DT);
    expect(s.phase).toBe("results");
    sim.startMatch();
    visit("0", "1");
    walk("0", 0, 1);
    sim.tick(DT);
    expect(player("0").kos).toBe(1);
    expect(s.phase).toBe("playing");
  });

  it("uses the smaller layout, follows departures and keeps earned rooms without raising the goal mid-round", () => {
    const { sim, s, player, visit, walk } = tour(3);
    expect(s.tourGoal).toBe(10);
    visit("0", "2");
    walk("0", 0, 1);
    sim.tick(DT);
    sim.removePlayer("2");
    sim.tick(DT);
    expect(s.ships.has("2")).toBe(true); // Still aboard the departed player's ship.
    expect(s.tourGoal).toBe(6);
    walk("0", 1, 1);
    sim.tick(DT);
    expect(player("0").kos).toBe(1);
    expect(sim.order("1", { k: "remove", x: 1, y: 1 })).toBe(true);
    sim.tick(DT);
    expect(s.tourGoal).toBe(5);
    sim.addPlayer("3", "New");
    sim.enter("3");
    sim.tick(DT);
    expect(s.tourGoal).toBe(5);
    sim.startMatch();
    expect(s.tourGoal).toBe(10);
    expect(player("0").kos).toBe(0);
  });

  it("waits for another ship without declaring a winner, even if the departing ship remains in the menu", () => {
    const { sim, s } = tour(2);
    sim.leaveMatch("1");
    sim.tick(DT);
    expect(s.tourGoal).toBe(0);
    expect(s.phase).toBe("playing");
    expect(s.winner).toBe("");
    sim.enter("1");
    sim.addPlayer("2", "New");
    sim.enter("2");
    sim.tick(DT);
    expect(s.tourGoal).toBe(6);
    sim.setMode("hangout");
    expect(s.tourGoal).toBe(0);
    expect(sim.content.modes.tour.koTarget).toBe(10);
  });

  it("a throw through a doorway gives no credit", () => {
    const { sim, player, visit } = tour(2);
    visit("0", "1");
    const p = player("0"), d = sim.deck("1")!;
    Object.assign(p, { x: d.ox, y: C / 2 - 0.02, z: 0.6, vy: 5, tumble: true, ground: false });
    sim.apply("0", { ...IDLE, my: 1 }, DT);
    sim.tick(DT);
    expect(p.y).toBeGreaterThan(C / 2);
    expect(p.kos).toBe(0);
  });

  it("keeps a simultaneous finish a draw", () => {
    const { sim, s, visit, walk } = tour(2, 1);
    visit("0", "1");
    visit("1", "0");
    for (const id of ["0", "1"]) walk(id, 0, 1);
    sim.tick(DT);
    sim.tick(DT);
    expect(s.winner).toBe("Draw");
  });
});

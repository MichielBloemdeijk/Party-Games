import { expect, it } from "vitest";
import { rngFrom } from "../../../core/shared/random.ts";
import { HOME } from "../home.ts";
import { IDLE } from "../schema.ts";
import { ShipSim } from "../sim.ts";

const DT = 1 / 60;
it("bots come along to a planet, use things, sit by the fire, and go home again", () => {
  const did = new Map<string, number>(), rng = rngFrom(4), sim = new ShipSim({ rng, emit: (f) => { if (f.k === "home" && f.id.startsWith("bot")) did.set(f.does, (did.get(f.does) ?? 0) + 1); } });
  sim.setBots(4);
  sim.addPlayer("ann", "Ann");
  sim.startMatch(); sim.enter("ann"); sim.order("ann", { k: "mine" });
  expect(sim.order("ann", { k: "planet", id: "ann" })).toBe(true);
  const ann = sim.state.players.get("ann")!, on = ann.on, bots = [...sim.state.players.values()].filter((p) => p.bot);
  let came = 0, back = 0, together = 0;
  const was = new Map(bots.map((b) => [b, 0]));
  for (let t = 0; t < 420; t += DT) {
    sim.apply("ann", { ...IDLE, aim: ann.aim }, DT);
    sim.tick(DT);
    for (const b of bots) { if (b.on !== was.get(b)) { if (b.on >= HOME) came++; else back++; if (b.on) expect(b.on).toBe(on); was.set(b, b.on); } }
    if (bots.filter((b) => b.on === on && b.seat).length > 1) together++;
  }
  expect(came).toBeGreaterThan(3);
  expect(back).toBeGreaterThan(2);
  expect(together).toBeGreaterThan(60);
  expect(did.size).toBeGreaterThan(3);
  expect([did.has("raise"), did.has("mail")]).toEqual([false, false]);
}, 30_000);

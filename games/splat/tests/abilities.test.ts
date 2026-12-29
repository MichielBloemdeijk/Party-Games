import { describe, expect, test } from "vitest";
import { ABILITIES, ABILITY_HINTS, ABILITY_NAMES, numberOf, type Ability } from "../abilities.ts";
import { UNIT } from "../level.ts";
import { defaultContent } from "../library.ts";
import { IDLE, type Command, type Fx } from "../schema.ts";
import { PaintSim } from "../sim.ts";
import type { Content } from "../spec.ts";
import { rngFrom } from "../../../core/shared/random.ts";

const DT = 1 / 60, FLAT = Array<string>(12).fill("................");
/** People on an empty field of 32 by 24 with abilities on. They only do what the test says. */
function setup(ids: string[], mode = "splatrace", tune: (c: Content) => void = () => {}, rows = FLAT) {
  const fx: Fx[] = [], content = defaultContent();
  content.levels.test = { ...content.levels.speedball, map: rows.join("\n"), mirror: false };
  content.world.main.spawnShield = content.modes[mode].countdown = 0;
  content.abilities.main.on = true; content.abilities.main.every = 300; content.streaks.main.prizeEvery = 0;
  tune(content);
  const sim = new PaintSim({ content, emit: (f) => fx.push(f), rng: rngFrom(4) }), s = sim.state;
  for (const id of ids) sim.addPlayer(id, id);
  sim.toLobby(); sim.setMode(mode); sim.setLevel("test"); sim.startMatch(); sim.tick(DT);
  const p = (id: string) => s.players.get(id)!;
  const put = (id: string, x: number, y: number, aim = 0, z = 0) => Object.assign(p(id), { x, y, z, aim, pitch: 0, vx: 0, vy: 0, vz: 0, mx: 0, my: 0, air: 0 });
  const run = (seconds: number, cmds: Record<string, Partial<Command>> = {}) => { for (let i = 0; i < Math.max(1, Math.round(seconds * 60)); i++) { for (const id of ids) sim.apply(id, { ...IDLE, aim: p(id).aim, pitch: p(id).pitch, ...cmds[id] }, DT); sim.tick(DT); } };
  const give = (id: string, a: Ability) => { p(id).ability = numberOf(a); };
  const use = (id: string, a: Ability) => { give(id, a); run(DT, { [id]: { ability: true } }); return p(id).ability === 0; };
  // The tests put people where they want, so nothing may lie in the way.
  s.loot.clear();
  return { sim, s, p, fx, put, run, give, use, has: (k: Fx["k"]) => fx.some((f) => f.k === k), things: (kind: string) => [...s.things.values()].filter((t) => t.kind === kind) };
}

describe("on the field", () => {
  test("nothing is there unless the host wants it", () => {
    const g = setup(["a", "b"], "splatrace", (c) => { c.abilities.main.on = false; }); g.run(2); expect(g.s.loot.size).toBe(0);
    expect(defaultContent().abilities.main.on).toBe(false);
    g.sim.content.abilities.main.on = true; g.run(0.1); expect(g.s.loot.size).toBeGreaterThan(3);
    g.sim.content.abilities.main.on = false; g.run(0.1); expect(g.s.loot.size).toBe(0);
  });
  test("every ability has a name and a hint, and all come by before one comes twice", () => {
    for (const a of ABILITIES) { expect(ABILITY_NAMES[a]).toBeTruthy(); expect(ABILITY_HINTS[a]).toBeTruthy(); }
    const g = setup(["a"]), draw = () => (g.sim.abilities as unknown as { draw(): number }).draw(); (g.sim.abilities as unknown as { bag: number[] }).bag = [];
    expect(new Set(Array.from({ length: ABILITIES.length }, draw)).size).toBe(ABILITIES.length);
  });
  test("you take one by walking over it, not a second one, and a new one comes later", () => {
    const g = setup(["a", "b"], "splatrace", (c) => { c.abilities.main.every = 2; }); g.run(2.1);
    const [first, second] = [...g.s.loot.values()], n = g.s.loot.size; g.put("b", 14, 10);
    g.put("a", first.x, first.y); g.run(DT); expect(g.p("a").ability).toBe(first.what); expect(g.s.loot.size).toBe(n - 1); expect(g.has("took")).toBe(true);
    g.put("a", second.x, second.y); g.run(DT); expect(g.p("a").ability).toBe(first.what); expect(g.s.loot.size).toBe(n - 1);
    g.run(2.2); expect(g.s.loot.size).toBe(n);
  });
  test("whoever is splatted drops it, for a while", () => {
    const g = setup(["a", "b"]); g.put("a", 3, 3); g.put("b", -9, 0); g.give("a", "soap"); g.sim.hurt("a", 1, 0, 0, 999, "b", "marker");
    expect(g.p("a").ability).toBe(0); expect([...g.s.loot.values()][0]).toMatchObject({ x: 3, y: 3, what: numberOf("soap") });
    g.run(g.sim.content.abilities.main.dropLife + 0.1); expect(g.s.loot.size).toBe(0);
  });
  test.each(Object.keys(defaultContent().levels))("on %s they lie apart and where everybody can walk", (level) => {
    const g = setup(["a"]); g.sim.setLevel(level); g.sim.startMatch(); g.run(0.1);
    const all = [...g.s.loot.values()]; expect(all.length + Number(g.p("a").ability > 0)).toBeGreaterThanOrEqual(5);
    for (const [i, a] of all.entries()) for (const b of all.slice(i + 1)) expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThan(2.9);
  });
});

describe("abilities", () => {
  test("Spring Shoes: much higher, and then not any more", () => {
    const top = (g: ReturnType<typeof setup>) => { let most = 0; for (let i = 0; i < 90; i++) { g.run(DT, { a: { jump: i === 0 } }); most = Math.max(most, g.p("a").z); } return most; };
    const g = setup(["a"]), low = top(g); expect(g.use("a", "spring")).toBe(true); expect(top(g)).toBeGreaterThan(low * 2.5);
    g.run(8); expect(top(g)).toBeCloseTo(low, 1);
  });
  test("Swap: trades places with who you look at, and stays in your hands when that is nobody", () => {
    const g = setup(["a", "b"]); g.put("a", -8, 0, 0); g.put("b", 8, 1, 2);
    expect(g.use("a", "swap")).toBe(true); expect(g.p("a").x).toBeCloseTo(8, 1); expect(g.p("b").x).toBeCloseTo(-8, 1); expect(g.p("b").aim).toBe(2);
    g.put("a", 8, 0, 0); g.put("b", -8, 0); expect(g.use("a", "swap")).toBe(false); expect(g.has("nope")).toBe(true);
  });
  test("Swap: not with a flag, not with a teammate, and not through a wall", () => {
    const g = setup(["a", "b"], "flags"); g.put("a", -4, 0, 0); g.put("b", 4, 0); expect(g.p("a").team).not.toBe(g.p("b").team);
    [...g.s.flags.values()][0].by = "b"; expect(g.use("a", "swap")).toBe(false);
    g.p("b").team = g.p("a").team; [...g.s.flags.values()][0].by = ""; expect(g.use("a", "swap")).toBe(false);
    const w = setup(["a", "b"], "splatrace", () => {}, FLAT.map((r) => r.slice(0, 8) + "#" + r.slice(9))); w.put("a", -8, 0, 0); w.put("b", 8, 0); expect(w.use("a", "swap")).toBe(false);
  });
  test("Grappling Hook: gets you onto a wall two levels high, and needs a wall", () => {
    const g = setup(["a"], "splatrace", () => {}, FLAT.map((r) => r.slice(0, 11) + "22" + r.slice(13))); g.put("a", -8, 0, 0); g.p("a").pitch = 0.03;
    expect(g.use("a", "hook")).toBe(true); g.run(1.6); expect(g.p("a").z).toBeCloseTo(2 * UNIT, 1); expect(g.p("a").hookT).toBe(0);
    const f = setup(["a"]); f.put("a", 0, 0, 0); expect(f.use("a", "hook")).toBe(false);
  });
  test("Leaf Blower: pushes who is in front, turns a grenade around, and leaves who is behind", () => {
    const g = setup(["a", "b", "c"]); g.put("a", 0, 0, 0); g.put("b", 4, 0, Math.PI); g.put("c", -4, 0);
    g.run(DT, { b: { b: true } }); expect(g.s.bombs.size).toBe(1); g.run(0.05); expect(g.use("a", "blower")).toBe(true); g.run(0.6);
    expect(g.p("b").x).toBeGreaterThan(7); expect(g.p("c").x).toBeCloseTo(-4, 1);
    // Their own grenade comes back to them, and now it is yours.
    g.run(1); expect(g.p("a").hp).toBe(100); expect(g.fx.filter((f) => f.k === "hit").every((f) => "by" in f && f.by === "a")).toBe(true);
    for (const b of g.s.bombs.values()) { expect(b.owner).toBe("a"); expect(b.x).toBeGreaterThan(2); }
  });
  test("Leaf Blower: paint flies back at whoever shot it", () => {
    const g = setup(["a", "b"], "splatrace", (c) => { c.abilities.main.blowForce = 1; }); g.put("a", 0, 0, 0); g.put("b", 7, 0, Math.PI); g.use("a", "blower");
    g.run(0.9, { b: { a: true } }); expect(g.p("a").hp).toBe(100); expect([...g.s.bullets.values()].some((b) => b.owner === "a") || g.p("b").hp < 100).toBe(true);
  });
  test("Rubber Duck: walks around a wall to the nearest rival and bursts, and a few shots stop it", () => {
    const g = setup(["a", "b"], "splatrace", () => {}, FLAT.map((r, i) => (i > 1 ? r.slice(0, 8) + "#" + r.slice(9) : r))); g.put("a", -6, 4, 0); g.put("b", 6, 4);
    expect(g.use("a", "duck")).toBe(true); expect(g.things("duck")).toHaveLength(1); g.run(11); expect(g.things("duck")).toHaveLength(0); expect(g.fx.some((f) => f.k === "hit" && f.id === "b" && f.by === "a")).toBe(true); expect(g.fx.some((f) => f.k === "hit" && f.id === "a")).toBe(false);
    const h = setup(["a", "b"]); h.put("a", -10, 0, 0); h.put("b", 8, 0, Math.PI); h.use("a", "duck"); h.p("b").pitch = -0.08; h.put("a", -10, 9);
    const d = h.things("duck")[0]; for (let i = 0; i < 40 && h.s.things.size; i++) { const b = h.p("b"); h.run(0.1, { b: { a: true, aim: Math.atan2(d.y - b.y, d.x - b.x), pitch: Math.atan2(d.z + 0.4 - 1.4, Math.hypot(d.x - b.x, d.y - b.y)) } }); }
    expect(h.has("plop")).toBe(true); expect(h.things("duck")).toHaveLength(0); expect(h.p("b").hp).toBe(100);
  });
  test("Giant Paintball: rolls over somebody, not over whoever threw it, and bounces off the edge", () => {
    const g = setup(["a", "b"]); g.put("a", -6, 0, 0); g.put("b", 4, 0); expect(g.use("a", "boulder")).toBe(true); g.run(0.5); expect(g.p("a").hp).toBe(100);
    g.put("a", -6, 8); g.run(1); expect(g.p("b").hp).toBeLessThan(20); g.run(1.6); expect(Math.abs(g.things("boulder")[0].aim)).toBeCloseTo(Math.PI, 1);
    g.run(3); expect(g.s.things.size).toBe(0);
  });
  test("Bubble: paint stops at the skin, both ways, and inside it goes on", () => {
    const g = setup(["a", "b"]); g.put("a", -4, 0, 0); g.put("b", 4, 0, Math.PI); expect(g.use("a", "bubble")).toBe(true);
    g.run(1.5, { a: { a: true }, b: { a: true } }); expect(g.p("a").hp).toBe(100); expect(g.p("b").hp).toBe(100); expect(g.has("plop")).toBe(true);
    g.put("b", -2, 0, Math.PI); g.run(0.6, { b: { a: true } }); expect(g.p("a").hp).toBeLessThan(100);
    g.run(5); expect(g.s.things.size).toBe(0);
  });
  test("Bubble: a burst outside does nothing inside", () => {
    const g = setup(["a", "b"]), w = g.sim.content.weapons.grenade; g.put("a", 0, 0); g.put("b", 12, 9); g.use("a", "bubble");
    g.sim.explode(3.3, 0, 1, "grenade", w, "b"); expect(g.p("a").hp).toBe(100); g.sim.explode(2, 0, 1, "grenade", w, "b"); expect(g.p("a").hp).toBeLessThan(100);
  });
  test("Mirror: whoever shoots gets it back", () => {
    const g = setup(["a", "b"]); g.put("a", -4, 0, 0); g.put("b", 4, 0, Math.PI); expect(g.use("a", "mirror")).toBe(true);
    g.run(0.8, { b: { a: true } }); g.run(0.3); expect(g.p("a").hp).toBe(100); expect(g.p("b").hp).toBeLessThan(100); expect(g.p("b").alive).toBe(true); expect(g.has("mirrored")).toBe(true);
    g.run(2); g.put("b", 4, 0, Math.PI); g.run(0.8, { b: { a: true } }); expect(g.p("a").hp).toBeLessThan(100);
  });
  test("Barrel: until you shoot, dash or are hit", () => {
    const g = setup(["a", "b"]); g.put("a", -4, 0, 0); g.put("b", 4, 5);
    for (const what of ["a", "dash"] as const) { g.p("a").dashCd = 0; g.use("a", "barrel"); g.run(0.5, { a: { mx: 0.3 } }); expect(g.p("a").barrel).toBeGreaterThan(19); g.run(0.05, { a: { [what]: true } }); expect(g.p("a").barrel).toBe(0); }
    g.use("a", "barrel"); g.sim.hurt("a", 1, 0, 0, 5, "b", "marker"); expect(g.p("a").barrel).toBe(0);
  });
  test("Hot Potato: goes on by touch, and whoever has it at the end is out", () => {
    const g = setup(["a", "b", "c"]); g.put("a", -8, 0, 0); g.put("b", 0, 0); g.put("c", 9, 9); expect(g.use("a", "potato")).toBe(true); expect(g.things("potato")[0]).toMatchObject({ on: "b", owner: "a" });
    g.run(1.1); g.put("c", 1, 0); g.run(0.1); expect(g.things("potato")[0]).toMatchObject({ on: "c", owner: "b" }); expect(g.has("passed")).toBe(true);
    // It does not jump right back.
    g.run(0.3); expect(g.things("potato")[0].on).toBe("c"); g.put("b", -9, 9); g.run(9); expect(g.p("c").falls).toBe(1); expect(g.p("b").kos).toBe(1); expect(g.p("b").falls).toBe(0); expect(g.s.things.size).toBe(0);
  });
  test("Soap: running on it you cannot stop, but jumping over it is fine", () => {
    const slip = (soap: boolean) => { const g = setup(["a", "b"]); g.put("a", 0, 0, 0); g.put("b", -14, -10); if (soap) { g.p("a").pitch = -1.3; g.use("a", "soap"); g.put("a", -2, 0); } else g.put("a", -2, 0); g.p("a").mx = 6; const x = g.p("a").x; g.run(0.5); return g.p("a").x - x; };
    expect(slip(false)).toBeLessThan(0.6); expect(slip(true)).toBeGreaterThan(2);
  });
  test("Paint Face: only for who looks at you, and you keep it when nobody does", () => {
    const g = setup(["a", "b", "c"]); g.put("a", 0, 0); g.put("b", 6, 0, Math.PI); g.put("c", -6, 0, Math.PI); expect(g.use("a", "face")).toBe(true); expect(g.p("b").blind).toBeGreaterThan(3); expect(g.p("c").blind).toBe(0);
    g.run(4.1); expect(g.p("b").blind).toBe(0); g.put("b", 6, 0, 0); expect(g.use("a", "face")).toBe(false);
  });
  test("a new match takes everything away", () => {
    const g = setup(["a", "b"]); g.put("a", 0, 0); g.use("a", "bubble"); g.use("a", "mirror"); g.give("a", "duck"); g.sim.startMatch(); g.sim.tick(DT);
    expect(g.s.things.size).toBe(0); expect(g.p("a")).toMatchObject({ ability: 0, mirror: 0 });
  });
});

describe("bots", () => {
  test("pick them up and use nearly all of them, in modes of every kind", () => {
    const used = new Set<number>(), took: Record<string, number> = {};
    for (const mode of ["splatrace", "flags", "infected", "gungame"]) {
      const content = defaultContent(); content.abilities.main.on = true; content.modes[mode].countdown = 0;
      let n = 0; const sim = new PaintSim({ content, rng: rngFrom(8), emit: (f) => { if (f.k === "trick") used.add(f.what); if (f.k === "took") n++; } });
      sim.setBots(7); sim.setBotLevel("hard"); sim.toLobby(); sim.setMode(mode); sim.setLevel("dock"); sim.startMatch();
      for (let i = 0; i < 60 * 60; i++) sim.tick(DT);
      took[mode] = n;
    }
    console.log("abilities taken in a minute", took, "used", [...used].map((n) => ABILITIES[n - 1]).join(" "));
    for (const [mode, n] of Object.entries(took)) expect(n, mode).toBeGreaterThan(4);
    expect(used.size).toBeGreaterThan(8);
  }, 240_000);
  test("do not see a barrel that stands still, but do see one that walks", () => {
    const look = (walks: boolean) => {
      const g = setup(["a"]); g.sim.setBots(1); g.sim.setBotLevel("hard"); g.sim.startMatch(); g.s.loot.clear(); const [bot] = [...g.s.players].find(([, p]) => p.bot)!;
      let seen = false; g.put("a", 6, 0); g.use("a", "barrel");
      for (let i = 0; i < 90; i++) { g.put(bot, -6, 0, 0); g.run(DT, { a: { my: walks ? (i % 40 < 20 ? 1 : -1) : 0 } }); seen ||= !!g.sim.meta.get(bot)!.brain!.senses.contacts.get("a")?.seen; }
      return seen;
    };
    expect(look(false)).toBe(false); expect(look(true)).toBe(true);
  });
});

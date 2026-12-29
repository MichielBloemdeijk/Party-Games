import { describe, expect, it } from "vitest";
import { rngFrom } from "../../../core/shared/random.ts";
import { hit, lies, roll, stepBall, trace, type Ball } from "../ball.ts";
import { CUP, PIPE, farFrom, groundAt, holeFrom, type Hole } from "../course.ts";
import { defaultContent } from "../library.ts";
import { lessonOf } from "../practice.ts";
import { POWERS, against, draw, itemOf, padsOf, targetOf, type Power } from "../powers.ts";
import { IDLE, PREDICTED, STAGE, type Command, type Fx, type Player } from "../schema.ts";
import { GolfSim } from "../sim.ts";

const DT = 1 / 60, content = defaultContent(), R = content.world.main, BOX = `${"..........\n".repeat(9)}O...TTT...`;
const ball = (x: number, y: number, more: Partial<Ball> = {}): Ball => ({ x, y, vx: 0, vy: 0, t: 0, shots: 0, wet: 0, sunk: false, bx: x, by: y, ...more });
const run = (b: Ball, h: Hole, seconds: number, each?: (b: Ball) => void) => { for (let t = 0; t < seconds; t += DT) { stepBall(b, IDLE, h, R, false, DT); each?.(b); } return b; };

/** A match on one hole, with everybody ready to be bumped. */
function match(names: string[], map = BOX, mode = "rush") {
  const fx: Fx[] = [], sim = new GolfSim({ rng: rngFrom(3), emit: (f) => fx.push(f), content: defaultContent() });
  sim.content.holes = { x: { name: "x", map } }; sim.content.levels = { x: { ...sim.content.levels.garden, holes: "x" } }; sim.contentChanged();
  sim.setBots(0); sim.toLobby(); sim.setMode(mode); for (const n of names) sim.addPlayer(n, n); return { sim, fx };
}
function rush(names: string[], map = BOX) {
  const m = match(names, map), { sim } = m; sim.startMatch(); while (sim.frozen) sim.tick(DT);
  const at = (id: string) => sim.state.players.get(id)!, put = (id: string, x: number, y: number, more: Partial<Player> = {}) => Object.assign(at(id), { x, y, bx: x, by: y, vx: 0, vy: 0, ghost: false, ...more });
  const step = (cmds: Record<string, Partial<Command>> = {}, times = 1) => { for (let i = 0; i < times; i++) { for (const n of names) sim.apply(n, { ...IDLE, ...(i ? {} : cmds[n]) }, DT); sim.tick(DT); } };
  return { ...m, at, put, step, give: (id: string, p: Power) => { at(id).item = itemOf(p); } };
}

describe("presents on the grass", () => {
  it.each(Object.keys(content.holes))("%s: lie where everybody can get them", (id) => {
    const h = holeFrom(content.holes[id].map), pads = padsOf(h); expect(pads.length).toBeGreaterThanOrEqual(4); expect(pads.length).toBeLessThanOrEqual(6);
    for (const p of pads) {
      expect(groundAt(h, p.x, p.y)).toBe("."); expect(Number.isFinite(farFrom(h, p.x, p.y))).toBe(true);
      expect(Math.hypot(p.x - h.cup.x, p.y - h.cup.y)).toBeGreaterThanOrEqual(CUP + 3);
      for (const t of h.tees) expect(Math.hypot(p.x - t.x, p.y - t.y)).toBeGreaterThanOrEqual(3);
      for (const q of h.pipes) { expect(Math.hypot(p.x - q.x, p.y - q.y)).toBeGreaterThan(PIPE + 1); expect(Math.hypot(p.x - q.tx, p.y - q.ty)).toBeGreaterThan(PIPE + 1); }
      // A ball that lies there is left alone by everything that moves.
      const b = run(ball(p.x, p.y), h, 12); expect(Math.hypot(b.x - p.x, b.y - p.y)).toBeLessThan(0.01);
      for (const q of pads) if (q !== p) expect(Math.hypot(p.x - q.x, p.y - q.y)).toBeGreaterThan(2);
    }
  });
  it("go to whoever rolls over them, one at a time, and come back", () => {
    const { sim, fx, at, put, step } = rush(["ann", "bob"]), [pad, next] = padsOf(sim.hole); put("bob", 19, 1);
    put("ann", pad.x, pad.y); step(); const item = at("ann").item; expect(item).toBeGreaterThan(0); expect(sim.pads).not.toContainEqual(pad); expect(fx.filter((f) => f.k === "pick")).toEqual([{ k: "pick", id: "ann", power: item, x: pad.x, y: pad.y }]);
    put("ann", next.x, next.y); step({}, 30); expect(at("ann").item).toBe(item); expect(sim.pads).toContainEqual(next);
    step({}, Math.ceil(R.presentBack * 60)); expect(sim.pads).toContainEqual(pad);
  });
  it("replace one against others when nobody else is left on the hole", () => {
    const { sim, at, put, step, give } = rush(["ann", "bob"]), [pad] = padsOf(sim.hole); put("bob", 19, 1); put("ann", pad.x, pad.y); give("ann", "egg"); step(); expect(at("ann").item).toBe(itemOf("egg"));
    at("bob").sunk = true; step(); expect(against(POWERS[at("ann").item - 1])).toBe(false);
  });
  it("are nowhere in Sabotage and in practice, until somebody turns them on", () => {
    expect(content.modes.rush.powerUps).toBe(true); expect(content.modes.sabotage.powerUps).toBe(false);
    for (const on of [false, true]) {
      const { sim } = match(["ann", "bob"], BOX, "sabotage"); sim.content.modes.sabotage.powerUps = on; sim.startMatch(); while (sim.state.stage !== STAGE.play || sim.frozen) sim.tick(DT);
      const p = sim.state.players.get("ann")!, pad = padsOf(sim.hole)[0]; Object.assign(p, pad, { ghost: false }); sim.apply("ann", IDLE, DT); sim.tick(DT);
      expect(sim.pads.length > 0).toBe(on); expect(p.item > 0).toBe(on);
    }
    const lesson = lessonOf(rush(["ann"]).sim.state, content, "ann", () => {}); expect(lesson.sim.pads).toEqual([]);
  });
  it("give people who are behind a little more of the strong ones, and nothing against others when you are alone", () => {
    const share = (behind: number, p: Power, alone = false) => { const rng = rngFrom(5); let n = 0; for (let i = 0; i < 6000; i++) n += +(draw(rng, behind, alone) === p); return n / 6000; };
    for (const p of POWERS) { expect(share(0, p)).toBeGreaterThan(0.08); expect(share(1, p)).toBeLessThan(0.25); }
    expect(share(1, "swap")).toBeGreaterThan(share(0, "swap")); expect(share(1, "magnet")).toBeGreaterThan(share(0, "magnet"));
    for (const p of ["egg", "freeze", "swap"] as const) expect(share(1, p, true)).toBe(0);
  });
});

describe("for yourself", () => {
  const box = holeFrom(BOX);
  it("heavy: pushes others far, and is hardly pushed", () => {
    const far = (mine: boolean, theirs: boolean) => { const { put, at, step } = rush(["ann", "bob"]); put("ann", 4, 9); put("bob", 7, 9); if (mine) at("ann").heavy = 99; if (theirs) at("bob").heavy = 99; step({ ann: { aim: 0, power: 0.5, hit: true } }, 90); return at("bob").x - 7; };
    const normal = far(false, false); expect(far(true, false)).toBeGreaterThan(normal * 1.4); expect(far(false, true)).toBeLessThan(normal * 0.4); expect(far(true, true)).toBeCloseTo(normal, 1);
  });
  it("sticky: only the next shot, and it stops at a wall and on a slope", () => {
    const b = ball(3, 9, { item: itemOf("sticky") }); stepBall(b, { ...IDLE, use: true }, box, R, false, DT); expect([b.item, b.sticky]).toEqual([0, 1]);
    hit(b, Math.PI, 0.9, R); run(b, box, 1); expect(b.x).toBeCloseTo(R.radius, 1); expect(lies(b, R)).toBe(true);
    hit(b, 0, 0.9, R); expect(b.sticky).toBe(0); run(b, box, 3, (q) => { expect(q.sticky).toBe(0); });
    const hill = holeFrom("O.....\n..>>>.\nTTT..."), s = ball(3, 3, { sticky: 1 }), n = ball(3, 3); for (const q of [s, n]) { hit(q, 0, 0.32, R); run(q, hill, 3); } expect(s.x).toBeLessThan(n.x - 0.5);
  });
  it("sticky: is over when the shot ends in the water", () => {
    const pond = holeFrom("O.....\n..~~~~\nTTT..."), b = ball(1, 3, { sticky: 1 }); hit(b, 0, 0.6, R); run(b, pond, 3); expect(b.wet).toBe(0); expect(b.sticky).toBe(0);
  });
  it("magnet: pulls a ball that rolls by into the cup, and not one that lies still or is behind a wall", () => {
    const by = (magnet: number) => { const b = ball(4.5, box.cup.y - 1.6, { magnet }); hit(b, Math.PI, 0.3, R); return run(b, box, 4).sunk; };
    expect(by(0)).toBe(false); expect(by(99)).toBe(true);
    const still = run(ball(3, box.cup.y, { magnet: 99 }), box, 2); expect([still.x, still.sunk]).toEqual([3, false]);
    const wall = holeFrom(`${BOX}\n---\nwall 0 8 5 8`), b = ball(3.5, 15.3, { magnet: 99 }), c = ball(3.5, 15.3); for (const q of [b, c]) { hit(q, Math.PI, 0.15, R); run(q, wall, 2); } expect([b.x, b.y]).toEqual([c.x, c.y]);
  });
  it("last as long as the setting says", () => {
    const b = ball(3, 3, { item: itemOf("magnet") }); stepBall(b, { ...IDLE, use: true }, box, R, false, DT); expect(b.magnet).toBeCloseTo(b.t + R.powerTime, 1); expect(b.item).toBe(0);
  });
});

describe("against others", () => {
  it("egg: rolls in a bend, and hits whoever is closest to the cup", () => {
    const { fx, put, at, step, give } = rush(["ann", "bob", "cat"]); put("ann", 15, 3); put("bob", 5, 12); put("cat", 15, 9); give("ann", "egg"); step({ ann: { use: true } });
    expect(at("bob").egg).toBeGreaterThan(at("bob").t); expect(at("cat").egg).toBe(0); expect(at("ann").item).toBe(0);
    expect(fx.find((x) => x.k === "power")).toMatchObject({ k: "power", id: "ann", to: "bob", power: itemOf("egg") });
    const box = holeFrom(BOX), straight = ball(3, 9), bent = ball(3, 9, { egg: 99 }); for (const b of [straight, bent]) { hit(b, 0, 0.6, R); run(b, box, 0.8); } expect(straight.y).toBeCloseTo(9); expect(Math.abs(bent.y - 9)).toBeGreaterThan(0.8);
  });
  it("freeze: rolls on much further", () => {
    const { put, at, step, give } = rush(["ann", "bob"]); put("ann", 15, 3); put("bob", 5, 12); give("ann", "freeze"); step({ ann: { use: true } }); expect(at("bob").frost).toBeGreaterThan(at("bob").t);
    const box = holeFrom(BOX), a = ball(2, 9), b = ball(2, 9, { frost: 99 }); for (const q of [a, b]) { hit(q, 0, 0.3, R); run(q, box, 1.4); } expect(b.x - 2).toBeGreaterThan((a.x - 2) * 1.2);
  });
  it("swap: both get the place of the other, and come back there after water", () => {
    const { put, at, step, give } = rush(["ann", "bob"]); put("ann", 15, 3); put("bob", 5, 12); give("ann", "swap"); step({ ann: { use: true } });
    expect([at("ann").x, at("ann").y, at("ann").bx, at("ann").by]).toEqual([5, 12, 5, 12]); expect([at("bob").x, at("bob").y, at("bob").bx, at("bob").by]).toEqual([15, 3, 15, 3]);
    // The other one can't swap right back.
    give("bob", "swap"); step({ bob: { use: true } }); expect(at("bob").item).toBe(itemOf("swap")); expect(at("ann").x).toBe(5);
    at("ann").safe = 0; step({ bob: { use: true } }); expect(at("ann").x).toBe(15);
  });
  it("never hits a ghost, somebody who is in, in the water, or was just hit. Then you keep it", () => {
    for (const power of ["egg", "freeze", "swap"] as const) for (const no of [{ ghost: true }, { sunk: true }, { wet: 0.5 }, { safe: 999 }]) {
      const { put, at, step, give, fx } = rush(["ann", "bob"]); put("ann", 15, 3); put("bob", 5, 12, no); give("ann", power); step({ ann: { use: true } });
      expect(at("ann").item).toBe(itemOf(power)); expect(at("bob").egg + at("bob").frost).toBe(0); expect(at("bob").x).toBe(5); expect(fx.filter((f) => f.k === "power")).toEqual([]);
    }
    const { put, at, step, give } = rush(["ann", "bob"]); put("ann", 15, 3, { ghost: true }); put("bob", 5, 12); give("ann", "egg"); step({ ann: { use: true } }); expect(at("bob").egg).toBe(0);
  });
  it("swap: only with somebody ahead, and only when both lie still on flat ground", () => {
    const h = holeFrom("O.........\n..>.......\n..........\n......TTT."), at = (x: number, y: number, more = {}) => ({ x, y, vx: 0, vy: 0, t: 1, wet: 0, sunk: false, ghost: false, alive: true, inGame: true, safe: 0, ...more });
    const hits = (me: ReturnType<typeof at>, you: ReturnType<typeof at>) => !!targetOf(h, R, [["me", me], ["you", you]] as const, me, "swap");
    expect(hits(at(15, 5), at(3, 5))).toBe(true); expect(hits(at(3, 5), at(15, 5))).toBe(false);
    expect(hits(at(15, 5, { vx: 5 }), at(3, 5))).toBe(false); expect(hits(at(15, 5), at(3, 5, { vx: 5 }))).toBe(false); expect(hits(at(15, 5), at(5, 3))).toBe(false);
    // Nor where a block or a mill comes by, which could push somebody into the water.
    for (const thing of ["slide 0.5 2.5 2.5 2.5 1 1 3", "mill 1.5 2.5 1.5 4"]) { const m = holeFrom(`O.........\n..........\n..........\n......TTT.\n---\n${thing}`); expect(!!targetOf(m, R, [["me", at(15, 5)], ["you", at(3, 5)]] as const, at(15, 5), "swap"), thing).toBe(false); }
  });
  it("nobody gets stuck on a boost after a swap, because the place they come back to moves along", () => {
    const { put, at, step, give } = rush(["ann", "bob"], `${"..........\n".repeat(9)}O...TTT...\n---\nboost 7.5 4.5 e`); put("ann", 15, 9); put("bob", 5, 12); give("ann", "swap"); step({ ann: { use: true } });
    expect(at("ann").x).toBe(15); expect(at("ann").item).toBe(itemOf("swap"));
    put("ann", 17.5, 9); step({ ann: { use: true } }); expect([at("bob").x, at("bob").bx]).toEqual([17.5, 17.5]);
    // In front of the boost, with a wall behind them: away from it goes, straight through the boost.
    step({ bob: { aim: Math.PI, power: 0.6, hit: true } }, 240); expect(at("bob").x).toBeLessThan(13);
  });
  it.each(Object.keys(content.levels))("%s: nobody ends up in the water or in a wall because of a swap", (level) => {
    const sim = new GolfSim({ rng: rngFrom(8), emit: (f) => { if (f.k === "power" && f.power === itemOf("swap")) swaps.push([f.id, f.to]); } }), swaps: [string, string][] = []; let checked = 0;
    sim.setBots(8); sim.toLobby(); sim.setLevel(level);
    for (let m = 0; m < 3; m++) {
      sim.startMatch();
      for (let t = 0; t < 60 * 150 && sim.state.phase !== "results"; t++) {
        for (const p of sim.state.players.values()) if (p.item) p.item = itemOf("swap");
        sim.tick(DT);
        for (const id of swaps.splice(0).flat()) { const p = sim.state.players.get(id)!, b = ball(p.x, p.y, { t: p.t }); checked++; for (let k = 0; k < 240; k++) { b.t += DT; roll(b, sim.hole, R, DT); expect(b.wet).toBe(0); } expect(groundAt(sim.hole, b.x, b.y)).not.toBe(""); }
      }
      sim.toLobby();
    }
    expect(checked).toBeGreaterThan(3);
  });
});

describe("the same for everybody", () => {
  it("the dotted line knows what the ball will do", () => {
    const h = holeFrom(BOX);
    for (const more of [{ sticky: 1 }, { magnet: 99 }, { egg: 99 }, { frost: 99 }, { egg: 99, frost: 99 }] as Partial<Ball>[]) {
      const from = ball(6, 14, { shots: 2, ...more }), { points } = trace(from, 2.6, 0.7, h, R), b = ball(6, 14, { shots: 2, ...more }); hit(b, 2.6, 0.7, R);
      for (const p of points.slice(1)) { b.t += DT; roll(b, h, R, DT); expect(Math.hypot(b.x - p.x, b.y - p.y), JSON.stringify(more)).toBeLessThan(1e-9); }
    }
  });
  it.each(POWERS)("%s: your own browser knows where your ball goes, from only what the server sends", (power) => {
    const { sim, at, put, step, give } = rush(["ann", "bob"]); put("ann", 13, 5); put("bob", 6, 12); give(against(power) ? "bob" : "ann", power); if (power === "swap") put("bob", 15, 9);
    // Something that somebody else does arrives first, and then the browser goes on by itself.
    step(against(power) ? { bob: { use: true } } : {});
    const real = at("ann"), guess = Object.fromEntries(PREDICTED.map((k) => [k, real[k]])) as unknown as Ball;
    for (let i = 0; i < 240; i++) {
      const cmd: Command = { ...IDLE, use: i === 5, hit: i === 10 || i === 150, aim: i < 100 ? 2.4 : 1.2, power: 0.6 };
      sim.state.clock += DT; sim.apply("ann", cmd, DT); stepBall(guess, cmd, sim.hole, R, false, DT); for (const k of PREDICTED) expect(guess[k as keyof Ball], `${k} after ${i}`).toBe(real[k]);
    }
    expect(real.shots).toBeGreaterThan(0);
  });
  it.each(["easy", "medium", "hard"] as const)("%s bots pick them up and use them, and not at once", (level) => {
    const got = new Map<string, number>(), waits: number[] = []; let clock = 0;
    const sim = new GolfSim({ rng: rngFrom(4), emit: (f) => { if (f.k === "pick") got.set(f.id, clock); if (f.k === "power") waits.push(clock - got.get(f.id)!); } });
    sim.setBots(8); sim.toLobby(); sim.setBotLevel(level);
    for (let m = 0; m < 2; m++) { sim.startMatch(); for (let t = 0; t < 60 * 150 && sim.state.phase !== "results"; t++) { clock += DT; sim.tick(DT); } sim.toLobby(); }
    expect(waits.length).toBeGreaterThan(5); expect(Math.min(...waits)).toBeGreaterThan(0.7);
  });
  it("nothing stays for the next hole, except what you hold", () => {
    const { sim, at, put, step } = rush(["ann", "bob"]); put("ann", 15, 3, { item: itemOf("egg"), heavy: 99, egg: 99, frost: 99, magnet: 99, sticky: 1, safe: 99 }); at("ann").sunk = at("bob").sunk = true;
    const n = sim.state.hole; for (let i = 0; i < 60 * 30 && sim.state.hole === n && sim.state.phase === "playing"; i++) step();
    if (sim.state.phase === "playing") { const { heavy, egg, frost, magnet, sticky, safe } = at("ann"); expect([heavy, egg, frost, magnet, sticky, safe]).toEqual([0, 0, 0, 0, 0, 0]); expect(at("ann").item).toBe(itemOf("egg")); expect(sim.state.taken).toBe(0); }
  });
});

// npx tsx games/splat/maps.ts [level ...] [matches=8] [modes=4] [kind=house]: does a level do what its kind should do?
// First the questions for its kind and what to change, then what happens when bots play it, and then every mode with a goal.
// With matches=0 it takes seconds, for while you draw. It says nothing about whether a map is fun or good to look at. See MAPS.md.
import { rngFrom } from "../../core/shared/random.ts";
import { apartness, judge, KINDS, kindOf, layoutOf, type Kind } from "./layout.ts";
import { fieldOf, nodeAt } from "./level.ts";
import { defaultContent } from "./library.ts";
import type { Player } from "./schema.ts";
import { PaintSim } from "./sim.ts";
import type { Content, ModeDef } from "./spec.ts";

const DT = 1 / 60, words = process.argv.slice(2), levels = defaultContent().levels, option = (name: string, usual: number) => Number(words.find((w) => w.startsWith(`${name}=`))?.slice(name.length + 1) ?? usual);
const want = words.filter((w) => !w.includes("=")), ids = want.length ? want : Object.keys(levels), matches = option("matches", 8), PLAYERS = option("players", 8), each = matches ? option("modes", 4) : 0;
for (const id of ids) if (!levels[id]) { console.log(`There is no ${id}. Pick from ${Object.keys(levels).join(", ")}`); process.exit(1); }
const pct = (n: number) => `${Math.round((n || 0) * 100)}%`, at = (l: number[], share: number) => [...l].sort((a, b) => a - b)[Math.floor(l.length * share)] ?? 0;
const table = (rows: object[]) => console.table(Object.fromEntries(rows.map((r) => { const { level, mode, ...rest } = r as Record<string, string>; return [mode ? `${level}, ${mode}` : level, rest]; })));

const shapes = ids.map((id) => ({ id, l: layoutOf(fieldOf(levels[id])) }));
const forced = words.find((w) => w.startsWith("kind="))?.slice(5) as Kind | undefined;
for (const { id, l } of shapes) {
  const kind = forced ?? kindOf(id);
  console.log(`\n${levels[id].name} (${id}). ${KINDS[kind]}. ${l.floor} squares, for about ${l.players} players, ${l.cross.toFixed(0)} s from home to home, ${l.heart} in the middle`);
  // From one home to the other: every digit is how many passages there are next to each other.
  console.log(`  passages ${l.cuts.map((c) => Math.min(9, c.wide.length)).join("")}   widest (m) ${l.cuts.filter((_, i) => i % 3 === 0).map((c) => Math.max(0, ...c.wide)).join(" ")}`);
  for (const a of judge(l, kind)) console.log(`  ${a.good ? "ok " : "-> "}${a.ask}: ${a.got}${a.good ? "" : ` (should be ${a.want}). ${a.todo}`}`);
}
if (shapes.length > 1) console.log(`\nSkeletons most alike (below 0.4 they play the same): ${shapes.flatMap((a, i) => shapes.slice(i + 1).map((b) => ({ t: `${a.id} and ${b.id}`, d: apartness(a.l, b.l) }))).sort((a, b) => a.d - b.d).slice(0, 8).map(({ t, d }) => `${t} ${d.toFixed(2)}`).join(", ")}`);

/** What bots do on it in one mode. */
function play(id: string, modes: string[], count: number, seconds: number, change: (M: ModeDef, c: Content) => void) {
  const f = fieldOf(levels[id]), far: number[] = [], lives: number[] = [], wait: number[] = [], used = new Set<number>(), fell = new Map<number, number>(), seats = new Set<string>(), scores: number[][] = [];
  let up = 0, steps = 0, stuck = 0, home = 0, time = 0, taken = 0, held = 0, fight = 0, looks = 0;
  for (let seed = 1; seed <= count; seed++) {
    const content = defaultContent(), mode = modes[seed % modes.length]; Object.assign(content.modes[mode], { countdown: 0 }); change(content.modes[mode], content);
    const born = new Map<string, [number, number, number]>(), met = new Set<string>(), number = new Map<string, number>(), walked = new Map<string, number>();
    const meet = (p: string) => { if (!met.has(p) && born.has(p)) { met.add(p); wait.push(sim.time - born.get(p)![0]); } };
    const sim: PaintSim = new PaintSim({ content, rng: rngFrom(seed), emit: (e) => {
      if (e.k === "hit" && e.by !== e.id && e.by) { meet(e.by); meet(e.id); }
      if (e.k === "flag" && e.what === "taken") taken++;
      if (e.k !== "out") return;
      const [when, x, y] = born.get(e.id) ?? [0, 0, 0], long = sim.time - when;
      lives.push(long); if (long < 9 && Math.hypot(e.x - x, e.y - y) < 9) home++;
      const by = sim.state.players.get(e.by); if (by && e.by !== e.id) far.push(Math.hypot(by.x - e.x, by.y - e.y));
      // Squares of 6 by 6 metres, so that it does not depend on how many splats there are.
      const n = Math.floor((e.y + f.hy) / 6) * 100 + Math.floor((e.x + f.hx) / 6); fell.set(n, (fell.get(n) ?? 0) + 1);
    } });
    sim.toLobby(); sim.setMode(mode); sim.setLevel(id); sim.setBots(PLAYERS); sim.setBotLevel(seed % 4 < 2 ? "hard" : "medium"); sim.startMatch();
    const look = (k: string, p: Player) => {
      if (number.get(k) !== p.born) { number.set(k, p.born); born.set(k, [sim.time, p.x, p.y]); met.delete(k); if (p.team) seats.add(`${Math.round(p.x / 12)},${Math.round(p.y / 12)}`); }
    };
    let i = 0;
    for (; i < seconds / DT && sim.state.phase === "playing"; i++) {
      sim.tick(DT);
      for (const [k, p] of sim.state.players) {
        look(k, p);
        if (!p.alive || i % 6) continue;
        used.add(nodeAt(f, p.x, p.y, p.z)); steps++; if (p.z > 1) up++; walked.set(k, (walked.get(k) ?? 0) + Math.hypot(p.mx, p.my) * DT * 6);
      }
      for (const z of sim.state.zones.values()) if (z.on) { looks++; if (z.team) held++; if (z.fight) fight++; }
    }
    time += i * DT; scores.push([...sim.state.scores].slice(1));
    stuck += [...walked.values()].filter((m) => m < i * DT).length;
  }
  const busy = [...fell.values()].sort((a, b) => b - a), all = Math.max(1, lives.length), floor = f.links.flatMap((l, n) => (l.length ? [n] : []));
  return {
    far, scores, taken, seats: seats.size, held: held / looks, fight: fight / looks, minutes: time / 60, stuck, up: up / steps, short: lives.filter((s) => s < 5).length / all, home: home / all, life: at(lives, 0.5), wait,
    used: floor.filter((n) => used.has(n)).length / floor.length, busy: busy.slice(0, Math.max(1, Math.round((f.hx * f.hy * 4) / 360))).reduce((a, b) => a + b, 0) / all,
  };
}
if (matches) {
  console.log(`${PLAYERS} bots, ${matches} matches of 2 minutes, half of them in teams`);
  table(ids.map((id) => {
    const r = play(id, ["teamsplat", "splatrace"], matches, 120, (M) => Object.assign(M, { koTarget: 999, timeLimit: 0 }));
    return { level: id, "splats a minute": (r.far.length / r.minutes).toFixed(1), "life (s)": r.life.toFixed(0), "under 5 s": pct(r.short), "until a fight (s)": `${at(r.wait, 0.5).toFixed(1)} / ${at(r.wait, 0.9).toFixed(0)}`, "splat from (m)": `${at(r.far, 0.1).toFixed(0)} / ${at(r.far, 0.5).toFixed(0)} / ${at(r.far, 0.9).toFixed(0)}`, "floor used": pct(r.used), "busiest tenth": pct(r.busy), "time up high": pct(r.up), stuck: r.stuck };
  }));
}
if (each) {
  const goals = Object.entries(defaultContent().modes).filter(([, m]) => m.goal !== "splats" && !m.level).map(([mode]) => mode);
  console.log(`Every mode with a goal, ${each} matches. "Near home": splatted within 9 metres and 9 seconds of coming back`);
  table(ids.flatMap((id) => ["teamsplat", ...goals].map((mode) => {
    const r = play(id, [mode], each, 240, (M) => { if (mode !== "infected") M.timeLimit = 240; }), team = r.scores[0].length > 1 && !["infected", "teamsplat"].includes(mode);
    return { level: id, mode, minutes: (r.minutes / each).toFixed(1), "splats a minute": (r.far.length / r.minutes).toFixed(1), "until a fight (s)": at(r.wait, 0.5).toFixed(1), "under 5 s": pct(r.short), "near home": pct(r.home), "came back in": r.seats, points: team ? r.scores.map((s) => s.join("-")).join("  ") : "", "held / fought over": r.held >= 0 ? `${pct(r.held)} / ${pct(r.fight)}` : mode === "flags" ? `taken ${r.taken}` : "" };
  })));
}

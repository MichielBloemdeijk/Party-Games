// npx tsx phone/try-keep.ts [game...] : plays a match, keeps it halfway, goes on in a new process, and compares. Exactly the same, or it says where not. MODE, LEVEL and SET choose something else than the usual match.
import "./stand-ins/names.js";
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Game, GameDef } from "../core/shared/game.ts";
import type { PortDef } from "../core/shared/reference.ts";
const { fill, keep, landOf, share } = await import("./keep.ts"), { rngFrom } = await import("../core/shared/random.ts");
const { AGAIN: again, MODE, LEVEL, SET } = process.env, games = process.argv.length > 2 ? process.argv.slice(2) : readdirSync("games").filter((g) => existsSync(`games/${g}/port.ts`)), dt = 1 / 60, AFTER = 1200;
const text = (v: unknown) => JSON.stringify(v), skip = (path: string) => path === "sim.content";
/** Random numbers of which we know where they are. */
const dice = (seed: number) => { const d = { a: seed, next: () => { d.a = (d.a + 0x6d2b79f5) >>> 0; let t = Math.imul(d.a ^ (d.a >>> 15), 1 | d.a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; } }; return d; };
for (const g of games) try {
  const def = (await import(`../games/${g}/game.ts`)).default as GameDef<any, any>, port = (await import(`../games/${g}/port.ts`)).default as PortDef<any>, ref = port.reference, ids = Object.keys(ref.players), log: string[] = [];
  const d = dice(7), sim = def.create({ content: def.store.defaultContent(), rng: d.next, emit: (f) => { log.push(text(f)); }, tell: () => {}, rounds: {} }) as Game<any>;
  const held = new Map<string, object>();
  // SET=abilities.on:true changes a number or a switch in the content, in both processes.
  for (const x of SET?.split(",") ?? []) { const [k, v] = x.split(":"), [last, ...at] = k.split(".").reverse(); at.reverse().reduce((o, n) => o[n], sim.content as any)[last] = JSON.parse(v); }
  const step = (inputs: (object | null)[]) => { ids.forEach((id, i) => { const input = inputs[i]; if (input) held.set(id, input); if (sim.order) { if (input) sim.order(id, input); } else sim.apply(id, { ...def.idle, ...held.get(id) }, dt); }); sim.tick(dt); };
  const goOn = (past: (object | null)[][]) => { const out: string[] = []; for (let i = 0; i < AFTER; i++) { log.length = 0; step(past[i % past.length]); out.push(text((sim.state as any).toJSON()) + log.join()); } return out; };
  if (again) {
    const { kept, a, past, held: h, states } = JSON.parse(readFileSync(again, "utf8"));
    let t = performance.now(); const bad = fill(sim, kept, share(landOf(def, sim.content, MODE ?? ref.mode, LEVEL ?? ref.level), null, kept.land)); t = performance.now() - t;
    d.a = a; for (const [k, v] of h) held.set(k, v);
    const mine = goOn(past), n = mine.findIndex((s, i) => s !== states[i]);
    let where = ""; if (n >= 0) { let k = 0; while (mine[n][k] === states[n][k]) k++; where = `\n    first: ${states[n].slice(Math.max(0, k - 70), k + 25)}  ≠  ${mine[n].slice(k, k + 25)}`; }
    console.log(`${n < 0 ? "SAME" : `DIFF after ${n}`} | fill ${t.toFixed(0)} ms${bad.length ? `\n    missing: ${[...new Set(bad)].slice(0, 6).join(" | ").slice(0, 400)}` : ""}${where}`);
    continue;
  }
  sim.setBots(def.bots);
  for (const [id, p] of Object.entries(ref.players)) { sim.addPlayer(id, p.name ?? id); sim.setProfile(id, p); }
  sim.setMode(MODE ?? ref.mode); sim.setLevel(LEVEL ?? ref.level); sim.toLobby(); sim.startMatch();
  const pilot = port.autopilot(sim, rngFrom(3)), past: (object | null)[][] = [], half = Math.max(900, Math.min(1800, Math.round(ref.seconds * 36)));
  let t = performance.now();
  for (let i = 1; i <= half; i++) { const now = ids.map((id) => (i % 6 === 1 ? JSON.parse(text(pilot(id, 0.1))) as object | null : null)); past.push(now); step(now); }
  const tick = (performance.now() - t) / half; t = performance.now();
  const land = share(landOf(def, sim.content, MODE ?? ref.mode, LEVEL ?? ref.level), sim as any); const twin = performance.now() - t; t = performance.now(); const kept = keep(sim, skip, land), size = text(kept).length; t = performance.now() - t;
  const file = join(mkdtempSync(join(tmpdir(), "keep-")), "kept.json"), start = { kept: JSON.parse(text(kept)), a: d.a, past, held: [...held] }, phase = sim.state.phase;
  writeFileSync(file, text({ ...start, states: goOn(past) }));
  const out = execFileSync(process.execPath, ["--import", "tsx", "phone/try-keep.ts", g], { env: { ...process.env, AGAIN: file }, encoding: "utf8", maxBuffer: 1e8 }).trim();
  console.log(`${g.padEnd(10)} ${phase} | ${(size / 1024).toFixed(0)} kB, land ${Object.keys(kept.land!).join()} ${twin.toFixed(0)} ms, keep ${t.toFixed(0)} ms, tick ${tick.toFixed(2)} ms | ${out}${kept.odd.length ? `\n    odd: ${kept.odd.slice(0, 5).join(" | ")}` : ""}`);
} catch (e) { console.log(g, "FAILED", String((e as Error).stack).split("\n").slice(0, 6).join(" ").slice(0, 700)); }

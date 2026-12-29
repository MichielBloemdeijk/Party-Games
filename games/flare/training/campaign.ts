// npx tsx games/flare/training/campaign.ts [empires] [campaigns] [seed] [setting=value ...]: plays campaigns without a screen, with people who are not equally good at the games.
import { command } from "../../../core/shared/finale.ts";
import { nowAndThen } from "../../../core/arena/progress.ts";
import { rngFrom } from "../../../core/shared/random.ts";
import type { RoundModes } from "../../../core/shared/round.ts";
import { think } from "../bots.ts";
import { wishes } from "../campaign-bots.ts";
import { CampaignSim, type CampaignOrder } from "../campaign-sim.ts";
import { defaultContent } from "../library.ts";
import { MINDS, type Mind } from "../minds.ts";
import { budget, powered, type Order } from "../rules.ts";
import { IDEAS, KINDS, type CampaignSettings } from "../spec.ts";

const ROUNDS: Record<string, RoundModes> = Object.fromEntries(["a", "b", "c", "d"].map((g) => [g, { one: { name: g, laws: ["tiny", "huge", "coffee", "wrong"] }, two: { name: `${g} two`, laws: ["tiny", "dark"] } }]));
/** Somebody with one simple trick. It should not win more often than everybody else. */
export type Trick = "" | "peace" | "bare" | "miser" | "wonders" | "lazy" | "noideas" | "sitter" | "rush";
const TRICKS: Record<Exclude<Trick, "">, Partial<Mind>> = { peace: { hurt: -99, kill: -9, cut: 0, core: 0, loot: 0, hunt: 0 }, bare: { mine: 0, wall: 0, grid: 0, gate: 0 }, miser: { price: 1.5, keep: 2 }, wonders: {}, lazy: {}, noideas: {}, sitter: {}, rush: { mine: 0, price: 0.05, army: 14, hurt: 14 } };
export interface CampaignJob { empires: number; seed: number; set?: Partial<CampaignSettings>; chapters?: number; skill?: number; tricks?: Trick[]; level?: string; each?: (sim: CampaignSim) => void }
const normal = (rng: () => number) => Math.sqrt(-2 * Math.log(1 - rng())) * Math.cos(2 * Math.PI * rng());

export function playCampaign(o: CampaignJob) {
  const rng = rngFrom(o.seed), dice = rngFrom(o.seed + 77), content = defaultContent(), ids = Array.from({ length: o.empires }, (_, i) => `p${i}`), skill = ids.map(() => normal(dice) * (o.skill ?? 0.6));
  Object.assign(content.campaign.main, { bell: 0, result: 0, chapter: 0, twist: 99 }, o.set);
  Object.assign(content.modes.evening, { turnTime: 0, chapters: o.chapters ?? 4 });
  let waiting: (() => void) | null = null;
  const count = { fronts: 0, games: 0, broke: 0, full: { minerals: 0, science: 0 }, stock: { energy: 0, minerals: 0, science: 0 }, built: {} as Record<string, number>, rounds: 0, small: 0, taken: 0, clash: 0, alone: 0, claims: 0 };
  const sim: CampaignSim = new CampaignSim({ content, rng, rounds: ROUNDS, emit: (f) => { if (f.k === "broke") count.broke++; if (f.k === "take") count.taken++; }, ask: (r) => { waiting = () => { const v = new Map(r.people.map((p) => [p.id, skill[+p.id.slice(1)] + normal(dice)])); sim.onRound({ id: r.id, players: [...r.people].sort((a, b) => v.get(b.id)! - v.get(a.id)!).map((p, i) => ({ id: p.id, name: "", bot: false, team: 0, place: i + 1, score: 0, wins: 0, falls: 0 })) }); }; } }), s = sim.state;
  sim.setBots(0);
  for (const id of ids) sim.addPlayer(id, id);
  sim.setMode("evening"); sim.setLevel(o.level ?? "ember"); sim.startMatch(); sim.tick(0.001);
  const c = sim.camp!, x = c.state, of = (seat: number) => +s.seats[seat].slice(1), lead: number[] = [], goals: Record<string, [number, number]> = {};
  let round = 0, chapter = 1;
  while (sim.stage !== "over") {
    if (sim.stage === "plan" && s.serial !== round) {
      round = s.serial; count.rounds++;
      if (x.chapter !== chapter) { chapter = x.chapter; lead.push(c.leader()); }
      o.each?.(sim);
      s.seats.forEach((id, n) => {
        const trick = o.tricks?.[of(n)] ?? "", d = sim.draftOf(id)!, mind = { ...MINDS.quick, ...(trick ? TRICKS[trick] : {}) }, w = sim.worldOf(d), e = x.empires[n], give = (q: Order | CampaignOrder) => sim.order(id, q);
        const p = sim.purse(n); for (const k of KINDS) count.stock[k] += p[k] / o.empires;
        for (const k of ["minerals", "science"] as const) if (e[k] >= content.campaign.main.store) count.full[k] += 1 / o.empires;
        if (c.owned(w.board, n).length < 9) count.small += 1 / o.empires;
        if (trick === "sitter") return void give({ k: "end" });
        for (const q of wishes(c, w.board, n, p, dice)) { if ((trick === "noideas" && q.k === "learn") || (trick === "bare" && q.k === "raise")) continue; if (give(q)) count.built[q.k] = (count.built[q.k] ?? 0) + 1; }
        if (trick === "wonders" && c.open("wonders") && x.chapter < x.chapters + 1) { const at = c.wonderSites(w.board, n)[0]; if (at !== undefined && give({ k: "raise", at })) count.built.raise = (count.built.raise ?? 0) + 1; }
        for (let k = 0; k < 70; k++) {
          const q = think(sim.worldOf(d), n + 1, d.energy, mind, dice, s.flareIn === 1 ? s.flareDir : -1, 0.03);
          if (!q || !give(q)) break;
          if (q.k === "build") count.built[q.what] = (count.built[q.what] ?? 0) + 1;
        }
        give({ k: "end" });
      });
      for (const f of [...sim.offers]) sim.order(s.seats[f.to], { k: "answer", id: f.id, yes: dice() < 0.6 });
      s.seats.forEach((id) => sim.order(id, { k: "end" }));
      const claims = (sim as any).claims() as { by: number; to: number }[], at = new Map<number, number>();
      for (const q of claims) at.set(q.to, (at.get(q.to) ?? 0) + 1);
      count.claims += claims.length; count.clash += claims.filter((q) => at.get(q.to)! > 1).length; count.alone += claims.filter((q) => (sim as any).began[q.to]).length;
      if (x.turn === c["set"]().rounds) for (const [n, e] of x.empires.entries()) if (e.goal) { const g = (goals[e.goal] ??= [0, 0]); g[0]++; if (c.reached(w0(sim), n)) g[1]++; }
    }
    if (sim.stage === "twist") sim.order(s.seats[x.chooser], { k: "twist", twist: x.offer[Math.floor(dice() * x.offer.length)] });
    if (x.writer >= 0 && x.cards.length) sim.order(s.seats[x.writer], { k: "law", law: x.cards[Math.floor(dice() * x.cards.length)], title: "x" });
    if (sim.stage === "finale") { for (const id of s.seats) sim.order(id, { k: "go" }); for (let n = 0; n < o.empires; n++) if (o.tricks?.[of(n)] !== "sitter") command(sim.front!, n, dice, 0.25, 0.5); }
    if (sim.stage === "bell") { count.games++; }
    sim.tick(sim.stage === "finale" ? 0.25 : 0.05);
    if (waiting) { const f = waiting as () => void; waiting = null; f(); }
  }
  const board = w0(sim), systems = x.empires.map((_, n) => c.owned(board, n).length);
  return { sim, count, lead, goals, systems, stars: x.empires.map((e) => e.stars), emperor: x.emperor, standing: x.standing, half: lead[Math.floor(lead.length / 2)] ?? -1, best: [...s.seats.keys()].find((n) => skill[of(n)] === Math.max(...skill))!, of, net: x.empires.map((_, n) => budget(sim.world, n + 1, powered(sim.world, n + 1))), minerals: x.empires.map((e) => e.minerals) };
}
const w0 = (sim: CampaignSim) => sim.world.board;

if (/training[\\/]campaign\.ts$/.test(process.argv[1] ?? "")) {
  const [n, games, seed] = process.argv.slice(2, 5).map(Number), rest = process.argv.slice(5), set = Object.fromEntries(rest.filter((a) => a.includes("=")).map((a) => { const [k, v] = a.split("="); return [k, v === "true" ? true : v === "false" ? false : Number(v)]; })) as Record<string, number>, trick = (rest.find((a) => a in TRICKS) ?? "") as Trick, { chapters, skill, ...tune } = set;
  const pc = (v: number) => `${(100 * v).toFixed(0)}%`, f1 = (v: number) => v.toFixed(1), t0 = Date.now(), due = nowAndThen();
  let best = 0, bestLast = 0, half = 0, knew = 0, both = 0, tricked = 0, trickedLast = 0, least = 0, top = 0, starsBy = { land: 0, sectors: 0, wonders: 0, goal: 0 }, ratio = 0;
  const sum = { rounds: 0, broke: 0, taken: 0, small: 0, clash: 0, alone: 0, claims: 0, fullM: 0, fullS: 0, e: 0, m: 0, s: 0 }, built: Record<string, number> = {}, goals: Record<string, [number, number]> = {}, ideas: Record<string, [number, number]> = {};
  /** The results after so many campaigns. */
  const show = (done: number): string => {
    const all = starsBy.land + starsBy.sectors + starsBy.wonders + starsBy.goal, R = sum.rounds;
    return [`${n} empires, ${done} campaigns of ${chapters ?? 4} chapters ${rest.join(" ")} (${((Date.now() - t0) / 1000).toFixed(0)} s)`,
      `  best game player: Emperor ${pc(best / done)}, finale ${pc(bestLast / done)} (chance ${pc(1 / n)}) | leader halfway wins ${pc(half / Math.max(1, knew))} | both winners the same ${pc(both / done)} | second has ${pc(ratio / done)} of the stars of the first`,
      `  systems at the end ${f1(least / done)} to ${f1(top / done)} | below 9 systems ${pc(sum.small / R)} of the time | broke ${(sum.broke / done / n).toFixed(1)} times each | taken from others ${f1(sum.taken / R)} per round | claims on others ${pc(sum.alone / sum.claims)}, two want the same ${pc(sum.clash / sum.claims)}`,
      `  stock: energy ${f1(sum.e / R)}, minerals ${f1(sum.m / R)} (full ${pc(sum.fullM / R)}), science ${f1(sum.s / R)} (full ${pc(sum.fullS / R)})`,
      `  each: ${Object.entries(built).map(([k, v]) => `${k} ${f1(v / done)}`).join(", ")}`,
      `  stars from: ${(["land", "sectors", "wonders", "goal"] as const).map((k) => `${k} ${pc(starsBy[k] / all)}`).join(", ")} | goals: ${Object.entries(goals).map(([k, v]) => `${k} ${pc(v[1] / v[0])}`).join(", ")}`,
      `  ideas, share of owners who win: ${Object.keys(IDEAS).filter((k) => ideas[k]).map((k) => `${k} ${pc(ideas[k][1] / ideas[k][0])}`).join(", ")}`,
      trick ? `  TRICK ${trick}: Emperor ${pc(tricked / done)}, finale ${pc(trickedLast / done)}` : ""].filter(Boolean).join("\n");
  };
  for (let g = 0; g < games; g++) {
    if (g && due()) console.log(`${g} of ${games} campaigns, so far:\n${show(g)}\n`);
    const r = playCampaign({ empires: n, seed: seed + g, set: tune as never, chapters, skill, tricks: trick ? [trick] : undefined, each: (sim) => { if (sim.got && sim.camp!.state.turn === 1) for (const q of sim.got) for (const k of ["land", "sectors", "wonders", "goal"] as const) starsBy[k] += q[k]; } });
    if (r.emperor === r.best) best++;
    if (r.standing === r.best) bestLast++;
    if (r.half >= 0) { knew++; if (r.half === r.emperor) half++; }
    if (r.emperor === r.standing) both++;
    if (r.of(r.emperor) === 0) tricked++;
    if (r.of(r.standing) === 0) trickedLast++;
    least += Math.min(...r.systems); top += Math.max(...r.systems);
    const sorted = [...r.stars].sort((a, b) => b - a); ratio += sorted[1] / sorted[0];
    r.sim.camp!.state.empires.forEach((e, i) => e.ideas.forEach((d) => { const v = (ideas[d] ??= [0, 0]); v[0]++; if (i === r.emperor) v[1]++; }));
    for (const [k, v] of Object.entries(r.count.built)) built[k] = (built[k] ?? 0) + v / n;
    for (const [k, v] of Object.entries(r.goals)) { const q = (goals[k] ??= [0, 0]); q[0] += v[0]; q[1] += v[1]; }
    const q = r.count; sum.rounds += q.rounds; sum.broke += q.broke; sum.taken += q.taken; sum.small += q.small; sum.clash += q.clash; sum.alone += q.alone; sum.claims += q.claims; sum.fullM += q.full.minerals; sum.fullS += q.full.science; sum.e += q.stock.energy; sum.m += q.stock.minerals; sum.s += q.stock.science;
  }
  console.log(show(games));
}

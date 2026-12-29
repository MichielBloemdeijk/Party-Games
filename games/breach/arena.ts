import { defineArena } from "../../core/arena/arena.ts";
import { rngFrom } from "../../core/shared/random.ts";
import { teamOf } from "./cave.ts";
import { BreachSim } from "./sim.ts";
import { GEAR, type Content } from "./spec.ts";
import { TACTICS, type Tactic } from "./tactics.ts";

const DT = 1 / 60;
class ArenaSim extends BreachSim {
  readonly plays: Tactic[] = [];
  protected override newTactic(team: number): Tactic { return this.plays?.[team - 1] ?? "mixed"; }
}

/** Simulated matches for `npm run arena breach`. Every fighter is a whole clan of the best bots, and what differs is how they play together. */
export default defineArena<Content>({
  traits: () => ({ tactic: [...TACTICS] }),
  balanced: ["tactic"],
  mode: "clans", players: 2,
  play(settings, { fighters, level, mode, seed }) {
    const content = structuredClone(settings), teams = fighters.length;
    // One round of every match. Nobody has to watch, so there is no waiting either.
    Object.assign(content.modes[mode], { countdown: 0, winsNeeded: 1, teams });
    let first = 0, firstAt = 0, late = 0;
    const broke = [0, 0, 0, 0, 0], sim: ArenaSim = new ArenaSim({ content, rng: rngFrom(seed), emit: (f) => { if (f.k === "core") { broke[f.team]++; first ||= f.team; firstAt ||= sim.state.timer - sim.mode.prepare; } } }), s = sim.state;
    sim.plays.push(...fighters.map((f) => f.tactic as Tactic));
    sim.toLobby(); sim.setMode(mode); sim.setLevel(level); sim.setBotLevel("hard"); sim.setBots(teams * (teams > 2 ? 3 : 2 + seed % 3));
    let won: number[] | undefined;
    sim.onResult = (r) => { won = r.players.filter((p) => p.place === 1).map((p) => s.players.get(p.id)!.team); };
    sim.startMatch();
    const clan = (t: number) => [...s.players.values()].filter((p) => p.team === t), hurt = sim.hurt.bind(sim);
    let shot = false;
    const bow = [0, 0, 0, 0, 0], all = [0, 0, 0, 0, 0];
    const step = (sim as any).stepArrows.bind(sim);
    (sim as any).stepArrows = (dt: number) => { shot = true; step(dt); shot = false; };
    sim.hurt = (id, damage, by, kx, ky) => { const p = s.players.get(id)!, had = p.hp; hurt(id, damage, by, kx, ky); const t = s.players.get(by)?.team ?? 0; all[t] += had - p.hp; if (shot) bow[t] += had - p.hp; };
    let seconds = 0, built = [0, 0, 0, 0, 0];
    for (; s.phase === "playing" && seconds < 600; seconds += DT) {
      const was = s.open; sim.tick(DT);
      if (!was && s.open) { built = built.map((_, t) => (t ? sim.cells.reduce((n, c) => n + Number(teamOf(c) === t && (c & 15) < 3), 0) : 0)); }
    }
    late = s.safe < 1 ? 1 : 0;
    return {
      place: fighters.map((_, i) => (!won ? 1 : won.includes(i + 1) ? 1 : 2)), seconds,
      stats: fighters.map((_, i) => { const t = i + 1, c = clan(t); return {
        knockouts: c.reduce((n, p) => n + p.kos, 0) / c.length, "core lost": broke[t], gear: c.reduce((n, p) => n + GEAR.reduce((m, g) => m + p[g], 0), 0) / c.length,
        buildings: built[t], "% by arrows": 100 * bow[t] / Math.max(1, all[t]), "last stand": late, "lost core first": Number(first === t), "first core after": firstAt,
      }; }),
    };
  },
});

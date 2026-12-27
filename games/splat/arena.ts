import { defineArena } from "../../core/arena/arena.ts";
import { rngFrom } from "../../core/shared/random.ts";
import type { Player } from "./schema.ts";
import { PaintSim } from "./sim.ts";
import type { Content } from "./spec.ts";
import type { Style } from "./tactics.ts";

const DT = 1 / 60;
class ArenaSim extends PaintSim {
  readonly skills = new Map<Player, string>();
  /** Changes to the usual way of playing a class. For training.ts. */
  readonly styles = new Map<Player, Partial<Style>>();
  override skillOf(p: Player) { return this.content.bots[this.skills?.get(p) ?? ""] ?? super.skillOf(p); }
  override styleOf(p: Player) { const other = this.styles.get(p); return other ? { ...super.styleOf(p), ...other } : super.styleOf(p); }
}

/** Simulated matches for `npm run arena splat`. In team modes, half of the bots play together. */
export default defineArena<Content>({
  traits: (content) => ({ class: Object.keys(content.classes), skill: Object.keys(content.bots) }),
  balanced: ["class"],
  mode: "splatrace", players: 6,
  play(settings, { fighters, level, mode, seed }) {
    const content = structuredClone(settings), M = content.modes[mode];
    // Shorter matches give more of them. Nobody has to watch, so there is no waiting either.
    Object.assign(M, { countdown: 0, winsNeeded: 1, koTarget: Math.min(M.koTarget, M.teams ? 30 : 15), timeLimit: Math.min(M.timeLimit || 240, 240) });
    const shots = new Map<string, number>(), hits = new Map<string, number>(), more = (m: Map<string, number>, id: string) => m.set(id, (m.get(id) ?? 0) + 1);
    const sim = new ArenaSim({ content, rng: rngFrom(seed), emit: (f) => { if (f.k === "shot") more(shots, f.id); if (f.k === "hit" && f.by !== f.id) more(hits, f.by); } }), s = sim.state;
    sim.toLobby(); sim.setMode(mode); sim.setLevel(level); sim.setBots(fighters.length);
    const ids = [...s.players.keys()];
    ids.forEach((id, n) => { sim.skills.set(s.players.get(id)!, fighters[n].skill); sim.setClass(id, fighters[n].class); if (fighters[n].style) sim.styles.set(s.players.get(id)!, JSON.parse(fighters[n].style)); });
    let places: Map<string, number> | undefined;
    sim.onResult = (r) => { places = new Map(r.players.map((p) => [p.id, p.place])); };
    sim.startMatch();
    let seconds = 0;
    for (; s.phase === "playing" && seconds < 400; seconds += DT) sim.tick(DT);
    // A draw: whoever has the most splats shares the win.
    const kos = (id: string) => s.players.get(id)!.kos;
    return {
      place: ids.map((id) => places?.get(id) ?? 1 + ids.filter((o) => kos(o) > kos(id)).length), seconds,
      stats: ids.map((id) => { const p = s.players.get(id)!; return { splats: (p.kos / seconds) * 60, out: (p.falls / seconds) * 60, "hits per 100 shots": (100 * (hits.get(id) ?? 0)) / Math.max(1, shots.get(id) ?? 0) }; }),
    };
  },
});

import { defineArena } from "../../core/arena/arena.ts";
import { rngFrom } from "../../core/shared/random.ts";
import type { Player } from "./schema.ts";
import { RaceSim } from "./sim.ts";
import type { Content } from "./spec.ts";

const DT = 1 / 60;
class ArenaSim extends RaceSim {
  readonly skills = new Map<Player, string>();
  override skillOf(p: Player) { return this.content.bots[this.skills?.get(p) ?? ""] ?? super.skillOf(p); }
}

/** Simulated races for `npm run arena race`: is every car worth picking, and does better driving win? */
export default defineArena<Content>({
  traits: (content) => ({ class: Object.keys(content.classes), skill: Object.keys(content.bots) }),
  balanced: ["class"],
  mode: "quick", players: 8,
  play(settings, { fighters, level, mode, seed }) {
    const content = structuredClone(settings), passes = new Map<string, number>(), hits = new Map<string, number>(), more = (m: Map<string, number>, id: string) => m.set(id, (m.get(id) ?? 0) + 1);
    // One race, and nobody has to watch, so there is no waiting.
    Object.assign(content.modes[mode], { countdown: 0, races: 1 });
    const sim = new ArenaSim({ content, rng: rngFrom(seed), emit: (f) => { if (f.k === "pass") more(passes, f.id); if (f.k === "hit") more(hits, f.id); } }), s = sim.state;
    sim.toLobby(); sim.setMode(mode); sim.setLevel(level); sim.setBots(fighters.length);
    const ids = [...s.players.keys()];
    ids.forEach((id, n) => { sim.skills.set(s.players.get(id)!, fighters[n].skill); sim.setClass(id, fighters[n].class); });
    let places: Map<string, number> | undefined;
    sim.onResult = (r) => { places = new Map(r.players.map((p) => [p.id, p.place])); };
    sim.startMatch();
    let seconds = 0;
    for (; s.phase === "playing" && seconds < 600; seconds += DT) sim.tick(DT);
    return {
      place: ids.map((id) => places?.get(id) ?? s.players.get(id)!.place), seconds,
      stats: ids.map((id) => { const p = s.players.get(id)!; return { "seconds behind": p.gap, "best lap": p.best, passes: passes.get(id) ?? 0, "times hit": hits.get(id) ?? 0, falls: p.falls }; }),
    };
  },
});

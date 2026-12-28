import { defineArena } from "../../core/arena/arena.ts";
import { MINDS } from "./minds.ts";
import type { Content } from "./spec.ts";
import { play } from "./training/match.ts";

/**
 * Simulated matches for `npm run arena flare`. Factions are always on here, because without them all empires are equal.
 * Which bot is stronger is another question: see training/ and `npm run bots`.
 */
export default defineArena<Content>({
  traits: (content) => ({ class: Object.keys(content.classes), skill: Object.keys(content.bots) }),
  balanced: ["class"],
  mode: "conquest", players: 4,
  play(settings, { fighters, level, mode, seed }) {
    const content = structuredClone(settings), seconds = settings.modes[mode].turnTime || 60;
    content.world.main.factions = true;
    const r = play({
      content, level, mode, seed,
      fighters: fighters.map((f) => { const b = content.bots[f.skill]; return { name: f.skill, cls: f.class, mind: MINDS[b.mind], plans: Math.round(b.plans), bold: true, blunder: b.blunder, laziness: b.laziness }; }),
    });
    return {
      place: r.place, seconds: r.rounds * seconds,
      stats: fighters.map((_, n) => ({ "% of galaxy": 100 * r.share[n], bankrupt: r.broke[n], mines: r.built[n].mine ?? 0, shields: (r.built[n].shield ?? 0) + (r.built[n].fort ?? 0), gates: r.built[n].gate ?? 0 })),
    };
  },
});

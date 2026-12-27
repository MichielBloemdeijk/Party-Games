import { defineArena } from "../../core/arena/arena.ts";
import { rngFrom } from "../../core/shared/random.ts";
import type { Player } from "./schema.ts";
import { Sim } from "./sim.ts";
import type { Content } from "./spec.ts";

type Bot = Content["bots"]["main"];
/** How good a bot is. Medium is the bot that people play against. */
const SKILLS: Record<string, Partial<Bot>> = {
  easy: { aimError: 0.3, reaction: 0.45, aggression: 0.35, abilityRate: 0.2, lead: 0.2, tactics: 0.2, notice: 0.7 },
  medium: {},
  hard: { aimError: 0.05, reaction: 0.12, aggression: 0.95, abilityRate: 1.2, lead: 1, tactics: 1, notice: 0.12 },
};
/** What a bot tries to do, however good it is. */
const STYLES: Record<string, Partial<Bot>> = { rush: { keepDistance: 0.5 }, middle: {}, far: { keepDistance: 1.6 } };
const DT = 1 / 60;

class ArenaSim extends Sim {
  readonly minds = new Map<Player, Bot>();
  override skillOf(p: Player): Bot { return this.minds.get(p) ?? super.skillOf(p); }
}

/** Simulated matches for `npm run arena crumble`. */
export default defineArena<Content>({
  traits: (content) => ({ class: Object.keys(content.classes), skill: Object.keys(SKILLS), style: Object.keys(STYLES) }),
  balanced: ["class"],
  mode: "laststanding", players: 4,
  levels: (content, mode) => Object.keys(content.levels).filter((l) => content.modes[mode]?.playedOn === "any" || content.levels[l].grid === content.modes[mode]?.playedOn),
  play(settings, { fighters, level, mode, seed }) {
    const content = structuredClone(settings);
    // One round is enough, and nobody has to watch.
    Object.assign(content.modes[mode], { winsNeeded: 1, countdown: 0 });
    const sim = new ArenaSim({ content, rng: rngFrom(seed) }), s = sim.state;
    let places: Map<string, number> | undefined;
    sim.onResult = (r) => { places = new Map(r.players.map((p) => [p.id, p.place])); };
    sim.toLobby(); sim.setMode(mode); sim.setLevel(level); sim.setBots(fighters.length);
    const ids = [...s.players.keys()];
    ids.forEach((id, n) => {
      const f = fighters[n];
      sim.minds.set(s.players.get(id)!, { ...content.bots.main, ...SKILLS[f.skill], ...STYLES[f.style] });
      sim.setClass(id, f.class);
    });
    sim.startMatch();
    let seconds = 0;
    for (; !places && seconds < 400; seconds += DT) sim.tick(DT);
    return { place: ids.map((id) => places?.get(id) ?? 0), seconds, stats: ids.map((id) => { const p = s.players.get(id)!; return { knockouts: p.kos, falls: p.falls }; }) };
  },
});

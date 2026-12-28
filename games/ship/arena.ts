import { defineArena } from "../../core/arena/arena.ts";
import { rngFrom } from "../../core/shared/random.ts";
import { furnish, newRoom, shake, trimOf, weightOf } from "./build.ts";
import { talentOf } from "./derby.ts";
import { PART_IDS, partOf } from "./parts.ts";
import { Ship } from "./schema.ts";
import { ShipSim } from "./sim.ts";
import type { Content } from "./spec.ts";

const DT = 1 / 60;
/** Kinds of ships that people build. The one out of many random ships that has the most of it. */
const KINDS: Record<string, (s: Ship, content: Content) => number> = {
  tiny: (s) => -weightOf(s),
  heavy: (s) => weightOf(s),
  roomy: (s) => s.rooms.size * 1000 - weightOf(s),
  engines: (s, c) => trimOf(s, c.flight.main).engines * 10 + trimOf(s, c.flight.main).push,
  lopsided: (s, c) => Math.abs(trimOf(s, c.flight.main).lean),
  rocket: (s) => Number(talentOf(s) === "speed"), bully: (s) => Number(talentOf(s) === "attack"), brick: (s) => Number(talentOf(s) === "defence"), hoarder: (s) => Number(talentOf(s) === "supply"), darling: (s) => Number(talentOf(s) === "mood"),
};
const PILOTS: Record<string, number> = { learning: 0.15, usual: 0.55, best: 1 };

function build(kind: string, content: Content, rng: () => number): Ship {
  let best = new Ship(), most = -Infinity;
  for (let i = 0; i < 14; i++) {
    const s = new Ship();
    let n = 1;
    for (const q of shake(rng, PART_IDS.filter((p) => !partOf(p).rare), content.world.main)) { s.rooms.set(String(n++), newRoom(q)); for (const p of furnish(q)) s.pieces.set(String(n++), p); }
    const v = KINDS[kind](s, content);
    if (v > most) { most = v; best = s; }
  }
  return best;
}

/** Simulated matches for `npm run arena ship`: does it matter how a ship is built, and does the best pilot not always win? */
export default defineArena<Content>({
  traits: () => ({ ship: Object.keys(KINDS), pilot: Object.keys(PILOTS) }),
  balanced: ["ship"],
  mode: "race", players: 8,
  levels: (content) => Object.keys(content.levels).slice(0, 1),
  play(settings, { fighters, level, mode, seed }) {
    const content = structuredClone(settings), rng = rngFrom(seed + 5);
    content.modes[mode].countdown = 0;
    const sim = new ShipSim({ content, rng: rngFrom(seed) }), s = sim.state;
    sim.toLobby(); sim.setMode(mode); sim.setLevel(level); sim.setBots(fighters.length);
    const ids = [...s.players.keys()];
    ids.forEach((id, i) => {
      const own = s.ships.get(id)!, q = build(fighters[i].ship, content, rng);
      own.rooms.clear(); own.pieces.clear(); own.things.clear();
      for (const [k, r] of q.rooms) own.rooms.set(k, r.clone());
      for (const [k, r] of q.pieces) own.pieces.set(k, r.clone());
    });
    let places: Map<string, number> | undefined;
    sim.onResult = (r) => { places = new Map(r.players.map((p) => [p.id, p.place])); };
    sim.startMatch();
    ids.forEach((id, i) => { sim.derby.flies.get(id)!.mind!.skill = PILOTS[fighters[i].pilot]; });
    let seconds = 0;
    for (; s.phase === "playing" && seconds < 400; seconds += DT) sim.tick(DT);
    return { place: ids.map((id) => places?.get(id) ?? 1), seconds, stats: ids.map((id) => { const p = s.pilots.get(id)!; return { "finished or whole": Number(mode === "race" ? p.done > 0 : !p.pest), seconds: p.done, "rooms broken": p.hits }; }) };
  },
});

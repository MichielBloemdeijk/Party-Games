import { defineArena } from "../../core/arena/arena.ts";
import type { MatchResult } from "../../core/shared/result.ts";
import { LawBook } from "../../core/shared/lawbook.ts";
import type { Law } from "../../core/shared/laws.ts";
import { rngFrom } from "../../core/shared/random.ts";
import { cmdOf, human, newBrain, newHands, type Brain, type Mind } from "./bots.ts";
import { IDLE, type Command, type Player } from "./schema.ts";
import { PartySim } from "./sim.ts";
import type { Content } from "./spec.ts";

const DT = 1 / 60;
/** Ways to play without thinking. None of these should win a game from somebody who does think. */
export const TRICKS = {
  /** Never touches the controls. */
  still: () => IDLE,
  /** Walks anywhere and presses anything. */
  random: (_s, _p, b, rng) => { if ((b.next -= 1) <= 0) { b.next = 20; const a = rng() * 7; b.mx = Math.cos(a); b.my = Math.sin(a); b.a = rng() < 0.3; b.b = rng() < 0.3; } return cmdOf(b); },
  /** Stays as far away from everybody as possible. */
  flee: (s, p, b) => {
    b.mx = b.my = 0;
    for (const [, q] of s.up()) { const dx = p.x - q.x, dy = p.y - q.y, d = Math.hypot(dx, dy); if (d > 0.01) { b.mx += dx / d ** 3; b.my += dy / d ** 3; } }
    const l = Math.hypot(b.mx, b.my) || 1; b.mx /= l; b.my /= l;
    return cmdOf(b);
  },
  /** Stays in the middle and presses the first button all the time. */
  mashA: (s, p, b) => { b.a = !b.a; b.mx = -p.x / 4; b.my = -p.y / 4; return cmdOf(b); },
  mashB: (s, p, b) => { b.b = !b.b; b.mx = -p.x / 4; b.my = -p.y / 4; return cmdOf(b); },
  /** Stays in the middle and holds the first button. */
  holdA: (s, p, b) => { b.a = true; b.mx = -p.x / 4; b.my = -p.y / 4; return cmdOf(b); },
  /** Runs to the nearest thing worth going to, or else to somebody, and presses the first button all the time. */
  chaseA: (s, p, b) => {
    const to = [...s.mini.blocks(), ...s.up().map(([, q]) => q).filter((q) => q !== p && !s.mini.blocks().length)].sort((x, y) => Math.hypot(x.x - p.x, x.y - p.y) - Math.hypot(y.x - p.x, y.y - p.y))[0];
    b.a = !b.a; b.mx = b.my = 0;
    if (to) { const d = Math.hypot(to.x - p.x, to.y - p.y) || 1; b.mx = (to.x - p.x) / d; b.my = (to.y - p.y) / d; }
    return cmdOf(b);
  },
} satisfies Record<string, (s: PartySim, p: Player, b: Brain, rng: () => number) => Command>;
export type Trick = keyof typeof TRICKS;

/** People, for as far as you can imitate those: what they know about a game, and how fast and how careful they are. */
export const PEOPLE: Record<string, Mind> = {
  /** Has played it a few times. */
  good: { skill: 0.95, reaction: 0.12, delay: 0.23, slip: 0.03, wobble: 0.06 },
  average: { skill: 0.7, reaction: 0.18, delay: 0.3, slip: 0.08, wobble: 0.14 },
  /** Holds a phone and a beer. */
  beginner: { skill: 0.35, reaction: 0.3, delay: 0.42, slip: 0.2, wobble: 0.28 },
};

/** Plays one match, where some of the players use a trick. */
export function playMatch(content: Content, mode: string, level: string, seed: number, how: { plays: string; skill: string }[], laws: Law[] = []) {
  const sim = new PartySim({ content, rng: rngFrom(seed) }), s = sim.state, rng = rngFrom(seed + 1);
  sim.toLobby(); sim.setMode(mode); sim.setLevel(level); sim.setBots(0);
  const ids = how.map((_, i) => { sim.addPlayer(`f${i}`, `F${i}`); return `f${i}`; }), brains = how.map(newBrain), hands = how.map(newHands), out: Record<string, number> = {};
  let result: MatchResult | undefined;
  sim.onResult = (r) => { result = r; };
  if (laws.length) new LawBook(sim, { laws });
  sim.startMatch();
  let seconds = 0;
  for (; !result && seconds < 300; seconds += DT) {
    ids.forEach((id, i) => {
      const p = s.players.get(id)!, trick = TRICKS[how[i].plays as Trick], b = brains[i];
      if (s.phase !== "playing" || (!p.alive && !p.ghost && !trick)) return sim.apply(id, IDLE, DT);
      if (trick) return sim.apply(id, trick(sim, p, b, rng), DT);
      const mind = PEOPLE[how[i].skill] ?? sim.content.bots[how[i].skill] ?? Object.values(sim.content.bots)[0];
      sim.apply(id, human(hands[i], b, mind, DT, rng, () => p.alive ? sim.mini.bot(id, p, b, mind.skill) : sim.mini.haunting(id, p, b)), DT);
    });
    sim.tick(DT);
    for (const id of ids) { const p = s.players.get(id)!; if (p.lives <= 0 && out[id] === undefined) out[id] = seconds; }
  }
  return { sim, result, ids, seconds: s.timer && result ? result.seconds : seconds, out, places: ids.map((id) => result?.players.find((p) => p.id === id)?.place ?? 0), scores: ids.map((id) => s.players.get(id)!.score) };
}

/** Simulated matches for `npm run arena minigames <mode>`. */
export default defineArena<Content>({
  traits: (content) => ({ plays: ["clever", ...Object.keys(TRICKS)], skill: [...Object.keys(content.bots), ...Object.keys(PEOPLE)] }),
  balanced: [],
  mode: "rocket", players: 6,
  levels: () => ["normal"],
  play(settings, { fighters, level, mode, seed }) {
    const content = structuredClone(settings);
    content.modes[mode].countdown = 0;
    const r = playMatch(content, mode, level, seed, fighters.map((f) => ({ plays: f.plays, skill: f.skill })));
    return { place: r.places, seconds: r.seconds, stats: r.scores.map((points) => ({ points })) };
  },
});

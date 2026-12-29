import { defineArena, type Fighter } from "../../core/arena/arena.ts";
import { rngFrom } from "../../core/shared/random.ts";
import type { MatchResult } from "../../core/shared/result.ts";
import { lies } from "./ball.ts";
import { Brain, Pocket, outcome, timed, ways } from "./bots.ts";
import { CELL, farFrom } from "./course.ts";
import { Goal } from "./jackpot.ts";
import { type Fx, IDLE, STAGE, type Command, type Player } from "./schema.ts";
import { powerOf } from "./powers.ts";
import { GolfSim } from "./sim.ts";
import type { Content } from "./spec.ts";

type Rng = () => number;
interface Shot { aim: number; power: number }
/** About a normal distribution, with 1 as its usual size. */
const about = (rng: Rng) => (rng() + rng() + rng() - 1.5) * 2;
const DEGREE = Math.PI / 180;

/** Imagines this many shots like a bot does, and takes the best one. */
function search(s: GolfSim, p: Player, rng: Rng, when: number, tries: number, low = 0.03, high = 1): Shot {
  const h = s.seen(p), seen = ways(h, p), near = Math.hypot(h.cup.x - p.x, h.cup.y - p.y) < CELL * 5;
  const presents = p.item ? [] : s.pads; let best: Shot = { aim: 0, power: low }, end = Infinity;
  for (let k = 0; k < tries; k++) {
    const goal = seen.length ? seen[seen.length - 1 - Math.floor(rng() ** 2 * seen.length)] : null, wild = !goal || rng() < 0.25;
    const aim = wild ? rng() * Math.PI * 2 : Math.atan2(goal.y - p.y, goal.x - p.x) + (rng() - 0.5) * 0.12;
    const power = Math.min(high, Math.max(low, near && !wild ? 0.12 + rng() * 0.55 : 0.25 + rng() * 0.75)), e = outcome(p, aim, power, h, s.rules, when, presents);
    if (e < end) { end = e; best = { aim, power }; }
  }
  return best;
}
const towards = (p: Player, q: { x: number; y: number }) => Math.atan2(q.y - p.y, q.x - p.x);
/** The furthest place on the way that you can see from here. */
const onward = (s: GolfSim, p: Player) => towards(p, ways(s.seen(p), p).at(-1) ?? s.seen(p).cup);

/**
 * How somebody plays. `wait` is how long they look and aim once their ball lies still. The first shot on a hole takes `first` longer, and one past
 * something that moves `timing`. `aim` is in degrees, `power` is a part and `late` is in seconds, all as the usual mistake.
 */
interface Way { wait: [number, number]; first: number; timing: number; aim: number; power: number; late: number; /** On a field of Jackpot: how much they like hard cups, and which kinds they play for. */ dares?: number; only?: number[]; plan(s: GolfSim, p: Player, rng: Rng, when: number): Shot | null }
/**
 * A person, which is an assumption and not a measurement. To see where the ball ended takes 0.3 seconds, a thumb on the glass 0.3, to choose 0.5 to 1,
 * and to pull, aim and let go 0.6 to 1.4. A thumb is a few pixels off, on a pull of 130 for a full shot. They see the dotted line, so they know what happens until the second bounce.
 */
export const PEOPLE: Record<string, Way> = {
  weak: { wait: [2.4, 4.4], first: 1.5, timing: 1, aim: 5, power: 0.14, late: 0.25, plan: (s, p, rng, when) => search(s, p, rng, when, 5) },
  normal: { wait: [1.7, 3.1], first: 1, timing: 0.6, aim: 3, power: 0.09, late: 0.15, plan: (s, p, rng, when) => search(s, p, rng, when, 10) },
  good: { wait: [1.2, 2.2], first: 0.7, timing: 0.4, aim: 1.5, power: 0.05, late: 0.08, plan: (s, p, rng, when) => search(s, p, rng, when, 18) },
};
const like = (plan: Way["plan"], more: Partial<Way> = {}): Way => ({ ...PEOPLE.normal, plan, ...more }), HURRY: Partial<Way> = { wait: [0.15, 0.4], first: 0.3, timing: 0 };
/** Ways to play with one idea only, with the hands of a normal person. None of these should beat somebody who thinks. */
export const TRICKS: Record<string, Way> = {
  /** Never hits. */
  still: like(() => null),
  /** Always as hard as possible. */
  full: like((s, p) => ({ aim: onward(s, p), power: 1 })),
  /** Only soft shots. */
  soft: like((s, p, rng, when) => search(s, p, rng, when, 10, 0.03, 0.3)),
  /** Always straight at the cup, whatever is in between. */
  straight: like((s, p) => { const { cup } = s.seen(p); return { aim: towards(p, cup), power: Math.min(1, 0.08 + Math.hypot(cup.x - p.x, cup.y - p.y) / 26) }; }),
  /** Takes twice as long for every shot, and then hits it well. */
  patient: like((s, p, rng, when) => search(s, p, rng, when, 40), { wait: [4, 6], aim: 1, power: 0.04, late: 0.05 }),
  /** Hits as soon as the ball lies still, roughly the right way, and hard. */
  hasty: like((s, p, rng) => ({ aim: onward(s, p), power: 0.4 + rng() * 0.6 }), { ...HURRY, aim: 8, power: 0.1 }),
  /** The same in any direction. */
  masher: like((_s, _p, rng) => ({ aim: rng() * Math.PI * 2, power: 0.4 + rng() * 0.6 }), HURRY),
  /** Hits the closest ball hard. Only plays on when there is nobody to hit, like when it is a ghost. */
  hunter: like((s, p, rng, when) => { const q = p.ghost ? null : [...s.state.players.values()].filter((o) => o !== p && !o.ghost && s.active(o)).sort((a, b) => Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(b.x - p.x, b.y - p.y))[0]; return q ? { aim: towards(p, q), power: 0.8 } : search(s, p, rng, when, 10); }),
  /** Stays a ghost for six more seconds, until the others are on their way. */
  lurker: like((s, p, rng, when) => search(s, p, rng, when, 10), { first: 7 }),
  /** Does nothing on the first hole, to stand in front on the second one. */
  behind: like((s, p, rng, when) => (s.state.hole ? search(s, p, rng, when, 10) : null)),
};
/** The same for Jackpot: normal people who only play for one kind of cup, or don't care what a cup pays, or hit without looking. */
export const FIELD_TRICKS: Record<string, Way> = {
  easy: { ...PEOPLE.normal, only: [0] }, hard: { ...PEOPLE.normal, only: [1] }, jackpot: { ...PEOPLE.normal, only: [2] },
  closest: { ...PEOPLE.normal, dares: 0.3 }, still: TRICKS.still, full: TRICKS.full, hasty: TRICKS.hasty, masher: TRICKS.masher, patient: TRICKS.patient, hunter: TRICKS.hunter, straight: TRICKS.straight,
};
/** How good the bots of the game are for each word. In a real match every bot gets any number between 0 and 1, and that works here too. */
export const SKILLS: Record<string, number> = { weak: 0.1, normal: 0.5, good: 0.9 };

/** The hands of somebody who is not a bot. */
class Hands {
  readonly way: Way; private rng: Rng;
  private left = -1; private fresh = true; private shot: Shot | null = null;
  private pocket = new Pocket();
  constructor(way: Way, rng: Rng) { this.way = way; this.rng = rng; }
  begin(): void { this.left = -1; this.fresh = true; this.shot = null; }
  think(s: GolfSim, p: Player, dt: number): Command {
    // As fast with a power-up as with a shot.
    if (this.pocket.step(s, p, dt, Math.max(1.4, this.way.wait[1]))) { this.shot = null; if (this.left >= 0) this.left = Math.max(this.left, 0.8); return { ...IDLE, use: true }; }
    const { wait: [a, b], first, timing, aim, power, late, plan } = this.way, rng = this.rng;
    if (!lies(p, s.rules)) {
      this.shot = null;
      // A bump while aiming, or the end of their own shot.
      this.left = this.left >= 0 && p.wet <= 0 ? Math.max(this.left, Math.min(a, 0.8)) : -1;
      return IDLE;
    }
    if (this.left < 0) { this.left = a + (b - a) * rng() + (this.fresh ? first : 0) + (timing && timed(s.seen(p), p) ? timing : 0); this.fresh = false; }
    this.left = Math.max(0, this.left - dt);
    // What moves is somewhere else than they thought when they let go.
    if (this.left < 0.1) this.shot ??= plan(s, p, rng, p.t + this.left + about(rng) * late);
    if (this.left > 0 || !this.shot) return IDLE;
    const { shot } = this;
    this.left = -1; this.shot = null;
    return { aim: shot.aim + about(rng) * aim * DEGREE, power: Math.min(1, Math.max(0, shot.power * (1 + about(rng) * power))), hit: true };
  }
}

/** What somebody did on one hole. `start` is their place at the tee, and 1 is closest to the cup. `at` is when they got in, or 0. */
export interface Played { start: number; before: number; came: number; got: number; at: number; shots: number; falls: number; watched: number }
export interface Round { places: number[]; seconds: number; result?: MatchResult; /** Per hole, and then per player. */ holes: Played[][]; long: number[]; /** Per player: `pick heavy`, `use heavy` and `hit heavy` (by somebody else), how often in the match. */ powers: Record<string, number>[] }
/**
 * Plays one match. `plays` is "bot", "person" or one of the TRICKS. With `luck` the places at every tee are drawn, instead of the last one in front.
 */
export function playMatch(content: Content, mode: string, level: string, seed: number, how: { plays: string; skill: string }[], luck = false, DT = 1 / 60, bots = "medium"): Round {
  const powers = how.map(() => ({}) as Record<string, number>), count = (id: string, what: string, n = 1) => { const o = powers[+id.slice(1)]; o[what] = (o[what] ?? 0) + n; };
  const emit = (f: Fx) => { if (f.k === "scored") { count(f.id, ["easy", "hard", "jackpot"][f.kind]); count(f.id, `${["easy", "hard", "jackpot"][f.kind]} points`, f.points); } if (f.k === "pick") count(f.id, `pick ${powerOf(f.power)}`); if (f.k === "power") { count(f.id, `use ${powerOf(f.power)}`); if (f.to) count(f.to, `hit ${powerOf(f.power)}`); } };
  const sim = new GolfSim({ content, rng: rngFrom(seed), emit }), s = sim.state, rng = rngFrom(seed + 0.5);
  sim.setBots(0); sim.toLobby(); sim.setMode(mode); sim.setLevel(level); sim.setBotLevel(bots);
  // They count as people, so the sim leaves the thinking to this file.
  const ids = how.map((_, i) => { sim.addPlayer(`p${i}`, `P${i}`); return `p${i}`; }), hands = how.map(({ plays, skill }) => (plays === "bot" ? new Brain(SKILLS[skill] ?? Number(skill)) : new Hands((mode === "jackpot" ? FIELD_TRICKS[plays] : null) ?? TRICKS[plays] ?? PEOPLE[skill], rng)));
  // Bots do not have to be waited for, unless there is nobody else.
  how.forEach(({ plays }, i) => { s.players.get(ids[i])!.bot = plays === "bot"; });
  hands.forEach((h, i) => { if (h instanceof Hands) sim.goals.set(s.players.get(ids[i])!, new Goal(h.way.dares ?? 1, rng, h.way.only)); });
  let result: MatchResult | undefined; sim.onResult = (r) => { result = r; };
  sim.startMatch();
  const all = ids.map((id) => s.players.get(id)!), holes: Played[][] = [], long: number[] = [];
  let hole = -1, begun = 0, stage: number = s.stage;
  for (let t = 0; !result && t < 60 * 60 * 30; t++) {
    if (s.stage === STAGE.play && s.hole !== hole) {
      hole = s.hole; begun = s.clock;
      if (luck && hole) {
        const spots = all.map(({ x, y }) => ({ x, y, bx: x, by: y }));
        for (let i = spots.length - 1; i > 0; i--) { const k = Math.floor(rng() * (i + 1)); [spots[i], spots[k]] = [spots[k], spots[i]]; }
        all.forEach((p, i) => Object.assign(p, spots[i]));
      }
      const far = all.map((p) => farFrom(sim.hole, p.x, p.y));
      holes.push(all.map((p, i) => ({ start: 1 + far.filter((d) => d < far[i] - 1e-6).length, before: p.kos, came: 0, got: 0, at: 0, shots: 0, falls: p.falls, watched: 0 })));
      for (const h of hands) if (h instanceof Hands) h.begin();
    }
    ids.forEach((id, i) => { const p = all[i]; sim.apply(id, sim.frozen || !p.alive ? IDLE : hands[i].think(sim, p, DT), DT); });
    const was = s.clock;
    sim.tick(DT);
    if (hole < 0) continue;
    all.forEach((p, i) => { const h = holes[hole][i]; if (p.came && !h.at && s.hole === hole) h.at = s.clock - begun; });
    if (s.stage === STAGE.over && stage === STAGE.play) {
      long.push(was - begun);
      all.forEach((p, i) => { const h = holes[hole][i]; Object.assign(h, { came: p.came, got: p.got, shots: p.shots, falls: p.falls - h.falls, watched: h.at ? Math.max(0, was - begun - h.at) : 0 }); });
    }
    stage = s.stage;
  }
  return { places: ids.map((id) => result?.players.find((p) => p.id === id)?.place ?? 0), seconds: result?.seconds ?? 0, result, holes, long, powers };
}

const settled = new WeakMap<object, Content>();
/** The settings without the time before a match, which nobody simulated needs. */
function ready(settings: Content): Content {
  let c = settled.get(settings);
  if (!c) { settled.set(settings, (c = structuredClone(settings))); for (const m of Object.values(c.modes)) m.countdown = 0; }
  return c;
}
/** Simulated matches for `npm run arena golf`. balance.ts plays them too, and asks more precise questions. */
export default defineArena<Content>({
  traits: () => ({ plays: ["person", "bot", ...Object.keys(TRICKS)], skill: Object.keys(PEOPLE) }),
  balanced: [],
  mode: "rush", players: 8,
  play(settings, { fighters, level, mode, seed }) {
    const r = playMatch(ready(settings), mode, level, seed, fighters.map((f: Fighter) => ({ plays: f.plays, skill: f.skill })), fighters[0].tee === "luck", undefined, fighters[0].bots);
    // Everything per hole, for balance.ts: start2 is the place at the tee of the second one.
    return { place: r.places, seconds: r.seconds, stats: fighters.map((_, i) => ({ ...r.powers[i], ...Object.fromEntries(r.holes.flatMap((h, n) => [...Object.entries(h[i]), ["long", r.long[n]]].map(([k, v]) => [`${k}${n + 1}`, v]))) })) };
  },
});

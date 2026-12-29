import { defineArena } from "../../core/arena/arena.ts";
import { rngFrom } from "../../core/shared/random.ts";
import type { MatchResult } from "../../core/shared/result.ts";
import { newBrain, think } from "./bots.ts";
import { buttonAt, buttonsFor, polesOf, seatAt } from "./move.ts";
import { IDLE, LIT, STOP, type Command, type Fx, type Player } from "./schema.ts";
import { BusSim } from "./sim.ts";
import type { Content } from "./spec.ts";

const to = (p: Player, [x, y]: readonly [number, number]): Command => { const dx = x - p.x, dy = y - p.y, d = Math.hypot(dx, dy) || 1; return { ...IDLE, mx: d < 0.2 ? 0 : dx / d, my: d < 0.2 ? 0 : dy / d }; };
const nearest = (p: Player, list: readonly (readonly [number, number])[]) => [...list].sort((a, b) => Math.hypot(a[0] - p.x, a[1] - p.y) - Math.hypot(b[0] - p.x, b[1] - p.y))[0];
const every = (s: BusSim, n: number) => Math.floor(s.state.time * n) % 2 === 0, buttons = (s: BusSim) => Array.from({ length: buttonsFor(s.state.wheels.length) }, (_, i) => buttonAt(i, s.state.long, s.state.wide, s.state.wheels.length));
/** Ways to play without thinking. None of these should win from people who do think. */
export const TRICKS: Record<string, (s: BusSim, p: Player) => Command> = {
  still: () => IDLE,
  /** Hangs on a pole for as long as it can. */
  camper: (s, p) => ({ ...to(p, nearest(p, polesOf(s.state.poles))), a: p.up ? every(s, 6) : true }),
  /** Waits at the button for the whole ride. */
  presser: (s, p) => { const all = s.state.what === STOP && s.state.lit < 0 ? [buttonAt(0, s.state.long, s.state.wide, s.state.wheels.length)] : [s.state.lit, s.state.lit2].filter((b) => b >= 0).map((b) => buttonAt(b, s.state.long, s.state.wide, s.state.wheels.length)); return { ...to(p, nearest(p, all.length ? all : buttons(s))), a: s.state.what === LIT || !!p.up && every(s, 6) }; },
  /** Always runs at the wheel, and swings from side to side in it. */
  driver: (s, p) => (p.seat ? { ...IDLE, my: every(s, 3) ? 1 : -1 } : to(p, nearest(p, [...s.state.wheels].map((_, i) => seatAt(i, s.state.long))))),
  /** Only picks up suitcases and throws them. */
  porter: (s, p) => { if (p.seat) return IDLE; const at = p.bag ? [...s.state.wheels].map((_, i) => seatAt(i, s.state.long)) : [...s.state.cases].filter((c) => !c.up && !c.who).map((c) => [c.x, c.y] as const); return at.length ? { ...to(p, nearest(p, at)), a: s.state.what === STOP || every(s, 5) } : IDLE; },
  /** Runs at the nearest person and shoves. */
  shover: (s, p) => { if (p.seat) return { ...IDLE, my: every(s, 3) ? 1 : -1 }; const list = s.in.filter(([, q]) => q !== p && !q.up && !q.seat).map(([, q]) => [q.x, q.y] as const); return list.length ? { ...to(p, nearest(p, list)), b: every(s, 8) } : IDLE; },
};

export interface Ride {
  places: number[]; points: number[]; seconds: number; result?: MatchResult; sim: BusSim;
  /** Who was somebody else in front, how often. */ leads: number;
  /** Where the winner was when half of it was over. */ half: number[];
  /** Part of the time that people were out, and that they could do nothing at all. */ away: number; helpless: number;
  stints: number[]; stops: number; thrown: number; held: number; empty: number; won: { wheel: number; stop: number; rest: number };
}
/** Plays one match. `how` says for everybody how good they are, or which trick they use. */
export function playMatch(content: Content, mode: string, level: string, seed: number, how: { plays: string; skill: string }[], DT = 1 / 60): Ride {
  const fx: Fx[] = [], sim = new BusSim({ content, rng: rngFrom(seed), emit: (f) => fx.push(f) }), s = sim.state, rng = rngFrom(seed + 1);
  sim.setBots(0); sim.toLobby(); sim.setMode(mode); sim.setLevel(level);
  const ids = how.map((_, i) => { sim.addPlayer(`f${i}`, `F${i}`); return `f${i}`; }), brains = how.map(() => newBrain(rng));
  let result: MatchResult | undefined; sim.onResult = (r) => { result = r; };
  sim.startMatch(); fx.length = 0;
  let leads = 0, lead = "", half: number[] = [], away = 0, helpless = 0, all = 0, empty = 0, ticks = 0; const total = content.modes[mode].timeLimit;
  for (let t = 0; !result && t < 900; t += DT) {
    ids.forEach((id, i) => {
      const p = s.players.get(id)!, trick = TRICKS[how[i].plays], b = brains[i], B = content.bots[how[i].skill] ?? Object.values(content.bots)[0];
      // A trick reacts as slowly as a bot, or it would win on reflexes alone.
      if ((b.wait -= DT) <= 0) { b.wait = B.reaction * (0.7 + rng() * 0.6); if (trick) Object.assign(b, trick(sim, p)); else think(sim, id, p, b, B.skill); }
      sim.apply(id, { mx: b.mx, my: b.my, a: b.a, b: b.b }, DT); b.b = false;
    });
    sim.tick(DT);
    if (s.phase !== "playing" || s.pause > 0) continue;
    ticks++; if (s.wheels[0] && !s.wheels[0].driver) empty++;
    for (const id of ids) { const p = s.players.get(id)!; all++; if (p.up) away++; if (p.up > sim.W.hang || p.stun > 0 || p.air > 0 || p.slide) helpless++; }
    if (!half.length && s.timer > total / 2) half = ids.map((id) => s.players.get(id)!.kos);
    const top = ids.reduce((a, b) => (s.players.get(b)!.kos > s.players.get(a)!.kos ? b : a)); if (top !== lead && s.players.get(top)!.kos > (s.players.get(lead)?.kos ?? 0)) { if (lead) leads++; lead = top; }
  }
  const stints = fx.filter((f) => f.k === "seat");
  const sum = (w: string) => fx.reduce((n, f) => n + (f.k === "points" && f.why === w ? f.n : 0), 0), outs = fx.filter((f) => f.k === "out");
  return {
    places: ids.map((id) => result?.players.find((p) => p.id === id)?.place ?? 0), points: ids.map((id) => s.players.get(id)!.kos), seconds: result?.seconds ?? 0, result, sim, leads, half, away: away / all, helpless: helpless / all,
    stints: ids.map((id) => sim.meta.get(id)!.did.drove), stops: fx.filter((f) => f.k === "ding").length, thrown: outs.length, held: sum("stay"), empty: empty / ticks,
    won: { wheel: sum("wheel"), stop: outs.reduce((n, f) => n + (f.k === "out" ? f.points : 0), 0), rest: sum("stay") + sum("shove") + sum("swing") + sum("case") }, ...{ seats: stints.length, fx },
  };
}

/** Simulated matches for `npm run arena walk`. */
export default defineArena<Content>({
  traits: (content) => ({ plays: ["normal", ...Object.keys(TRICKS)], skill: Object.keys(content.bots) }),
  balanced: [],
  mode: "ride", players: 6,
  play(settings, { fighters, level, mode, seed }) {
    const content = structuredClone(settings);
    content.modes[mode].countdown = 0;
    const r = playMatch(content, mode, level, seed, fighters.map((f) => ({ plays: f.plays, skill: f.skill })));
    return { place: r.places, seconds: r.seconds, stats: r.points.map((points, i) => ({ points, "seconds at the wheel": r.stints[i] })) };
  },
});
